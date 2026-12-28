import type { z } from "zod";
import {
  catalogPageIds,
  configImage,
  type FormDraft,
  formToSiteConfig,
  itemImage,
  type PhotoAnswer,
  pagesOf,
  photoPlacesOf,
  sectionsOf,
  type ToConfigOptions,
  usablePhotos,
  withImage,
} from "../v1.2/form.js";
import { PHOTO_LIMITS } from "../v1.2/photo-places.js";
import { allowsPrices, priceText } from "../v1.2/price.js";
import { cleanText } from "../v1.2/primitives.js";
import { SERVICES_MAX } from "../v1.2/sections.js";
import { type HeroText, shortenHero } from "./hero.js";
import { CATALOG_MAX, type PageId } from "./pages.js";
import { pageLabels, pageRules, planPages } from "./plan.js";
import { type SiteConfig13, siteConfig13Schema } from "./site-config.js";

// E56 PR 5b: the form's answers as a 1.3 config. The 1.2 builder makes the sections; this adds
// one page entry per page the client left on, with the client's own words. A page under its
// minimum goes in switched off, so the strict schema never refuses the config; the hybrid rule
// (plan.ts) then decides page, anchor or hidden.

export type SiteConfig13Input = z.input<typeof siteConfig13Schema>;
type PageInput = SiteConfig13Input["pages"][number];

const trimmed = (value: string | undefined) => value?.trim() || undefined;
const named = <T extends { name?: string }>(items: T[] | undefined) =>
  (items ?? []).filter((item) => item?.name?.trim());

export function formToSiteConfig13(
  draft: FormDraft,
  options: ToConfigOptions = {},
): SiteConfig13Input {
  const config = formToSiteConfig(draft, options);
  const content = draft.content ?? {};
  const name = draft.business?.name?.trim() ?? "";
  const places = photoPlacesOf(draft, usablePhotos(draft, options));
  const image = (photo: PhotoAnswer) => configImage(photo, name);
  // E64: health and law show no prices.
  const priced = allowsPrices(draft.business?.category);
  const pages: PageInput[] = [];

  for (const id of pagesOf(draft)) {
    const title = pageLabels[id];
    if ((catalogPageIds as readonly string[]).includes(id)) {
      const items = named(content.catalog?.[id as (typeof catalogPageIds)[number]])
        .slice(0, CATALOG_MAX)
        .map((item) => ({
          name: item.name.trim(),
          description: trimmed(item.description),
          price: priced ? priceText(item) : undefined,
          category: trimmed(item.category),
          ...withImage(itemImage(item, options)),
        }));
      pages.push({ id, enabled: items.length >= 1, content: { title, items } } as PageInput);
    } else if (id === "portfolio") {
      const items = places.portfolio.slice(0, 24).map((photo, index) => ({
        title: cleanText(photo.alt).slice(0, 60).trim() || `Trabalho ${index + 1}`,
        image: image(photo),
      }));
      pages.push({ id, enabled: items.length >= 3, content: { title, items } });
    } else if (id === "equipe") {
      const members = named(content.team)
        .slice(0, 16)
        .map((member) => ({
          name: member.name.trim(),
          role: trimmed(member.role),
          bio: trimmed(member.bio),
          ...withImage(itemImage(member, options, true)),
        }));
      pages.push({ id, enabled: members.length >= 1, content: { title, members } });
    } else if (id === "cursos-turmas") {
      const items = named(content.courses)
        .slice(0, 24)
        .map((course) => ({
          name: course.name.trim(),
          description: trimmed(course.description),
          schedule: trimmed(course.schedule),
          price: priced ? priceText(course) : undefined,
          ...withImage(itemImage(course, options)),
        }));
      pages.push({ id, enabled: items.length >= 1, content: { title, items } });
    } else if (id === "antes-depois") {
      const items = places.pairs
        .flatMap(({ antes, depois }) =>
          antes && depois ? [{ before: image(antes), after: image(depois) }] : [],
        )
        .slice(0, 12);
      pages.push({ id, enabled: items.length >= 1, content: { title, items } });
    } else if (id === "areas-atendidas") {
      pages.push({
        id,
        enabled: config.business.serviceArea.length > 0,
        content: { title },
      });
    } else if (id === "marcas") {
      const items = [...new Set((content.brands ?? []).map((brand) => brand?.trim()))]
        .filter((brand): brand is string => Boolean(brand))
        .slice(0, 30)
        .map((brand) => ({ name: brand }));
      pages.push({ id, enabled: items.length >= 3, content: { title, items } });
    }
  }

  const about = content.about;
  // The history already shown as the about text (no description nor story) is not repeated.
  const aboutSection = config.sections.find((section) => section.id === "sobre");
  const historyIsAbout =
    Boolean(about?.history?.trim()) &&
    (aboutSection?.content as { text?: string } | undefined)?.text ===
      about?.history?.trim().slice(0, 800).trim();
  const history = historyIsAbout ? undefined : trimmed(about?.history);
  const values = (about?.values ?? []).map((value) => value?.trim()).filter(Boolean) as string[];
  const numbers = (about?.numbers ?? []).filter(
    (item) => item?.value?.trim() && item.label?.trim(),
  );
  if (sectionsOf(draft).includes("sobre") && (history || values.length > 0 || numbers.length > 0)) {
    pages.push({
      id: "sobre",
      enabled: true,
      content: {
        history,
        values: values.slice(0, 6),
        numbers: numbers.slice(0, 4).map((item) => ({
          value: item.value.trim(),
          label: item.label.trim(),
        })),
      },
    });
  }

  // E57 PR 3: every config built from the form carries the compact hero, and its fallback text
  // (the business name, the description's first sentence) already fits; the AI copy rewrites it.
  const sections = config.sections.map((section) =>
    section.id === "hero"
      ? { ...section, content: shortenHero(section.content as HeroText & typeof section.content) }
      : section,
  ) as typeof config.sections;
  return {
    ...config,
    schemaVersion: "1.3",
    design: { ...config.design, heroText: "compact", footer: "unified", sections: "rich" },
    sections,
    navigation: { ...config.navigation },
    pages,
  };
}

type Rule = { min: number; pageAt: number };
const units: Partial<Record<PageId, [string, string, Rule]>> = {
  servicos: ["serviço", "serviços", pageRules.servicos],
  galeria: ["foto", "fotos", pageRules.galeria],
  depoimentos: ["depoimento", "depoimentos", pageRules.depoimentos],
  faq: ["pergunta", "perguntas", pageRules.faq],
  produtos: ["item", "itens", pageRules.catalog],
  cardapio: ["item", "itens", pageRules.catalog],
  pacotes: ["item", "itens", pageRules.catalog],
  promocoes: ["item", "itens", pageRules.catalog],
  portfolio: ["trabalho", "trabalhos", pageRules.portfolio],
  equipe: ["pessoa", "pessoas", pageRules.equipe],
  "cursos-turmas": ["curso", "cursos", pageRules["cursos-turmas"]],
  "antes-depois": ["par de fotos", "pares de fotos", pageRules["antes-depois"]],
  marcas: ["marca", "marcas", pageRules.marcas],
  "areas-atendidas": ["bairro ou cidade", "bairros ou cidades", pageRules["areas-atendidas"]],
};

/** Form limits that cap a count: a tip never asks for more than the form takes. */
const formMax: Partial<Record<PageId, number>> = {
  servicos: SERVICES_MAX,
  depoimentos: 6,
  faq: 10,
  "areas-atendidas": 10,
};
const photoKinds = new Set<PageId>(["galeria", "portfolio", "antes-depois"]);

function countOf(config: SiteConfig13, id: PageId): number {
  const section = config.sections.find((item) => item.id === id);
  if (section?.id === "servicos" || section?.id === "depoimentos" || section?.id === "faq") {
    return section.content.items.length;
  }
  if (section?.id === "galeria") return section.content.images.length;
  if (id === "areas-atendidas") return config.business.serviceArea.length;
  const page = config.pages.find((item) => item.id === id);
  if (!page || page.id === "sobre" || page.id === "areas-atendidas") return 0;
  if (page.id === "equipe") return page.content.members.length;
  return page.content.items.length;
}

/**
 * E56: what would earn the client a page, closest first, at most 3, pt-BR. A kind shown as a
 * home section that would become its own page ("ganhar a página"), or one the client turned on
 * that is still under its minimum ("mostrar"). Only what the form can still take.
 */
export function pageTips(draft: FormDraft, options: ToConfigOptions = {}): string[] {
  const parsed = siteConfig13Schema.safeParse(formToSiteConfig13(draft, options));
  if (!parsed.success) return [];
  const config = parsed.data;
  const wanted = new Set<PageId>([...sectionsOf(draft), ...pagesOf(draft)] as PageId[]);
  const photoRoom = PHOTO_LIMITS.general - (draft.content?.photos?.length ?? 0);
  const tips: { need: number; text: string }[] = [];
  for (const planned of planPages(config)) {
    const unit = units[planned.id];
    if (!unit || !wanted.has(planned.id) || planned.mode === "page") continue;
    if (planned.id === "areas-atendidas" && config.business.address.hasFixedAddress) continue;
    const [one, many, rule] = unit;
    const count = countOf(config, planned.id);
    const target = count < rule.min ? rule.min : rule.pageAt;
    const need = target - count;
    if (need <= 0) continue;
    const photos = planned.id === "antes-depois" ? need * 2 : need;
    if (photoKinds.has(planned.id) && photos > photoRoom) continue;
    const max = formMax[planned.id];
    if (max !== undefined && target > max) continue;
    const what = `${count > 0 ? "mais " : ""}${need} ${need === 1 ? one : many}`;
    tips.push({
      need,
      text:
        count < rule.min
          ? `Adicione ${what} para mostrar ${planned.label} no site.`
          : `Adicione ${what} para ganhar a página ${planned.label}.`,
    });
  }
  return tips
    .sort((a, b) => a.need - b.need)
    .slice(0, 3)
    .map((tip) => tip.text);
}
