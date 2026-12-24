import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  families,
  iconForItem,
  planPages,
  type SiteConfig13,
  siteConfig13Schema,
  withFineFinish,
} from "../../src/v1.3/index.js";

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const foodIcons = ["bread", "cake", "coffee"];
const sectionOf = (config: SiteConfig13, id: string) =>
  config.sections.find((item) => item.id === id);

describe("fine finish (E63)", () => {
  it("names an item's icon from its words, accents and case aside", () => {
    expect(iconForItem("automotive", "Troca de ÓLEO", 0)).toBe("droplets");
    expect(iconForItem("beauty", "Corte feminino", 2)).toBe("scissors");
    expect(iconForItem("food", "Pão de queijo", 1)).toBe("bread");
    expect(iconForItem("pet-agro-institutions", "Tosa higiênica", 0)).toBe("scissors");
    expect(iconForItem("home-services", "Instalação elétrica", 0)).toBe("zap");
  });

  it("matches the start of a word, never the middle of another", () => {
    // "bolo" is a cake, "embolorado" is not.
    expect(iconForItem("food", "Bolo de cenoura", 0)).toBe("cake");
    expect(iconForItem("food", "Queijo embolorado", 0)).not.toBe("cake");
  });

  it("never gives a food icon to a business that does not sell food", () => {
    for (const family of families.filter((id) => id !== "food")) {
      for (let index = 0; index < 8; index += 1) {
        for (const name of ["Bolo e café", "Pão", "Serviço"]) {
          expect(foodIcons).not.toContain(iconForItem(family, name, index));
        }
      }
    }
  });

  it("marks the config and gives services icons of the business, still valid", () => {
    const config = structuredClone(example);
    config.business.family = "automotive";
    config.business.category = "oficina-mecanica";
    const fine = withFineFinish(config);
    expect(fine.design.finish).toBe("fine");
    const services = sectionOf(fine, "servicos");
    if (services?.id !== "servicos") throw new Error("no services");
    for (const item of services.content.items) expect(foodIcons).not.toContain(item.icon);
    expect(siteConfig13Schema.safeParse(fine).error?.message).toBeUndefined();
    expect(config.design.finish).toBeUndefined();
  });

  it("matches short words whole", () => {
    expect(iconForItem("events-creative", "Sombreiros", 0)).not.toBe("music");
    expect(iconForItem("events-creative", "Som para festas", 0)).not.toBe("sparkles");
    expect(iconForItem("retail", "Calçados femininos", 0)).toBe("shopping-bag");
    expect(iconForItem("home-services", "Instalação de quadros", 1)).toBe("wrench");
    expect(iconForItem("pet-agro-institutions", "Plantão 24 horas", 0)).toBe("heart");
  });

  it("gives a church or a bike shop nothing of a pet shop or a garage", () => {
    for (const index of [0, 1, 2]) {
      expect(iconForItem("pet-agro-institutions", "Missa de domingo", index)).not.toBe("paw-print");
      expect(iconForItem("automotive", "Montagem de bicicleta", index)).not.toBe("car");
    }
  });

  describe("an about that repeats the hero's line", () => {
    const repeated = (finish?: "fine") => {
      const config = structuredClone(example);
      config.design.finish = finish;
      config.pages = config.pages.filter((page) => page.id !== "sobre");
      const hero = sectionOf(config, "hero");
      const about = sectionOf(config, "sobre");
      if (hero?.id !== "hero" || about?.id !== "sobre") throw new Error("missing sections");
      about.enabled = true;
      about.content.image = undefined;
      about.content.text = "Corte feminino.";
      hero.content.subtitle = "corte feminino";
      return { config, about };
    };
    const modeOf = (config: SiteConfig13) =>
      planPages(config).find((item) => item.id === "sobre")?.mode;

    it("is left out of the plan, only with the fine finish, and keeps its text", () => {
      const { config, about } = repeated("fine");
      expect(modeOf(config)).toBe("hidden");
      expect(about.enabled).toBe(true);
      expect(modeOf(repeated().config)).toBe("anchor");
    });

    it("stays when it says more or the client wrote it", () => {
      const more = repeated("fine");
      more.about.content.text = "Corte feminino desde 1998, no centro.";
      expect(modeOf(more.config)).toBe("anchor");
      const edited = repeated("fine");
      edited.config.ai.userEditedFields = ["sections.sobre.content.text"];
      expect(modeOf(edited.config)).toBe("anchor");
    });

    it("stays when the page has a history of its own", () => {
      const { config } = repeated("fine");
      config.pages.push({
        id: "sobre",
        enabled: true,
        content: { history: "Tudo começou em casa. ".repeat(25), values: [], numbers: [] },
      } as unknown as SiteConfig13["pages"][number]);
      expect(modeOf(config)).toBe("page");
    });
  });
});
