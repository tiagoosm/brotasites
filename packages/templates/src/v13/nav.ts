import type { SiteConfig } from "@brotasites/schema/v1.2";
import type { PageId, PlannedPage, SiteConfig13 } from "@brotasites/schema/v1.3";

// The navbar and the footer's site map of a 1.3 site (E56 PR 5a). Every href is built here from
// a page id of the closed list and the base path, never from client text.

export interface NavItem {
  label: string;
  href: string;
  current: boolean;
}

/** At most this many navbar items (Hick's law, docs/ux-laws.md); the site map lists every page. */
export const NAV_MAX = 6;

/** The path of a page: "/" for the home page, "/<id>/" for the others, under the base path. */
export function pageHref(id: PageId, base: string): string {
  return id === "inicio" ? base : `${base}${id}/`;
}

/** The home page, the pages, then the anchors, contact last; anchors as "#id" on the home page. */
export function navItems(plan: readonly PlannedPage[], current: PageId, base: string): NavItem[] {
  const pages = plan.filter((item) => item.mode === "page");
  const anchors = plan.filter((item) => item.mode === "anchor" && item.id !== "contato");
  const contact = plan.find((item) => item.id === "contato" && item.mode === "anchor");
  const room = NAV_MAX - pages.length - (contact ? 1 : 0);
  const chosen = [...pages, ...anchors.slice(0, Math.max(0, room)), ...(contact ? [contact] : [])];
  return chosen.slice(0, NAV_MAX).map((item) => ({
    label: item.label,
    href:
      item.mode === "page"
        ? pageHref(item.id, base)
        : current === "inicio"
          ? `#${item.id}`
          : `${base}#${item.id}`,
    current: item.id === current,
  }));
}

/** Every page of the site, for the footer and the sitemap. */
export function siteMapItems(plan: readonly PlannedPage[], base: string) {
  return plan
    .filter((item) => item.mode === "page")
    .map((item) => ({ id: item.id, label: item.label, href: pageHref(item.id, base) }));
}

/** The 1.2 view of a 1.3 config, for the components the two versions share. */
export function asV12(config: SiteConfig13): SiteConfig {
  const { pages: _pages, navigation, ...rest } = config;
  return {
    ...rest,
    schemaVersion: "1.2",
    navigation: { sticky: navigation.sticky, ctaLabel: navigation.ctaLabel },
  };
}

/** The home page's link to a kind that became a page (pt-BR, agreeing in gender). */
export const teaserText: Record<Exclude<PageId, "inicio" | "contato">, string> = {
  sobre: "Conhecer a nossa história",
  produtos: "Ver todos os produtos",
  servicos: "Ver todos os serviços",
  cardapio: "Ver o cardápio completo",
  portfolio: "Ver todos os trabalhos",
  galeria: "Ver todas as fotos",
  equipe: "Conhecer a equipe",
  depoimentos: "Ler todos os depoimentos",
  faq: "Ver todas as dúvidas",
  precos: "Ver todos os preços",
  "cursos-turmas": "Ver todos os cursos",
  "antes-depois": "Ver todos os antes e depois",
  "areas-atendidas": "Ver onde atendemos",
  pacotes: "Ver todos os pacotes",
  marcas: "Ver todas as marcas",
  promocoes: "Ver todas as promoções",
};
