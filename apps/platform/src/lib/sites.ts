import { type FormDraft, type RedoFeedback, readDraft } from "@brotasites/schema/v1.2";
import type { AnySiteConfig } from "@brotasites/schema/v1.3";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isPlanId, type PlanId, pricing } from "@/config/pricing";
import type { JobState } from "@/lib/stuck-job";
import { hosts } from "./domains/hosts";

// The client's sites, read through Supabase with the person's session (RLS: only their own).
// State changes go through the database functions (request_directions, choose_direction,
// request_rebuild) or the platform's route handlers, never by writing status directly.

export interface SiteRow {
  id: string;
  subdomain: string | null;
  status: string;
  round: number;
  schema_version: string;
  status_message: string | null;
  preview_token: string | null;
  approved_direction: string | null;
  /** E42: who took the site offline (owner, admin, system), while it is offline. */
  offline_by?: "owner" | "admin" | "system" | null;
  /** E42: the reason the team chose to show the client, if any. */
  offline_public_reason?: string | null;
  /** E42: when a scheduled deletion happens, and who scheduled it. */
  delete_after?: string | null;
  deletion_by?: "owner" | "admin" | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteWithDraft extends SiteRow {
  draft: FormDraft;
  completed: string[];
}

export interface DirectionRow {
  id: string;
  round: number;
  direction: "fiel-a-marca" | "evolucao" | "contraste";
  identity: {
    personality: string;
    palette: Record<string, string>;
    fontPair: string;
    heroVariant: string;
  };
  source: "ai" | "engine";
  screenshots: string[];
  /** E59 PR 2: what the direction did with the chosen colors; absent before it. */
  brandRule?: "evolved" | "contrast" | null;
  /** E64: the sentence that says what the AI drew; absent in the catalog's directions. */
  sentence?: string | null;
}

export interface EventRow {
  id: number;
  kind: string;
  message: string;
  created_at: string;
}

const SITE_COLUMNS =
  "id, subdomain, status, round, schema_version, status_message, preview_token, approved_direction, offline_by, offline_public_reason, delete_after, deletion_by, published_at, created_at, updated_at";

export const directionLabels: Record<DirectionRow["direction"], string> = {
  "fiel-a-marca": "Do seu jeito",
  evolucao: "Um passo além",
  contraste: "Outro caminho",
};

export async function listSites(
  supabase: SupabaseClient,
): Promise<(SiteRow & { name?: string })[]> {
  const { data, error } = await supabase
    .from("sites")
    .select(`${SITE_COLUMNS}, site_configs(draft)`)
    .eq("schema_version", "1.2")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => {
    const { site_configs, ...site } = row as SiteRow & {
      site_configs: { draft: FormDraft } | { draft: FormDraft }[] | null;
    };
    const config = Array.isArray(site_configs) ? site_configs[0] : site_configs;
    return { ...site, name: config?.draft?.business?.name };
  });
}

export async function loadSite(
  supabase: SupabaseClient,
  siteId: string,
): Promise<SiteWithDraft | null> {
  const { data, error } = await supabase
    .from("sites")
    .select(`${SITE_COLUMNS}, site_configs(draft, completed)`)
    .eq("id", siteId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { site_configs, ...site } = data as SiteRow & {
    site_configs:
      | { draft: FormDraft; completed: string[] }
      | { draft: FormDraft; completed: string[] }[]
      | null;
  };
  const config = Array.isArray(site_configs) ? site_configs[0] : site_configs;
  // E56: a draft from an older version is brought up to date on read.
  return {
    ...site,
    draft: readDraft(config?.draft ?? {}),
    completed: config?.completed ?? [],
  };
}

/** The config of the last build: the words the site shows now (RLS: the owner's own). */
export async function loadBuiltConfig(
  supabase: SupabaseClient,
  siteId: string,
): Promise<AnySiteConfig | null> {
  const { data, error } = await supabase
    .from("site_configs")
    .select("config")
    .eq("site_id", siteId)
    .maybeSingle();
  if (error) throw error;
  const config = (data as { config: AnySiteConfig | null } | null)?.config;
  return config && Array.isArray(config.sections) ? config : null;
}

/** Why a new site could not start: the account already has one in progress (E24). */
export class SiteInProgressError extends Error {
  constructor(
    message: string,
    readonly siteId: string | null,
  ) {
    super(message);
  }
}

/** A new 1.2 site with an empty draft, through the server (one unpaid site in progress). */
export async function createSite(): Promise<string> {
  const response = await fetch("/api/sites", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const body = (await response.json().catch(() => ({}))) as {
    id?: string;
    error?: string;
    siteId?: string | null;
  };
  if (response.status === 409) {
    throw new SiteInProgressError(body.error ?? "", body.siteId ?? null);
  }
  if (!response.ok || !body.id) throw new Error("site not created");
  return body.id;
}

export async function saveDraft(
  supabase: SupabaseClient,
  siteId: string,
  draft: FormDraft,
  completed: string[],
): Promise<void> {
  const { error } = await supabase
    .from("site_configs")
    .update({ draft, completed })
    .eq("site_id", siteId);
  if (error) throw error;
}

export async function loadDirections(
  supabase: SupabaseClient,
  siteId: string,
  round: number,
): Promise<DirectionRow[]> {
  const { data, error } = await supabase
    .from("site_directions")
    .select(
      "id, round, direction, identity, source, screenshots, brandRule:features->>brandRule, sentence:features->drawing->>sentence",
    )
    .eq("site_id", siteId)
    .eq("round", round);
  if (error) throw error;
  const order = ["fiel-a-marca", "evolucao", "contraste"];
  return ((data ?? []) as DirectionRow[]).sort(
    (a, b) => order.indexOf(a.direction) - order.indexOf(b.direction),
  );
}

/** The site's latest job (RLS: the owner's own), to tell a stuck one (E34, lib/stuck-job.ts). */
export async function loadLatestJob(
  supabase: SupabaseClient,
  siteId: string,
): Promise<JobState | null> {
  const { data, error } = await supabase
    .from("jobs")
    .select("id, status, created_at, started_at")
    .eq("site_id", siteId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as JobState | null) ?? null;
}

/** Asks for a queued job to start again (E34); false when it still cannot start. */
export async function retryJob(jobId: string): Promise<boolean> {
  const response = await fetch("/api/jobs/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId }),
  });
  if (!response.ok) return false;
  const body = (await response.json().catch(() => ({}))) as { started?: boolean };
  return body.started === true;
}

export async function loadEvents(supabase: SupabaseClient, siteId: string): Promise<EventRow[]> {
  const { data, error } = await supabase
    .from("site_events")
    .select("id, kind, message, created_at")
    .eq("site_id", siteId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as EventRow[];
}

const rpcErrors: Record<string, string> = {
  site_not_found: "Não encontramos este site na sua conta. Entre de novo e tente outra vez.",
  wrong_status: "Este passo não está disponível agora. Atualize a página.",
  rate_limited: "Você chegou ao limite de pedidos de hoje. Tente de novo amanhã.",
  direction_not_found: "Essa direção não está mais disponível. Atualize a página.",
  needs_v12: "Este site foi criado na versão antiga. Crie um novo site.",
  directions_wait: "Você já usou os refazeres grátis. Tente de novo mais tarde.",
  email_not_confirmed:
    "Confirme o seu e-mail para ver as 3 direções. Toque no link que enviamos quando você criou a conta.",
};

export class SiteActionError extends Error {}

async function rpc(
  supabase: SupabaseClient,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const code = Object.keys(rpcErrors).find((key) => error.message?.includes(key));
    throw new SiteActionError(
      code
        ? (rpcErrors[code] as string)
        : "Não foi possível fazer isso agora. Tente de novo em instantes.",
    );
  }
  return data as string;
}

/** Starts the job right away (Trigger.dev); without it, the local runner takes it from the queue. */
async function startJob(jobId: string): Promise<void> {
  await fetch("/api/jobs/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId }),
  }).catch(() => {});
}

/** Rounds of directions used and free, and when the next one opens (E24). */
export interface DirectionsQuota {
  used: number;
  free: number;
  availableAt: string | null;
  /** E67: the team's own site, with no limit of rounds. */
  unlimited?: boolean;
}

export async function loadDirectionsQuota(
  supabase: SupabaseClient,
  siteId: string,
): Promise<DirectionsQuota | null> {
  const { data, error } = await supabase.rpc("directions_quota", { p_site_id: siteId });
  if (error || !data) return null;
  return data as DirectionsQuota;
}

/** Asks for a round of directions; the server decides with the limits (and starts the job). */
export async function requestDirections(siteId: string, feedback?: RedoFeedback): Promise<void> {
  const response = await fetch(`/api/sites/${siteId}/directions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // E41: what the client did not like about the last round, when they said.
    body: JSON.stringify(feedback ? { feedback } : {}),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new SiteActionError(
      body.error ?? "Não foi possível fazer isso agora. Tente de novo em instantes.",
    );
  }
}

/** Discards an unpaid site and everything in it (after the person confirmed). */
export async function discardSite(siteId: string): Promise<void> {
  const response = await fetch(`/api/sites/${siteId}/discard`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new SiteActionError(
      body.error ?? "Não foi possível descartar agora. Tente de novo em instantes.",
    );
  }
}

/** E42: what the client may do to their own published site ("Gerenciar o site"). */
export type TakedownAction = "offline" | "online" | "schedule" | "cancel" | "withdraw";

const takedownPaths: Record<TakedownAction, string> = {
  offline: "offline",
  online: "online",
  schedule: "deletion",
  cancel: "deletion/cancel",
  withdraw: "withdraw",
};

export async function manageSite(
  siteId: string,
  action: TakedownAction,
  address?: string,
): Promise<{ status: string; deleteAfter: string | null }> {
  const response = await fetch(`/api/sites/${siteId}/${takedownPaths[action]}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(address === undefined ? { confirm: true } : { confirm: true, address }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    status?: string;
    deleteAfter?: string | null;
    error?: string;
  };
  if (!response.ok) {
    throw new SiteActionError(body.error ?? "Não foi possível fazer isso agora. Tente de novo.");
  }
  return { status: body.status ?? "", deleteAfter: body.deleteAfter ?? null };
}

/**
 * E67: whether the signed-in person is on the team, so the pages show no payment and no limit on
 * their own sites. Only for the words: the server and the database decide on their own.
 */
export async function loadTeam(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin_member");
  return !error && data === true;
}

/** E67: whether the site was published by the team's courtesy (RLS: the owner's own). */
export async function loadCourtesy(supabase: SupabaseClient, siteId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("site_courtesies")
    .select("site_id")
    .eq("site_id", siteId);
  return !error && (data ?? []).length > 0;
}

/**
 * E43: the publication payment and the withdrawal (direito de arrependimento) of a site, read
 * with the owner's session (RLS). The database decides; this only says what to show.
 */
export interface WithdrawalInfo {
  /** When the publication was paid, and how much, if it was. */
  paidAt: string | null;
  amountCents: number | null;
  /** E50: the plan paid for (Completo for payments from before the plans). */
  plan: PlanId | null;
  /** The last moment to withdraw with a full refund (paidAt + the window), if paid. */
  deadline: string | null;
  /** The withdrawal already made, if any. */
  request: {
    requestedAt: string;
    amountCents: number;
    status: "requested" | "refunded";
    resolvedAt: string | null;
  } | null;
}

export async function loadWithdrawal(
  supabase: SupabaseClient,
  siteId: string,
  windowDays: number,
): Promise<WithdrawalInfo> {
  const [{ data: payments }, { data: requests }] = await Promise.all([
    supabase
      .from("payments")
      .select("amount_cents, paid_at, status, plan")
      .eq("site_id", siteId)
      .eq("purpose", "publish")
      .in("status", ["paid", "refunded"])
      .order("paid_at", { ascending: false })
      .limit(1),
    supabase
      .from("refund_requests")
      .select("amount_cents, status, requested_at, resolved_at, payments!inner(purpose)")
      .eq("site_id", siteId)
      // The publishing's withdrawal; a refunded renewal is not one (E54).
      .eq("payments.purpose", "publish")
      .order("requested_at", { ascending: false })
      .limit(1),
  ]);
  const payment = (payments?.[0] ?? null) as {
    amount_cents: number;
    paid_at: string | null;
    plan: string | null;
  } | null;
  const request = (requests?.[0] ?? null) as {
    amount_cents: number;
    status: "requested" | "refunded";
    requested_at: string;
    resolved_at: string | null;
  } | null;
  const paidAt = payment?.paid_at ?? null;
  return {
    paidAt,
    amountCents: payment?.amount_cents ?? null,
    plan: isPlanId(payment?.plan) ? payment.plan : null,
    deadline: paidAt
      ? new Date(new Date(paidAt).getTime() + windowDays * 86_400_000).toISOString()
      : null,
    request: request
      ? {
          requestedAt: request.requested_at,
          amountCents: request.amount_cents,
          status: request.status,
          resolvedAt: request.resolved_at,
        }
      : null,
  };
}

export async function chooseDirection(
  supabase: SupabaseClient,
  siteId: string,
  directionId: string,
) {
  await startJob(
    await rpc(supabase, "choose_direction", { p_site_id: siteId, p_direction_id: directionId }),
  );
}

export async function requestRebuild(supabase: SupabaseClient, siteId: string) {
  await startJob(await rpc(supabase, "request_rebuild", { p_site_id: siteId }));
}

/** Signed addresses of the direction screenshots (private bucket), from the platform. */
export async function renderUrls(siteId: string): Promise<Record<string, string>> {
  const response = await fetch(`/api/sites/${siteId}/renders`);
  if (!response.ok) return {};
  return (await response.json()) as Record<string, string>;
}

/** The private address of the finished site (previa.<domain>/<site>/<token>/). */
export function previewUrl(site: Pick<SiteRow, "id" | "preview_token">): string | null {
  if (!site.preview_token) return null;
  return `${hosts.previewOrigin}/${site.id}/${site.preview_token}/`;
}

/**
 * Approves the finished site with a plan (E50). Publishing needs the one-time payment
 * (docs/product.md): the answer is the payment to complete, or `published` when it was already
 * paid. The server computes the amount from the plan.
 */
export async function approveSite(
  siteId: string,
  plan: PlanId = pricing.defaultPlan,
  /** E64: the person accepted a look that is not the one they chose. */
  newLook = false,
): Promise<{ paymentId?: string; published?: boolean }> {
  const response = await fetch(`/api/sites/${siteId}/approve`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(newLook ? { plan, newLook } : { plan }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    paymentId?: string;
    published?: boolean;
    error?: string;
  };
  if (!response.ok) {
    throw new SiteActionError(
      body.error ?? "Não foi possível aprovar agora. Tente de novo em instantes.",
    );
  }
  return body;
}

/** One direction of the site (the approved one, for its palette). */
export async function loadDirection(
  supabase: SupabaseClient,
  directionId: string,
): Promise<DirectionRow | null> {
  const { data, error } = await supabase
    .from("site_directions")
    .select(
      "id, round, direction, identity, source, screenshots, brandRule:features->>brandRule, sentence:features->drawing->>sentence",
    )
    .eq("id", directionId)
    .maybeSingle();
  if (error) throw error;
  return (data as DirectionRow | null) ?? null;
}
