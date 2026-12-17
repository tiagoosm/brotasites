import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildStaticSite,
  photoFrame,
  SYNTHETIC_PHOTOS,
  type SyntheticPhotoName,
  syntheticPhoto,
} from "@brotasites/generator";
import { immersivePhotoOf, withNameHero } from "@brotasites/schema/v1.3";
import { templatesRoot } from "@brotasites/templates";
import { afterAll, describe, expect, it } from "vitest";
import { checkInBrowser } from "../../src/index.js";

// E58 PR 3: the immersive hero on six synthetic photos (bright, dark, busy, square, subject on
// the left, portrait), in a light and a dark theme. The scrim measured at build keeps every line
// at 4.5:1 or more on the rendered page; a scrim forced too weak is caught and blocks.
// IMMERSIVE_SHOTS=<dir> saves the home at 360 and 1280 px for a person to look at.

const dark = {
  background: "#14161A",
  surface: "#1F2228",
  text: "#F5F1E8",
  textMuted: "#C9C2B5",
  primary: "#E0A458",
  onPrimary: "#14161A",
  accent: "#E0A458",
};

const dirs: string[] = [];
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function buildImmersive(
  name: SyntheticPhotoName,
  theme: "light" | "dark",
  forceScrim?: number,
) {
  const work = await mkdtemp(join(tmpdir(), "brotasites-immersive-"));
  dirs.push(work);
  const site = join(work, "site");
  await cp(join(templatesRoot, "e2e/fixture-v13"), site, { recursive: true });
  const configPath = join(site, "site-config.json");
  let config = JSON.parse(await readFile(configPath, "utf8"));
  const hero = config.sections.find((section: { id: string }) => section.id === "hero");
  const photo = await syntheticPhoto(name);
  await writeFile(join(site, "assets", `${hero.content.image.assetId}.jpg`), photo);
  config.design.identity.heroVariant = "hero-immersive";
  if (theme === "dark") config.design.identity.palette = dark;
  config = withNameHero(config);
  const palette = config.design.identity.palette;
  const measured = immersivePhotoOf(palette, await photoFrame(photo));
  expect(measured).toBeDefined();
  config.design.heroPhoto = forceScrim ? { ...measured, scrim: forceScrim } : measured;
  await writeFile(configPath, JSON.stringify(config));
  const dist = join(work, "dist");
  const result = await buildStaticSite(configPath, dist);
  expect(result.ok, result.log).toBe(true);
  const html = await readFile(join(dist, "index.html"), "utf8");
  return { dist, html };
}

const heroProblems = new Set([
  "hero-scrim-contrast",
  "hero-text-area",
  "hero-first-screen",
  "hero-extra-text",
  "overflow",
  "cut-off-text",
  "touch-target",
]);

describe("immersive hero build", () => {
  for (const name of SYNTHETIC_PHOTOS) {
    for (const theme of ["light", "dark"] as const) {
      it(`${name} on a ${theme} theme`, { timeout: 240_000 }, async () => {
        const { dist, html } = await buildImmersive(name, theme);
        expect(html).toContain("hc-immersive");
        expect(html).toContain('fetchpriority="high"');
        expect(html).toMatch(/srcset="[^"]+ 480w/);
        const result = await checkInBrowser(dist, { widths: [360, 1280] });
        expect(result.findings.filter((finding) => heroProblems.has(finding.check))).toEqual([]);
        const shots = process.env.IMMERSIVE_SHOTS;
        if (shots) {
          for (const shot of result.screenshots.filter((item) => item.path === "/")) {
            await writeFile(join(shots, `${name}-${theme}-${shot.width}.png`), shot.png);
          }
        }
      });
    }
  }

  it("blocks a scrim too weak for the photo", { timeout: 240_000 }, async () => {
    // Light text over a bright photo with the weakest scrim: about 3:1.
    const { dist } = await buildImmersive("bright-wide", "dark", 0.45);
    const result = await checkInBrowser(dist, { widths: [360] });
    expect(result.findings.map((finding) => finding.check)).toContain("hero-scrim-contrast");
  });
});
