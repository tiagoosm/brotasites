import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { aiProviderFromEnv } from "@brotasites/ai";
import { reviewerAgentFromEnv, serveDir } from "@brotasites/reviewer";
import type { Browser } from "@playwright/test";
import sharp from "sharp";
import { generateSites, kitBase } from "../blind-test/generate.js";
import type { MemoryStore } from "../memory-store.js";
import { type BusinessId, type PrototypeBusiness, photosDir } from "./businesses.js";

// The other half of the pairs (E64, step 6): the engine of today, whole, on the same businesses.
// Only pictures come back: the owner compares them without knowing which is which.

/** What one site of today's engine may cost at most (its own ceiling, config/limits.ts). */
export const CURRENT_WORST_USD = 2;

export interface CurrentSite {
  business: BusinessId;
  status: string;
  findings: string[];
  costUsd: number;
  /** The whole home page at 390 and 1280 px, WebP in base64. */
  pictures: { width: number; webp: string }[];
}

export async function pictureOf(browser: Browser, url: string, width: number): Promise<Buffer> {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "load" });
    await page.evaluate(async () => {
      for (const image of document.images) image.loading = "eager";
      await document.fonts.ready;
      await Promise.race([
        Promise.all([...document.images].map((image) => image.decode().catch(() => {}))),
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ]);
    });
    const png = await page.screenshot({ fullPage: true });
    // WebP holds at most 16,383 px a side.
    return await sharp(png)
      .resize({ height: 16_000, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
  } finally {
    await context.close();
  }
}

export async function currentSites(
  businesses: PrototypeBusiness[],
  browser: Browser,
  env: Record<string, string | undefined>,
): Promise<CurrentSite[]> {
  const out = await mkdtemp(join(tmpdir(), "current-"));
  try {
    let memory: MemoryStore | undefined;
    for (const { id, photos } of businesses) {
      await mkdir(join(out, "photos", id), { recursive: true });
      for (const [at, { file }] of photos.entries()) {
        // The kit reads the photos by name: the number keeps our order.
        await cp(join(photosDir(id), file), join(out, "photos", id, `${at + 1}-${file}`));
      }
    }
    const sites = await generateSites({
      out,
      businesses: businesses.map(({ id, facts }) => ({ slug: id, facts })),
      photosDir: join(out, "photos"),
      pick: (slug) => businesses.find((item) => item.id === slug)?.choice,
      deps: (store) => {
        memory = store;
        return {
          ai: aiProviderFromEnv(env, {
            registry: store.registry,
            usage: store.usage,
            cache: store.cache,
          }),
          agent: reviewerAgentFromEnv(env),
          screenshot: async () => [],
          log: () => {},
        };
      },
    });
    const calls = memory?.usage.calls ?? [];
    const costUsd = calls.reduce((sum, call) => sum + call.costUsd, 0) / sites.length;
    const results: CurrentSite[] = [];
    for (const site of sites) {
      const pictures: CurrentSite["pictures"] = [];
      const server = await serveDir(join(out, "generated", site.slug), kitBase(site.slug));
      try {
        for (const width of [390, 1280]) {
          const webp = await pictureOf(browser, server.url, width);
          pictures.push({ width, webp: webp.toString("base64") });
        }
      } finally {
        await server.close();
      }
      results.push({
        business: site.slug as BusinessId,
        status: site.status,
        findings: site.findings,
        costUsd,
        pictures,
      });
    }
    return results;
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}
