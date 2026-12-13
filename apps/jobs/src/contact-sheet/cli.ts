#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { aiProviderFromEnv } from "@brotasites/ai";
import { facts, slug } from "@brotasites/ai/evals";
import { type LogoPalette, logoHeader } from "@brotasites/catalog";
import { cleanImage } from "@brotasites/generator";
import { KEEP_NAMES_SHIM, reviewerAgentFromEnv, serveDir } from "@brotasites/reviewer";
import type { PhotoAnswer } from "@brotasites/schema/v1.2";
import { type Browser, chromium } from "@playwright/test";
import { MemoryStore } from "../memory-store.js";
import { JOB_KINDS, runJob } from "../pipeline.js";
import type { Screenshotter } from "../screenshots.js";
import { CHROMIUM_ARGS } from "../screenshots.js";
import { LOGO_CASES, type LogoCase, logoSvg } from "./logos.js";
import {
  draftForState,
  photosForState,
  SHEET_STATES,
  type SheetState,
  STATE_LABELS,
} from "./states.js";

// E56: the visual baseline. Every evaluation business goes through the real directions job in
// simulated mode (no API call) in four states, and each direction is photographed full page at
// phone and desktop widths (cut at 3000 px). One JPEG per business: a row per state, the three
// directions side by side, desktop and phone. Later PRs are compared against these sheets.
//
//   pnpm --filter @brotasites/jobs contact-sheet [--out docs/ai-evals/baseline-YYYY-MM-DD] [--only <slug>]
//
// E57 PR 6: `--logos` makes only the logo sheet (logos.jpg and logos.json): Padaria do Zé with good
// photos, once per synthetic logo case (contact-sheet/logos.ts), a row per case.

const MAX_HEIGHT = 3000;
const DESKTOP_W = 300;
const PHONE_W = 96;
const CELL_GAP = 12;
const CELL_H = Math.round((MAX_HEIGHT * DESKTOP_W) / 1280);
const COLUMN_W = DESKTOP_W + CELL_GAP + PHONE_W;
const LABEL_H = 44;
const PAD = 24;

/** The few sharp calls used here; sharp comes from Astro's install (no dependency of its own). */
interface SharpChain {
  metadata(): Promise<{ width?: number; height?: number }>;
  extract(region: { left: number; top: number; width: number; height: number }): SharpChain;
  resize(options: { width: number }): SharpChain;
  blur(sigma: number): SharpChain;
  jpeg(options: { quality: number; mozjpeg?: boolean }): SharpChain;
  png(): SharpChain;
  composite(layers: { input: Buffer; left: number; top: number }[]): SharpChain;
  toBuffer(): Promise<Buffer>;
}
type SharpFn = (
  input: Buffer | { create: { width: number; height: number; channels: 3; background: string } },
) => SharpChain;

const here = dirname(fileURLToPath(import.meta.url));
const jobsDir = resolve(here, "../..");
const templatesDir = realpathSync(join(jobsDir, "node_modules/@brotasites/templates"));
const sharp = createRequire(realpathSync(join(templatesDir, "node_modules/astro/package.json")))(
  "sharp",
) as SharpFn;
const fixtureAssets = join(templatesDir, "e2e/fixture-v12/assets");

const { values } = parseArgs({
  options: {
    out: {
      type: "string",
      default: `docs/ai-evals/baseline-${new Date().toISOString().slice(0, 10)}`,
    },
    only: { type: "string", multiple: true },
    logos: { type: "boolean", default: false },
  },
});

const escapeXml = (text: string) => text.replace(/[<>&"]/g, (char) => `&#${char.charCodeAt(0)};`);

function label(text: string, width: number, height: number, size = 18, weight = 600) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="0" y="${Math.round(height * 0.68)}" font-family="Inter, DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="#1c1917">${escapeXml(text)}</text></svg>`,
  );
}

/** Full-page shots at both widths, cut at MAX_HEIGHT, in the order they were taken. */
function fullPageShooter(): Screenshotter & { close(): Promise<void> } {
  let browser: Browser | undefined;
  const shoot: Screenshotter = async (distDir) => {
    const executablePath = process.env.PW_CHROMIUM;
    browser ??= await chromium.launch({
      args: CHROMIUM_ARGS,
      ...(executablePath ? { executablePath } : {}),
    });
    const server = await serveDir(distDir);
    const shots: { width: number; png: Buffer }[] = [];
    try {
      for (const viewport of [
        { width: 1280, height: 800 },
        { width: 390, height: 844 },
      ]) {
        const context = await browser.newContext({
          viewport,
          reducedMotion: "reduce",
          locale: "pt-BR",
        });
        try {
          await context.addInitScript(KEEP_NAMES_SHIM);
          const origin = new URL(server.url).origin;
          await context.route("**/*", (route) =>
            route.request().url().startsWith(origin) ? route.continue() : route.abort(),
          );
          const page = await context.newPage();
          await page.goto(server.url, { waitUntil: "load" });
          await page.evaluate(() => document.fonts.ready);
          // Lazy images below the fold never load in a full-page shot: load them all first.
          await page.evaluate(async () => {
            const images = Array.from(document.images);
            for (const image of images) image.loading = "eager";
            await Promise.all(
              images.map((image) =>
                image.complete
                  ? Promise.resolve()
                  : new Promise((done) => {
                      image.addEventListener("load", done, { once: true });
                      image.addEventListener("error", done, { once: true });
                    }),
              ),
            );
          });
          const height = await page.evaluate(() => document.documentElement.scrollHeight);
          shots.push({
            width: viewport.width,
            png: await page.screenshot({
              type: "png",
              fullPage: true,
              clip: { x: 0, y: 0, width: viewport.width, height: Math.min(height, MAX_HEIGHT) },
            }),
          });
        } finally {
          await context.close();
        }
      }
    } finally {
      await server.close();
    }
    return shots;
  };
  return Object.assign(shoot, {
    async close() {
      await browser?.close();
    },
  });
}

interface Cell {
  direction: string;
  personality: string;
  source: string;
  desktop: Buffer;
  phone: Buffer;
  /** E57 PR 6, logo sheet: what the smart logo decided for this direction. */
  logo?: {
    header: string;
    text: string;
    plate: string | null;
    source: string;
    fontMatch: { fontId: string; confidence: number } | null;
  };
}

async function photosFor(store: MemoryStore, siteId: string, state: SheetState) {
  const files = (await readdir(fixtureAssets)).sort();
  const answers: PhotoAnswer[] = [];
  for (const [index, photo] of photosForState(state, files).entries()) {
    const from = join(fixtureAssets, photo.file);
    let data: Buffer = await readFile(from);
    if (photo.weak) {
      // The same recipe as packages/templates/scripts/variant-states.mjs.
      const meta = await sharp(data).metadata();
      const width = meta.width ?? 1200;
      const height = meta.height ?? 800;
      data = await sharp(data)
        .extract({
          left: Math.round(width * 0.35),
          top: 0,
          width: Math.round(width * 0.6),
          height: Math.round(height * 0.7),
        })
        .resize({ width: 420 })
        .blur(1.2)
        .jpeg({ quality: 35 })
        .toBuffer();
    }
    const id = randomUUID();
    store.assets.set(id, {
      record: {
        id,
        bucket: "site-uploads",
        storagePath: `sheet/${siteId}/${photo.file}`,
        kind: "image",
      },
      data,
    });
    answers.push({ assetId: id, alt: "Foto do negócio", use: index === 0 ? "hero" : undefined });
  }
  return answers;
}

async function directionsFor(
  item: (typeof facts)[number],
  state: SheetState,
  screenshot: Screenshotter,
  logo?: LogoCase,
): Promise<Cell[]> {
  const store = new MemoryStore();
  const env = { AI_MODE: "simulated" };
  const deps = {
    store,
    ai: aiProviderFromEnv(env, {
      registry: store.registry,
      usage: store.usage,
      cache: store.cache,
    }),
    agent: reviewerAgentFromEnv(env),
    previews: { base: () => "/", upload: async () => {} },
    screenshot,
  };
  const siteId = randomUUID();
  let facts: Awaited<ReturnType<typeof cleanImage>>["logo"];
  async function withLogo(draft: ReturnType<typeof draftForState>) {
    if (!logo) return draft;
    const drawn = sharp(logoSvg(logo));
    const data =
      logo.format === "jpeg"
        ? await drawn.jpeg({ quality: 95 }).toBuffer()
        : await drawn.png().toBuffer();
    facts = (await cleanImage(data, { kind: "logo" })).logo;
    const id = randomUUID();
    store.assets.set(id, {
      record: { id, bucket: "site-uploads", storagePath: `sheet/${siteId}/logo`, kind: "logo" },
      data,
    });
    return { ...draft, brand: { ...draft.brand, logoAsset: id } };
  }
  store.sites.set(siteId, {
    id: siteId,
    ownerId: "sheet",
    status: "generating_directions",
    round: 0,
    subdomain: slug(item.name),
    approvedDirection: null,
    previewToken: null,
    draft: await withLogo(draftForState(item, state, await photosFor(store, siteId, state))),
    config: null,
  });
  store.enqueue(siteId, "directions");
  const job = await store.claimJob(JOB_KINDS);
  if (!job) throw new Error("No queued job");
  const outcome = await runJob(deps, job);
  if (outcome !== "done") throw new Error(`${item.name} (${state}): ${outcome}`);
  return store.directions
    .filter((direction) => direction.siteId === siteId)
    .map((direction) => {
      const [desktop, phone] = direction.screenshots.map((path) => {
        const data = store.renders.get(path);
        if (!data) throw new Error(`Missing render ${path}`);
        return Buffer.from(data);
      });
      if (!desktop || !phone) throw new Error(`${item.name}: missing screenshots`);
      const decided =
        facts && direction.identity.markStyle === "logo"
          ? logoHeader(facts, direction.identity.palette as LogoPalette)
          : undefined;
      return {
        direction: direction.direction,
        personality: direction.identity.personality,
        source: direction.source,
        desktop,
        phone,
        ...(logo
          ? {
              logo: {
                header: decided?.background ?? "sem logo no cabeçalho",
                text: decided?.text ?? "",
                plate: decided?.plate?.color ?? null,
                source: decided?.source ?? "none",
                fontMatch: direction.features.fontMatch
                  ? {
                      fontId: direction.features.fontMatch.fontId,
                      confidence: direction.features.fontMatch.confidence,
                    }
                  : null,
              },
            }
          : {}),
      };
    });
}

async function sheetOf(name: string, rows: [string, Cell[]][]): Promise<Buffer> {
  // The state labels fit 140 px; the logo cases are longer.
  const labelW = rows.some(([text]) => text.length > 12) ? 250 : 140;
  const width = PAD * 2 + labelW + 3 * COLUMN_W + 2 * PAD;
  const rowH = LABEL_H + CELL_H + PAD;
  const height = PAD + LABEL_H + rows.length * rowH;
  const layers: { input: Buffer; left: number; top: number }[] = [
    { input: label(name, width - 2 * PAD, LABEL_H, 26, 700), left: PAD, top: PAD },
  ];
  for (const [rowIndex, [state, cells]] of rows.entries()) {
    const top = PAD + LABEL_H + rowIndex * rowH;
    layers.push({
      input: label(state, labelW, LABEL_H, 18, 700),
      left: PAD,
      top: top + LABEL_H,
    });
    for (const [column, cell] of cells.entries()) {
      const left = PAD + labelW + column * (COLUMN_W + PAD);
      const title = `${cell.direction} · ${cell.personality}${cell.source === "engine" ? " (motor)" : ""}`;
      layers.push({ input: label(title, COLUMN_W, LABEL_H, 14, 600), left, top });
      const desktop = await sharp(cell.desktop)
        .resize({ width: DESKTOP_W })
        .extract({ left: 0, top: 0, width: DESKTOP_W, height: CELL_H })
        .toBuffer()
        .catch(() => sharp(cell.desktop).resize({ width: DESKTOP_W }).toBuffer());
      const phone = await sharp(cell.phone).resize({ width: PHONE_W }).toBuffer();
      const phoneMeta = await sharp(phone).metadata();
      const phoneCut =
        (phoneMeta.height ?? 0) > CELL_H
          ? await sharp(phone)
              .extract({ left: 0, top: 0, width: PHONE_W, height: CELL_H })
              .toBuffer()
          : phone;
      layers.push({ input: desktop, left, top: top + LABEL_H });
      layers.push({ input: phoneCut, left: left + DESKTOP_W + CELL_GAP, top: top + LABEL_H });
    }
  }
  return sharp({ create: { width, height, channels: 3, background: "#f5f5f4" } })
    .composite(layers)
    .jpeg({ quality: 62, mozjpeg: true })
    .toBuffer();
}

const out = resolve(values.out ?? "");
await mkdir(out, { recursive: true });
const shooter = fullPageShooter();
if (values.logos) {
  const item = facts.find((entry) => slug(entry.name) === "padaria-do-ze");
  if (!item) throw new Error("Padaria do Zé is not in the evaluation set");
  const rows: [string, Cell[]][] = [];
  try {
    for (const logo of LOGO_CASES) {
      console.log(`${logo.label}...`);
      rows.push([logo.label, await directionsFor(item, "good", shooter, logo)]);
    }
  } finally {
    await shooter.close();
  }
  await writeFile(join(out, "logos.jpg"), await sheetOf(`${item.name}: casos de logo`, rows));
  const report = rows.map(([caseLabel, cells], index) => ({
    case: LOGO_CASES[index]?.id,
    label: caseLabel,
    directions: cells.map((cell) => ({
      direction: cell.direction,
      personality: cell.personality,
      ...cell.logo,
    })),
  }));
  await writeFile(join(out, "logos.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\nFolha de logos em ${out}`);
  process.exit(0);
}
const only = new Set(values.only ?? []);
const index: { slug: string; name: string; family: string; states: Record<string, string[]> }[] =
  [];
try {
  for (const item of facts) {
    const itemSlug = slug(item.name);
    if (only.size > 0 && !only.has(itemSlug)) continue;
    const rows: [string, Cell[]][] = [];
    const states: SheetState[] = [];
    for (const state of SHEET_STATES) {
      console.log(`${item.name}: ${STATE_LABELS[state]}...`);
      rows.push([STATE_LABELS[state], await directionsFor(item, state, shooter)]);
      states.push(state);
    }
    await writeFile(join(out, `${itemSlug}.jpg`), await sheetOf(item.name, rows));
    index.push({
      slug: itemSlug,
      name: item.name,
      family: item.family,
      states: Object.fromEntries(
        rows.map(([, cells], row) => [
          states[row],
          cells.map((cell) => `${cell.direction}:${cell.personality}`),
        ]),
      ),
    });
  }
} finally {
  await shooter.close();
}
await writeFile(join(out, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
await writeFile(
  join(out, "index.html"),
  `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Folha de contato, linha de base</title>
<style>body{font-family:system-ui,sans-serif;margin:24px;background:#fafaf9;color:#1c1917}img{max-width:100%;height:auto;border:1px solid #e7e5e4}section{margin:0 0 48px}</style>
</head><body>
<h1>Folha de contato, linha de base</h1>
<p>${index.length} negócios × 3 direções × 4 estados (foto boa, foto fraca, sem foto, texto longo), desktop e celular, modo simulado.</p>
${index
  .map(
    (entry) =>
      `<section><h2>${escapeXml(entry.name)} <small>(${entry.family})</small></h2><a href="${entry.slug}.jpg"><img src="${entry.slug}.jpg" alt="Folha de contato de ${escapeXml(entry.name)}" loading="lazy"></a></section>`,
  )
  .join("\n")}
</body></html>
`,
);
console.log(`\n${index.length} folhas em ${out}`);
