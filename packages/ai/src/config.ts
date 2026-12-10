import type { UniquenessRegistry } from "@brotasites/engine";
import { AnthropicModelClient, type Effort } from "./anthropic.js";
import type { AssetBank } from "./assets.js";
import type { AiCache } from "./cache.js";
import { AiDirector, type AiEvent } from "./director.js";
import {
  type BudgetAlert,
  defaultLimits,
  type LimitsConfig,
  SpendingGuard,
  type UsageStore,
} from "./limits.js";
import { MODEL_TASKS, type ModelClient, type ModelTask } from "./model.js";
import { SimulatedModelClient } from "./simulated.js";

// The AI provider from the environment (.env.example). AI_MODE=simulated (the default) never
// calls an API; AI_MODE=live needs ANTHROPIC_API_KEY and AI_MODEL_ID. The model id always comes
// from the environment, never from the code.

export type Env = Record<string, string | undefined>;

const efforts: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

function number(env: Env, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new Error(`${name} must be a positive number`);
  return value;
}

/** 0 would turn the AI off for every site without saying so. */
function positive(value: number, name: string): number {
  if (value <= 0) throw new Error(`${name} must be greater than 0`);
  return value;
}

export function limitsFromEnv(env: Env): LimitsConfig {
  return {
    roundsPerSitePerDay: number(
      env,
      "AI_ROUNDS_PER_SITE_PER_DAY",
      defaultLimits.roundsPerSitePerDay,
    ),
    roundsPerAccountPerDay: number(
      env,
      "AI_ROUNDS_PER_ACCOUNT_PER_DAY",
      defaultLimits.roundsPerAccountPerDay,
    ),
    dailyBudgetUsd: number(env, "AI_DAILY_BUDGET_USD", defaultLimits.dailyBudgetUsd),
    alertRatio: number(env, "AI_BUDGET_ALERT_RATIO", defaultLimits.alertRatio),
    maxCostPerSiteUsd: positive(
      number(env, "AI_MAX_COST_PER_SITE_USD", defaultLimits.maxCostPerSiteUsd),
      "AI_MAX_COST_PER_SITE_USD",
    ),
  };
}

export function modelFromEnv(env: Env): ModelClient {
  const mode = env.AI_MODE || "simulated";
  if (mode === "simulated") return new SimulatedModelClient();
  if (mode !== "live") throw new Error('AI_MODE must be "simulated" or "live"');
  const modelId = env.AI_MODEL_ID;
  if (!modelId) throw new Error("AI_MODE=live needs AI_MODEL_ID");
  return liveClient(env, modelId);
}

/** A live client for one model id (the evaluator builds one per model it measures). */
export function liveClient(env: Env, modelId: string): ModelClient {
  if (!env.ANTHROPIC_API_KEY) throw new Error("AI_MODE=live needs ANTHROPIC_API_KEY");
  const effort = (env.AI_EFFORT || "medium") as Effort;
  if (!efforts.includes(effort)) throw new Error(`AI_EFFORT must be one of ${efforts.join(", ")}`);
  return new AnthropicModelClient({ modelId, apiKey: env.ANTHROPIC_API_KEY, effort });
}

// E56: one model per task, so each can be chosen by the evaluator's numbers. Each task reads
// AI_MODEL_<TASK> and falls back to AI_MODEL_ID; nothing changes until a variable is set.

export type TaskModels = Record<ModelTask, ModelClient>;

/** The model id for a task: its own variable, else AI_MODEL_ID; blank counts as unset. */
export function modelIdFor(task: ModelTask, env: Env): string | undefined {
  const own = env[`AI_MODEL_${task.toUpperCase()}`]?.trim();
  if (own) return own;
  return env.AI_MODEL_ID?.trim() || undefined;
}

/** One client per task, shared between tasks on the same model. */
export function modelsFromEnv(env: Env): TaskModels {
  const mode = env.AI_MODE || "simulated";
  if (mode === "simulated") {
    const simulated = new SimulatedModelClient();
    const models = {} as TaskModels;
    for (const task of MODEL_TASKS) models[task] = simulated;
    return models;
  }
  if (mode !== "live") throw new Error('AI_MODE must be "simulated" or "live"');
  const clients = new Map<string, ModelClient>();
  const models = {} as TaskModels;
  for (const task of MODEL_TASKS) {
    const modelId = modelIdFor(task, env);
    if (!modelId) {
      throw new Error(`AI_MODE=live needs AI_MODEL_ID (or AI_MODEL_${task.toUpperCase()})`);
    }
    let client = clients.get(modelId);
    if (!client) {
      client = liveClient(env, modelId);
      clients.set(modelId, client);
    }
    models[task] = client;
  }
  return models;
}

export interface ProviderDeps {
  registry: UniquenessRegistry;
  usage: UsageStore;
  cache?: AiCache;
  /** E56 PR 6b: the bank of generated pieces (in memory when omitted). */
  assets?: AssetBank;
  onBudgetAlert?: BudgetAlert;
  onEvent?: (event: AiEvent) => void;
}

export function aiProviderFromEnv(env: Env, deps: ProviderDeps): AiDirector {
  const models = modelsFromEnv(env);
  return new AiDirector({
    model: models.directions,
    models,
    registry: deps.registry,
    cache: deps.cache,
    assets: deps.assets,
    guard: new SpendingGuard(deps.usage, limitsFromEnv(env), deps.onBudgetAlert),
    onEvent: deps.onEvent,
    // E41: on unless "false"; the simulated model always skips it.
    copyEditor: env.AI_COPY_EDITOR !== "false",
  });
}
