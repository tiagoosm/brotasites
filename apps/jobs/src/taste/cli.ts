#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ART_DIRECTOR_PROMPT_VERSION, aiProviderFromEnv } from "@brotasites/ai";
import { edgeCases, type Facts, facts, niches, slug } from "@brotasites/ai/evals";
import { varietyReport } from "@brotasites/ai/evals/variety";
import {
  type BrowserResult,
  CRITIC_FINAL_PROMPT_VERSION,
  CRITIC_FIRST_PROMPT_VERSION,
  type Criteria,
  checkInBrowser,
  criticCriteria,
  type PolishCheck,
  SIMULATED_CRITIC_VERSION,
  SimulatedCritic,
  sitePages,
} from "@brotasites/reviewer";
import type { PhotoAnswer } from "@brotasites/schema/v1.2";
import { riskOf } from "@brotasites/schema/v1.2";
import { formToSiteConfig13, safeParseAnySiteConfig } from "@brotasites/schema/v1.3";
import { chromium } from "@playwright/test";
import { draftOf } from "../blind-test/businesses.js";
import { heroFirst } from "../contact-sheet/states.js";
import { MemoryStore } from "../memory-store.js";
import { JOB_KINDS, runJob } from "../pipeline.js";
import { CHROMIUM_ARGS } from "../screenshots.js";
import {
  aggregateFinish,
  aggregatePolish,
  catalogFingerprint,
  compareTaste,
  finishKey,
  type TasteReport,
  tasteMarkdown,
} from "./regression.js";

// E56 PR 7: the taste regression. Every evaluation business and niche, with good photos, goes
// through the real directions job in simulated mode (no API call); each direction is built,
// measured in the browser at 360 and 1280 px and scored by the simulated critic. The report is
// compared with the committed baseline; the run fails on a regression.
//
//   pnpm --filter @brotasites/jobs taste-regression [--out taste-report] [--update] [--only <slug>]

const here = dirname(fileURLToPath(import.meta.url));
const jobsDir = resolve(here, "../..");
const repoDir = resolve(jobsDir, "../..");
const templatesDir = realpathSync(join(jobsDir, "node_modules/@brotasites/templates"));
const fixtureAssets = join(templatesDir, "e2e/fixture-v12/assets");

const { values } = parseArgs({
  options: {
    out: { type: "string", default: join(repoDir, "taste-report") },
    baseline: { type: "string", default: join(repoDir, "docs/ai-evals/taste-baseline.json") },
    update: { type: "boolean", default: false },
    only: { type: "string", multiple: true },
  },
});

// Without a committed baseline the comparison would be the run against itself: a gate that
// always passes. Only --update writes one.
if (!values.update && !existsSync(resolve(values.baseline ?? ""))) {
  console.error(`No taste baseline at ${values.baseline}; run with --update and commit it.`);
  process.exit(1);
}

/** A uuid from the business's slug: the same business always draws the same directions. */
function siteIdOf(name: string): string {
  const hex = createHash("sha256").update(`taste|${name}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// The hero photo is the fixture's strong horizontal photo (heroFirst). Until E58 PR 3 the hero
// was the first file by name, a 256 px square PNG too small to be strong, so no direction could
// ever draw a hero that needs a strong photo (the immersive hero).

async function photosFor(store: MemoryStore, siteId: string): Promise<PhotoAnswer[]> {
  const files = heroFirst(await readdir(fixtureAssets));
  const answers: PhotoAnswer[] = [];
  for (const [index, file] of files.entries()) {
    const id = createHash("sha256").update(`${siteId}|${file}`).digest("hex");
    const assetId = `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
    store.assets.set(assetId, {
      record: {
        id: assetId,
        bucket: "site-uploads",
        storagePath: `taste/${siteId}/${file}`,
        kind: "image",
      },
      data: await readFile(join(fixtureAssets, file)),
    });
    answers.push({ assetId, alt: "Foto do negócio", use: index === 0 ? "hero" : undefined });
  }
  return answers;
}

interface Measured {
  result: BrowserResult;
  pages: { path: string; html: string }[];
}

const browser = await chromium.launch({
  args: CHROMIUM_ARGS,
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
});
const critic = new SimulatedCritic();

async function scoreBusiness(item: Facts) {
  const store = new MemoryStore();
  const env = { AI_MODE: "simulated" };
  const measured: Measured[] = [];
  const deps = {
    store,
    ai: aiProviderFromEnv(env, {
      registry: store.registry,
      usage: store.usage,
      cache: store.cache,
    }),
    agent: critic,
    log: (line: string) => console.error(line),
    previews: { base: () => "/", upload: async () => {} },
    // The job hands each built direction here; it is measured instead of photographed.
    screenshot: async (distDir: string) => {
      const result = await checkInBrowser(distDir, {
        browser,
        widths: [360, 1280],
        screenshotWidths: [],
        polish: { family: item.family },
      });
      const pages = await Promise.all(
        sitePages(distDir).map(async (page) => ({
          path: `/${page.path}`,
          html: await readFile(page.file, "utf8"),
        })),
      );
      measured.push({ result, pages });
      return [];
    },
  };
  const siteId = siteIdOf(item.name);
  // Only an edge case asks for no photo: the others keep the photos their baseline was made with.
  const noPhotos = edgeCases.includes(item) && item.photos === "none";
  const draft = draftOf(item, noPhotos ? [] : await photosFor(store, siteId));
  store.sites.set(siteId, {
    id: siteId,
    ownerId: "taste",
    status: "generating_directions",
    round: 0,
    subdomain: slug(item.name),
    approvedDirection: null,
    previewToken: null,
    draft,
    config: null,
  });
  store.enqueue(siteId, "directions");
  const job = await store.claimJob(JOB_KINDS);
  if (!job) throw new Error("No queued job");
  const outcome = await runJob(deps, job);
  if (outcome !== "done") throw new Error(`${item.name}: ${outcome}`);
  const directions = store.directions.filter((direction) => direction.siteId === siteId);
  const scored: { score: number; criteria: Criteria }[] = [];
  const finish: { key: string; score: number }[] = [];
  const problems: string[] = [];
  const polish: PolishCheck[][] = [];
  for (const [index, direction] of directions.entries()) {
    const shot = measured[index];
    if (!shot) throw new Error(`${item.name}: direction ${direction.direction} was not measured`);
    for (const finding of shot.result.findings) {
      if (finding.severity === "high") {
        problems.push(`${direction.direction}: ${finding.check}@${finding.where}`);
      }
    }
    polish.push(
      shot.result.metrics.flatMap((page) => (page.polish ?? []).map((issue) => issue.check)),
    );
    const parsed = safeParseAnySiteConfig(
      formToSiteConfig13(draft, { identity: direction.identity, round: 0 }),
    );
    if (!parsed.success) throw new Error(`${item.name}: invalid config for the critic`);
    const review = await critic.review({
      config: parsed.data,
      form: parsed.data,
      html: shot.pages[0]?.html ?? "",
      pages: shot.pages,
      screenshots: [],
      metrics: shot.result.metrics,
      risk: riskOf(item.category),
    });
    if (review.score === undefined || !review.criteria) throw new Error("No score");
    scored.push({ score: review.score, criteria: review.criteria });
    for (const entry of review.finish ?? []) {
      finish.push({ key: finishKey(direction.identity, entry), score: entry.score });
    }
  }
  return { directions, scored, problems, finish, polish };
}

const only = new Set(values.only ?? []);
const businesses: TasteReport["businesses"] = [];
const allCriteria: Criteria[] = [];
const sites: Parameters<typeof varietyReport>[0][number][] = [];
const finishEntries: { key: string; score: number }[] = [];
const polishEntries: PolishCheck[][] = [];
let highFindings = 0;
try {
  for (const item of [...facts, ...niches, ...edgeCases]) {
    const itemSlug = slug(item.name);
    if (only.size > 0 && !only.has(itemSlug)) continue;
    const { directions, scored, problems, finish, polish } = await scoreBusiness(item);
    finishEntries.push(...finish);
    polishEntries.push(...polish);
    const scores = scored.map((entry) => entry.score);
    businesses.push({
      slug: itemSlug,
      scores,
      mean: Math.round(scores.reduce((sum, value) => sum + value, 0) / Math.max(scores.length, 1)),
      ...(problems.length > 0 ? { problems } : {}),
    });
    allCriteria.push(...scored.map((entry) => entry.criteria));
    sites.push({
      family: item.family,
      directions: directions.map((direction) => ({
        id: direction.direction,
        identity: direction.identity,
        features: direction.features,
      })),
    });
    highFindings += problems.length;
    console.log(`${item.name}: ${scores.join(", ")}`);
  }
} finally {
  await browser.close();
}

const all = businesses.flatMap((item) => item.scores);
const variety = varietyReport(sites);
const report: TasteReport = {
  versions: {
    artDirector: ART_DIRECTOR_PROMPT_VERSION,
    criticFirst: CRITIC_FIRST_PROMPT_VERSION,
    criticFinal: CRITIC_FINAL_PROMPT_VERSION,
    simulatedCritic: SIMULATED_CRITIC_VERSION,
    catalog: catalogFingerprint(),
  },
  mean: Math.round(all.reduce((sum, value) => sum + value, 0) / Math.max(all.length, 1)),
  businesses,
  criteria: Object.fromEntries(
    criticCriteria.map((criterion) => [
      criterion,
      Math.round(
        allCriteria.reduce((sum, item) => sum + item[criterion], 0) /
          Math.max(allCriteria.length, 1),
      ),
    ]),
  ) as Criteria,
  variety: {
    structures: variety.layouts.structures,
    compositions: variety.distinct.compositions,
    heroes: variety.distinct.heroes,
    fontPairs: variety.distinct.fontPairs,
    palettes: variety.distinct.palettes,
    arrangements: variety.layouts.arrangements,
  },
  highFindings,
  ...aggregateFinish(finishEntries),
  polish: aggregatePolish(polishEntries),
};

const out = resolve(values.out ?? "taste-report");
await mkdir(out, { recursive: true });
const baselinePath = resolve(values.baseline ?? "");
if (values.update) {
  await writeFile(baselinePath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Baseline written to ${baselinePath}.`);
}
const baseline = JSON.parse(await readFile(baselinePath, "utf8")) as TasteReport;
const comparison = compareTaste(baseline, report);
await writeFile(join(out, "taste-report.json"), `${JSON.stringify(report, null, 2)}\n`);
await writeFile(join(out, "taste-report.md"), tasteMarkdown(report, comparison));
console.log(`Taste: mean ${report.mean}, ${highFindings} grave measured problems.`);
for (const note of comparison.notes) console.log(`note: ${note}`);
for (const failure of comparison.failures) console.error(`REGRESSION: ${failure}`);
process.exit(comparison.failures.length > 0 ? 1 : 0);
