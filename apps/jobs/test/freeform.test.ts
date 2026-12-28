import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { prepare, prototypeBusinesses, stressed } from "../src/freeform/businesses.js";
import { samplesPrompt, systemFor } from "../src/freeform/prompts.js";
import { CapReached, Purse, prototypePayload } from "../src/freeform/prototype.js";

// E64: the prototype's cap, payload, businesses and messages, without a browser.

const dir = mkdtempSync(join(tmpdir(), "freeform-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the cap", () => {
  it("counts what is running: two requests cannot pass it together", async () => {
    const purse = new Purse(1);
    let finish = () => {};
    const first = purse.spend(0.7, () => {
      return new Promise<{ value: string; costUsd: number }>((resolve) => {
        finish = () => resolve({ value: "a", costUsd: 0.2 });
      });
    });
    await expect(purse.spend(0.7, async () => ({ value: "b", costUsd: 0 }))).rejects.toThrow(
      CapReached,
    );
    finish();
    expect(await first).toBe("a");
    expect(purse.spentUsd).toBe(0.2);
    // Once stopped it stays stopped: the run ends instead of squeezing in small requests.
    await expect(purse.spend(0.1, async () => ({ value: "c", costUsd: 0 }))).rejects.toThrow();
  });

  it("only goes down from US$ 20", () => {
    expect(prototypePayload({}).capUsd).toBe(20);
    expect(() => prototypePayload({ capUsd: 21 })).toThrow(/at most 20/);
    expect(() => prototypePayload({ capUsd: Number.NaN })).toThrow();
    expect(() => prototypePayload({ model: "claude-unknown" })).toThrow(/model/);
    expect(() => prototypePayload({ arms: ["x" as "skills-api"] })).toThrow(/arms/);
  });
});

describe("a copy of an existing site", () => {
  const siteId = "22222222-2222-4222-8222-222222222222";
  it("goes alone, in one arm", () => {
    expect(prototypePayload({ siteId, capUsd: 3 })).toMatchObject({
      siteId,
      businesses: [],
      arms: ["skills-texto"],
      capUsd: 3,
    });
    expect(() => prototypePayload({ siteId: "../x" })).toThrow(/siteId/);
    expect(() => prototypePayload({ siteId, businesses: ["cafe"] })).toThrow(/without/);
    expect(() => prototypePayload({ siteId, choice: "x" as "contraste" })).toThrow(/choice/);
  });
});

describe("the businesses and the messages", () => {
  it("are valid sites, one without photos, with difficult versions", async () => {
    for (const business of prototypeBusinesses()) {
      const prepared = await prepare(business, join(dir, business.id));
      expect(prepared.photos.size).toBe(business.photos.length);
      expect(stressed(prepared)).toHaveLength(business.photos.length > 0 ? 3 : 2);
      const prompt = samplesPrompt(prepared);
      expect(prompt).toContain(business.facts.name);
      expect(prompt).toMatch(business.photos.length > 0 ? /photos attached/ : /no photos/);
    }
    expect(prototypeBusinesses().filter((item) => item.photos.length === 0)).toHaveLength(1);
  });

  it("give every arm the same contract; only the craft changes", () => {
    const plain = systemFor("sem-skills");
    expect(systemFor("skills-api").startsWith(plain)).toBe(true);
    expect(systemFor("skills-texto").startsWith(plain)).toBe(true);
    expect(plain).not.toContain("<skill");
    expect(systemFor("skills-texto")).toContain('<skill name="art-direction">');
  });
});
