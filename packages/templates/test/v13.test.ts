import { readFileSync } from "node:fs";
import { planPages, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { asV12, navItems, pageHref, siteMapItems } from "../src/v13/nav";

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const plan = planPages(example);

describe("navbar", () => {
  it("links pages by path and anchors by hash on the home page", () => {
    const items = navItems(plan, "inicio", "/");
    // At most 6 items: the home page, the pages, then anchors in order, contact always last.
    expect(items.map((item) => [item.label, item.href])).toEqual([
      ["Início", "/"],
      ["Cardápio", "/cardapio/"],
      ["Sobre", "#sobre"],
      ["Serviços", "#servicos"],
      ["Galeria", "#galeria"],
      ["Contato", "#contato"],
    ]);
    expect(items.find((item) => item.current)?.label).toBe("Início");
  });

  it("points anchors back to the home page from a subpage, under the base path", () => {
    const items = navItems(plan, "cardapio", "/n/");
    expect(items.find((item) => item.label === "Sobre")?.href).toBe("/n/#sobre");
    expect(items.find((item) => item.label === "Cardápio")).toMatchObject({
      href: "/n/cardapio/",
      current: true,
    });
  });

  it("keeps hidden kinds out of the navbar and the site map", () => {
    expect(navItems(plan, "inicio", "/").some((item) => item.label === "Depoimentos")).toBe(false);
    expect(siteMapItems(plan, "/").map((item) => item.href)).toEqual(["/", "/cardapio/"]);
  });

  it("builds a page path only from a known id", () => {
    expect(pageHref("cardapio", "/")).toBe("/cardapio/");
    expect(pageHref("inicio", "/n/")).toBe("/n/");
  });
});

describe("asV12", () => {
  it("gives the 1.2 components the fields they know", () => {
    const config = asV12(example);
    expect(config.schemaVersion).toBe("1.2");
    expect(config.navigation).toEqual({ sticky: true, ctaLabel: "Pedir pelo WhatsApp" });
    expect("pages" in config).toBe(false);
  });
});
