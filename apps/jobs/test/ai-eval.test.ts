import { type ModelClient, type ModelRequest, SimulatedModelClient } from "@brotasites/ai";
import { facts } from "@brotasites/ai/evals";
import { describe, expect, it } from "vitest";
import { type AiEvalRun, evalPayload, runAiEval } from "../src/ai-eval.js";

// E56: the manual "ai-eval" task. Stand-in clients here; the real one runs only on Trigger.dev.

class Priced implements ModelClient {
  private readonly inner = new SimulatedModelClient();
  constructor(readonly modelId: string) {}
  async complete(request: ModelRequest) {
    const answer = await this.inner.complete(request);
    return {
      ...answer,
      model: this.modelId,
      usage: { inputTokens: 1000, outputTokens: 100, cacheWriteTokens: 0, cacheReadTokens: 0 },
    };
  }
}

describe("evalPayload", () => {
  it("defaults to the three current models, every business and the US$ 15 cap", () => {
    // The evaluation set (packages/ai/src/evals/businesses.ts) has 30 businesses, not 34.
    expect(facts).toHaveLength(30);
    expect(evalPayload({})).toEqual({
      models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
      businesses: 30,
      capUsd: 15,
    });
  });

  it("never raises the cap above US$ 15", () => {
    expect(() => evalPayload({ capUsd: 40 })).toThrow(/15/);
    expect(() => evalPayload({ capUsd: 0 })).toThrow(/capUsd/);
  });

  it("refuses a bad model list or business count", () => {
    expect(() => evalPayload({ models: [] })).toThrow(/models/);
    expect(() => evalPayload({ models: ["claude opus"] })).toThrow(/models/);
    expect(() => evalPayload({ businesses: 0 })).toThrow(/businesses/);
  });
});

describe("runAiEval", () => {
  it("runs the chosen models and saves the report with its Markdown", async () => {
    const saved: AiEvalRun[] = [];
    const run = await runAiEval(
      { models: ["claude-sonnet-5-5", "claude-haiku-5-5"], businesses: 1 },
      {
        client: (id) => new Priced(id),
        save: async (row) => {
          saved.push(row);
        },
        now: () => new Date("2026-12-10T12:00:00Z"),
      },
    );
    expect(saved).toEqual([run]);
    expect(run.report.businesses).toBe(1);
    expect(run.report.rows).toHaveLength(6);
    expect(run.spentUsd).toBeGreaterThan(0);
    expect(run.markdown).toContain("# Real-model evaluation, 2026-12-10");
    // The run's summary never carries a key or a prompt.
    expect(JSON.stringify(run)).not.toMatch(/sk-ant|client_data/);
  });
});
