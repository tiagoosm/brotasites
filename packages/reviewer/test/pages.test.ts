import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { checkConfig } from "../src/config-checks.js";
import { checkGates } from "../src/gates.js";
import { fixture } from "./helpers.js";

// E56 PR 5b: a 1.3 site goes through the same gates, page text included.

function withMenu(intro?: string, description?: string): SiteConfig13 {
  return siteConfig13Schema.parse({
    ...fixture(),
    schemaVersion: "1.3",
    pages: [
      {
        id: "cardapio",
        enabled: true,
        content: {
          title: "Cardápio",
          ...(intro ? { intro } : {}),
          items: [{ name: "Pão de queijo", ...(description ? { description } : {}) }],
        },
      },
    ],
  });
}

describe("pages in the review (E56 PR 5b)", () => {
  it("reads a 1.3 config and keeps its pages", () => {
    const checked = checkConfig(withMenu());
    expect(checked.config?.schemaVersion).toBe("1.3");
    expect(checked.config?.schemaVersion === "1.3" && checked.config.pages).toHaveLength(1);
  });

  it("catches a claim the AI put in a page intro", () => {
    const found = checkGates(withMenu("Pães sem glúten todo dia."), withMenu());
    expect(found.map((finding) => finding.check)).toContain("food-claim");
  });

  it("lets the client's own words on a page through", () => {
    const form = withMenu(undefined, "Receita sem glúten.");
    expect(checkGates(form, form)).toEqual([]);
  });

  it("forbids a health promise in a page item, whoever wrote it", () => {
    const site = withMenu(undefined, "Cura garantida da ansiedade.");
    const health = { ...site, business: { ...site.business, family: "health" as const } };
    expect(checkGates(health, health).map((finding) => finding.check)).toContain("promise");
  });

  it("counts the about page's history as the client's own words", () => {
    const site = withMenu();
    const about = siteConfig13Schema.parse({
      ...site,
      pages: [
        ...site.pages,
        {
          id: "sobre",
          enabled: true,
          content: { history: "Desde 1998 com pão sem glúten.", values: [], numbers: [] },
        },
      ],
    });
    expect(checkGates(about, about)).toEqual([]);
  });
});
