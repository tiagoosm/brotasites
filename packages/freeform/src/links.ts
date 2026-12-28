import type { SiteConfig13 } from "@brotasites/schema/v1.3";
import { planPages } from "@brotasites/schema/v1.3";
import type { Links } from "./html.js";

const whatsapp = (number: string, text: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** Families where an item is ordered; in the others it is asked about. */
const ORDERS = new Set(["food", "retail"]);

/**
 * Every address a page can link to, built here from the client's data (docs/security.md), with the
 * same first lines the catalog's templates write. "whatsapp:item" is a beginning: the filter adds
 * the item's name. `base` is the folder the site is served in ("/" or "/<site>/<token>/").
 */
export function linksOf(config: SiteConfig13, base = "/"): Links {
  const { address, contact, family, name, social } = config.business;
  const where = [
    name,
    [address.street, address.number].filter(Boolean).join(", "),
    address.district,
    `${address.city} - ${address.state}`,
  ];
  const { whatsapp: number, phone, email } = contact;
  return {
    home: base,
    ...(number
      ? {
          whatsapp: whatsapp(number, "Olá! Vi o site de vocês e quero saber mais."),
          "whatsapp:item": whatsapp(
            number,
            ORDERS.has(family) ? "Olá! Quero pedir: " : "Olá! Quero saber mais sobre: ",
          ),
        }
      : {}),
    ...(phone ? { phone: `tel:+${phone.length <= 11 ? `55${phone}` : phone}` } : {}),
    ...(email ? { email: `mailto:${email}` } : {}),
    ...(social.instagram
      ? { instagram: `https://www.instagram.com/${encodeURIComponent(social.instagram)}` }
      : {}),
    ...(social.facebook
      ? { facebook: `https://www.facebook.com/${encodeURIComponent(social.facebook)}` }
      : {}),
    ...(address.hasFixedAddress
      ? {
          map: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where.filter(Boolean).join(", "))}`,
        }
      : {}),
    ...Object.fromEntries(
      planPages(config)
        .filter((page) => page.mode === "page" && page.id !== "inicio")
        .map((page) => [`page:${page.id}`, `${base}${page.id}/`]),
    ),
  };
}
