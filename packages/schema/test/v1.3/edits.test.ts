import { describe, expect, it } from "vitest";
import {
  clearBuiltEdits,
  type FormDraft,
  formToSiteConfig13,
  siteConfig13Schema,
  textFields,
  withClientEdits,
  withNameHero,
} from "../../src/v1.3/index.js";

const draft: FormDraft = {
  business: {
    name: "Padaria do Zé",
    category: "padaria",
    city: "Itajubá",
    state: "MG",
    description: "Padaria de bairro com pão quente o dia todo.",
  },
  content: {
    services: [{ name: "Pães" }],
    catalog: { cardapio: [{ name: "Pão de queijo", price: "R$ 2,50" }] },
  },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: false,
    serviceArea: ["Centro"],
    openingHours: { mode: "always", rules: [] },
  },
  pages: ["cardapio"],
};
const config = () => siteConfig13Schema.parse(formToSiteConfig13(draft));
const value = (input: ReturnType<typeof config>, path: string) =>
  textFields(input).find((field) => field.path === path)?.value;

describe("textFields", () => {
  it("lists the texts the site shows, with their limits", () => {
    const paths = textFields(config()).map((field) => field.path);
    expect(paths).toContain("sections.hero.content.subtitle");
    expect(paths).toContain("sections.sobre.content.text");
    expect(paths).toContain("sections.cta-final.content.title");
    expect(paths).toContain("pages.cardapio.content.intro");
    expect(paths).not.toContain("pages.produtos.content.title");
  });
  it("leaves the name hero out: its line is made of facts", () => {
    const paths = textFields(withNameHero(config())).map((field) => field.path);
    expect(paths.some((path) => path.startsWith("sections.hero"))).toBe(false);
  });
});

describe("withClientEdits", () => {
  it("writes the client's text and marks it as edited by hand", () => {
    const next = withClientEdits(config(), {
      ...draft,
      edits: {
        texts: {
          "sections.sobre.content.text": "  Minha história.  ",
          "pages.cardapio.content.intro": "Tudo do dia.",
        },
      },
    });
    expect(value(next, "sections.sobre.content.text")).toBe("Minha história.");
    expect(value(next, "pages.cardapio.content.intro")).toBe("Tudo do dia.");
    expect(next.ai.userEditedFields).toEqual([
      "sections.sobre.content.text",
      "pages.cardapio.content.intro",
    ]);
    expect(siteConfig13Schema.safeParse(next).success).toBe(true);
  });
  it("marks the lists the client edited", () => {
    const next = withClientEdits(config(), { ...draft, edits: { lists: ["servicos"] } });
    expect(next.ai.userEditedFields).toEqual(["sections.servicos.content.items"]);
  });
  it("ignores an unknown path and an empty required text, clears an optional one, cuts a long one", () => {
    const next = withClientEdits(config(), {
      ...draft,
      edits: {
        texts: {
          "design.seed": "x",
          "business.name": "Outro",
          "sections.sobre.content.title": " ",
          "sections.hero.content.subtitle": "",
          "sections.cta-final.content.title": "a".repeat(500),
        },
      },
    });
    expect(next.design.seed).toBe(config().design.seed);
    expect(next.business.name).toBe("Padaria do Zé");
    expect(value(next, "sections.sobre.content.title")).toBe("Quem somos");
    expect(value(next, "sections.hero.content.subtitle")).toBe("");
    expect(siteConfig13Schema.safeParse(next).success).toBe(true);
  });
  it("changes nothing without edits", () => {
    expect(withClientEdits(config(), draft)).toEqual(config());
  });
});

describe("clearBuiltEdits", () => {
  it("drops what the build published and keeps what the client wrote", () => {
    const edits = {
      pending: ["textos" as const],
      rewrite: true,
      texts: { a: "b" },
      lists: ["faq" as const],
    };
    expect(clearBuiltEdits({ ...draft, edits }, { ...draft, edits }).edits).toEqual({
      texts: { a: "b" },
      lists: ["faq"],
    });
  });
});
