import { variants } from "@brotasites/catalog";
import { drawDirections } from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import { engineInputOf, facts } from "../src/evals/businesses.js";
import { drawnSites, varietyReport } from "../src/evals/variety.js";

describe("variety report (E56 PR 6a)", () => {
  const inputs = facts.slice(0, 6).map((item) => engineInputOf(item));
  const sites = drawnSites(inputs, (input) => drawDirections(input, variants));
  const report = varietyReport(sites);

  it("counts every round of every business", () => {
    expect(report.sites).toBe(18);
    expect(report.directions).toBe(54);
    expect(report.distinct.fontPairs).toBeGreaterThan(5);
    expect(report.distinct.compositions).toBeGreaterThan(30);
  });

  it("keeps each tuning key inside the schema's bounds and actually spreads it", () => {
    expect(report.tuning).not.toBeNull();
    const tuning = report.tuning as NonNullable<typeof report.tuning>;
    expect(tuning.density.min).toBeGreaterThanOrEqual(0.8);
    expect(tuning.density.max).toBeLessThanOrEqual(1.2);
    expect(tuning.motion.max - tuning.motion.min).toBeGreaterThan(0.2);
    expect(report.distinct.tunings).toBe(54);
  });

  it("scores directions without tuning (an older engine)", () => {
    const old = sites.map((site) => ({
      ...site,
      directions: site.directions.map(({ identity: { tuning: _drop, ...identity }, ...rest }) => ({
        ...rest,
        identity,
      })),
    }));
    const before = varietyReport(old);
    expect(before.tuning).toBeNull();
    expect(before.distinct.tunings).toBe(1);
  });
});
