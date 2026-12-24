import type { Section } from "../v1.2/sections.js";
import { repeatsHero } from "./finish.js";
import type { OwnPageId, Page, PageId } from "./pages.js";
import type { SiteConfig13 } from "./site-config.js";

// The hybrid rule (E56 PR 5a, docs/schema-1.3.md): the content decides, the same for every
// plan. At or above `pageAt` a kind is its own page with a navbar item; from `min` up it is an
// anchor section on the home page; below `min` (or switched off) it is not shown.

export type PageMode = "page" | "anchor" | "hidden";

export interface PlannedPage {
  id: PageId;
  mode: PageMode;
  /** The navbar and site map label, pt-BR. */
  label: string;
}

export const pageLabels: Record<PageId, string> = {
  inicio: "Início",
  sobre: "Sobre",
  produtos: "Produtos",
  servicos: "Serviços",
  cardapio: "Cardápio",
  portfolio: "Portfólio",
  galeria: "Galeria",
  equipe: "Equipe",
  depoimentos: "Depoimentos",
  faq: "Dúvidas",
  contato: "Contato",
  precos: "Preços",
  "cursos-turmas": "Cursos e turmas",
  "antes-depois": "Antes e depois",
  "areas-atendidas": "Onde atendemos",
  pacotes: "Pacotes",
  marcas: "Marcas",
  promocoes: "Promoções",
};

/** Minimum and page threshold per kind, on the count `measure` returns. */
export const pageRules = {
  catalog: { min: 1, pageAt: 7 },
  servicos: { min: 1, pageAt: 7 },
  galeria: { min: 1, pageAt: 9 },
  portfolio: { min: 3, pageAt: 9 },
  equipe: { min: 1, pageAt: 4 },
  "cursos-turmas": { min: 1, pageAt: 4 },
  depoimentos: { min: 1, pageAt: 4 },
  faq: { min: 1, pageAt: 7 },
  "antes-depois": { min: 1, pageAt: 4 },
  marcas: { min: 3, pageAt: 13 },
  "areas-atendidas": { min: 2, pageAt: 8 },
} as const;

/** The about page: a long history, or values and numbers together, earn their own page. */
export const aboutRules = { historyChars: 400, valuesAndNumbers: 4 } as const;

const catalogKinds = new Set<PageId>(["produtos", "cardapio", "precos", "pacotes", "promocoes"]);

function mode(count: number, rule: { min: number; pageAt: number }): PageMode {
  if (count >= rule.pageAt) return "page";
  return count >= rule.min ? "anchor" : "hidden";
}

function sectionMode(section: Section): PageMode {
  if (!section.enabled) return "hidden";
  switch (section.id) {
    case "servicos":
      return mode(section.content.items.length, pageRules.servicos);
    case "galeria":
      return mode(section.content.images.length, pageRules.galeria);
    case "depoimentos":
      return mode(section.content.items.length, pageRules.depoimentos);
    case "faq":
      return mode(section.content.items.length, pageRules.faq);
    default:
      // como-funciona and diferenciais stay home page sections.
      return "anchor";
  }
}

function ownMode(page: Page, config: SiteConfig13): PageMode {
  if (!page.enabled) return "hidden";
  const content = page.content as Record<string, unknown>;
  if (catalogKinds.has(page.id)) {
    return mode((content.items as unknown[]).length, pageRules.catalog);
  }
  switch (page.id) {
    case "portfolio":
    case "cursos-turmas":
    case "antes-depois":
    case "marcas":
      return mode((content.items as unknown[]).length, pageRules[page.id]);
    case "equipe":
      return mode(page.content.members.length, pageRules.equipe);
    case "areas-atendidas":
      return mode(config.business.serviceArea.length, pageRules["areas-atendidas"]);
    default:
      return "hidden";
  }
}

function aboutMode(config: SiteConfig13): PageMode | undefined {
  const section = config.sections.find((item) => item.id === "sobre");
  const extras = config.pages.find((item) => item.id === "sobre");
  if (!section && !extras) return undefined;
  // A section the client switched off hides the extras too: the home page draws neither.
  if (section && !section.enabled) return "hidden";
  const text = section?.enabled && section.id === "sobre" ? section.content.text : "";
  const more = extras?.enabled && extras.id === "sobre" ? extras.content : undefined;
  const history = more?.history ?? "";
  if (!text.trim() && !history.trim()) return "hidden";
  const listed = (more?.values.length ?? 0) + (more?.numbers.length ?? 0);
  // E63: the hero already says it, and the page has nothing else.
  if (!history.trim() && listed === 0 && repeatsHero(config)) return "hidden";
  return history.length >= aboutRules.historyChars || listed >= aboutRules.valuesAndNumbers
    ? "page"
    : "anchor";
}

/**
 * Every kind the config holds, in navbar order: the home page, the sections in the client's
 * order (the about page where its section is), then the own pages in their order, contact last.
 */
export function planPages(config: SiteConfig13): PlannedPage[] {
  const plan: PlannedPage[] = [{ id: "inicio", mode: "page", label: pageLabels.inicio }];
  const add = (id: PageId, value: PageMode | undefined) => {
    if (value && !plan.some((item) => item.id === id)) {
      plan.push({ id, mode: value, label: pageLabels[id] });
    }
  };
  for (const section of config.sections) {
    if (section.id === "hero" || section.id === "cta-final" || section.id === "contato") continue;
    if (section.id === "como-funciona" || section.id === "diferenciais") continue;
    add(section.id, section.id === "sobre" ? aboutMode(config) : sectionMode(section));
  }
  for (const page of config.pages) {
    add(page.id, page.id === "sobre" ? aboutMode(config) : ownMode(page, config));
  }
  const contact = config.sections.find((item) => item.id === "contato");
  if (contact) add("contato", contact.enabled ? "anchor" : "hidden");
  return plan;
}

/** Own page kinds as a set, for code that tells them from section-derived ones. */
export const isOwnPage = (id: PageId): id is OwnPageId =>
  id !== "inicio" && !["servicos", "galeria", "depoimentos", "faq", "contato"].includes(id);
