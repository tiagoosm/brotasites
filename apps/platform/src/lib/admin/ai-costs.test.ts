import { describe, expect, it } from "vitest";
import { limits } from "@/config/limits";
import {
  aiTaskLabels,
  cacheSavingUsd,
  costTarget,
  monthProjectionUsd,
  perSiteAlert,
  taskModelRows,
} from "./ai-costs";

// E56: the AI cost panel's numbers (Custos): cache saving, month projection, per-site alert.

describe("cacheSavingUsd", () => {
  it("is what the cached tokens would have cost as fresh input", () => {
    // Opus: US$ 4 fresh, US$ 0.20 cached, per million input tokens.
    expect(cacheSavingUsd("claude-opus-5-5", 1_000_000)).toBeCloseTo(3.8);
    expect(cacheSavingUsd("claude-haiku-5-5", 2_000_000)).toBeCloseTo(0.18);
  });

  it("is zero for the simulated mode and unknown models", () => {
    expect(cacheSavingUsd("simulated", 5_000_000)).toBe(0);
    expect(cacheSavingUsd("outro-modelo", 5_000_000)).toBe(0);
  });
});

describe("monthProjectionUsd", () => {
  it("projects the last 7 days over 30", () => {
    expect(monthProjectionUsd(7)).toBeCloseTo(30);
    expect(monthProjectionUsd(0)).toBe(0);
  });
});

describe("perSiteAlert", () => {
  it("warns above US$ 1.20 per site on average", () => {
    expect(limits.ai.alertAveragePerSiteUsd).toBe(1.2);
    expect(perSiteAlert(1.5)).toMatch(/US\$\s1,50.*US\$\s1,20/);
    expect(perSiteAlert(0.8)).toBeNull();
    expect(perSiteAlert(null)).toBeNull();
  });
});

describe("taskModelRows", () => {
  it("labels the tasks, adds the saving and sorts by cost", () => {
    const rows = taskModelRows([
      { task: "copy", model: "claude-sonnet-5-5", usd: 0.5, calls: 3, cacheReadTokens: 0 },
      {
        task: "directions",
        model: "claude-opus-5-5",
        usd: 2,
        calls: 2,
        cacheReadTokens: 1_000_000,
      },
      { task: "critic_final", model: "claude-opus-5-5", usd: 1, calls: 1, cacheReadTokens: 0 },
    ]);
    expect(rows.map((row) => row.label)).toEqual(["Direções", "Revisor final", "Texto"]);
    expect(rows[0]?.savingUsd).toBeCloseTo(3.8);
    expect(rows[0]?.perCallUsd).toBeCloseTo(1);
  });
});

describe("costTarget (E56 PR 8)", () => {
  it("places the average per site against the target of US$ 0.70 to 0.90", () => {
    expect(limits.ai.targetPerSiteUsd).toEqual({ min: 0.7, max: 0.9 });
    expect(costTarget(0.5)).toEqual({
      place: "below",
      text: expect.stringMatching(/abaixo da meta/),
    });
    expect(costTarget(0.8)).toEqual({
      place: "within",
      text: expect.stringMatching(/dentro da meta/),
    });
    expect(costTarget(1.05)?.place).toBe("above");
    expect(costTarget(1.05)?.text).toMatch(/US\$\s1,05.*US\$\s0,70 a US\$\s0,90/);
    expect(costTarget(null)).toBeNull();
  });
});

describe("aiTaskLabels", () => {
  it("names every model task in pt-BR, the logo style included (E57 PR 2)", () => {
    expect(aiTaskLabels.logo_style).toBe("Estilo da logo");
  });
});
