import { MemoryRegistry } from "@brotasites/engine";
import { siteConfigSchema } from "@brotasites/schema/v1.2";
import { copyFields, copyFromConfig } from "../copy.js";
import { AiDirector, type AiEvent } from "../director.js";
import { defaultLimits, MemoryUsageStore, SpendingGuard } from "../limits.js";
import { type ModelClient, ModelError, type ModelRequest, type ModelResponse } from "../model.js";
import { costOf } from "../prices.js";
import { configOf, engineInputOf, evalBusinesses } from "./businesses.js";

// E56: the real-model evaluator. The same businesses go through each model on the text tasks
// (directions, copy, copy repaired with notes), with a hard spending cap: a run never spends
// past it, and stops between businesses while there is still room for a whole one. Only whole
// businesses are kept, so every model is measured on the same set. The task moves to a
// cheaper model only when the quality ties (docs/ai-evals/README.md).

/** The text tasks the evaluator measures. */
export const EVAL_TASKS = ["directions", "copy", "repair"] as const;
export type EvalTask = (typeof EVAL_TASKS)[number];

/** A full run's cap, from the E56 brief (USD). */
export const DEFAULT_EVAL_CAP_USD = 15;
/** Room kept for one business across all models before starting it (USD). */
export const DEFAULT_EVAL_RESERVE_USD = 3;

/** The fixed note for the repair task: what a reviewer typically asks. */
export const REPAIR_NOTE =
  "Deixe o título principal mais direto, citando o produto ou serviço mais procurado.";

export interface EvalBudget {
  /** Why calls gave no answer, and how many times. */
  failures?: Record<string, number>;
  capUsd: number;
  spentUsd: number;
  /** Set when a call was refused to stay within the cap. */
  refused?: boolean;
}

/** The call could pass the cap: it is refused and nothing is spent. */
export class BudgetExceeded extends ModelError {
  constructor(capUsd: number) {
    super(`The evaluation reached its cap of US$ ${capUsd.toFixed(2)}.`, false);
  }
}

/**
 * The most a request can cost: its text as tokens (about 3 characters each, on the safe side),
 * all at the cache-write price, plus every output token it allows.
 */
export function worstCaseUsd(modelId: string, request: ModelRequest): number {
  const chars = request.system.length + (request.reference?.length ?? 0) + request.prompt.length;
  const tokens = Math.ceil(chars / 3);
  return costOf(modelId, {
    inputTokens: 0,
    outputTokens: request.maxTokens,
    cacheWriteTokens: tokens,
    cacheReadTokens: 0,
  });
}

/**
 * Counts what each call cost, billed errors included, and refuses a call whose worst case could
 * pass the cap, so a run never spends past it.
 */
export class BudgetedModelClient implements ModelClient {
  /** Calls sent to the model, and those that gave no usable answer. */
  attempts = 0;
  failures = 0;

  constructor(
    private readonly inner: ModelClient,
    private readonly budget: EvalBudget,
  ) {}

  get modelId(): string {
    return this.inner.modelId;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    if (this.budget.spentUsd + worstCaseUsd(this.modelId, request) > this.budget.capUsd) {
      this.budget.refused = true;
      throw new BudgetExceeded(this.budget.capUsd);
    }
    this.attempts++;
    try {
      const answer = await this.inner.complete(request);
      this.budget.spentUsd += costOf(answer.model, answer.usage);
      return answer;
    } catch (error) {
      this.failures++;
      // Without the request id, new on each call, so equal failures count together.
      const reason = (error instanceof Error ? error.message : String(error))
        .replace(/,?\s*"request_id":\s*"[^"]*"/, "")
        .slice(0, 300);
      this.budget.failures ??= {};
      this.budget.failures[reason] = (this.budget.failures[reason] ?? 0) + 1;
      if (error instanceof ModelError && error.billed) {
        this.budget.spentUsd += costOf(error.billed.model, error.billed.usage);
      }
      throw error;
    }
  }
}

export interface ModelRow {
  model: string;
  task: EvalTask;
  businesses: number;
  calls: number;
  /** Share of answers that parsed and matched the schema (0 to 1). */
  validJson: number;
  inventedFacts: number;
  bannedPhrases: number;
  genericHeroes: number;
  costUsd: number;
}

/** E63: what a model wrote for one (fictional) business, to compare runs by reading them. */
export interface CopySample {
  business: string;
  family: string;
  model: string;
  /** "engine" when every answer was refused and the client's own words stayed. */
  source: "ai" | "engine";
  /** Config paths and their text. */
  fields: Record<string, string>;
}

export interface ModelEvalReport {
  stopped: boolean;
  /** Where the run stopped, when it did (business name). */
  stoppedAt?: string;
  capUsd: number;
  /** Everything the run spent, a business cut short included. */
  spentUsd: number;
  /** What the measured (whole) businesses cost: the sum of the rows. */
  measuredUsd: number;
  /** Whole businesses measured on every model. */
  businesses: number;
  rows: ModelRow[];
  /** Why calls gave no answer (an account without credit, a wrong model id), and how often. */
  failures: Record<string, number>;
  /** The copy of each measured business, per model. */
  samples: CopySample[];
  recommendation: Partial<Record<EvalTask, string>>;
}

export interface EvaluateModelsOptions {
  models: ModelClient[];
  /** How many of the evaluation businesses (default: all). */
  businesses?: number;
  capUsd?: number;
  reserveUsd?: number;
}

interface Tally {
  calls: number;
  invalid: number;
  inventedFacts: number;
  bannedPhrases: number;
  genericHeroes: number;
  costUsd: number;
}

const emptyTally = (): Tally => ({
  calls: 0,
  invalid: 0,
  inventedFacts: 0,
  bannedPhrases: 0,
  genericHeroes: 0,
  costUsd: 0,
});

// The same patterns as evaluate.ts, on the problems the director reports for each answer.
const INVALID = /not valid JSON|^[\w.()-]+: (Invalid|Too|Unrecognized|Expected)/;
const INVENTED = /is not in the data/;
const BANNED = /: banned "/;
const GENERIC = /names no concrete fact/;

/** Unlimited guard: the evaluator's own cap is the only limit. */
const evalLimits = {
  ...defaultLimits,
  roundsPerSitePerDay: Number.POSITIVE_INFINITY,
  roundsPerAccountPerDay: Number.POSITIVE_INFINITY,
  dailyBudgetUsd: Number.POSITIVE_INFINITY,
  maxCostPerSiteUsd: Number.POSITIVE_INFINITY,
};

/** The answers' problems; calls, failures and cost come from the budgeted client. */
function tallyPhase(events: AiEvent[], tally: Tally) {
  for (const event of events) {
    if (event.type !== "rejected") continue;
    const has = (pattern: RegExp) => event.problems.some((problem) => pattern.test(problem));
    if (has(INVALID)) tally.invalid++;
    if (has(INVENTED)) tally.inventedFacts++;
    if (has(BANNED)) tally.bannedPhrases++;
    if (has(GENERIC)) tally.genericHeroes++;
  }
}

/** One business on one model: the tallies per task, and the copy, or null when the cap cut it short. */
async function runUnit(
  model: ModelClient,
  budget: EvalBudget,
  index: number,
): Promise<{ tallies: Record<EvalTask, Tally>; sample: CopySample } | null> {
  const item = evalBusinesses[index];
  if (!item) return null;
  const events: AiEvent[] = [];
  const store = new MemoryUsageStore();
  const budgeted = new BudgetedModelClient(model, budget);
  const director = new AiDirector({
    model: budgeted,
    registry: new MemoryRegistry(),
    guard: new SpendingGuard(store, evalLimits),
    onEvent: (event) => events.push(event),
  });
  const siteId = `eval-models-${index}`;
  const caller = { siteId, accountId: siteId };
  const tallies = { directions: emptyTally(), copy: emptyTally(), repair: emptyTally() };

  const phase = async (task: EvalTask, run: () => Promise<unknown>) => {
    const start = events.length;
    const before = {
      attempts: budgeted.attempts,
      failures: budgeted.failures,
      spent: budget.spentUsd,
    };
    await run();
    const tally = tallies[task];
    tallyPhase(events.slice(start), tally);
    // Every call sent counts, and one that gave no usable answer (API error, refusal, cut-off)
    // counts as invalid: a model that fails every call measures 0% valid, never 100%.
    tally.calls += budgeted.attempts - before.attempts;
    tally.invalid += budgeted.failures - before.failures;
    tally.costUsd += budget.spentUsd - before.spent;
  };
  await phase("directions", () =>
    director.generateDirections({ siteId, input: engineInputOf(item) }),
  );
  const config = siteConfigSchema.parse(configOf(item));
  let written: Awaited<ReturnType<typeof director.writeCopy>> | undefined;
  await phase("copy", async () => {
    written = await director.writeCopy(config, caller);
  });
  await phase("repair", () => director.writeCopy(config, caller, { notes: [REPAIR_NOTE] }));

  // A call was refused to stay within the cap (the director fell back to the engine): this
  // business is not a measurement.
  if (budget.refused || !written) return null;
  return {
    tallies,
    sample: {
      business: item.name,
      family: item.family,
      model: model.modelId,
      source: written.source,
      fields: copyFields(copyFromConfig(written.config)),
    },
  };
}

/** Runs the businesses through every model, business by business, within the cap. */
export async function evaluateModels(options: EvaluateModelsOptions): Promise<ModelEvalReport> {
  const capUsd = options.capUsd ?? DEFAULT_EVAL_CAP_USD;
  const reserveUsd = options.reserveUsd ?? DEFAULT_EVAL_RESERVE_USD;
  const count = Math.min(options.businesses ?? evalBusinesses.length, evalBusinesses.length);
  const budget: EvalBudget = { capUsd, spentUsd: 0 };
  const totals = new Map<string, Record<EvalTask, Tally>>();
  const samples: CopySample[] = [];
  let businesses = 0;
  let stoppedAt: string | undefined;

  for (let index = 0; index < count; index++) {
    const name = evalBusinesses[index]?.name ?? `#${index}`;
    if (budget.spentUsd >= capUsd - reserveUsd) {
      stoppedAt = name;
      break;
    }
    const units: [string, Record<EvalTask, Tally>][] = [];
    const unitSamples: CopySample[] = [];
    let cut = false;
    for (const model of options.models) {
      const unit = await runUnit(model, budget, index);
      if (!unit) {
        cut = true;
        break;
      }
      units.push([model.modelId, unit.tallies]);
      unitSamples.push(unit.sample);
    }
    if (cut) {
      stoppedAt = name;
      break;
    }
    for (const [model, unit] of units) {
      const total = totals.get(model) ?? {
        directions: emptyTally(),
        copy: emptyTally(),
        repair: emptyTally(),
      };
      for (const task of EVAL_TASKS) {
        for (const key of Object.keys(unit[task]) as (keyof Tally)[])
          total[task][key] += unit[task][key];
      }
      totals.set(model, total);
    }
    samples.push(...unitSamples);
    businesses++;
  }

  const rows: ModelRow[] = [];
  for (const model of options.models) {
    const total = totals.get(model.modelId);
    if (!total) continue;
    for (const task of EVAL_TASKS) {
      const tally = total[task];
      rows.push({
        model: model.modelId,
        task,
        businesses,
        calls: tally.calls,
        validJson: tally.calls === 0 ? 0 : Math.max(0, tally.calls - tally.invalid) / tally.calls,
        inventedFacts: tally.inventedFacts,
        bannedPhrases: tally.bannedPhrases,
        genericHeroes: tally.genericHeroes,
        costUsd: tally.costUsd,
      });
    }
  }
  return {
    stopped: stoppedAt !== undefined,
    ...(stoppedAt !== undefined ? { stoppedAt } : {}),
    capUsd,
    spentUsd: budget.spentUsd,
    measuredUsd: rows.reduce((sum, row) => sum + row.costUsd, 0),
    businesses,
    rows,
    failures: budget.failures ?? {},
    samples,
    recommendation: recommend(rows),
  };
}

/**
 * The model per task. The best is the one with the most valid JSON, then the fewest problems;
 * a cheaper model takes the task only on a tie: valid JSON within 2 points of the best and no
 * more invented facts, banned phrases or generic heroes than it.
 */
export function recommend(rows: ModelRow[]): Partial<Record<EvalTask, string>> {
  const result: Partial<Record<EvalTask, string>> = {};
  for (const task of EVAL_TASKS) {
    // A model that never gave a usable answer is not a candidate.
    const candidates = rows.filter(
      (row) => row.task === task && row.calls > 0 && row.validJson > 0,
    );
    if (candidates.length === 0) continue;
    const problems = (row: ModelRow) => row.inventedFacts + row.bannedPhrases + row.genericHeroes;
    const best = [...candidates].sort(
      (a, b) => b.validJson - a.validJson || problems(a) - problems(b) || a.costUsd - b.costUsd,
    )[0] as ModelRow;
    const ties = candidates.filter(
      (row) =>
        row.validJson >= best.validJson - 0.02 &&
        row.inventedFacts <= best.inventedFacts &&
        row.bannedPhrases <= best.bannedPhrases &&
        row.genericHeroes <= best.genericHeroes,
    );
    const cheapest = [...ties].sort((a, b) => a.costUsd - b.costUsd)[0] ?? best;
    result[task] = cheapest.model;
  }
  return result;
}

const usd = (value: number) => `US$ ${value.toFixed(4)}`;
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

/** The report as Markdown, for docs/ai-evals/. */
export function reportMarkdown(report: ModelEvalReport, date: Date = new Date()): string {
  const lines = [
    `# Real-model evaluation, ${date.toISOString().slice(0, 10)}`,
    "",
    `Businesses measured on every model: ${report.businesses}. Spent: ${usd(report.spentUsd)} of a US$ ${report.capUsd.toFixed(2)} cap (${usd(report.measuredUsd)} on the measured businesses).`,
    report.stopped
      ? `The run stopped before "${report.stoppedAt}" to stay within the cap.`
      : "The run finished.",
    ...Object.entries(report.failures).map(([reason, times]) => `No answer, ${times}x: ${reason}`),
    "",
  ];
  for (const task of EVAL_TASKS) {
    const rows = report.rows.filter((row) => row.task === task);
    if (rows.length === 0) continue;
    lines.push(
      `## ${task}`,
      "",
      "| Model | Calls | Valid JSON | Invented facts | Banned phrases | Generic heroes | Cost | Cost per business |",
      "|---|---|---|---|---|---|---|---|",
      ...rows.map(
        (row) =>
          `| ${row.model} | ${row.calls} | ${percent(row.validJson)} | ${row.inventedFacts} | ${row.bannedPhrases} | ${row.genericHeroes} | ${usd(row.costUsd)} | ${usd(row.businesses === 0 ? 0 : row.costUsd / row.businesses)} |`,
      ),
      "",
    );
  }
  lines.push(
    "## Recommendation",
    "",
    "A task moves to a cheaper model only on a tie (valid JSON within 2 points, no more problems).",
    "",
    ...EVAL_TASKS.filter((task) => report.recommendation[task]).map(
      (task) => `- ${task}: ${report.recommendation[task]}`,
    ),
    "",
  );
  if (report.samples.length > 0) {
    lines.push("## Texts", "");
    for (const sample of report.samples) {
      lines.push(
        `### ${sample.business} (${sample.family}), ${sample.model}${sample.source === "ai" ? "" : ", engine only"}`,
        "",
        ...Object.entries(sample.fields)
          .filter(([, text]) => text.trim())
          .map(([path, text]) => `- \`${path}\`: ${text}`),
        "",
      );
    }
  }
  return lines.join("\n");
}
