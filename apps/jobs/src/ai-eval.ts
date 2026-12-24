import { type Env, liveClient, type ModelClient } from "@brotasites/ai";
import { evalBusinesses } from "@brotasites/ai/evals";
import {
  DEFAULT_EVAL_CAP_USD,
  evaluateModels,
  type ModelEvalReport,
  reportMarkdown,
} from "@brotasites/ai/evals/models";
import { createClient } from "@supabase/supabase-js";

// E56: the real-model evaluator, run by hand as the Trigger.dev task "ai-eval" (where the
// Anthropic key already lives). The one place tests aside that measures real models, always
// under the US$ 15 cap. The report goes to ai_eval_runs; the team copies it to docs/ai-evals/.

export interface AiEvalPayload {
  models?: string[];
  businesses?: number;
  capUsd?: number;
}

export interface AiEvalRun {
  report: ModelEvalReport;
  markdown: string;
  spentUsd: number;
  stopped: boolean;
}

export interface AiEvalDeps {
  client(modelId: string): ModelClient;
  save(run: AiEvalRun): Promise<void>;
  now?: () => Date;
}

export const EVAL_DEFAULT_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
const MODEL_ID = /^[a-z0-9][a-z0-9.-]{2,63}$/;

/** The payload with its defaults; the cap can only go down from US$ 15. */
export function evalPayload(payload: AiEvalPayload): Required<AiEvalPayload> {
  const models = payload.models ?? EVAL_DEFAULT_MODELS;
  if (models.length === 0 || models.length > 4 || !models.every((id) => MODEL_ID.test(id))) {
    throw new Error("models must list 1 to 4 model ids");
  }
  const businesses = payload.businesses ?? evalBusinesses.length;
  if (!Number.isInteger(businesses) || businesses < 1 || businesses > evalBusinesses.length) {
    throw new Error(`businesses must be between 1 and ${evalBusinesses.length}`);
  }
  const capUsd = payload.capUsd ?? DEFAULT_EVAL_CAP_USD;
  if (!(capUsd > 0)) throw new Error("capUsd must be positive");
  if (capUsd > DEFAULT_EVAL_CAP_USD) {
    throw new Error(`capUsd cannot pass US$ ${DEFAULT_EVAL_CAP_USD}`);
  }
  return { models: [...new Set(models)], businesses, capUsd };
}

export async function runAiEval(payload: AiEvalPayload, deps: AiEvalDeps): Promise<AiEvalRun> {
  const { models, businesses, capUsd } = evalPayload(payload);
  const report = await evaluateModels({
    models: models.map((id) => deps.client(id)),
    businesses,
    capUsd,
  });
  const run: AiEvalRun = {
    report,
    markdown: reportMarkdown(report, deps.now?.() ?? new Date()),
    spentUsd: report.spentUsd,
    stopped: report.stopped,
  };
  await deps.save(run);
  return run;
}

/** Live clients and the Supabase table, from the task's environment. */
export function evalDepsFromEnv(env: Env): AiEvalDeps {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  return {
    client: (modelId) => liveClient(env, modelId),
    save: async (run) => {
      const { error } = await supabase.from("ai_eval_runs").insert({
        report: run.report,
        markdown: run.markdown,
        spent_usd: run.spentUsd,
        stopped: run.stopped,
      });
      if (error) throw new Error(`Saving the evaluation failed: ${error.message}`);
    },
  };
}
