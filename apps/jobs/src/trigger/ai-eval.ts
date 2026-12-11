import { task } from "@trigger.dev/sdk";
import { type AiEvalPayload, evalDepsFromEnv, runAiEval } from "../ai-eval.js";

// E56: the real-model evaluator. No schedule: the team triggers it by hand from the Trigger.dev
// dashboard (docs/owner-steps.md). One run at a time and no retry, so the cap is never doubled.
export const aiEval = task({
  id: "ai-eval",
  maxDuration: 3600,
  queue: { concurrencyLimit: 1 },
  retry: { maxAttempts: 1 },
  run: async (payload: AiEvalPayload) => {
    const run = await runAiEval(payload ?? {}, evalDepsFromEnv(process.env));
    return { spentUsd: run.spentUsd, stopped: run.stopped, businesses: run.report.businesses };
  },
});
