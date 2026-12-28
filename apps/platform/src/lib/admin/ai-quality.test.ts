import { varietyReport } from "@brotasites/ai/evals/variety";
import { describe, expect, it } from "vitest";
import { type QualityInput, summarizeAiQuality } from "./ai-quality";

// E56 PR 8, "IA e gosto": the numbers the team reads about the critic, the review's incidents,
// the variety of what clients are shown, the learned weights and the evaluator's runs.

const empty: QualityInput = {
  reports: [],
  directions: [],
  learned: [],
  evalRuns: [],
  capped: false,
};

const criteria = (value: number) => ({
  hierarchy: value,
  rhythm: value,
  legibility: value,
  briefFit: value,
  imageUse: value,
});

const report = (
  siteId: string,
  createdAt: string,
  status: string,
  body: Record<string, unknown>,
): QualityInput["reports"][number] => ({
  siteId,
  subdomain: `site-${siteId}`,
  createdAt,
  status,
  report: body,
});

const identity = (hero: string) => ({
  fontPair: "fraunces-inter",
  heroVariant: hero,
  palette: { primary: "#1f3a5f", accent: "#d9822b" },
  personality: "acolhedor",
  scale: "1.25",
  shape: "suave",
});

describe("summarizeAiQuality", () => {
  it("answers an empty period with empty sections and no NaN", () => {
    const quality = summarizeAiQuality(empty);
    expect(quality).toMatchObject({
      reviews: 0,
      scored: 0,
      criteria: null,
      meanScore: null,
      belowBar: 0,
      escalated: 0,
      lowest: [],
      incidents: {
        byCheck: [],
        latest: [],
        brand: { brandColor: 0, logoHeader: 0 },
        look: { heroExtraText: 0, heroScrimContrast: 0, footerFont: 0 },
      },
      steps: ["1", "2", "3", "client", "4"].map((step) => ({ step, sites: 0, checks: [] })),
      learned: { rows: 0, up: [], down: [], updatedAt: null },
      evalRuns: [],
      capped: false,
    });
    expect(quality.variety.directions).toBe(0);
    expect(JSON.stringify(quality)).not.toContain("NaN");
  });

  it("scores every review with a score, averages criteria only where the critic gave them", () => {
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-08T10:00:00Z", "passed", {
          agentScore: 80,
          criteria: criteria(80),
          escalated: false,
          belowBar: false,
        }),
        report("b", "2026-12-09T10:00:00Z", "changesNeeded", {
          agentScore: 55,
          criteria: { ...criteria(60), rhythm: 35 },
          escalated: true,
          belowBar: true,
        }),
        // Before PR 7: a score and the bar, no criteria.
        report("c", "2026-12-01T10:00:00Z", "passed", { agentScore: 90 }),
        report("d", "2026-12-02T10:00:00Z", "changesNeeded", { agentScore: 40, belowBar: true }),
        // No score at all: read, not scored.
        report("e", "2026-12-02T11:00:00Z", "passed", {}),
      ],
    });
    expect(quality.reviews).toBe(5);
    expect(quality.scored).toBe(4);
    expect(quality.criteria).toEqual({
      hierarchy: 70,
      rhythm: 58,
      legibility: 70,
      briefFit: 70,
      imageUse: 70,
    });
    expect(quality.meanScore).toBe(66);
    expect(quality.belowBar).toBe(2);
    expect(quality.escalated).toBe(1);
    expect(quality.lowest.map((item) => [item.subdomain, item.score])).toEqual([
      ["site-d", 40],
      ["site-b", 55],
      ["site-a", 80],
      ["site-c", 90],
    ]);
    // Weeks start on Monday: 2026-11-30 (c, d) and 2026-12-07 (a, b).
    expect(quality.weekly).toEqual([
      { key: "2026-11-30", label: "30/11", value: 65 },
      { key: "2026-12-07", label: "07/12", value: 68 },
    ]);
  });

  it("counts each site once, at the step its last review ended, with why (E64)", () => {
    const held = (check: string) => ({ checks: [check] });
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-28T10:00:00Z", "passed", { cascade: { stage: 1, stages: [{}] } }),
        report("b", "2026-12-28T10:00:00Z", "passed", {
          cascade: { stage: 3, stages: [held("overflow"), held("overflow"), {}] },
        }),
        report("c", "2026-12-28T09:00:00Z", "needsAttention", {
          cascade: { stage: 4, stages: [held("overflow")] },
        }),
        report("c", "2026-12-28T11:00:00Z", "needsAttention", {
          clientFix: true,
          cascade: { stage: 4, stages: [held("minor-photo")] },
        }),
      ],
    });
    expect(quality.steps).toEqual([
      { step: "1", sites: 1, checks: [] },
      { step: "2", sites: 0, checks: [] },
      { step: "3", sites: 1, checks: [{ check: "overflow", count: 1 }] },
      { step: "client", sites: 1, checks: [{ check: "minor-photo", count: 1 }] },
      { step: "4", sites: 0, checks: [] },
    ]);
    // The client's own turn is not an incident.
    expect(quality.incidents.byCheck).toEqual([{ check: "outro", count: 1 }]);
  });

  it("buckets weeks in São Paulo time and keeps empty weeks as gaps", () => {
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        // Monday 01:00 UTC is still Sunday 22:00 in São Paulo: the week of 2026-11-23.
        report("a", "2026-11-30T01:00:00Z", "passed", { agentScore: 70 }),
        report("b", "2026-12-08T10:00:00Z", "passed", { agentScore: 90 }),
      ],
    });
    expect(quality.weekly).toEqual([
      { key: "2026-11-23", label: "23/11", value: 70 },
      { key: "2026-11-30", label: "30/11", value: null },
      { key: "2026-12-07", label: "07/12", value: 90 },
    ]);
  });

  it("lists each site once among the lowest, by its lowest review", () => {
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-08T10:00:00Z", "changesNeeded", { agentScore: 50 }),
        report("a", "2026-12-08T11:00:00Z", "passed", { agentScore: 75 }),
        report("b", "2026-12-08T12:00:00Z", "passed", { agentScore: 60 }),
      ],
    });
    expect(quality.lowest.map((item) => [item.subdomain, item.score])).toEqual([
      ["site-a", 50],
      ["site-b", 60],
    ]);
  });

  it("groups the review's incidents by the first blocking check, others as 'outro'", () => {
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-08T10:00:00Z", "needsAttention", {
          findings: [
            { check: "contrast", severity: "low" },
            { check: "overflow", severity: "high", blocking: true },
          ],
        }),
        report("b", "2026-12-09T10:00:00Z", "needsAttention", { findings: [] }),
        report("c", "2026-12-09T11:00:00Z", "passed", { findings: [] }),
      ],
    });
    expect(quality.incidents.byCheck).toEqual([
      { check: "outro", count: 1 },
      { check: "overflow", count: 1 },
    ]);
    expect(quality.incidents.latest.map((item) => [item.subdomain, item.check])).toEqual([
      ["site-b", "outro"],
      ["site-a", "overflow"],
    ]);
  });

  it("counts the incidents held by the brand color or the logo check (E57)", () => {
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-08T10:00:00Z", "needsAttention", {
          findings: [
            { check: "overflow", severity: "high", blocking: true },
            { check: "brand-color", severity: "high", blocking: true },
          ],
        }),
        report("b", "2026-12-09T10:00:00Z", "needsAttention", {
          findings: [{ check: "logo-header", severity: "high", blocking: true }],
        }),
        report("c", "2026-12-09T11:00:00Z", "needsAttention", {
          findings: [{ check: "brand-color", severity: "high" }],
        }),
        report("d", "2026-12-09T12:00:00Z", "passed", {
          findings: [{ check: "logo-header", severity: "high", blocking: true }],
        }),
      ],
    });
    expect(quality.incidents.brand).toEqual({ brandColor: 1, logoHeader: 1 });
  });

  it("counts the incidents held by the hero and footer checks of E58", () => {
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-16T10:00:00Z", "needsAttention", {
          findings: [
            { check: "hero-extra-text", severity: "high", blocking: true },
            { check: "footer-font", severity: "high", blocking: true },
          ],
        }),
        report("a", "2026-12-16T10:05:00Z", "needsAttention", {
          findings: [{ check: "hero-extra-text", severity: "high", blocking: true }],
        }),
        report("b", "2026-12-16T11:00:00Z", "needsAttention", {
          findings: [{ check: "hero-scrim-contrast", severity: "high", blocking: true }],
        }),
        report("c", "2026-12-16T12:00:00Z", "passed", {
          findings: [{ check: "footer-font", severity: "high", blocking: true }],
        }),
      ],
    });
    expect(quality.incidents.look).toEqual({
      heroExtraText: 1,
      heroScrimContrast: 1,
      footerFont: 1,
    });
  });

  it("counts each held site once, however many reports the cascade wrote (E57)", () => {
    const held = { findings: [{ check: "brand-color", severity: "high", blocking: true }] };
    const quality = summarizeAiQuality({
      ...empty,
      reports: [
        report("a", "2026-12-08T10:00:00Z", "needsAttention", held),
        report("a", "2026-12-08T10:05:00Z", "needsAttention", held),
        report("b", "2026-12-09T10:00:00Z", "needsAttention", held),
      ],
    });
    expect(quality.incidents.brand).toEqual({ brandColor: 2, logoHeader: 0 });
  });

  it("counts variety over the directions shown, as the taste regression does", () => {
    const quality = summarizeAiQuality({
      ...empty,
      directions: [
        {
          siteId: "a",
          direction: "fiel-a-marca",
          identity: identity("h1"),
        },
        {
          siteId: "a",
          direction: "evolucao",
          identity: identity("h2"),
        },
        {
          siteId: "b",
          direction: "contraste",
          identity: identity("h2"),
        },
        {
          siteId: "b",
          direction: "evolucao",
          identity: identity("h3"),
        },
      ],
    });
    expect(quality.variety.directions).toBe(4);
    expect(quality.variety.heroes).toBe(3);
  });

  it("counts variety exactly as the taste regression's varietyReport does", () => {
    const full = (
      hero: string,
      font: string,
      accent: string,
      layouts?: object,
      piece?: string,
    ) => ({
      ...identity(hero),
      fontPair: font,
      palette: { primary: "#1f3a5f", accent },
      typeScale: "1.25",
      sectionVariants: { sobre: `sobre-${hero}` },
      ...(layouts ? { layouts } : {}),
      ...(piece ? { ornamentPiece: { fingerprint: piece } } : {}),
    });
    const identities = [
      full("h1", "f1", "#d9822b"),
      full(
        "h1",
        "f2",
        "#2b7ad9",
        { servicos: { arrangement: "grid", columns: 3, look: "cards" } },
        "p1",
      ),
      full(
        "h2",
        "f1",
        "#d9822b",
        { servicos: { arrangement: "list", columns: 1, look: "plain" } },
        "p1",
      ),
    ];
    const quality = summarizeAiQuality({
      ...empty,
      directions: identities.map((item, index) => ({
        siteId: `s${index}`,
        direction: "evolucao",
        identity: item,
      })),
    });
    const report = varietyReport(
      identities.map((item, index) => ({
        family: `f${index}`,
        directions: [{ id: "evolucao", identity: item, features: {} } as never],
      })),
    );
    expect(quality.variety).toMatchObject({
      directions: report.directions,
      heroes: report.distinct.heroes,
      compositions: report.distinct.compositions,
      fontPairs: report.distinct.fontPairs,
      palettes: report.distinct.palettes,
      structures: report.layouts.structures,
      arrangements: report.layouts.arrangements,
      pieces: report.pieces.distinct,
    });
  });

  it("lists the variants clients pushed up and down, as numbers", () => {
    const row = (ref: string, weight: number | string) => ({
      kind: "variant",
      ref,
      weight,
      suggested: 9,
      chosen: 3,
      redone: 1,
      approved: 2,
      updated_at: "2026-12-10T06:27:00Z",
    });
    const quality = summarizeAiQuality({
      ...empty,
      learned: [row("a", "1.40"), row("b", 0.6), row("c", 1), row("d", 1.9), row("e", "0.80")],
    });
    expect(quality.learned.up.map((item) => [item.ref, item.weight])).toEqual([
      ["d", 1.9],
      ["a", 1.4],
    ]);
    expect(quality.learned.down.map((item) => [item.ref, item.weight])).toEqual([
      ["b", 0.6],
      ["e", 0.8],
    ]);
    expect(quality.learned.updatedAt).toBe("2026-12-10T06:27:00Z");
    expect(quality.learned.rows).toBe(5);
  });

  it("reads an evaluator run, a partial one included", () => {
    const quality = summarizeAiQuality({
      ...empty,
      evalRuns: [
        {
          created_at: "2026-12-11T10:00:00Z",
          spent_usd: "4.2000",
          stopped: false,
          report: { capUsd: 15, recommendation: { copy: "claude-sonnet-5-5" } },
        },
        { created_at: "2026-12-10T10:00:00Z", spent_usd: 1, stopped: true, report: {} },
      ],
    });
    expect(quality.evalRuns).toEqual([
      {
        createdAt: "2026-12-11T10:00:00Z",
        spentUsd: 4.2,
        capUsd: 15,
        stopped: false,
        recommendation: { copy: "claude-sonnet-5-5" },
      },
      {
        createdAt: "2026-12-10T10:00:00Z",
        spentUsd: 1,
        capUsd: null,
        stopped: true,
        recommendation: {},
      },
    ]);
  });
});
