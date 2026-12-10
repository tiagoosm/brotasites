import { randomUUID } from "node:crypto";
import {
  type AiDirector,
  aiProviderFromEnv,
  type Classification,
  resolveClassification,
} from "@brotasites/ai";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env } from "./env.js";
import { supabaseStore } from "./supabase-store.js";

// E56, "Não achei o meu": the Trigger.dev task "category-classify" answers one request the
// platform stored (category_requests). The classification itself lives in @brotasites/ai (rules
// around the "classify" model task); this file only reads the request and writes the answer
// once. The platform answers with the search when the task is late, and the first answer wins.

export interface CategoryRequest {
  id: string;
  text: string;
  siteId: string | null;
  accountId: string;
}

export interface CategoryRequests {
  /** A pending request, or null when it is gone or already answered. */
  pending(id: string): Promise<CategoryRequest | null>;
  /** Writes the answer unless one is there already. */
  finish(id: string, result: Classification): Promise<void>;
}

export async function runCategoryClassify(
  deps: { requests: CategoryRequests; ai: AiDirector },
  id: string,
): Promise<Classification | null> {
  const request = await deps.requests.pending(id);
  if (!request) return null;
  // The cost log needs a site: without one (deleted since), the search answers for free.
  const result = request.siteId
    ? await deps.ai.classifyCategory({
        text: request.text,
        siteId: request.siteId,
        accountId: request.accountId,
      })
    : resolveClassification(request.text, undefined);
  await deps.requests.finish(id, result);
  return result;
}

type Row = Omit<CategoryRequest, "id"> & { status: "pending" | "done"; result?: Classification };

/** For tests: the same rules as the table (one answer per request). */
export class MemoryCategoryRequests implements CategoryRequests {
  private readonly rows = new Map<string, Row>();

  add(request: Omit<CategoryRequest, "id">): string {
    const id = randomUUID();
    this.rows.set(id, { ...request, status: "pending" });
    return id;
  }

  get(id: string): Row | undefined {
    return this.rows.get(id);
  }

  async pending(id: string): Promise<CategoryRequest | null> {
    const row = this.rows.get(id);
    if (row?.status !== "pending") return null;
    return { id, text: row.text, siteId: row.siteId, accountId: row.accountId };
  }

  async finish(id: string, result: Classification): Promise<void> {
    const row = this.rows.get(id);
    if (row?.status === "pending") this.rows.set(id, { ...row, status: "done", result });
  }
}

export function supabaseCategoryRequests(db: SupabaseClient): CategoryRequests {
  return {
    async pending(id) {
      const { data, error } = await db
        .from("category_requests")
        .select("id, text, site_id, account_id")
        .eq("id", id)
        .eq("status", "pending")
        .maybeSingle();
      if (error) throw new Error(`category request: ${error.message}`);
      return data
        ? { id: data.id, text: data.text, siteId: data.site_id, accountId: data.account_id }
        : null;
    },
    async finish(id, result) {
      const { error } = await db.rpc("server_finish_category_request", {
        p_id: id,
        p_result: result,
      });
      if (error) throw new Error(`category request: ${error.message}`);
    },
  };
}

/** The task's dependencies: the database and the AI, nothing to build or publish. */
export function classifyDepsFromEnv(env: Env) {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  const db = createClient(url, key, { auth: { persistSession: false } });
  const store = supabaseStore(db);
  return {
    requests: supabaseCategoryRequests(db),
    ai: aiProviderFromEnv(env, {
      registry: store.registry,
      usage: store.usage,
      cache: store.cache,
    }),
  };
}
