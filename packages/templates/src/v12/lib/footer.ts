import { createRandom, type Personality } from "@brotasites/catalog";
import type { SiteConfig } from "@brotasites/schema/v1.2";
import { type HoursRow, hoursRows, hoursSummary } from "./hours";
import {
  addressLine,
  directionsHref,
  emailHref,
  facebookHref,
  formatPhone,
  instagramHref,
  type Link,
  phoneHref,
  primaryContact,
  whatsappHref,
} from "./links";

// E57 PR 4: the rich footer of 1.3 sites marked `design.footer: "rich"`. The style comes from
// the identity (personality and seed), the content only from the business's own facts; the
// component (FooterRich.astro) draws this plan and decides nothing.

export type FooterStyle = "columns" | "centered" | "giant" | "compact";

const stylesFor: Record<Personality, readonly [FooterStyle, FooterStyle]> = {
  elegante: ["centered", "columns"],
  acolhedor: ["columns", "compact"],
  moderno: ["giant", "compact"],
  ousado: ["giant", "columns"],
  robusto: ["giant", "columns"],
};

/** One of the personality's two styles, the same for the same identity. */
export function footerStyle(personality: Personality, seed: string): FooterStyle {
  return createRandom(`${seed}|footer`).pick(stylesFor[personality]);
}

export interface FooterLink {
  label: string;
  href: string;
}

export interface FooterPlan {
  tagline: string | null;
  social: (FooterLink & { icon: "instagram" | "facebook" })[];
  /** The pages of the site; empty for a one-page site. */
  siteMap: FooterLink[];
  contact: (FooterLink & { icon: "chat" | "phone" | "mail"; external: boolean })[];
  /** The address and its "Como chegar" link, only for a fixed address. */
  address: { line: string; href: string } | null;
  /** Where a business without a fixed address works ("Atendemos: Centro e Vila Nova"). */
  area: string | null;
  hours: { rows: HoursRow[]; summary: string | null } | null;
  /** The call band, only on a page without a closing call. */
  band: Link | null;
  registration: string | null;
}

export function footerPlan(
  config: SiteConfig,
  opts: { siteMap: FooterLink[]; closingCall: boolean },
): FooterPlan {
  const { business } = config;
  const { whatsapp, phone, email } = business.contact;
  const social: FooterPlan["social"] = [];
  if (business.social.instagram) {
    social.push({
      icon: "instagram",
      label: `Instagram de ${business.name}`,
      href: instagramHref(business.social.instagram),
    });
  }
  if (business.social.facebook) {
    social.push({
      icon: "facebook",
      label: `Facebook de ${business.name}`,
      href: facebookHref(business.social.facebook),
    });
  }
  const contact: FooterPlan["contact"] = [];
  if (whatsapp) {
    contact.push({
      icon: "chat",
      label: formatPhone(whatsapp),
      href: whatsappHref(whatsapp),
      external: true,
    });
  }
  if (phone) {
    contact.push({
      icon: "phone",
      label: formatPhone(phone),
      href: phoneHref(phone),
      external: false,
    });
  }
  if (email) contact.push({ icon: "mail", label: email, href: emailHref(email), external: false });
  const fixed = business.address.hasFixedAddress;
  const places = business.serviceArea;
  const area =
    !fixed && places.length > 0
      ? `Atendemos: ${places.length === 1 ? places[0] : `${places.slice(0, -1).join(", ")} e ${places.at(-1)}`}`
      : null;
  // The client's choice in the contact section ("show hours") holds in the footer too.
  const contato = config.sections.find((section) => section.id === "contato");
  const showHours = contato?.id === "contato" ? contato.content.showHours : true;
  const rows = showHours ? hoursRows(business.openingHours) : [];
  const summary = showHours ? hoursSummary(business.openingHours) : null;
  const registration = business.registration
    ? `Registro profissional: ${business.registration.council} ${business.registration.number}`
    : null;
  return {
    tagline: business.tagline ?? null,
    social,
    siteMap: opts.siteMap.length > 1 ? opts.siteMap : [],
    contact,
    address: fixed ? { line: addressLine(business), href: directionsHref(business) } : null,
    area,
    hours: rows.length > 0 || summary ? { rows, summary } : null,
    band: opts.closingCall ? null : primaryContact(business),
    registration,
  };
}
