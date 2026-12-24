import { readFileSync } from "node:fs";
import type { DesignFeatures } from "@brotasites/engine";
import { isNameHero, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { forDirection } from "../src/name-hero.js";

// E58 PR 2: only directions drawn since the name hero (features.nameHero) get it, so an
// approved site never changes on a rebuild.

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const features = (extra: Partial<DesignFeatures> = {}) =>
  ({ personality: "acolhedor", ...extra }) as DesignFeatures;

describe("name hero by direction", () => {
  it("leaves a direction without the marker as it was", () => {
    expect(forDirection(example, features())).toEqual(example);
  });

  it("gives a marked direction the name and the line", () => {
    const config = forDirection(example, features({ nameHero: true }));
    expect(isNameHero(config)).toBe(true);
    const hero = config.sections.find((section) => section.id === "hero");
    expect(hero?.content).toMatchObject({ title: example.business.name });
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });

  it("marks the titles to fit only on a direction with the marker (E60)", () => {
    expect(forDirection(example, features({ nameHero: true })).design.titles).toBeUndefined();
    const config = forDirection(example, features({ fitTitles: true }));
    expect(config.design.titles).toBe("fit");
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });

  it("gives the fine finish only to a direction with the marker (E63)", () => {
    const old = features({ nameHero: true, fitTitles: true });
    expect(forDirection(example, old).design.finish).toBeUndefined();
    const config = forDirection(example, features({ fineFinish: true }));
    expect(config.design.finish).toBe("fine");
    expect(siteConfig13Schema.safeParse(config).success).toBe(true);
  });
});
