import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { expect, it } from "vitest";
import {
  photosDir,
  prepare,
  prototypeBusinesses,
  type SiteReader,
} from "../../src/freeform/businesses.js";
import { type PrototypeDeps, runPrototype } from "../../src/freeform/prototype.js";
import { FakeSession } from "../freeform-fake.js";

// E64: the prototype from end to end in Chromium, with a model that costs nothing.

function deps(sessions: FakeSession[], broken?: string): PrototypeDeps {
  return {
    open: (options) => {
      const session = new FakeSession(options, broken ? { broken } : {});
      sessions.push(session);
      return session;
    },
    skills: async () => [{ skillId: "skill_1", version: "skver_1" }],
    browser: () =>
      chromium.launch({
        args: ["--disable-dev-shm-usage"],
        ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
      }),
    current: async () => [],
    site: () => {
      throw new Error("no site in this run");
    },
    log: () => {},
  };
}

it("draws samples, home and inner page, and fixes what the browser measured", async () => {
  const sessions: FakeSession[] = [];
  const run = await runPrototype(
    { businesses: ["cafe"], arms: ["skills-api"] },
    deps(sessions, "contraste"),
  );
  const [site] = run.sites;
  expect(site?.error).toBeUndefined();
  expect(site?.samples["fiel-a-marca"]?.problems).toEqual([[]]);
  // The broken button passes the edge: found, sent to the helper, measured again.
  expect(site?.samples.contraste?.problems[0]?.join()).toMatch(/overflow at 360/);
  expect(site?.samples.contraste).toMatchObject({ rounds: 1, passed: true });
  expect(site?.home?.problems).toEqual([[]]);
  expect(site?.firstScreenChange).toBeLessThan(0.005);
  expect(site?.inner).toMatchObject({ id: "cardapio", passed: true });
  expect(run.spentUsd).toBeCloseTo(0.4, 5);
  expect(sessions[0]?.options.skills).toEqual([{ skillId: "skill_1", version: "skver_1" }]);
});

it("draws a business without photos, and stops at the cap keeping what is done", async () => {
  const sessions: FakeSession[] = [];
  const run = await runPrototype(
    { businesses: ["oficina"], arms: ["sem-skills"], capUsd: 1.05 },
    deps(sessions),
  );
  expect(run.stopped).toBe(true);
  expect(run.spentUsd).toBeLessThanOrEqual(1.05);
  expect(run.sites[0]?.error).toMatch(/cap/);
  expect(run.sites[0]?.samples["fiel-a-marca"]?.passed).toBe(true);
});

it("draws a copy of an existing site, which is only read", async () => {
  const [cafe] = prototypeBusinesses();
  if (!cafe) throw new Error("no business");
  const made = await prepare(cafe, await mkdtemp(join(tmpdir(), "site-")));
  const logoId = "11111111-1111-4111-8111-111111111111";
  const logo = await sharp({
    create: { width: 600, height: 200, channels: 3, background: "#1C1B17" },
  })
    .composite([
      { input: { create: { width: 400, height: 80, channels: 3, background: "#F2A900" } } },
    ])
    .png()
    .toBuffer();
  const config = structuredClone(made.config);
  config.brand.logoAsset = logoId;
  const ids = [...made.photos.keys()];
  const reader = {
    loadSite: async () => ({ config }),
    listAssets: async () =>
      [...ids, logoId].map((id) => ({ id, bucket: "b", storagePath: id, kind: "image" })),
    downloadAsset: async ({ id }: { id: string }) =>
      id === logoId
        ? logo
        : await readFile(join(photosDir("cafe"), cafe.photos[ids.indexOf(id)]?.file as string)),
  } as unknown as SiteReader;

  const sessions: FakeSession[] = [];
  const run = await runPrototype(
    { siteId: "22222222-2222-4222-8222-222222222222", choice: "contraste" },
    { ...deps(sessions), site: () => reader },
  );
  const [site] = run.sites;
  expect(run.sites).toHaveLength(1);
  expect(site).toMatchObject({ business: "site", arm: "skills-texto", choice: "contraste" });
  expect(site?.error).toBeUndefined();
  expect(site?.home?.passed).toBe(true);
  expect(site?.inner).toMatchObject({ id: "cardapio", passed: true });
  const prompt = sessions[0]?.prompts[0] ?? "";
  expect(prompt).toMatch(/1\. photos\.0\.photo\n/);
  expect(prompt).toMatch(/6\. the logo, business\.logo; it has its own solid background/);
  expect(prompt).not.toContain("There is no logo");
  // Enough comes back to render it again: the five photos and the logo.
  expect(Object.keys(run.subject?.files ?? {})).toHaveLength(6);
});

it("keeps what was drawn when a check breaks", async () => {
  const sessions: FakeSession[] = [];
  const run = await runPrototype(
    { businesses: ["cafe"], arms: ["sem-skills"], samplesOnly: true },
    {
      ...deps(sessions),
      browser: async () => {
        const browser = await deps(sessions).browser();
        browser.newContext = () => Promise.reject(new Error("the browser broke"));
        return browser;
      },
    },
  );
  const [site] = run.sites;
  expect(site?.error).toMatch(/not measured/);
  expect(site?.samples["fiel-a-marca"]?.page?.main).toContain("abertura");
  // Nothing to fix in the drawing: no paid round.
  expect(site?.samples["fiel-a-marca"]).toMatchObject({ rounds: 0, passed: false });
  expect(run.spentUsd).toBeCloseTo(0.1, 5);
});
