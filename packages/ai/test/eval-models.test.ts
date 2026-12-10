import { describe, expect, it } from "vitest";
import {
  BudgetExceeded,
  BudgetedModelClient,
  evaluateModels,
  type ModelRow,
  recommend,
  reportMarkdown,
} from "../src/evals/models.js";
import {
  type ModelClient,
  ModelError,
  type ModelRequest,
  SimulatedModelClient,
} from "../src/index.js";

// E56: the real-model evaluator, tested with priced stand-ins for the models (no API call).

/** Answers like the simulated model, under a real model's name and a fixed usage. */
class Priced implements ModelClient {
  private readonly inner = new SimulatedModelClient();
  calls = 0;
  constructor(
    readonly modelId: string,
    private readonly inputTokens = 10_000,
  ) {}
  async complete(request: ModelRequest) {
    this.calls++;
    const answer = await this.inner.complete(request);
    return {
      ...answer,
      model: this.modelId,
      usage: {
        inputTokens: this.inputTokens,
        outputTokens: 1000,
        cacheWriteTokens: 0,
        cacheReadTokens: 0,
      },
    };
  }
}

describe("BudgetedModelClient", () => {
  it("adds each call's cost and refuses calls once the cap is reached", async () => {
    const budget = { capUsd: 0.1, spentUsd: 0 };
    // Opus: 10,000 input and 1,000 output tokens = US$ 0.06 a call.
    const client = new BudgetedModelClient(new Priced("claude-opus-5-5"), budget);
    const request: ModelRequest = {
      task: "copy",
      system: "s",
      prompt: "p",
      schema: {},
      maxTokens: 10,
      payload: { task: "copy-editor", copy: {} },
    };
    await client.complete(request);
    expect(budget.spentUsd).toBeCloseTo(0.06);
    await client.complete(request);
    expect(budget.spentUsd).toBeCloseTo(0.12);
    const refused = client.complete(request);
    await expect(refused).rejects.toBeInstanceOf(BudgetExceeded);
    await expect(client.complete(request)).rejects.toBeInstanceOf(ModelError);
  });
});

describe("evaluateModels", { timeout: 120_000 }, () => {
  it("measures each model on directions, copy and repair for the same businesses", async () => {
    const report = await evaluateModels({
      models: [new Priced("claude-opus-5-5"), new Priced("claude-haiku-5-5")],
      businesses: 2,
      capUsd: 15,
    });
    expect(report.stopped).toBe(false);
    expect(report.businesses).toBe(2);
    const tasks = report.rows.map((row) => `${row.model}/${row.task}`).sort();
    expect(tasks).toEqual([
      "claude-haiku-5-5/copy",
      "claude-haiku-5-5/directions",
      "claude-haiku-5-5/repair",
      "claude-opus-5-5/copy",
      "claude-opus-5-5/directions",
      "claude-opus-5-5/repair",
    ]);
    for (const row of report.rows) {
      expect(row.businesses).toBe(2);
      expect(row.calls).toBeGreaterThan(0);
      expect(row.validJson).toBe(1);
      expect(row.costUsd).toBeGreaterThan(0);
    }
    expect(report.spentUsd).toBeCloseTo(
      report.rows.reduce((sum, row) => sum + row.costUsd, 0),
      6,
    );
    // Same quality, so every task goes to the cheaper model.
    expect(report.recommendation).toEqual({
      directions: "claude-haiku-5-5",
      copy: "claude-haiku-5-5",
      repair: "claude-haiku-5-5",
    });
  });

  it("stops before the cap and says where, keeping only whole businesses", async () => {
    const report = await evaluateModels({
      models: [new Priced("claude-opus-5-5", 200_000), new Priced("claude-haiku-5-5")],
      businesses: 30,
      capUsd: 5,
      reserveUsd: 2,
    });
    expect(report.stopped).toBe(true);
    expect(report.stoppedAt).toMatch(/\S/);
    expect(report.spentUsd).toBeLessThanOrEqual(5);
    expect(report.businesses).toBeLessThan(30);
    for (const row of report.rows) expect(row.businesses).toBe(report.businesses);
  });
});

it("drops a business the cap cut in the middle", { timeout: 60_000 }, async () => {
  const report = await evaluateModels({
    models: [new Priced("claude-opus-5-5", 200_000)],
    businesses: 3,
    capUsd: 1,
    reserveUsd: 0,
  });
  expect(report.stopped).toBe(true);
  expect(report.businesses).toBe(0);
  expect(report.rows).toEqual([]);
  expect(report.spentUsd).toBe(0);
});

describe("recommend", () => {
  const row = (model: string, task: ModelRow["task"], over: Partial<ModelRow> = {}): ModelRow => ({
    model,
    task,
    businesses: 10,
    calls: 10,
    validJson: 1,
    inventedFacts: 0,
    bannedPhrases: 0,
    genericHeroes: 0,
    costUsd: 1,
    ...over,
  });

  it("moves a task to a cheaper model only on a tie", () => {
    expect(
      recommend([
        row("claude-opus-5-5", "copy", { costUsd: 3 }),
        row("claude-sonnet-5-5", "copy", { costUsd: 1.5, validJson: 0.99 }),
        row("claude-haiku-5-5", "copy", { costUsd: 0.1, inventedFacts: 2 }),
      ]).copy,
    ).toBe("claude-sonnet-5-5");
  });

  it("keeps the better model when the cheaper one is worse", () => {
    expect(
      recommend([
        row("claude-opus-5-5", "directions", { costUsd: 3 }),
        row("claude-haiku-5-5", "directions", { costUsd: 0.1, validJson: 0.97 }),
      ]).directions,
    ).toBe("claude-opus-5-5");
  });
});

describe("reportMarkdown", () => {
  it("writes a table per task with the recommendation", async () => {
    const report = await evaluateModels({
      models: [new Priced("claude-haiku-5-5")],
      businesses: 1,
    });
    const markdown = reportMarkdown(report, new Date("2026-12-10T12:00:00Z"));
    expect(markdown).toContain("# Real-model evaluation, 2026-12-10");
    expect(markdown).toContain("| claude-haiku-5-5 |");
    expect(markdown).toMatch(/Recommendation/);
  });
});
