import { readFileSync } from "node:fs";
import { personalities } from "@brotasites/catalog";
import type { SiteConfig } from "@brotasites/schema/v1.2";
import { siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { footerPlan, footerStyle } from "../src/v12/lib/footer";
import { whatsappHref } from "../src/v12/lib/links";
import { asV12 } from "../src/v13/nav";

const example = asV12(
  siteConfig13Schema.parse(
    JSON.parse(
      readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
    ),
  ),
);
const pages = [
  { label: "Início", href: "/" },
  { label: "Cardápio", href: "/cardapio/" },
];

function changed(change: (config: SiteConfig) => void): SiteConfig {
  const config = structuredClone(example);
  change(config);
  return config;
}

const seeds = Array.from({ length: 200 }, (_, index) => `seed-${index}`);

describe("footerStyle", () => {
  it("gives the same style for the same identity", () => {
    expect(footerStyle("ousado", "abc")).toBe(footerStyle("ousado", "abc"));
  });

  it("keeps each personality to its two styles, and both appear", () => {
    const allowed = {
      elegante: ["centered", "columns"],
      acolhedor: ["columns", "compact"],
      moderno: ["giant", "compact"],
      ousado: ["giant", "columns"],
      robusto: ["giant", "columns"],
    } as const;
    for (const personality of personalities) {
      const seen = new Set(seeds.map((seed) => footerStyle(personality, seed)));
      expect([...seen].sort()).toEqual([...allowed[personality]].sort());
    }
  });

  it("reaches all four styles", () => {
    const seen = new Set(
      personalities.flatMap((personality) => seeds.map((seed) => footerStyle(personality, seed))),
    );
    expect([...seen].sort()).toEqual(["centered", "columns", "compact", "giant"]);
  });
});

describe("footerPlan", () => {
  it("lays out the example's facts", () => {
    const plan = footerPlan(example, { siteMap: pages, closingCall: true });
    expect(plan.tagline).toBe("Pão quentinho todo dia");
    expect(plan.social).toEqual([
      {
        icon: "instagram",
        label: "Instagram de Padaria do Zé",
        href: "https://www.instagram.com/padariadoze",
      },
    ]);
    expect(plan.contact.map((item) => [item.icon, item.label])).toEqual([
      ["chat", "(35) 99999-0000"],
      ["phone", "(35) 3555-0000"],
      ["mail", "contato@padariadoze.com.br"],
    ]);
    expect(plan.contact[0]).toMatchObject({ href: whatsappHref("5535999990000"), external: true });
    expect(plan.address?.line).toContain("Santa Rita do Sapucaí - MG");
    expect(plan.address?.href).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//);
    expect(plan.hours?.rows.length).toBeGreaterThan(0);
    expect(plan.hours?.summary).toBeNull();
    expect(plan.siteMap).toEqual(pages);
    expect(plan.band).toBeNull();
  });

  it("shows only the address when the business gave no other contact", () => {
    const config = changed((c) => {
      c.business.contact = {};
    });
    const plan = footerPlan(config, { siteMap: pages, closingCall: true });
    expect(plan.contact).toEqual([]);
    expect(plan.address).not.toBeNull();
  });

  it("lists the service area instead of directions without a fixed address", () => {
    const config = changed((c) => {
      c.business.address.hasFixedAddress = false;
      c.business.serviceArea = ["Centro", "Vila Nova"];
    });
    const plan = footerPlan(config, { siteMap: pages, closingCall: true });
    expect(plan.address).toBeNull();
    expect(plan.area).toBe("Atendemos: Centro e Vila Nova");
    expect(footerPlan(example, { siteMap: pages, closingCall: true }).area).toBeNull();
  });

  it("drops the site map of a one-page site", () => {
    const plan = footerPlan(example, { siteMap: pages.slice(0, 1), closingCall: true });
    expect(plan.siteMap).toEqual([]);
  });

  it("summarises hours that are not a weekly schedule", () => {
    const config = changed((c) => {
      c.business.openingHours = { mode: "always", rules: [] } as never;
    });
    const plan = footerPlan(config, { siteMap: pages, closingCall: true });
    expect(plan.hours).toEqual({ rows: [], summary: "Aberto 24 horas" });
  });

  it("hides the hours when the client turned them off in the contact section", () => {
    const config = changed((c) => {
      for (const section of c.sections) {
        if (section.id === "contato") section.content.showHours = false;
      }
    });
    expect(footerPlan(config, { siteMap: pages, closingCall: true }).hours).toBeNull();
  });

  it("adds the call band only when the page has no closing call", () => {
    expect(footerPlan(example, { siteMap: pages, closingCall: true }).band).toBeNull();
    expect(footerPlan(example, { siteMap: pages, closingCall: false }).band).toEqual({
      href: whatsappHref("5535999990000"),
      external: true,
    });
  });

  it("names the professional registration when there is one", () => {
    expect(footerPlan(example, { siteMap: pages, closingCall: true }).registration).toBeNull();
    const config = changed((c) => {
      c.business.registration = { council: "CRO", number: "12345" } as never;
    });
    expect(footerPlan(config, { siteMap: pages, closingCall: true }).registration).toBe(
      "Registro profissional: CRO 12345",
    );
  });
});
