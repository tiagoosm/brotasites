import { readFileSync } from "node:fs";
import { variants } from "@brotasites/catalog";
import { drawDirections, MemoryRegistry } from "@brotasites/engine";
import { MemoryAssetBank } from "../assets.js";
import { AiDirector } from "../director.js";
import { SimulatedModelClient } from "../simulated.js";
import { engineInputOf, facts } from "./businesses.js";
import { drawnSites, drawnSitesAsync, type VarietyReport, varietyReport } from "./variety.js";

// `pnpm --filter @brotasites/ai eval:variety [before.json]`: the variety of the engine's
// directions over the sample businesses, as a Markdown table. `before.json` holds sites drawn
// by an older engine (same shape as drawnSites), scored the same way for comparison. The last
// column (E56 PR 6b) is the simulated art director: the engine's choices plus layouts and
// motifs, with one shared bank of pieces, so it shows how often pieces are reused.

const before = process.argv[2]
  ? varietyReport(JSON.parse(readFileSync(process.argv[2], "utf8")))
  : undefined;
const inputs = facts.map((item) => engineInputOf(item));
const after = varietyReport(drawnSites(inputs, (input) => drawDirections(input, variants)));
const bank = new MemoryAssetBank();
let site = 0;
const simulated = varietyReport(
  await drawnSitesAsync(inputs, (input) =>
    new AiDirector({
      model: new SimulatedModelClient(),
      registry: new MemoryRegistry(),
      assets: bank,
    }).generateDirections({ siteId: `variety-${site++}`, input }),
  ),
);

const rows: [string, (report: VarietyReport) => string][] = [
  ["Sites (businesses × 3 rounds)", (r) => String(r.sites)],
  ["Directions", (r) => String(r.directions)],
  ["Distinct font pairs", (r) => String(r.distinct.fontPairs)],
  ["Distinct heroes", (r) => String(r.distinct.heroes)],
  ["Distinct palettes", (r) => String(r.distinct.palettes)],
  ["Distinct accent hues (30° buckets)", (r) => String(r.distinct.accentHues)],
  ["Distinct compositions", (r) => String(r.distinct.compositions)],
  ["Distinct tunings", (r) => String(r.distinct.tunings)],
  ["Same family, first directions: mean distance", (r) => r.sameFamily.mean.toFixed(2)],
  ["Same family, first directions: min distance", (r) => r.sameFamily.min.toFixed(2)],
  ["Directions with block layouts", (r) => String(r.layouts.directions)],
  ["Distinct section arrangements", (r) => String(r.layouts.arrangements)],
  ["Distinct page structures (hero, variants, layouts)", (r) => String(r.layouts.structures)],
  ["Directions with a generated piece", (r) => String(r.pieces.directions)],
  ["Distinct generated pieces", (r) => String(r.pieces.distinct)],
];
const head = before
  ? "| Measure | Before | Engine | Simulated art director |\n| --- | --- | --- | --- |"
  : "| Measure | Engine | Simulated art director |\n| --- | --- | --- |";
console.log(head);
for (const [label, value] of rows) {
  const cells = [...(before ? [value(before)] : []), value(after), value(simulated)];
  console.log(`| ${label} | ${cells.join(" | ")} |`);
}
if (after.tuning) {
  console.log("\n| Tuning key | Min | Max |\n| --- | --- | --- |");
  for (const [key, range] of Object.entries(after.tuning)) {
    console.log(`| ${key} | ${range.min.toFixed(2)} | ${range.max.toFixed(2)} |`);
  }
}
