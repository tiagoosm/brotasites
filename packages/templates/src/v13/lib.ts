import type { Page, PageId, PlannedPage, SiteConfig13 } from "@brotasites/schema/v1.3";
import { facebookHref, instagramHref } from "../v12/lib/links";

// Head data of a 1.3 page (E56 PR 5a): structured data only from facts the client gave.

/** The navbar style: the config's, else one that suits the personality. */
export function navStyleFor(config: SiteConfig13) {
  if (config.navigation.style) return config.navigation.style;
  switch (config.design.identity?.personality) {
    case "elegante":
      return "centro" as const;
    case "acolhedor":
      return "pilula" as const;
    case "robusto":
    case "ousado":
      return "faixa" as const;
    default:
      return "linha" as const;
  }
}

export function localBusinessJsonLd(config: SiteConfig13, url: string, image?: string) {
  const { business } = config;
  const sameAs = [
    business.social.instagram && instagramHref(business.social.instagram),
    business.social.facebook && facebookHref(business.social.facebook),
  ].filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: business.name,
    description: business.description || undefined,
    url: `${url}/`,
    image,
    telephone: business.contact.phone ? `+55${business.contact.phone.slice(-11)}` : undefined,
    email: business.contact.email,
    foundingDate: business.foundedYear ? String(business.foundedYear) : undefined,
    address: business.address.hasFixedAddress
      ? {
          "@type": "PostalAddress",
          streetAddress: [business.address.street, business.address.number]
            .filter(Boolean)
            .join(", "),
          addressLocality: business.address.city,
          addressRegion: business.address.state,
          postalCode: business.address.zip,
          addressCountry: "BR",
        }
      : undefined,
    areaServed: business.address.hasFixedAddress ? undefined : business.serviceArea,
    sameAs: sameAs.length ? sameAs : undefined,
  };
}

/** A subpage: where it sits in the site and, for a catalog, the names of its items. */
export function subPageJsonLd(
  config: SiteConfig13,
  url: string,
  planned: PlannedPage,
  page: Page | undefined,
) {
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Início", item: `${url}/` },
      { "@type": "ListItem", position: 2, name: planned.label, item: `${url}/${planned.id}/` },
    ],
  };
  const items =
    page && "items" in page.content && Array.isArray(page.content.items)
      ? page.content.items.flatMap((item: { name?: string; title?: string }) =>
          item.name || item.title ? [item.name ?? item.title] : [],
        )
      : [];
  if (items.length === 0) return [breadcrumb];
  return [
    breadcrumb,
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `${planned.label} · ${config.business.name}`,
      itemListElement: items.map((name, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name,
      })),
    },
  ];
}

/** The page id of an own page in the config, if any. */
export const ownPage = (config: SiteConfig13, id: PageId) =>
  config.pages.find((page) => page.id === id);

/** Up to 160 characters, cut at a word. */
export function shortText(text: string, max = 160): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).trimEnd()}…`;
}
