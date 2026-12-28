import { chromium } from "@playwright/test";
import { expect, it } from "vitest";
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
