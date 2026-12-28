import { MemoryCache } from "@brotasites/ai";
import { describe, expect, it } from "vitest";
import { ceilingWaitSeconds } from "../src/freeform/flow.js";
import { headOf } from "../src/freeform/site.js";
import { drawingFromEnv, Studio, siteEngine } from "../src/freeform/studio.js";
import { FakeSession } from "./freeform-fake.js";

// E64: the drawing engine's parts that need no browser (the whole path: test/e2e/drawn.test.ts).

describe("which engine", () => {
  it("draws only when asked to and with the real AI", () => {
    expect(siteEngine({ AI_MODE: "live", SITE_ENGINE: "drawn" })).toBe("drawn");
    expect(siteEngine({ AI_MODE: "live", SITE_ENGINE: "catalog" })).toBe("catalog");
    expect(siteEngine({ SITE_ENGINE: "drawn" })).toBe("catalog");
    expect(siteEngine({ AI_MODE: "live" })).toBe("drawn");
    expect(siteEngine({})).toBe("catalog");
    expect(() => siteEngine({ SITE_ENGINE: "other" })).toThrow(/SITE_ENGINE/);
  });

  it("reads the models and refuses an effort that does not exist", async () => {
    const deps = drawingFromEnv({});
    expect(deps.draw).toEqual({ modelId: "claude-opus-5-6", effort: "medium" });
    expect(deps.help).toEqual({ modelId: "claude-sonnet-5-6", effort: "medium" });
    expect(() => drawingFromEnv({ AI_EFFORT_DRAW: "huge" })).toThrow(/AI_EFFORT_DRAW/);
    const session = deps.open({ ...deps.draw, system: "" });
    await expect(session.send("x")).rejects.toThrow(/AI is off/);
  });
});

describe("the studio", () => {
  it("records every request and never pays twice for the same question", async () => {
    const calls: { task: string; usd: number }[] = [];
    const cache = new MemoryCache();
    const studio = () =>
      new Studio(
        {
          ...drawingFromEnv({}),
          open: (options) => new FakeSession(options),
        },
        { siteId: "s", accountId: "a" },
        async (usd, call) => {
          calls.push({ task: call.task, usd });
        },
        cache,
      );
    const first = studio();
    const answer = await first.ask("samples", "Draw three samples");
    expect([...answer.keys()]).toEqual(["fiel-a-marca", "evolucao", "contraste"]);
    expect(first.costUsd).toBeCloseTo(0.1);
    const again = studio();
    expect([...(await again.ask("samples", "Draw three samples")).keys()]).toHaveLength(3);
    expect(again.costUsd).toBe(0);
    expect(calls).toEqual([{ task: "directions", usd: 0.1 }]);
  });

  it("records what a failed request cost and keeps nothing of it", async () => {
    let recorded = 0;
    const cache = new MemoryCache();
    const studio = new Studio(
      {
        ...drawingFromEnv({}),
        open: (options) => new FakeSession(options, { down: () => true }),
      },
      { siteId: "s", accountId: "a" },
      async () => {
        recorded++;
      },
      cache,
    );
    await expect(studio.ask("home", "The client chose")).rejects.toThrow(/did not answer/);
    expect(recorded).toBe(1);
    expect(cache.size).toBe(0);
  });
});

it("waits until the day turns in São Paulo", () => {
  expect(ceilingWaitSeconds(new Date("2026-12-28T20:00:00Z"), 0)).toBe(7 * 3600 + 300);
  // 23:30 in São Paulo is already the 29th in UTC.
  expect(ceilingWaitSeconds(new Date("2026-12-29T02:30:00Z"), 0)).toBe(35 * 60);
});

it("keeps the search tags of the catalog's head, and none of its styles or scripts", () => {
  const { head, files } = headOf(
    `<html><head><meta charset="utf-8"><meta name="viewport" content="x"><title>Zé &amp; Cia</title>
<meta name="description" content="Pão"><link rel="canonical" href="https://a.b/"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/_astro/a.css"><link rel="preload" href="/fonts/a.woff2">
<meta property="og:image" content="https://a.b/_astro/foto.1a.jpg"><script type="module" src="/_astro/x.js"></script><script type="application/ld+json">{"@type":"Bakery"}</script></head><body></body></html>`,
    "/s/t/",
  );
  expect(files).toEqual(["_astro/foto.1a.jpg"]);
  for (const kept of ["Zé &amp; Cia", "canonical", "/s/t/favicon.svg", "ld+json", "Pão"])
    expect(head).toContain(kept);
  for (const gone of ["a.css", "x.js", "woff2", "viewport"]) expect(head).not.toContain(gone);
});
