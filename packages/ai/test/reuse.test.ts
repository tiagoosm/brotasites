import {
  type FormDraft,
  formToSiteConfig13,
  type SiteConfig13,
  siteConfig13Schema,
  withClientEdits,
} from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { reuseCopy } from "../src/index.js";

// E59 PR 5: a rebuild after a change of the client's data keeps the text the site already has.

const base: FormDraft = {
  business: {
    name: "Padaria do Zé",
    category: "padaria",
    city: "Itajubá",
    state: "MG",
    description: "Padaria de bairro com pão quente o dia todo.",
  },
  content: {
    services: [{ name: "Pães" }, { name: "Bolos", description: "Sob encomenda." }],
    catalog: { cardapio: [{ name: "Pão de queijo", price: "R$ 2,50" }] },
    faq: [{ question: "Abre domingo?", answer: "Sim." }],
  },
  contact: {
    whatsapp: "5535999990000",
    hasFixedAddress: false,
    serviceArea: ["Centro"],
    openingHours: {
      mode: "schedule",
      rules: [{ days: ["mon"], intervals: [{ open: "06:00", close: "19:00" }] }],
    },
  },
  sections: ["hero", "sobre", "servicos", "faq", "cta-final", "contato"],
  pages: ["cardapio"],
};
const formOf = (draft: FormDraft) =>
  withClientEdits(siteConfig13Schema.parse(formToSiteConfig13(draft)), draft);
const section = <Id extends string>(config: SiteConfig13, id: Id) => {
  const found = config.sections.find((item) => item.id === id);
  if (!found) throw new Error(id);
  return found.content as unknown as Record<string, unknown> & {
    items: { name?: string; description?: string; answer?: string }[];
  };
};
/** The site as last built: the AI's words over the client's answers. */
function built(change?: (config: SiteConfig13) => void) {
  const config = formOf(base);
  section(config, "hero").subtitle = "Pão quente na Padaria do Zé, em Itajubá.";
  section(config, "sobre").text = "Aberta às 6h, a casa vive cheia.";
  Object.assign(section(config, "servicos").items[0] ?? {}, { description: "Assados cedo." });
  Object.assign(section(config, "faq").items[0] ?? {}, { answer: "Sim, de manhã." });
  config.seo.title = "Padaria do Zé em Itajubá";
  config.seo.keywords = ["padaria"];
  const page = config.pages.find((item) => item.id === "cardapio");
  if (page?.id === "cardapio") page.content.intro = "Tudo sai do forno.";
  config.ai = { ...config.ai, modelId: "m", promptVersion: "p", generatedFields: ["seo.title"] };
  change?.(config);
  return siteConfig13Schema.parse(config);
}

describe("reuseCopy", () => {
  it("keeps the site's text when only the client's data changed", () => {
    const form = formOf({ ...base, contact: { ...base.contact, whatsapp: "5535988887777" } });
    const next = reuseCopy(form, built());
    expect(section(next, "hero").subtitle).toBe("Pão quente na Padaria do Zé, em Itajubá.");
    expect(section(next, "faq").items[0]?.answer).toBe("Sim, de manhã.");
    expect(next.pages.find((page) => page.id === "cardapio")?.content).toMatchObject({
      intro: "Tudo sai do forno.",
    });
    expect(next.seo.keywords).toEqual(["padaria"]);
    expect(next.business.contact.whatsapp).toBe("5535988887777");
    expect(next.ai).toMatchObject({ modelId: "m", promptVersion: "p" });
    expect(siteConfig13Schema.safeParse(next).success).toBe(true);
  });
  it("finds a service's text by its name, not its place", () => {
    const services = [{ name: "Tortas", description: "Novas." }, { name: "Pães" }];
    const next = reuseCopy(formOf({ ...base, content: { ...base.content, services } }), built());
    expect(section(next, "servicos").items.map((item) => item.description)).toEqual([
      "Novas.",
      "Assados cedo.",
    ]);
  });
  it("never writes over what the client edited", () => {
    const form = formOf({
      ...base,
      edits: { texts: { "sections.sobre.content.text": "Do meu jeito." }, lists: ["servicos"] },
    });
    const next = reuseCopy(form, built());
    expect(section(next, "sobre").text).toBe("Do meu jeito.");
    expect(section(next, "servicos").items[0]?.description).toBeUndefined();
  });
  it("uses the new name and city inside the kept text", () => {
    const business = { ...base.business, name: "Padaria Sol", city: "Pouso Alegre" };
    const next = reuseCopy(formOf({ ...base, business }), built());
    expect(section(next, "hero").subtitle).toBe("Pão quente na Padaria Sol, em Pouso Alegre.");
    expect(next.seo.title).toBe("Padaria Sol em Pouso Alegre");
  });
  it("drops a kept text that cites a number the answers no longer have", () => {
    const contact = { ...base.contact, openingHours: { mode: "always" as const, rules: [] } };
    const next = reuseCopy(formOf({ ...base, contact }), built());
    expect(section(next, "sobre").text).toBe("Padaria de bairro com pão quente o dia todo.");
  });
  it("keeps the button's own words when the channel behind it changed", () => {
    const previous = built((config) => {
      config.navigation.ctaLabel = "Chamar a padaria";
    });
    expect(reuseCopy(formOf(base), previous).navigation.ctaLabel).toBe("Chamar a padaria");
    const contact = { ...base.contact, whatsapp: undefined, phone: "3534710000" };
    const form = formOf({ ...base, contact });
    expect(reuseCopy(form, previous).navigation.ctaLabel).toBe(form.navigation.ctaLabel);
  });
  it("starts a list again when its size changed outside the edits", () => {
    const faq = [
      { question: "Tem pão integral?", answer: "Tem." },
      { question: "Abre domingo?", answer: "Sim." },
    ];
    const next = reuseCopy(formOf({ ...base, content: { ...base.content, faq } }), built());
    expect(section(next, "faq").items.map((item) => item.answer)).toEqual(["Tem.", "Sim."]);
  });

  const heroOf = (draft: FormDraft, was: SiteConfig13) => reuseCopy(formOf(draft), was);

  it("a longer business name never makes the config invalid", () => {
    const name = "Panificadora e Confeitaria Nossa Senhora Aparecida do Vale";
    const next = heroOf(
      { ...base, business: { ...base.business, name } },
      built((config) => {
        config.seo.title = "Padaria do Zé: pães e bolos frescos em Itajubá";
      }),
    );
    expect(siteConfig13Schema.safeParse(next).success).toBe(true);
    expect(next.seo.title).not.toContain("Padaria do Zé");
  });

  it("a new city does not touch the same word in the business name", () => {
    const named = { ...base, business: { ...base.business, name: "Padaria Itajubá" } };
    const was = siteConfig13Schema.parse({
      ...formOf(named),
      seo: {
        ...formOf(named).seo,
        title: "Padaria Itajubá: pão quente",
        description: "Pães em Itajubá.",
      },
    });
    const next = reuseCopy(
      formOf({ ...named, business: { ...named.business, city: "Guarujá" } }),
      was,
    );
    expect(next.seo.title).toBe("Padaria Itajubá: pão quente");
    // A text that named the old city goes back to the answers' own.
    expect(next.seo.description).not.toMatch(/em Itajubá/);
  });

  it("a text about WhatsApp or the old hours goes back to the answers", () => {
    const was = built((config) => {
      section(config, "cta-final").subtitle = "Peça pelo WhatsApp.";
      section(config, "sobre").text = "Abrimos de segunda a sábado, sempre com pão quente.";
    });
    const { whatsapp: _gone, ...contact } = base.contact ?? {};
    const next = reuseCopy(
      formOf({
        ...base,
        contact: { ...contact, phone: "3534710000", openingHours: { mode: "always", rules: [] } },
      }),
      was,
    );
    expect(section(next, "cta-final").subtitle ?? "").not.toMatch(/whats/i);
    expect(section(next, "sobre").text).not.toMatch(/segunda/);
  });
});
