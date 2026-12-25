import { aiProviderFromEnv } from "@brotasites/ai";
import { type KvOptions, purgeSite, type R2Options } from "@brotasites/generator";
import { complianceFromEnv, parseReviewPolicy, reviewerAgentFromEnv } from "@brotasites/reviewer";
import { envSecrets } from "@brotasites/schema/job-error";
import { createClient } from "@supabase/supabase-js";
import type { PipelineDeps } from "./pipeline.js";
import { LocalPreviewHost, type PreviewHost, R2PreviewHost, R2Publisher } from "./previews.js";
import { playwrightScreenshotter } from "./screenshots.js";
import { supabaseStore } from "./supabase-store.js";

// Everything the pipeline needs, from the environment (.env.example). Secrets only on the
// server: SUPABASE_SECRET_KEY, ANTHROPIC_API_KEY, the R2 keys.

export type Env = Record<string, string | undefined>;

export function kvFromEnv(env: Env): KvOptions | undefined {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_KV_NAMESPACE_ID, CLOUDFLARE_KV_API_TOKEN } = env;
  if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_KV_NAMESPACE_ID || !CLOUDFLARE_KV_API_TOKEN) {
    return undefined;
  }
  return {
    accountId: CLOUDFLARE_ACCOUNT_ID,
    namespaceId: CLOUDFLARE_KV_NAMESPACE_ID,
    apiToken: CLOUDFLARE_KV_API_TOKEN,
  };
}

export function r2FromEnv(env: Env): R2Options | undefined {
  const { CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = env;
  if (!CLOUDFLARE_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return undefined;
  return {
    accountId: CLOUDFLARE_ACCOUNT_ID,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    bucket: env.R2_BUCKET || "brotasites-sites",
    // Pointers, states and preview tokens for the sites Worker (E12).
    kv: kvFromEnv(env),
  };
}

/**
 * E46: what the build step needs with the real AI. Without the R2 keys the preview cannot be
 * stored; without the three KV values it is stored but its token never reaches the Worker, so
 * the preview page does not open.
 */
export const BUILD_ENV = [
  "ANTHROPIC_API_KEY",
  "AI_MODEL_ID",
  "SUPABASE_SECRET_KEY",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_KV_NAMESPACE_ID",
  "CLOUDFLARE_KV_API_TOKEN",
] as const;

/** The names (never the values) the build step is missing; empty unless AI_MODE=live. */
export function missingBuildEnv(env: Env): string[] {
  if ((env.AI_MODE || "simulated") !== "live") return [];
  const missing: string[] = BUILD_ENV.filter((name) => !env[name]?.trim());
  if (!env.SUPABASE_URL?.trim() && !env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    missing.unshift("NEXT_PUBLIC_SUPABASE_URL");
  }
  return missing;
}

export function depsFromEnv(
  env: Env,
  options: { localPreviews?: string } = {},
): PipelineDeps & {
  close(): Promise<void>;
} {
  // E56 PR 3: an unknown policy stops the jobs here, before any site.
  const reviewPolicy = parseReviewPolicy(env.REVIEW_POLICY);
  if (env.REVIEW_SKIP_HUMAN !== undefined) {
    console.warn("REVIEW_SKIP_HUMAN is no longer read; REVIEW_POLICY decides (E56).");
  }
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  const store = supabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  const r2 = r2FromEnv(env);
  let previews: PreviewHost;
  if (r2) previews = new R2PreviewHost(r2);
  else if (options.localPreviews) previews = new LocalPreviewHost(options.localPreviews);
  else throw new Error("Set the R2 variables, or run the local runner for local previews.");
  const screenshot = playwrightScreenshotter();
  return {
    store,
    ai: aiProviderFromEnv(env, {
      registry: store.registry,
      usage: store.usage,
      cache: store.cache,
      assets: store.pieceBank,
      // An answerless AI (no credit, wrong key) leaves the engine alone: say why in the run's log.
      // Only our own words and the provider's error; the problems may quote the client.
      onEvent: (event) => {
        if (event.type !== "rejected") return;
        const failure = event.problems.find((problem) => problem.startsWith("Claude "));
        if (failure)
          console.error("ai: no answer", { task: event.task, siteId: event.siteId, failure });
      },
      onBudgetAlert: (alert) =>
        console.warn(
          `AI budget alert: US$ ${alert.spentUsd.toFixed(2)} of US$ ${alert.budgetUsd} on ${alert.day}`,
        ),
    }),
    agent: reviewerAgentFromEnv(env),
    compliance: complianceFromEnv(env),
    previews,
    publisher: r2 ? new R2Publisher(r2) : undefined,
    purger: r2 ? (site) => purgeSite(r2, site) : undefined,
    screenshot,
    reviewPolicy,
    missingEnv: missingBuildEnv(env),
    log: (message) => console.log(message),
    secrets: envSecrets(env),
    close: () => screenshot.close(),
  };
}
