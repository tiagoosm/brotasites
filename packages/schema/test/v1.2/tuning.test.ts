import { describe, expect, it } from "vitest";
import { orderedSections, tuningSchema } from "../../src/v1.2/index.js";

// E56 PR 6a: the identity's continuous parameters and the home's section order.

const tuning = {
  density: 1,
  display: 1,
  radius: 1,
  asymmetry: 0,
  ornament: 1,
  motion: 1,
};

describe("tuning", () => {
  it("accepts values inside the ranges and refuses the rest", () => {
    expect(tuningSchema.safeParse(tuning).success).toBe(true);
    expect(tuningSchema.safeParse({ ...tuning, density: 1.3 }).success).toBe(false);
    expect(tuningSchema.safeParse({ ...tuning, radius: -0.1 }).success).toBe(false);
    expect(tuningSchema.safeParse({ ...tuning, css: "x" }).success).toBe(false);
  });
});

describe("section order", () => {
  const ids = ["hero", "sobre", "servicos", "galeria", "faq", "cta-final", "contato"] as const;
  const sections = ids.map((id) => ({ id }));
  const order = (list: { id: string }[]) => list.map((section) => section.id);

  it("keeps the stored order without one", () => {
    expect(order(orderedSections(sections))).toEqual([...ids]);
  });

  it("follows the order between the hero and the closing sections", () => {
    expect(order(orderedSections(sections, ["galeria", "sobre", "faq", "servicos"]))).toEqual([
      "hero",
      "galeria",
      "sobre",
      "faq",
      "servicos",
      "cta-final",
      "contato",
    ]);
  });

  it("puts sections the order does not name after it, and skips names it does not know", () => {
    expect(order(orderedSections(sections, ["faq", "depoimentos"]))).toEqual([
      "hero",
      "faq",
      "sobre",
      "servicos",
      "galeria",
      "cta-final",
      "contato",
    ]);
  });

  it("ignores an order that moves a fixed section", () => {
    expect(order(orderedSections(sections, ["contato", "sobre"]))).toEqual([...ids]);
  });
});
