import type { AiCache, UsageStore } from "@brotasites/ai";
import {
  type CatalogState,
  type CatalogWeights,
  type CompositionChoices,
  type DesignSignature,
  normalizeText,
} from "@brotasites/engine";
import { maskJobError } from "@brotasites/schema/job-error";
import {
  type AnySiteConfig,
  clearBuiltEdits,
  drawingSchema,
  type Family,
  type FormDraft,
  readDraft,
  withoutDrawingEdits,
} from "@brotasites/schema/v1.3";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LearningRows } from "./catalog-learning.js";
import { supabasePieceBank } from "./piece-bank.js";
import type {
  AssetRecord,
  DirectionRecord,
  Job,
  JobKind,
  PipelineStore,
  SitePatch,
  SiteRecord,
} from "./store.js";
import { buildEnds } from "./store.js";

// The store on Supabase, with the secret key (server only; RLS does not apply to it). Tables and
// functions: supabase/migrations/20261028000000_platform_v12.sql.

const LEARNING_PAGE = 1000;

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

const toJob = (row: Record<string, unknown>): Job => ({
  id: row.id as string,
  siteId: row.site_id as string,
  kind: row.kind as JobKind,
  attempts: row.attempts as number,
  payload: (row.payload as Record<string, unknown>) ?? {},
});

const toDirection = (row: Record<string, unknown>): DirectionRecord => {
  const { drawing, ...features } = row.features as Record<string, unknown>;
  const drawn = drawing ? drawingSchema.safeParse(drawing) : undefined;
  return {
    id: row.id as string,
    siteId: row.site_id as string,
    round: row.round as number,
    direction: row.direction as DirectionRecord["direction"],
    identity: row.identity as DirectionRecord["identity"],
    features: features as unknown as DirectionRecord["features"],
    ...(drawn?.success ? { drawing: drawn.data } : {}),
    source: row.source as DirectionRecord["source"],
    screenshots: (row.screenshots as string[]) ?? [],
  };
};

export function supabaseStore(db: SupabaseClient): PipelineStore {
  const registry = {
    async near(family: Family, city: string, exceptSiteId?: string): Promise<DesignSignature[]> {
      let query = db
        .from("design_registry")
        .select("*")
        .eq("family", family)
        .eq("city_key", normalizeText(city));
      if (exceptSiteId) query = query.neq("site_id", exceptSiteId);
      const rows = check(await query, "registry") as Record<string, unknown>[];
      return rows.map((row) => ({
        siteId: row.site_id as string,
        family: row.family as Family,
        city: row.city_key as string,
        fingerprint: row.fingerprint as string,
        features: row.features as DesignSignature["features"],
      }));
    },
    async record(signature: DesignSignature) {
      check(
        await db.from("design_registry").upsert({
          site_id: signature.siteId,
          family: signature.family,
          city_key: normalizeText(signature.city),
          fingerprint: signature.fingerprint,
          features: signature.features,
          updated_at: new Date().toISOString(),
        }),
        "registry record",
      );
    },
    async remove(siteId: string) {
      check(await db.from("design_registry").delete().eq("site_id", siteId), "registry remove");
    },
    async markApproved(siteId: string) {
      check(
        await db.from("design_registry").update({ approved: true }).eq("site_id", siteId),
        "registry approve",
      );
    },
  };

  const usage: UsageStore = {
    async countRound(key) {
      return check(await db.rpc("ai_count_round", { p_key: key }), "AI rounds") as number;
    },
    async rounds(key) {
      const rows = check(await db.from("ai_usage").select("count").eq("key", key), "AI rounds") as {
        count: number;
      }[];
      return rows[0]?.count ?? 0;
    },
    async addSpend(day, usd) {
      return Number(check(await db.rpc("ai_add_spend", { p_day: day, p_usd: usd }), "AI spend"));
    },
    async accountBalance({ accountId, siteId }, limitUsd) {
      const balance = check(
        await db.rpc("ai_account_balance", {
          p_account: accountId,
          p_site: siteId,
          p_limit: limitUsd,
        }),
        "AI balance",
      ) as { open: boolean; opensAt: string | null; unlimited?: boolean };
      return {
        open: balance.open,
        opensAt: balance.opensAt ? new Date(balance.opensAt) : null,
        unlimited: balance.unlimited === true,
      };
    },
    // The cost log (E24): tokens and cost, never the prompt or the answer.
    async logCall(call) {
      check(
        await db.from("ai_calls").insert({
          site_id: call.siteId ?? null,
          account_id: call.accountId ?? null,
          task: call.task,
          model: call.model.slice(0, 80),
          input_tokens: call.usage.inputTokens,
          output_tokens: call.usage.outputTokens,
          cache_write_tokens: call.usage.cacheWriteTokens,
          cache_read_tokens: call.usage.cacheReadTokens,
          cost_usd: call.costUsd,
        }),
        "AI cost log",
      );
    },
  };

  const cache: AiCache = {
    async get(key) {
      const rows = check(await db.from("ai_cache").select("value").eq("key", key), "AI cache") as {
        value: unknown;
      }[];
      return rows[0]?.value;
    },
    async set(key, value) {
      check(await db.from("ai_cache").upsert({ key, value }), "AI cache");
    },
  };

  return {
    registry,
    usage,
    cache,
    pieceBank: supabasePieceBank(db),

    async claimPurge() {
      const rows = check(await db.rpc("claim_site_purge"), "claim purge") as Record<
        string,
        unknown
      >[];
      const row = rows[0];
      return row
        ? {
            id: Number(row.id),
            siteId: String(row.site_id),
            subdomain: (row.subdomain as string | null) ?? null,
            attempts: Number(row.attempts),
          }
        : null;
    },
    async finishPurge(id, error) {
      check(
        await db
          .from("site_purges")
          .update(
            error
              ? { last_error: error.slice(0, 2000) }
              : { done_at: new Date().toISOString(), last_error: null },
          )
          .eq("id", id),
        "finish purge",
      );
    },
    async claimJob(kinds, jobId) {
      const rows = check(
        await db.rpc("claim_job", { p_kinds: kinds, p_job_id: jobId ?? null }),
        "claim job",
      ) as Record<string, unknown>[];
      return rows[0] ? toJob(rows[0]) : null;
    },
    async finishJob(jobId, status, error) {
      check(
        await db
          .from("jobs")
          .update({
            status,
            error: error === undefined ? null : maskJobError(error),
            finished_at: new Date().toISOString(),
          })
          .eq("id", jobId),
        "finish job",
      );
    },
    async requeueJob(jobId, error) {
      check(
        await db
          .from("jobs")
          .update({ status: "queued", error: maskJobError(error) })
          .eq("id", jobId),
        "requeue job",
      );
    },
    async recordRun(jobId, runId) {
      const { data } = await db.from("jobs").select("payload").eq("id", jobId).maybeSingle();
      if (!data) return;
      const payload = (data.payload as Record<string, unknown> | null) ?? {};
      if (payload.triggerRunId === runId) return;
      await db
        .from("jobs")
        .update({ payload: { ...payload, triggerRunId: runId } })
        .eq("id", jobId);
    },
    async requeueIfRunning(jobId, error) {
      check(
        await db
          .from("jobs")
          .update({ status: "queued", error: maskJobError(error) })
          .eq("id", jobId)
          .eq("status", "running"),
        "requeue running job",
      );
    },

    async loadSite(siteId) {
      const site = check(
        await db.from("sites").select("*").eq("id", siteId).single(),
        "site",
      ) as Record<string, unknown>;
      const config = check(
        await db.from("site_configs").select("draft, config").eq("site_id", siteId).maybeSingle(),
        "site config",
      ) as { draft: FormDraft; config: AnySiteConfig | null } | null;
      return {
        id: site.id as string,
        ownerId: site.owner_id as string,
        status: site.status as SiteRecord["status"],
        round: site.round as number,
        subdomain: (site.subdomain as string | null) ?? null,
        approvedDirection: (site.approved_direction as string | null) ?? null,
        previewToken: (site.preview_token as string | null) ?? null,
        // E56: a draft from an older version is brought up to date on read.
        draft: readDraft(config?.draft ?? {}),
        config: config?.config ?? null,
      };
    },
    async updateSite(siteId, patch: SitePatch) {
      const row: Record<string, unknown> = {};
      if (patch.status) row.status = patch.status;
      if (patch.statusMessage !== undefined) row.status_message = patch.statusMessage;
      if (patch.previewToken) row.preview_token = patch.previewToken;
      if (patch.publishedAt) row.published_at = patch.publishedAt.toISOString();
      if (Object.keys(row).length > 0)
        check(await db.from("sites").update(row).eq("id", siteId), "update site");
      if (patch.config) {
        check(
          await db.from("site_configs").update({ config: patch.config }).eq("site_id", siteId),
          "update config",
        );
      }
      if (patch.editsBuilt || patch.freshDrawing) {
        // Read again: the job took minutes, and the answers may have moved since it started.
        const row = check(
          await db
            .from("site_configs")
            .select("draft, updated_at")
            .eq("site_id", siteId)
            .maybeSingle(),
          "draft",
        ) as { draft: FormDraft; updated_at: string } | null;
        const now = row && readDraft(row.draft);
        const built = now && patch.editsBuilt ? clearBuiltEdits(now, patch.editsBuilt) : now;
        const cleared = built && patch.freshDrawing ? withoutDrawingEdits(built) : built;
        if (row && cleared !== now) {
          check(
            await db
              .from("site_configs")
              .update({ draft: cleared })
              .eq("site_id", siteId)
              // A save between the read and this write wins: its changes stay pending.
              .eq("updated_at", row.updated_at),
            "clear edits",
          );
        }
      }
    },
    async addEvent(siteId, kind, message) {
      check(
        await db
          .from("site_events")
          .insert({ site_id: siteId, kind, message: message.slice(0, 300) }),
        "event",
      );
    },

    async saveDirections(siteId, round, directions) {
      const rows = check(
        await db
          .from("site_directions")
          .upsert(
            directions.map((item) => ({
              site_id: siteId,
              round,
              direction: item.direction,
              identity: item.identity,
              features: item.drawing ? { ...item.features, drawing: item.drawing } : item.features,
              source: item.source,
              screenshots: item.screenshots,
              composition_key: item.compositionKey ?? null,
            })),
            { onConflict: "site_id,round,direction" },
          )
          .select("*"),
        "save directions",
      ) as Record<string, unknown>[];
      return rows.map(toDirection);
    },
    async catalogWeights() {
      const rows = check(
        await db.from("catalog_weights").select("kind, ref, state, choices"),
        "catalog weights",
      ) as { kind: string; ref: string; state: CatalogState; choices: unknown }[];
      const weights: CatalogWeights = { variants: {}, compositions: {}, recommended: [] };
      // E56 PR 7: what the clients taught, per variant (the admin's states above still win).
      const learned = check(
        await db.from("catalog_learned_weights").select("ref, weight").eq("kind", "variant"),
        "learned weights",
      ) as { ref: string; weight: number | string }[];
      if (learned.length > 0) {
        weights.learned = Object.fromEntries(learned.map((row) => [row.ref, Number(row.weight)]));
      }
      for (const row of rows) {
        if (row.kind === "variant") weights.variants[row.ref] = row.state;
        else weights.compositions[row.ref] = row.state;
        if (row.kind === "composition" && row.state === "recommended" && row.choices) {
          weights.recommended.push(row.choices as CompositionChoices);
        }
      }
      return weights;
    },
    async learningRows() {
      // Paged: the API returns at most 1000 rows a request.
      const all = async (table: string, columns: string) => {
        const out: Record<string, unknown>[] = [];
        for (let from = 0; ; from += LEARNING_PAGE) {
          const page = check(
            await db
              .from(table)
              .select(columns)
              .order("id")
              .range(from, from + LEARNING_PAGE - 1),
            table,
          ) as unknown as Record<string, unknown>[];
          out.push(...page);
          if (page.length < LEARNING_PAGE) return out;
        }
      };
      const directions = await all(
        "site_directions",
        "id, site_id, round, identity, composition_key",
      );
      const sites = await all("sites", "id, round, approved_direction, approved_at");
      return {
        directions: directions.map((row) => ({
          id: row.id as string,
          siteId: row.site_id as string,
          round: row.round as number,
          identity: (row.identity as LearningRows["directions"][number]["identity"]) ?? {},
          compositionKey: (row.composition_key as string | null) ?? null,
        })),
        sites: sites.map((row) => ({
          id: row.id as string,
          round: (row.round as number) ?? 0,
          approvedDirection: (row.approved_direction as string | null) ?? null,
          approvedAt: (row.approved_at as string | null) ?? null,
        })),
      };
    },
    async saveLearnedWeights(rows) {
      const now = new Date().toISOString();
      for (let i = 0; i < rows.length; i += LEARNING_PAGE) {
        check(
          await db.from("catalog_learned_weights").upsert(
            rows.slice(i, i + LEARNING_PAGE).map((row) => ({
              kind: row.kind,
              ref: row.ref,
              weight: row.weight,
              suggested: row.suggested,
              chosen: row.chosen,
              redone: row.redone,
              approved: row.approved,
              updated_at: now,
            })),
            { onConflict: "kind,ref" },
          ),
          "save learned weights",
        );
      }
      // A replacement, as the interface says: refs no longer seen (their sites deleted, a
      // variant renamed) leave the table instead of steering the draw with an old weight.
      check(
        await db.from("catalog_learned_weights").delete().lt("updated_at", now),
        "drop stale learned weights",
      );
    },
    async listDirections(siteId) {
      const rows = check(
        await db.from("site_directions").select("*").eq("site_id", siteId).order("round"),
        "directions",
      ) as Record<string, unknown>[];
      return rows.map(toDirection);
    },
    async getDirection(directionId) {
      const rows = check(
        await db.from("site_directions").select("*").eq("id", directionId),
        "direction",
      ) as Record<string, unknown>[];
      return rows[0] ? toDirection(rows[0]) : null;
    },

    async listAssets(siteId) {
      const rows = check(
        await db.from("assets").select("id, bucket, storage_path, kind").eq("site_id", siteId),
        "assets",
      ) as Record<string, unknown>[];
      return rows.map(
        (row): AssetRecord => ({
          id: row.id as string,
          bucket: row.bucket as string,
          storagePath: row.storage_path as string,
          kind: row.kind as AssetRecord["kind"],
        }),
      );
    },
    async downloadAsset(asset) {
      const { data, error } = await db.storage.from(asset.bucket).download(asset.storagePath);
      if (error || !data)
        throw new Error(`download ${asset.storagePath}: ${error?.message ?? "empty"}`);
      return new Uint8Array(await data.arrayBuffer());
    },
    async uploadRender(path, data, contentType) {
      const { error } = await db.storage
        .from("site-renders")
        .upload(path, data, { contentType, upsert: true });
      if (error) throw new Error(`upload render ${path}: ${error.message}`);
    },

    async lastBuildHeld(siteId) {
      const last = check(
        await db
          .from("site_events")
          .select("kind")
          .eq("site_id", siteId)
          .in("kind", buildEnds)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        "last build",
      ) as { kind: string } | null;
      return last?.kind === "review_needs_attention";
    },
    async saveReport(siteId, status, report) {
      check(
        await db.from("review_reports").insert({ site_id: siteId, status, report }),
        "review report",
      );
    },
    async primaryDomain(siteId) {
      // Without the site_domains table (migration not applied yet), no own domain: the site keeps
      // its BrotaSites address.
      const { data, error } = await db
        .from("site_domains")
        .select("host")
        .eq("site_id", siteId)
        .eq("status", "active")
        .eq("is_primary", true)
        .maybeSingle();
      if (!error && data?.host) return data.host as string;
      // E51: a managed domain on the air (the bare domain is the main address, the platform's
      // domainsConfig.primary default). Without the domain_orders table yet: none.
      const managed = await db
        .from("domain_orders")
        .select("domain")
        .eq("site_id", siteId)
        .eq("state", "active")
        .maybeSingle();
      if (managed.error) return null;
      return (managed.data?.domain as string | undefined) ?? null;
    },
    async hasPaidPublish(siteId) {
      const rows = check(
        await db
          .from("payments")
          .select("id")
          .eq("site_id", siteId)
          .eq("purpose", "publish")
          .eq("status", "paid"),
        "payments",
      ) as unknown[];
      if (rows.length > 0) return true;
      // E67: the team's courtesy releases the site as a payment does. Without the table yet: none.
      const courtesy = await db.from("site_courtesies").select("site_id").eq("site_id", siteId);
      if (courtesy.error && ["42P01", "PGRST205"].includes(courtesy.error.code)) return false;
      return (check(courtesy, "courtesies") as unknown[]).length > 0;
    },
  };
}
