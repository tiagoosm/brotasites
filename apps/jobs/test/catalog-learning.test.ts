import { describe, expect, it } from "vitest";
import { type LearningRows, runCatalogLearning, signalsFrom } from "../src/catalog-learning.js";
import { MemoryStore } from "../src/memory-store.js";

const direction = (id: string, siteId: string, round: number, hero: string, key = `k-${id}`) => ({
  id,
  siteId,
  round,
  identity: { heroVariant: hero, sectionVariants: { sobre: "sobre-a", servicos: undefined } },
  compositionKey: key,
});

describe("catalog learning (E56 PR 7)", () => {
  it("learns nothing from a direction the AI drew (E64)", () => {
    const rows: LearningRows = {
      directions: [direction("d1", "s1", 0, "hero-x", "drawn")],
      sites: [{ id: "s1", round: 0, approvedDirection: "d1", approvedAt: "2026-12-28" }],
    };
    expect(signalsFrom(rows)).toEqual([]);
  });

  it("counts shows, choices, redos and approvals per variant and composition", () => {
    const rows: LearningRows = {
      directions: [
        // Site 1 saw round 0, asked for more, chose in round 1 and approved the site.
        direction("d1", "s1", 0, "hero-x"),
        direction("d2", "s1", 0, "hero-y"),
        direction("d3", "s1", 1, "hero-x", "shared"),
        direction("d4", "s1", 1, "hero-z"),
        // Site 2 chose in round 0 and has not approved yet.
        direction("d5", "s2", 0, "hero-y", "shared"),
      ],
      sites: [
        { id: "s1", round: 1, approvedDirection: "d3", approvedAt: "2026-12-01T00:00:00Z" },
        { id: "s2", round: 0, approvedDirection: "d5", approvedAt: null },
      ],
    };
    const rowsOut = signalsFrom(rows);
    const of = (kind: string, ref: string) =>
      rowsOut.find((row) => row.kind === kind && row.ref === ref);
    expect(of("variant", "hero-x")).toMatchObject({
      suggested: 2,
      chosen: 1,
      redone: 1,
      approved: 1,
    });
    expect(of("variant", "hero-y")).toMatchObject({
      suggested: 2,
      chosen: 1,
      redone: 1,
      approved: 0,
    });
    expect(of("variant", "hero-z")).toMatchObject({
      suggested: 1,
      chosen: 0,
      redone: 0,
      approved: 0,
    });
    expect(of("variant", "sobre-a")).toMatchObject({
      suggested: 5,
      chosen: 2,
      redone: 2,
      approved: 1,
    });
    expect(of("composition", "shared")).toMatchObject({ suggested: 2, chosen: 2, approved: 1 });
    // Too few shows: still the neutral weight.
    expect(of("variant", "hero-x")?.weight).toBe(1);
    expect(of("variant", "sobre-a")?.weight).toBeGreaterThan(1);
  });

  it("leaves out a round the client is still deciding, or abandoned undecided", () => {
    const rowsOut = signalsFrom({
      directions: [
        direction("d1", "open", 0, "hero-open"),
        direction("d2", "gone", 0, "hero-gone"),
      ],
      sites: [{ id: "open", round: 0, approvedDirection: null, approvedAt: null }],
    });
    expect(rowsOut.find((row) => row.ref === "hero-open")).toBeUndefined();
    expect(rowsOut.find((row) => row.ref === "hero-gone")).toBeUndefined();
  });

  it("saves the weights, and the directions job reads the variants' back", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < 6; i++) {
      store.directions.push({
        ...direction(`d${i}`, `s${i}`, 0, "hero-loved"),
        direction: "evolucao",
        features: {} as never,
        source: "engine",
        screenshots: [],
        identity: { heroVariant: "hero-loved", sectionVariants: {} } as never,
      });
      store.learningSites.push({
        id: `s${i}`,
        round: 0,
        approvedDirection: `d${i}`,
        approvedAt: "2026-12-01T00:00:00Z",
      });
    }
    expect(await runCatalogLearning(store)).toBeGreaterThan(0);
    const weights = await store.catalogWeights();
    expect(weights.learned?.["hero-loved"]).toBe(2);
  });
});
