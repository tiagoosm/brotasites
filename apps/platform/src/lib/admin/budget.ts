import { limits } from "@/config/limits";

// The AI's limits, as the jobs read them (packages/ai/src/config.ts, limitsFromEnv): the same
// environment variables, with the same defaults (packages/ai/src/limits.ts, defaultLimits).
// The panel only shows it; changing it is the owner's, in the environment.

const DEFAULT_MAX_PER_ACCOUNT_USD = 10;

function number(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return value && Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function aiBudget(env: Record<string, string | undefined> = process.env) {
  return {
    maxPerAccountUsd: number(env.AI_MAX_COST_PER_ACCOUNT_USD, DEFAULT_MAX_PER_ACCOUNT_USD),
    roundsPerSitePerDay: number(env.AI_ROUNDS_PER_SITE_PER_DAY, 20),
    roundsPerAccountPerDay: number(env.AI_ROUNDS_PER_ACCOUNT_PER_DAY, 40),
    usdToBrl: limits.usdToBrl.rate,
  };
}

export type AiBudget = ReturnType<typeof aiBudget>;

/**
 * The day's usual spend when today's is out of the ordinary, else null. There is no daily limit:
 * this is what tells the team that something is spending (config/limits.ts, abnormalAiDay).
 */
export function abnormalSpend(todayUsd: number, previousUsd: readonly number[]) {
  const { minUsd, times } = limits.abnormalAiDay;
  const usualUsd = previousUsd.length
    ? previousUsd.reduce((sum, usd) => sum + usd, 0) / previousUsd.length
    : 0;
  return todayUsd >= minUsd && todayUsd >= usualUsd * times ? { usualUsd } : null;
}
