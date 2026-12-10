import { MemoryRegistry } from "@brotasites/engine";
import { siteConfigSchema } from "@brotasites/schema/v1.2";
import { AiDirector, type AiEvent } from "../director.js";
import { defaultLimits, MemoryUsageStore, SpendingGuard } from "../limits.js";
import { type ModelClient, ModelError, type ModelRequest, type ModelResponse } from "../model.js";
import { costOf } from "../prices.js";
import { configOf, engineInputOf, facts } from "./businesses.js";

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
  capUsd: number;
  spentUsd: number;
}

/** The cap was reached: the call is refused and nothing is spent. */
export class BudgetExceeded extends ModelError {
  constructor(capUsd: number) {
    super(`The evaluation reached its cap of US$ ${capUsd.toFixed(2)}.`, false);
  }
}

/** Counts what each answer cost and refuses calls once the cap is reached. */
export class BudgetedModelClient implements ModelClient {
  constructor(
    private readonly inner: ModelClient,
    private readonly budget: EvalBudget,
  ) {}

  get modelId(): string {
    return this.inner.modelId;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    if (this.budget.spentUsd >= this.budget.capUsd) throw new BudgetExceeded(this.budget.capUsd);
    const answer = await this.inner.complete(request);
    this.budget.spentUsd += costOf(answer.model, answer.usage);
    return answer;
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

export interface ModelEvalReport {
  stopped: boolean;
  /** Where the run stopped, when it did (business name). */
  stoppedAt?: string;
  capUsd: number;
  spentUsd: number;
  /** Whole businesses measured on every model. */
  businesses: number;
  rows: ModelRow[];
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

function tallyPhase(events: AiEvent[], tally: Tally) {
  for (const event of events) {
    if (event.type === "model-call") tally.calls++;
    if (event.type !== "rejected") continue;
    const has = (pattern: RegExp) => event.problems.some((problem) => pattern.test(problem));
    if (has(INVALID)) tally.invalid++;
    if (has(INVENTED)) tally.inventedFacts++;
    if (has(BANNED)) tally.bannedPhrases++;
    if (has(GENERIC)) tally.genericHeroes++;
  }
}

/** One business on one model: the tallies per task, or null when the cap cut it short. */
async function runUnit(
  model: ModelClient,
  budget: EvalBudget,
  index: number,
): Promise<Record<EvalTask, Tally> | null> {
  const item = facts[index];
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
    await run();
    tallyPhase(events.slice(start), tallies[task]);
  };
  await phase("directions", () =>
    director.generateDirections({ siteId, input: engineInputOf(item) }),
  );
  const config = siteConfigSchema.parse(configOf(item));
  await phase("copy", () => director.writeCopy(config, caller));
  await phase("repair", () => director.writeCopy(config, caller, { notes: [REPAIR_NOTE] }));

  // At the cap a call was refused (the director fell back to the engine): not a measurement.
  if (budget.spentUsd >= budget.capUsd) return null;
  for (const call of store.calls) {
    const task = call.task as EvalTask;
    if (task in tallies) tallies[task].costUsd += call.costUsd;
  }
  return tallies;
}

/** Runs the businesses through every model, business by business, within the cap. */
export async function evaluateModels(options: EvaluateModelsOptions): Promise<ModelEvalReport> {
  const capUsd = options.capUsd ?? DEFAULT_EVAL_CAP_USD;
  const reserveUsd = options.reserveUsd ?? DEFAULT_EVAL_RESERVE_USD;
  const count = Math.min(options.businesses ?? facts.length, facts.length);
  const budget: EvalBudget = { capUsd, spentUsd: 0 };
  const totals = new Map<string, Record<EvalTask, Tally>>();
  let businesses = 0;
  let stoppedAt: string | undefined;

  for (let index = 0; index < count; index++) {
    const name = facts[index]?.name ?? `#${index}`;
    if (budget.spentUsd >= capUsd - reserveUsd) {
      stoppedAt = name;
      break;
    }
    const units: [string, Record<EvalTask, Tally>][] = [];
    let cut = false;
    for (const model of options.models) {
      const unit = await runUnit(model, budget, index);
      if (!unit) {
        cut = true;
        break;
      }
      units.push([model.modelId, unit]);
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
        validJson: tally.calls === 0 ? 1 : (tally.calls - tally.invalid) / tally.calls,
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
    // What the kept businesses cost; a business cut short is spent but not measured.
    spentUsd: rows.reduce((sum, row) => sum + row.costUsd, 0),
    businesses,
    rows,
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
    const candidates = rows.filter((row) => row.task === task);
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
    `Businesses measured on every model: ${report.businesses}. Spent: ${usd(report.spentUsd)} of a US$ ${report.capUsd.toFixed(2)} cap.`,
    report.stopped
      ? `The run stopped before "${report.stoppedAt}" to stay within the cap.`
      : "The run finished.",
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
  return lines.join("\n");
}
