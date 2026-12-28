import type { OpeningHours } from "@brotasites/schema/v1.2";
import { pageLabels, planPages, type SiteConfig13 } from "@brotasites/schema/v1.3";

// What the slots can show: the site's JSON, laid out by name. A key that exists and is empty is
// something the client did not give (its element leaves the page); a key that does not exist is
// a mistake of the drawing.

export interface Photo {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** The same photo in other widths ("/images/a-480.webp 480w, ..."). */
  srcset?: string;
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

/** A text in paragraphs. Nobody reads a wall: a long one is cut at its own sentences. */
export function paragraphs(text: string | undefined, max = 280): string[] {
  return (text ?? "")
    .split(/\n+/)
    .map((block) => block.trim())
    .filter(Boolean)
    .flatMap((block) => {
      if (block.length <= max * 1.25) return [block];
      const out: string[] = [];
      for (const sentence of block.split(/(?<=[.!?])\s+(?=[^a-z])/)) {
        const last = out.at(-1);
        // A leftover under a third of the size stays with the paragraph before it.
        if (last !== undefined && last.length + sentence.length < max) {
          out[out.length - 1] = `${last} ${sentence}`;
        } else out.push(sentence);
      }
      const tail = out.at(-1) ?? "";
      if (out.length > 1 && tail.length < max / 3) {
        out.splice(-2, 2, `${out.at(-2)} ${tail}`);
      }
      return out;
    });
}

const lines = (list: readonly string[]): Value[] => list.map((text) => ({ text }));

type Image = { assetId: string; alt: string } | null | undefined;
type Photos = (image: Image) => Value;

/** One item of any list: the same names whatever the page is, so one drawing fits a later edit. */
function item(photo: Photos, value: Record<string, unknown>): Value {
  const text = (...keys: string[]) => {
    for (const key of keys) if (typeof value[key] === "string") return value[key] as string;
    return "";
  };
  return {
    name: text("name", "title", "caption"),
    description: text("description", "text", "bio"),
    detail: text("role", "schedule"),
    price: text("price"),
    photo: photo(value.image as Image),
    before: photo(value.before as Image),
    after: photo(value.after as Image),
  };
}

/** The items under their categories, in the client's order. No category: one group with no name. */
function groups(photo: Photos, list: readonly Record<string, unknown>[]): Value[] {
  const found = new Map<string, Value[]>();
  for (const entry of list) {
    const name = typeof entry.category === "string" ? entry.category : "";
    found.set(name, [...(found.get(name) ?? []), item(photo, entry)]);
  }
  return [...found].map(([name, items]) => ({ name, items }));
}

/** Kinds whose items a visitor orders or asks about, one by one, by WhatsApp. */
const ORDERED = new Set([
  "produtos",
  "cardapio",
  "precos",
  "pacotes",
  "promocoes",
  "servicos",
  "cursos-turmas",
]);
export const isOrdered = (id: string) => ORDERED.has(id);

// biome-ignore lint/suspicious/noExplicitAny: sections and pages are read by shape, each field guarded.
type Loose = any;

export function contentOf(config: SiteConfig13, options: ContentOptions): Content {
  const { business } = config;
  const photo: Photos = (image) => {
    const file = image ? options.photos.get(image.assetId) : undefined;
    return file && image ? ({ ...file, alt: image.alt } as unknown as Value) : null;
  };
  const enabled = (list: readonly Loose[] | undefined, id: string): Loose =>
    list?.find((entry) => entry.id === id && entry.enabled)?.content;
  const section = (id: string) => enabled(config.sections, id);
  // The hybrid rule (docs/schema-1.3.md): what is short lives on the home page.
  const plan = planPages(config);
  const own = plan.filter((entry) => entry.mode === "page" && entry.id !== "inicio");
  const onHome = (id: string) => plan.some((entry) => entry.id === id && entry.mode === "anchor");
  const sectionList = (id: string, key: string): Record<string, unknown>[] =>
    section(id)?.[key] ?? [];

  /** Any kind, in the one shape every page and every short list uses. */
  const kind = (id: string): Value => {
    const page = enabled(config.pages, id);
    const from = page ?? section(id) ?? {};
    const about = section("sobre");
    return {
      id,
      title: (id === "sobre" ? about?.title : undefined) ?? from.title ?? labelOf(id),
      intro: from.intro ?? "",
      text: id === "sobre" ? lines([...paragraphs(about?.text), ...paragraphs(page?.history)]) : [],
      groups: groups(
        photo,
        from.members ?? (id === "galeria" ? [] : (from.items ?? [])).map(questionAsItem),
      ),
      photos: (id === "galeria" ? (from.images ?? []) : id === "sobre" ? [about?.image] : [])
        .map((image: Image) => ({ photo: photo(image) }))
        .filter((entry: { photo: Value }) => entry.photo !== null),
      values: lines(page?.values ?? []),
      numbers: (page?.numbers ?? []).map((entry: { value: string; label: string }) => ({
        value: entry.value,
        label: entry.label,
      })),
      areas: id === "areas-atendidas" ? areas : [],
    };
  };

  const address = business.address;
  const street = [address.street, address.number].filter(Boolean).join(", ");
  const place = [address.city, address.state].filter(Boolean).join(", ");
  const areas = (business.serviceArea ?? []).map((name) => ({ name }));
  const seen = new Set<string>();
  const about = kind("sobre") as { text: Value[]; values: Value[]; numbers: Value[] };
  const aboutPage = own.some((entry) => entry.id === "sobre");
  const aboutHere = onHome("sobre");
  const short = ["servicos", "galeria", "depoimentos", "faq", "sobre", "contato", "inicio"];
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
      ),
    },
    contact: {
      whatsapp: phoneText(business.contact.whatsapp),
      phone: phoneText(business.contact.phone),
      email: business.contact.email ?? "",
      instagram: business.social.instagram ? `@${business.social.instagram}` : "",
      facebook: business.social.facebook ?? "",
    },
    areas,
    hours: hoursList(business.openingHours),
    hoursNote: business.openingHours.note ?? "",
    // With a page of its own, the home page only opens the story.
    about: aboutPage ? about.text.slice(0, 1) : aboutHere ? about.text : [],
    values: aboutHere ? about.values : [],
    numbers: aboutHere ? about.numbers : [],
    services: onHome("servicos")
      ? sectionList("servicos", "items").map((entry) => item(photo, entry))
      : [],
    // What sets the business apart, as the client answered it.
    highlights: sectionList("diferenciais", "items").map((entry) => item(photo, entry)),
    steps: sectionList("como-funciona", "steps").map((entry) => item(photo, entry)),
    faq: onHome("faq")
      ? sectionList("faq", "items").map((entry) => ({
          question: String(entry.question),
          answer: String(entry.answer),
        }))
      : [],
    testimonials: onHome("depoimentos")
      ? sectionList("depoimentos", "items").map((entry) => ({
          name: String(entry.name ?? ""),
          text: String(entry.text ?? ""),
        }))
      : [],
    photos: [
      section("hero")?.image,
      section("sobre")?.image,
      ...(section("galeria")?.images ?? []).slice(0, onHome("galeria") ? undefined : 4),
    ]
      .map(photo)
      .filter((entry) => isPhoto(entry) && !seen.has(entry.src) && seen.add(entry.src))
      .map((entry) => ({ photo: entry })),
    pages: own.map(({ id, label }) => ({ name: label, id })),
    // Short lists of other kinds: each one is a section of the home page.
    more: Object.fromEntries(
      plan
        .filter((entry) => entry.mode === "anchor" && !short.includes(entry.id))
        .map((entry) => [entry.id, kind(entry.id)]),
    ),
    page: options.page ? kind(options.page) : {},
    text: { ...options.texts },
  };
}

const labelOf = (id: string) => pageLabels[id as keyof typeof pageLabels] ?? "";
/** The questions page: a question is the item's name. */
const questionAsItem = (entry: Record<string, unknown>) =>
  "question" in entry ? { name: entry.question, description: entry.answer } : entry;
