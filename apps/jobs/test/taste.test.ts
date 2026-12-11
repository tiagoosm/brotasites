import { describe, expect, it } from "vitest";
import {
  catalogFingerprint,
  compareTaste,
  type TasteReport,
  tasteMarkdown,
} from "../src/taste/regression.js";

const criteria = { hierarchy: 80, rhythm: 80, legibility: 80, briefFit: 80, imageUse: 80 };
const report = (means: Record<string, number>, variety = 100, highFindings = 0): TasteReport => ({
  versions: {
    artDirector: "ad-1",
    criticFirst: "cf-1",
    criticFinal: "cl-1",
    simulatedCritic: "sim-1",
    catalog: "0123456789abcdef",
  },
  mean: Math.round(
    Object.values(means).reduce((sum, value) => sum + value, 0) / Object.values(means).length,
  ),
  businesses: Object.entries(means).map(([slug, mean]) => ({
    slug,
    scores: [mean, mean, mean],
    mean,
  })),
  criteria,
  variety: { structures: variety, heroes: 20 },
  highFindings,
});

describe("taste regression (E56 PR 7)", () => {
  const baseline = report({ a: 80, b: 80, c: 80 });

  it("passes the same taste", () => {
    expect(compareTaste(baseline, report({ a: 80, b: 80, c: 80 })).failures).toEqual([]);
  });

  it("fails when the overall mean drops more than 2 points", () => {
    expect(compareTaste(baseline, report({ a: 77, b: 77, c: 77 })).failures).toHaveLength(1);
  });

  it("fails a business that drops more than 8 points, not one that drops 7", () => {
    expect(compareTaste(baseline, report({ a: 71, b: 82, c: 82 })).failures.join()).toMatch(/a/);
    expect(compareTaste(baseline, report({ a: 73, b: 81, c: 82 })).failures).toEqual([]);
  });

  it("fails when a variety count falls under 95% of the baseline", () => {
    expect(compareTaste(baseline, report({ a: 80, b: 80, c: 80 }, 94)).failures.join()).toMatch(
      /structures/,
    );
    expect(compareTaste(baseline, report({ a: 80, b: 80, c: 80 }, 95)).failures).toEqual([]);
  });

  it("fails when the measured checks find more grave problems than before", () => {
    expect(compareTaste(baseline, report({ a: 80, b: 80, c: 80 }, 100, 1)).failures).toHaveLength(
      1,
    );
  });

  it("notes a business that has no baseline instead of failing", () => {
    const result = compareTaste(baseline, report({ a: 80, b: 80, c: 80, novo: 50 }));
    expect(result.failures).toEqual([]);
    expect(result.notes.join()).toMatch(/novo/);
  });

  it("writes the versions in the markdown report", () => {
    const text = tasteMarkdown(report({ a: 80 }), compareTaste(baseline, report({ a: 80 })));
    expect(text).toContain("ad-1");
    expect(text).toContain("0123456789abcdef");
  });

  it("names each business's grave measured problems in the markdown report", () => {
    const current = report({ a: 80 }, 100, 1);
    current.businesses[0] = {
      ...current.businesses[0],
      problems: ["contraste: overflow@hero"],
    } as never;
    const text = tasteMarkdown(current, compareTaste(baseline, current));
    expect(text).toMatch(/\| a \|.*\| contraste: overflow@hero \|/);
  });

  it("fingerprints the catalog in 16 hex characters, the same every time", () => {
    expect(catalogFingerprint()).toMatch(/^[0-9a-f]{16}$/);
    expect(catalogFingerprint()).toBe(catalogFingerprint());
  });
});
