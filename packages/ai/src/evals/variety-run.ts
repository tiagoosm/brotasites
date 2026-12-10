import { readFileSync } from "node:fs";
import { variants } from "@brotasites/catalog";
import { drawDirections } from "@brotasites/engine";
import { engineInputOf, facts } from "./businesses.js";
import { drawnSites, type VarietyReport, varietyReport } from "./variety.js";

// `pnpm --filter @brotasites/ai eval:variety [before.json]`: the variety of the engine's
// directions over the sample businesses, as a Markdown table. `before.json` holds sites drawn
// by an older engine (same shape as drawnSites), scored the same way for comparison.

const before = process.argv[2]
  ? varietyReport(JSON.parse(readFileSync(process.argv[2], "utf8")))
  : undefined;
const after = varietyReport(
  drawnSites(
    facts.map((item) => engineInputOf(item)),
    (input) => drawDirections(input, variants),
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
];
const head = before
  ? "| Measure | Before | After |\n| --- | --- | --- |"
  : "| Measure | Now |\n| --- | --- |";
console.log(head);
for (const [label, value] of rows) {
  console.log(
    before ? `| ${label} | ${value(before)} | ${value(after)} |` : `| ${label} | ${value(after)} |`,
  );
}
if (after.tuning) {
  console.log("\n| Tuning key | Min | Max |\n| --- | --- | --- |");
  for (const [key, range] of Object.entries(after.tuning)) {
    console.log(`| ${key} | ${range.min.toFixed(2)} | ${range.max.toFixed(2)} |`);
  }
}
