// The team panel's sections (E52), in the order of the owner's brief. A section is listed only
// once it has a page: an item that leads nowhere is worse than a missing one. Each page belongs to one section; the side menu and the bottom bar read this.

export interface AdminPageLink {
  href: string;
  label: string;
}

export interface AdminSection {
  id: string;
  label: string;
  href: string;
  /** The section's pages, shown as sub-tabs when there is more than one. */
  pages: AdminPageLink[];
  /** Other addresses inside the section (a site's own page, for one). */
  also?: string[];
}

export const adminSections: AdminSection[] = [
  { id: "hoje", label: "Hoje", href: "/admin", pages: [{ href: "/admin", label: "Hoje" }] },
  {
    id: "sites",
    label: "Sites",
    href: "/admin/sites",
    pages: [
      { href: "/admin/sites", label: "Todos" },
      { href: "/admin/sites/no-ar", label: "No ar" },
      { href: "/admin/sites/producao", label: "Em produção" },
      { href: "/admin/sites/atencao", label: "Precisam de atenção" },
      { href: "/admin/revisao", label: "Incidentes" },
    ],
  },
  {
    id: "servicos",
    label: "Serviços",
    href: "/admin/servicos",
    pages: [
      { href: "/admin/servicos", label: "Uso" },
      { href: "/admin/custos", label: "Custos" },
      { href: "/admin/limites", label: "Limites" },
    ],
  },
  {
    id: "clientes",
    label: "Clientes e receita",
    href: "/admin/receita",
    pages: [
      { href: "/admin/receita", label: "Receita e lucro" },
      { href: "/admin/contas", label: "Contas" },
    ],
  },
  {
    id: "qualidade",
    label: "Qualidade",
    href: "/admin/qualidade",
    pages: [
      { href: "/admin/qualidade", label: "Qualidade" },
      { href: "/admin/qualidade/ia", label: "IA e gosto" },
    ],
  },
  {
    id: "analises",
    label: "Análises",
    href: "/admin/analises",
    pages: [
      { href: "/admin/analises", label: "Análises" },
      { href: "/admin/funil", label: "Tendências do funil" },
      { href: "/admin/visao-geral", label: "Números do funil" },
    ],
  },
  {
    id: "dominios",
    label: "Domínios",
    href: "/admin/dominios",
    pages: [{ href: "/admin/dominios", label: "Domínios" }],
  },
  {
    id: "sistema",
    label: "Sistema",
    href: "/admin/sistema",
    pages: [
      { href: "/admin/sistema", label: "Saúde" },
      { href: "/admin/catalogo", label: "Catálogo" },
      { href: "/admin/categorias", label: "Categorias pedidas" },
    ],
  },
];

/** The sections on the phone's bottom bar; the rest sit under "Mais". */
export const MOBILE_PRIMARY = ["hoje", "sites", "servicos", "dominios"];

/** Whether the path is this address or a page under it ("/admin/sites/x", not "/admin/sitesx"). */
export function isUnder(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

export function sectionOf(path: string): AdminSection | undefined {
  if (path === "/admin") return adminSections[0];
  return adminSections
    .slice(1)
    .find((section) =>
      [...section.pages.map((page) => page.href), ...(section.also ?? [])].some((href) =>
        isUnder(path, href),
      ),
    );
}
