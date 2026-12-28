import type { OpeningHours } from "@brotasites/schema/v1.2";
import { pageLabels, type SiteConfig13 } from "@brotasites/schema/v1.3";

// What the slots can show: the site's JSON, laid out by name. A key that exists and is empty is
// something the client did not give (its element leaves the page); a key that does not exist is
// a mistake of the drawing.

export interface Photo {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Where the subject is, 0 to 100: the crop follows it. */
  focus?: { x: number; y: number };
}

export type Value = string | Photo | null | Value[] | { [key: string]: Value };
export type Content = { [key: string]: Value };

export const isPhoto = (value: Value | undefined): value is Photo & { [key: string]: Value } =>
  typeof value === "object" && value !== null && !Array.isArray(value) && "src" in value;

const dayNames = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const dayLabels = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

/** "Segunda a sexta", "Terça e quinta", "Sábado". */
function daysText(days: readonly string[]): string {
  const at = days.map((day) => dayNames.indexOf(day as "mon")).sort((a, b) => a - b);
  const names = at.map((index, i) => {
    const label = dayLabels[index] ?? "";
    return i === 0 ? label : label.toLowerCase();
  });
  const inRow = at.every((index, i) => i === 0 || index === (at[i - 1] ?? 0) + 1);
  if (inRow && names.length > 2) return `${names[0]} a ${names.at(-1)}`;
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
}

function hoursList(hours: OpeningHours): Value[] {
  if (hours.mode === "always") return [{ days: "Todos os dias", time: "24 horas" }];
  if (hours.mode === "byAppointment") return [{ days: "Com hora marcada", time: "" }];
  return hours.rules.map((rule) => ({
    days: daysText(rule.days),
    time: rule.intervals.map((item) => `${item.open} às ${item.close}`).join(" e "),
  }));
}

/** "5535999990000" as people write it: "(35) 99999-0000". */
function phoneText(digits: string | undefined): string {
  const local = (digits ?? "").replace(/^55(?=\d{10,11}$)/, "");
  const match = /^(\d{2})(\d{4,5})(\d{4})$/.exec(local);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : local;
}

export interface ContentOptions {
  /** The site's photos by asset id, as files the page can load. */
  photos: ReadonlyMap<string, Photo>;
  /** Texts the AI wrote for this drawing, edited by the client like any other. */
  texts: Readonly<Record<string, string>>;
  /** The inner page being drawn; the home without it. */
  page?: string;
}

type Item = {
  name: string;
  description?: string;
  category?: string;
  price?: string;
  image?: { assetId: string; alt: string } | null;
};

export function contentOf(config: SiteConfig13, options: ContentOptions): Content {
  const { business } = config;
  const photo = (image: { assetId: string; alt: string } | null | undefined): Photo | null => {
    const file = image ? options.photos.get(image.assetId) : undefined;
    return file && image ? { ...file, alt: image.alt } : null;
  };
  const items = (list: readonly Item[]): Value[] =>
    list.map((item) => ({
      name: item.name,
      description: item.description ?? "",
      category: item.category ?? "",
      price: item.price ?? "",
      photo: photo(item.image) as Value,
    }));
  // biome-ignore lint/suspicious/noExplicitAny: sections and pages are read by shape, each field guarded.
  const enabled = (list: readonly any[] | undefined, id: string): any =>
    list?.find((entry) => entry.id === id && entry.enabled)?.content;
  const section = (id: string) => enabled(config.sections, id);
  const pages = (config.pages ?? []).filter((page) => page.enabled);
  const address = business.address;
  const street = [address.street, address.number].filter(Boolean).join(", ");
  const place = [address.city, address.state].filter(Boolean).join(", ");
  const current = options.page ? enabled(pages, options.page) : undefined;
  const gallery = [
    section("hero")?.image,
    section("sobre")?.image,
    ...(section("galeria")?.images ?? []),
  ]
    .map(photo)
    .filter((item): item is Photo => item !== null);
  const seen = new Set<string>();
  return {
    business: {
      name: business.name,
      tagline: business.tagline ?? "",
      description: business.description ?? "",
      city: place,
      district: address.district ?? "",
      address: address.hasFixedAddress
        ? [street, address.district, place].filter(Boolean).join(" · ")
        : "",
      founded: business.foundedYear ? String(business.foundedYear) : "",
      registration: business.registration
        ? `${business.registration.council} ${business.registration.number}`
        : "",
      logo: photo(
        config.brand.logoAsset ? { assetId: config.brand.logoAsset, alt: business.name } : null,
      ) as Value,
    },
    contact: {
      whatsapp: phoneText(business.contact.whatsapp),
      phone: phoneText(business.contact.phone),
      email: business.contact.email ?? "",
      instagram: business.social.instagram ? `@${business.social.instagram}` : "",
    },
    areas: (business.serviceArea ?? []).map((name) => ({ name })),
    hours: hoursList(business.openingHours),
    hoursNote: business.openingHours.note ?? "",
    about: section("sobre")?.text ?? "",
    services: items(section("servicos")?.items ?? []),
    // What sets the business apart, as the client answered it.
    highlights: (section("diferenciais")?.items ?? []).map(
      (item: { title: string; text?: string }) => ({
        name: item.title,
        description: item.text ?? "",
      }),
    ),
    faq: (section("faq")?.items ?? []).map((item: { question: string; answer: string }) => ({
      question: item.question,
      answer: item.answer,
    })),
    photos: gallery
      .filter((item) => !seen.has(item.src) && seen.add(item.src))
      .map((item) => ({ photo: item as unknown as Value })),
    pages: pages.map((page) => ({ name: pageLabels[page.id], id: page.id })),
    page: current
      ? {
          // The about page keeps its title and main text in the "sobre" section.
          title: current.title ?? section("sobre")?.title ?? "",
          intro: current.intro ?? "",
          text: current.history ?? "",
          items: items(current.items ?? []),
        }
      : {},
    text: { ...options.texts },
  };
}
