import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  families,
  iconForItem,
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

  it("drops an about with no photo that only repeats the line of the hero", () => {
    const config = structuredClone(example);
    const hero = sectionOf(config, "hero");
    const about = sectionOf(config, "sobre");
    if (hero?.id !== "hero" || about?.id !== "sobre") throw new Error("missing sections");
    about.enabled = true;
    about.content.image = undefined;
    about.content.text = "Corte feminino.";
    hero.content.subtitle = "corte feminino";
    expect(sectionOf(withFineFinish(config), "sobre")?.enabled).toBe(false);
    about.content.text = "Corte feminino desde 1998, no centro.";
    expect(sectionOf(withFineFinish(config), "sobre")?.enabled).toBe(true);
  });
});
