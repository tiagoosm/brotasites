import { describe, expect, it } from "vitest";
import {
  beforeAfterFormFamilies,
  categories,
  type FormDraft,
  families,
  familyInfo,
  offerMissing,
  pageChoicesFor,
  pageChoicesOf,
  pageExceptions,
  pagesOf,
  sectionsOf,
} from "../../src/v1.2/index.js";

const all = (id?: string) => {
  const { recommended, more } = pageChoicesFor(id);
  return [...recommended, ...more];
};
const draft = (category: string, rest: Partial<FormDraft> = {}): FormDraft => ({
  business: { category },
  ...rest,
});

describe("page matrix (E59)", () => {
  it("gives each trade the pages that make sense", () => {
    expect(all("academia")).not.toContain("cardapio");
    expect(all("academia")).not.toContain("produtos");
    expect(pageChoicesFor("academia").recommended).toContain("cursos-turmas");
    expect(pageChoicesFor("restaurante").recommended).toContain("cardapio");
    expect(all("restaurante")).not.toContain("cursos-turmas");
    expect(pageChoicesFor("roupas").recommended).toEqual(
      expect.arrayContaining(["produtos", "marcas"]),
    );
    expect(all("roupas")).not.toContain("cardapio");
  });

  it("follows the category's exception over the family", () => {
    expect(pageChoicesFor("emporio").recommended).toContain("produtos");
    expect(all("emporio")).not.toContain("cardapio");
    expect(all("igreja-templo")).not.toContain("produtos");
    // A page the exception moves down is still offered.
    expect(pageChoicesFor("maquiadora").recommended).not.toContain("equipe");
    expect(pageChoicesFor("maquiadora").more).toContain("equipe");
  });

  it("has only known categories, each in one exception", () => {
    const known = new Set(categories.map((category) => category.id));
    const listed = pageExceptions.flatMap((rule) => rule.categories);
    expect(listed.filter((id) => !known.has(id))).toEqual([]);
    expect(listed.filter((id, index) => listed.indexOf(id) !== index)).toEqual([]);
  });

  it("never repeats a page, never leaves a trade without recommendations", () => {
    for (const { id, family } of categories) {
      const { recommended, more } = pageChoicesFor(id);
      const pages = [...recommended, ...more];
      expect(new Set(pages).size, id).toBe(pages.length);
      expect(recommended.length, id).toBeGreaterThanOrEqual(3);
      expect(recommended.length, id).toBeLessThanOrEqual(4);
      expect(pages, id).toEqual(
        expect.arrayContaining(["sobre", "servicos", "galeria", "depoimentos", "faq"]),
      );
      if (!beforeAfterFormFamilies.includes(family))
        expect(pages, id).not.toContain("antes-depois");
    }
  });

  it("starts from the family's recommended pages", () => {
    for (const family of families) {
      const plain = categories.find(
        (c) => c.family === family && !pageExceptions.some((r) => r.categories.includes(c.id)),
      );
      if (!plain) throw new Error(family);
      expect(pageChoicesFor(plain.id).recommended).toEqual(
        familyInfo[family].recommendedPages.filter((id) => id !== "contato"),
      );
    }
  });

  it("offers everything but before and after without a category", () => {
    expect(pageChoicesFor(undefined).recommended).toEqual(["servicos", "sobre"]);
    expect(all(undefined)).toContain("cardapio");
    expect(all(undefined)).not.toContain("antes-depois");
  });
});

describe("drafts and the matrix (E59)", () => {
  const menu = { catalog: { cardapio: [{ name: "Suco" }] } };

  it("keeps a hidden page that has content, and drops an empty one", () => {
    const kept = draft("academia", { pages: ["cardapio", "precos"], content: menu });
    expect(pagesOf(kept)).toEqual(["cardapio", "precos"]);
    expect(pageChoicesOf(kept).more).toContain("cardapio");
    const empty = draft("academia", { pages: ["cardapio", "precos"] });
    expect(pagesOf(empty)).toEqual(["precos"]);
    expect(pageChoicesOf(empty).more).not.toContain("cardapio");
  });

  it("lists a hidden page with content even when it is off", () => {
    const off = draft("academia", { pages: [], content: menu });
    expect(pagesOf(off)).toEqual([]);
    expect(pageChoicesOf(off).more).toContain("cardapio");
  });

  it("keeps the page while its only item is being typed again", () => {
    const typing = draft("academia", {
      pages: ["cardapio"],
      content: { catalog: { cardapio: [{ name: "" }] } },
    });
    expect(pagesOf(typing)).toEqual(["cardapio"]);
  });

  it("knows the content of the pages that are not a list of items", () => {
    const photo = { assetId: "a", alt: "" };
    const cases: [string, Partial<FormDraft>][] = [
      ["equipe", { content: { team: [{ name: "Ana" }] } }],
      ["cursos-turmas", { content: { courses: [{ name: "Dança" }] } }],
      ["marcas", { content: { brands: ["Tramontina"] } }],
      ["portfolio", { content: { photos: [{ ...photo, use: "portfolio" }] } }],
      ["areas-atendidas", { contact: { serviceArea: ["Centro"] } }],
    ];
    for (const [id, rest] of cases) {
      const hidden = categories.find((c) => !all(c.id).includes(id as never))?.id;
      if (!hidden) throw new Error(id);
      expect(pagesOf(draft(hidden, { ...rest, pages: [id as never] })), id).toEqual([id]);
      expect(pagesOf(draft(hidden, { pages: [id as never] })), id).toEqual([]);
    }
  });

  it("never brings before and after back outside its families", () => {
    const photos = [{ assetId: "a", alt: "", use: "antes" as const }];
    expect(pagesOf(draft("padaria", { pages: ["antes-depois"], content: { photos } }))).toEqual([]);
  });

  it("starts an untouched draft from the category, keeping the family page with content", () => {
    expect(pagesOf(draft("emporio"))).toEqual(["produtos", "promocoes"]);
    expect(pagesOf(draft("emporio", { content: menu }))).toEqual([
      "produtos",
      "promocoes",
      "cardapio",
    ]);
  });

  it("never turns off a section that was on by default", () => {
    // Events recommend testimonials; the exception for lodging must not lose what was on.
    expect(sectionsOf(draft("oficinas"))).toContain("depoimentos");
    expect(sectionsOf(draft("autopecas"))).toEqual(expect.arrayContaining(["galeria", "sobre"]));
    // A shop starts without the services card until it lists some.
    expect(sectionsOf(draft("autopecas"))).not.toContain("servicos");
  });

  it("says when what the business offers is still missing", () => {
    expect(offerMissing(draft("academia"))).toBe(true);
    expect(offerMissing({ business: { category: "academia", description: "a".repeat(60) } })).toBe(
      false,
    );
    expect(offerMissing(draft("academia", { content: { services: [{ name: "Aula" }] } }))).toBe(
      false,
    );
  });
});
