import { type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import {
  applyCopy,
  type Copy,
  copyFields,
  copyFromConfig,
  copyInputFrom,
  copySchema,
  sourceTexts,
} from "../src/copy.js";
import { draftCopy } from "../src/draft.js";
import { config } from "./helpers.js";

const meta = { promptVersion: "p", playbookVersion: "b", modelId: "m" };

/** The eval bakery as a 1.3 site with a menu page and an empty brands page. */
function withMenu(edited: string[] = []): SiteConfig13 {
  const twelve = config();
  return siteConfig13Schema.parse({
    ...twelve,
    schemaVersion: "1.3",
    ai: { ...twelve.ai, userEditedFields: edited },
    pages: [
      {
        id: "cardapio",
        enabled: true,
        content: {
          title: "Cardápio",
          items: [
            { name: "Pão de queijo", price: "R$ 2,50", description: "Assado na hora" },
            { name: "Bolo de fubá" },
          ],
        },
      },
      { id: "marcas", enabled: false, content: { title: "Marcas", items: [] } },
    ],
  });
}

describe("copy per page (E56 PR 5b)", () => {
  it("asks for a title and an intro for each page that shows", () => {
    const site = withMenu();
    const shape = copySchema(site).shape as Record<string, unknown>;
    expect(Object.keys((shape.pages as { shape: object }).shape)).toEqual(["cardapio"]);
    expect("pages" in copySchema(config()).shape).toBe(false);
  });

  it("sends the page's items as data, never its prices", () => {
    const input = copyInputFrom(withMenu());
    expect(input.pages?.cardapio?.items).toEqual([
      { name: "Pão de queijo", description: "Assado na hora" },
      { name: "Bolo de fubá" },
    ]);
    expect(sourceTexts(input)).toContain("Assado na hora");
    expect(JSON.stringify(input.pages)).not.toContain("R$");
  });

  it("writes the page text and keeps what the client edited", () => {
    const site = withMenu(["pages.cardapio.content.title"]);
    const base = copyFromConfig(site);
    const copy: Copy = {
      ...base,
      seo: { ...base.seo, description: "Padaria de bairro." },
      pages: { cardapio: { title: "O que sai do forno", intro: "Tudo feito aqui." } },
    };
    expect(copyFields(copy)["pages.cardapio.content.intro"]).toBe("Tudo feito aqui.");
    const next = applyCopy(site, copy, meta) as SiteConfig13;
    const menu = next.pages.find((page) => page.id === "cardapio");
    expect(menu?.id === "cardapio" && menu.content.title).toBe("Cardápio");
    expect(menu?.id === "cardapio" && menu.content.intro).toBe("Tudo feito aqui.");
    expect(next.ai.generatedFields).toContain("pages.cardapio.content.intro");
    expect(siteConfig13Schema.safeParse(next).success).toBe(true);
  });

  it("drafts the page text from the client's own words without the AI", () => {
    const draft = draftCopy(copyInputFrom(withMenu()));
    expect(draft.pages).toEqual({ cardapio: { title: "Cardápio", intro: "" } });
    const next = applyCopy(withMenu(), draft, meta) as SiteConfig13;
    const menu = next.pages.find((page) => page.id === "cardapio");
    expect(menu?.id === "cardapio" && "intro" in menu.content).toBe(false);
  });
});
