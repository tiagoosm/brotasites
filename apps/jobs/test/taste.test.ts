import { describe, expect, it } from "vitest";
import {
  aggregateFinish,
  aggregatePolish,
  catalogFingerprint,
  compareTaste,
  finishKey,
  type PolishCounts,
  sumPolish,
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

describe("finish rubric in the taste regression (E57 PR 5)", () => {
  const base = report({ a: 80 });

  it("fails a variant newly under 4", () => {
    const current = { ...report({ a: 80 }), finishBelow: ["servicos-list"] };
    expect(compareTaste(base, current).failures).toContain(
      "Acabamento abaixo de 4: servicos-list.",
    );
  });

  it("passes a variant that was already under 4 in the baseline", () => {
    const old = { ...base, finishBelow: ["servicos-list"] };
    const current = { ...report({ a: 80 }), finishBelow: ["servicos-list"] };
    expect(compareTaste(old, current).failures).toEqual([]);
  });

  it("lists the finish table in the markdown", () => {
    const current = {
      ...report({ a: 80 }),
      finish: { "servicos-list": { min: 3, mean: 4.5 } },
      finishBelow: ["servicos-list"],
    };
    const markdown = tasteMarkdown(current, compareTaste(base, current));
    expect(markdown).toContain("| Section variant | Lowest | Mean |");
    expect(markdown).toContain("| servicos-list | 3 | 4.5 |");
  });

  it("keys a section by its layout, then its variant, then its id", () => {
    const identity = {
      sectionVariants: { servicos: "servicos-list", sobre: "sobre-split" },
      layouts: { sobre: { arrangement: "band" } },
    };
    expect(finishKey(identity, { section: "servicos", path: "/" })).toBe("servicos-list");
    expect(finishKey(identity, { section: "sobre", path: "/" })).toBe("layout:sobre-band");
    expect(finishKey(identity, { section: "contato", path: "/" })).toBe("section:contato");
  });

  it("keeps teasers and own pages apart from the home's variants", () => {
    const identity = { sectionVariants: { sobre: "sobre-split", "cta-final": "cta-final-poster" } };
    expect(finishKey(identity, { section: "sobre", path: "/", teaser: true })).toBe("teaser:sobre");
    expect(finishKey(identity, { section: "cta-final", path: "/cardapio/" })).toBe(
      "page:cta-final",
    );
  });

  it("aggregates the lowest and the mean score per key", () => {
    expect(
      aggregateFinish([
        { key: "servicos-list", score: 5 },
        { key: "servicos-list", score: 3 },
        { key: "faq-accordion", score: 4 },
      ]),
    ).toEqual({
      finish: { "faq-accordion": { min: 4, mean: 4 }, "servicos-list": { min: 3, mean: 4 } },
      finishBelow: ["servicos-list"],
    });
  });
});

describe("polish checks in the taste regression (E63)", () => {
  const withPolish = (counts: Record<string, PolishCounts>): TasteReport => {
    const current = report(Object.fromEntries(Object.keys(counts).map((slug) => [slug, 80])));
    for (const item of current.businesses) item.polish = counts[item.slug];
    return { ...current, polish: sumPolish(current.businesses) };
  };
  const base = withPolish({ a: { "cut-name": 2 } });

  it("fails when a defect shows in more directions, and when a new one appears", () => {
    const more = withPolish({ a: { "cut-name": 3 } });
    expect(compareTaste(base, more).failures).toEqual([
      "Detalhe (cut-name) subiu de 2 para 3 direções.",
    ]);
    const other = withPolish({ a: { "cut-name": 2, "icon-family": 1 } });
    expect(compareTaste(base, other).failures).toEqual([
      "Detalhe (icon-family) subiu de 0 para 1 direções.",
    ]);
  });

  it("notes a defect that went down and accepts a baseline without counts", () => {
    const fixed = withPolish({ a: {} });
    expect(compareTaste(base, fixed)).toMatchObject({
      failures: [],
      notes: ["Detalhe (cut-name): 2 → 0 direções."],
    });
    expect(compareTaste(report({ a: 80 }), base).failures).toEqual([]);
  });

  it("never fails because of a business the baseline does not have", () => {
    const wider = withPolish({ a: { "cut-name": 2 }, novo: { "cut-name": 3 } });
    expect(wider.polish).toEqual({ "cut-name": 5 });
    expect(compareTaste(base, wider).failures).toEqual([]);
  });

  it("counts a direction once per defect and lists the table", () => {
    const polish = aggregatePolish([["cut-name", "cut-name"], ["cut-name"], []]);
    expect(polish).toEqual({ "cut-name": 2 });
    const current = withPolish({ a: polish });
    expect(tasteMarkdown(current, compareTaste(base, current))).toContain("| cut-name | 2 |");
  });
});
