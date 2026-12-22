import {
  type FormDraft,
  formToSiteConfig13,
  type SiteConfig13,
  siteConfig13Schema,
} from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { editing, finishEdit, heroProblem, pendingLabel } from "./site-edits";

const draft: FormDraft = {
  business: {
    name: "Padaria do Zé",
    category: "padaria",
    city: "Itajubá",
    state: "MG",
    description: "Padaria de bairro com pão quente.",
  },
  sections: ["sobre", "servicos", "diferenciais", "faq"],
  content: {
    services: [{ name: "Pães" }, { name: "Bolos", price: "R$ 60" }],
    highlights: [{ title: "Entrega" }, { title: "Forno a lenha" }, { title: "Café" }],
    faq: [{ question: "Abre domingo?", answer: "Sim." }],
  },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: false,
    serviceArea: ["Centro"],
    openingHours: { mode: "always", rules: [] },
  },
};
/** The last build: the AI's words over the client's items. */
function built(): SiteConfig13 {
  const config = siteConfig13Schema.parse(formToSiteConfig13(draft));
  for (const section of config.sections) {
    if (section.id === "servicos" && section.content.items[1])
      section.content.items[1].description = "Feitos sob encomenda.";
    if (section.id === "faq" && section.content.items[0])
      section.content.items[0].answer = "Sim, até o meio-dia.";
  }
  return config;
}

describe("editing", () => {
  it("opens Itens with the words the site shows", () => {
    const open = editing("itens", draft, built());
    expect(open.content?.services).toEqual([
      { name: "Pães" },
      { name: "Bolos", price: "R$ 60", description: "Feitos sob encomenda." },
    ]);
    expect(open.content?.faq?.[0]?.answer).toBe("Sim, até o meio-dia.");
  });
  it("shows the client's own words in a list they already edited", () => {
    const edited = { ...draft, edits: { lists: ["servicos" as const] } };
    expect(editing("itens", edited, built()).content?.services).toEqual(draft.content?.services);
  });
  it("leaves the other areas and a site never built as they are", () => {
    expect(editing("contato", draft, built())).toBe(draft);
    expect(editing("itens", draft, null)).toBe(draft);
  });
});

describe("finishEdit", () => {
  it("answers null when nothing changed", () => {
    const open = editing("itens", draft, built());
    expect(finishEdit("itens", draft, open, structuredClone(open))).toBeNull();
  });
  it("counts the area once and keeps the others waiting", () => {
    const before = { ...draft, edits: { pending: ["fotos" as const, "contato" as const] } };
    const after = { ...before, contact: { ...before.contact, email: "ze@exemplo.com" } };
    expect(finishEdit("contato", before, before, after)?.edits?.pending).toEqual([
      "fotos",
      "contato",
    ]);
    expect(finishEdit("horarios", before, before, after)?.edits?.pending).toEqual([
      "fotos",
      "contato",
      "horarios",
    ]);
  });
  it("takes over only the lists that changed", () => {
    const open = editing("itens", draft, built());
    const after = structuredClone(open);
    after.content?.services?.push({ name: "Tortas" });
    const next = finishEdit("itens", draft, open, after);
    expect(next?.edits?.lists).toEqual(["servicos"]);
    expect(next?.content?.services?.[1]?.description).toBe("Feitos sob encomenda.");
    // The questions were only shown with the site's words: they stay the client's answers.
    expect(next?.content?.faq).toEqual(draft.content?.faq);
  });
  it("asks for new texts only when the client tells more about the business", () => {
    const more = { ...draft, business: { ...draft.business, story: { origin: "Em casa." } } };
    expect(finishEdit("textos", draft, draft, more)?.edits?.rewrite).toBe(true);
    const renamed = { ...draft, business: { ...draft.business, name: "Padaria Sol" } };
    expect(finishEdit("textos", draft, draft, renamed)?.edits?.rewrite).toBeUndefined();
  });
  it("says when the client's own hero text is over the limits", () => {
    const base = siteConfig13Schema.parse(formToSiteConfig13(draft));
    const compact = { ...base, design: { ...base.design, heroText: "compact" as const } };
    const title = "sections.hero.content.title";
    expect(heroProblem(compact, { [title]: "Um dois três quatro cinco seis sete oito" })).toMatch(
      /7 palavras/,
    );
    expect(heroProblem(compact, { "sections.hero.content.subtitle": "Uma. Duas." })).toMatch(
      /uma frase só/,
    );
    expect(heroProblem(compact, { [title]: "Pão quente" })).toBeNull();
    const older = { ...base, design: { ...base.design, heroText: undefined } };
    expect(heroProblem(older, { [title]: "Um dois três quatro cinco seis sete oito" })).toBeNull();
    expect(heroProblem(compact, {})).toBeNull();
  });
  it("asks for new texts when Sobre is made of the history that changed", () => {
    const bare = { ...draft, business: { ...draft.business, description: "" } };
    const history = { ...bare, content: { ...bare.content, about: { history: "Desde 1998." } } };
    expect(finishEdit("textos", bare, bare, history)?.edits?.rewrite).toBe(true);
    // With a description, the history goes to the page as typed.
    const both = { ...draft, content: { ...draft.content, about: { history: "Desde 1998." } } };
    expect(finishEdit("textos", draft, draft, both)?.edits?.rewrite).toBeUndefined();
  });
  it("does not count blank rows as a change", () => {
    const after = structuredClone(draft);
    after.content?.services?.push({ name: "" });
    expect(finishEdit("itens", draft, draft, after)).toBeNull();
  });
});

describe("pendingLabel", () => {
  it("counts in Portuguese", () => {
    expect(pendingLabel(1)).toBe("1 mudança não publicada");
    expect(pendingLabel(3)).toBe("3 mudanças não publicadas");
  });
});
