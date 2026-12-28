import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ModelImage } from "@brotasites/ai";
import { configOf, edgeCases, type Facts, facts } from "@brotasites/ai/evals";
import { contentOf, type DirectionId, type Links, type Photo } from "@brotasites/freeform";
import { cleanImage } from "@brotasites/generator";
import { pageLabels, type SiteConfig13, siteConfig13Schema } from "@brotasites/schema/v1.3";
import sharp from "sharp";
import type { PipelineStore } from "../store.js";

// The three fictional businesses of the prototype (E64, step 6): different trades, one without a
// single photo. Every fact is invented; the photos are public domain (THIRD_PARTY_LICENSES.md).

export type BusinessId = "cafe" | "flores" | "oficina";

export interface PrototypeBusiness {
  id: BusinessId;
  facts: Facts;
  /** The direction the pretend owner chooses, the same in every arm. */
  choice: DirectionId;
  photos: { file: string; alt: string }[];
  /** The inner page drawn after the "payment". */
  page: "cardapio" | "produtos" | "sobre";
  items: {
    name: string;
    description?: string;
    price?: string;
    photo?: number;
    category?: string;
  }[];
}

const named = (list: readonly Facts[], name: string): Facts => {
  const item = list.find((entry) => entry.name === name);
  if (!item) throw new Error(`Unknown business: ${name}`);
  return item;
};

export const prototypeBusinesses = (): PrototypeBusiness[] => [
  {
    id: "cafe",
    facts: named(facts, "Café Grão Mineiro"),
    choice: "contraste",
    photos: [
      { file: "cafe-coado.jpg", alt: "Café coado visto de cima, numa xícara amarela" },
      { file: "graos-na-torra.jpg", alt: "Grãos de café durante a torra" },
      { file: "cappuccino.jpg", alt: "Cappuccino com desenho no leite" },
      { file: "croissants.jpg", alt: "Croissants saídos do forno" },
      { file: "cafe-gelado-com-creme.jpg", alt: "Café gelado com creme num copo de vidro" },
    ],
    page: "cardapio",
    items: [
      { name: "Café coado na V60", price: "R$ 14,00", photo: 0, category: "Cafés" },
      { name: "Chemex para dois", price: "R$ 26,00", category: "Cafés" },
      { name: "Prensa francesa", price: "R$ 18,00", category: "Cafés" },
      { name: "Cappuccino", price: "R$ 13,50", photo: 2, category: "Cafés" },
      { name: "Café gelado com creme", price: "R$ 19,00", photo: 4, category: "Cafés" },
      {
        name: "Pão de queijo",
        description: "Assado na hora.",
        price: "R$ 7,00",
        category: "Do forno",
      },
      { name: "Croissant", price: "R$ 12,00", photo: 3, category: "Do forno" },
      {
        name: "Café em grãos",
        description: "Torra própria.",
        price: "R$ 48,00/250 g",
        photo: 1,
        category: "Para levar",
      },
    ],
  },
  {
    id: "flores",
    facts: {
      family: "retail",
      category: "floricultura",
      name: "Flor de Laranjeira",
      city: "Holambra",
      state: "SP",
      district: "Jardim das Tulipas",
      street: "Rua dos Girassóis",
      number: "208",
      tagline: "Flores colhidas na semana",
      description:
        "Floricultura de duas irmãs que compram direto dos produtores de Holambra. Buquês, arranjos para casamento e assinatura de flores para casa.",
      services: [
        ["Buquês", "Montados na hora, com as flores da semana."],
        ["Casamentos", "Buquê da noiva, mesa e altar."],
        ["Assinatura de flores", "Um arranjo novo em casa, toda sexta-feira."],
        ["Entrega", "No mesmo dia, em Holambra, para pedidos até as 14h."],
      ],
      faq: [
        ["Vocês entregam no mesmo dia?", "Sim, em Holambra, para pedidos até as 14h."],
        [
          "Posso escolher as flores do buquê?",
          "Pode. Mande uma foto do que você gosta pelo WhatsApp.",
        ],
      ],
      feelings: ["acolhedor"],
      brandColors: ["#7A2E3A", "#E9A15B"],
      whatsapp: "5519955550101",
      hours: [
        [["mon", "tue", "wed", "thu", "fri"], "08:00", "18:00"],
        [["sat"], "08:00", "13:00"],
      ],
    },
    choice: "evolucao",
    photos: [
      { file: "buque-colorido.jpg", alt: "Buquê com lírios laranja e flores roxas" },
      { file: "rosas-cor-de-rosa.jpg", alt: "Rosas cor-de-rosa de perto" },
      { file: "girassois.jpg", alt: "Girassóis e café sobre uma mesa de madeira" },
      { file: "rosas-vermelhas.jpg", alt: "Rosas vermelhas no jardim" },
    ],
    page: "produtos",
    items: [
      { name: "Buquê da semana", description: "Flores da estação.", price: "R$ 95,00", photo: 0 },
      { name: "Buquê de girassóis", price: "R$ 85,00", photo: 2 },
      { name: "Rosas cor-de-rosa", description: "Dúzia.", price: "R$ 110,00", photo: 1 },
      { name: "Rosas vermelhas", description: "Dúzia.", price: "R$ 110,00", photo: 3 },
      { name: "Arranjo para mesa", price: "A partir de R$ 140,00" },
      { name: "Flores para casamento", price: "Sob consulta" },
    ],
  },
  {
    id: "oficina",
    facts: { ...named(edgeCases, "Oficina Três Irmãos"), brandColors: ["#1D4E89", "#F2B705"] },
    choice: "fiel-a-marca",
    photos: [],
    page: "sobre",
    items: [],
  },
];

/** Where the photos are: next to the working directory, in the repository and in the image. */
export const photosDir = (id: BusinessId) => join(process.cwd(), "prototype", id);

/** One run's subject: a fictional business, or the copy of an existing site. */
export interface PreparedBusiness {
  business: { id: string; choice: DirectionId; page: string };
  config: SiteConfig13;
  photos: Map<string, Photo>;
  links: Links;
  /** The photos the model looks at, small. */
  images: ModelImage[];
  /** What each attached image is, when they are not simply photos.0 to photos.N. */
  captions?: string[];
}

const linksOf = (config: SiteConfig13): Links => {
  const { contact, address } = config.business;
  const where = [address.street, address.number, address.city, address.state]
    .filter(Boolean)
    .join(", ");
  return {
    home: "/",
    ...(contact.whatsapp ? { whatsapp: `https://wa.me/${contact.whatsapp}` } : {}),
    ...(contact.phone ? { phone: `tel:+55${contact.phone}` } : {}),
    ...(contact.email ? { email: `mailto:${contact.email}` } : {}),
    ...(address.street
      ? { map: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}` }
      : {}),
    ...Object.fromEntries(
      (config.pages ?? [])
        .filter((page) => page.enabled)
        .map((page) => [`page:${page.id}`, `/${page.id}/`]),
    ),
  };
};

/**
 * The business as the product would have it: the same photo cleaning, and a valid 1.3 config.
 * `imagesDir` receives the photo files every page of the run uses.
 */
export async function prepare(
  business: PrototypeBusiness,
  imagesDir: string,
): Promise<PreparedBusiness> {
  const photos = new Map<string, Photo>();
  const images: ModelImage[] = [];
  const ids: string[] = [];
  await mkdir(imagesDir, { recursive: true });
  for (const { file, alt } of business.photos) {
    const path = join(photosDir(business.id), file);
    if (!existsSync(path)) throw new Error(`Photo not found: ${path}`);
    const raw = await readFile(path);
    const clean = await cleanImage(raw, { adjust: true });
    const id = randomUUID();
    const name = file.replace(/\.jpg$/, ".webp");
    await writeFile(join(imagesDir, name), clean.data);
    // The same photo standing up, for the difficult data (stressed).
    await sharp(clean.data)
      .resize(800, 1200, { fit: "cover" })
      .toFile(join(imagesDir, name.replace(".webp", "-em-pe.webp")));
    photos.set(id, {
      src: `/images/${name}`,
      width: clean.width,
      height: clean.height,
      alt,
      ...(clean.frame ? { focus: clean.frame.focus } : {}),
    });
    ids.push(id);
    images.push({ mediaType: "image/jpeg", data: raw.toString("base64") });
  }
  const image = (at: number | undefined) => {
    const id = at === undefined ? undefined : ids[at];
    return id ? { assetId: id, alt: business.photos[at as number]?.alt ?? "" } : undefined;
  };
  const base = configOf(business.facts);
  const pages = [
    ...(business.page === "sobre"
      ? [{ id: "sobre", enabled: true, content: { values: [], numbers: [] } }]
      : [
          {
            id: business.page,
            enabled: true,
            content: {
              title: pageLabels[business.page],
              items: business.items.map(({ photo, ...item }) => ({
                ...item,
                ...(image(photo) ? { image: image(photo) } : {}),
              })),
            },
          },
        ]),
  ];
  const config = siteConfig13Schema.parse({
    ...base,
    schemaVersion: "1.3",
    sections: [
      ...base.sections.map((section) =>
        section.id === "hero"
          ? { ...section, content: { ...section.content, image: image(0) ?? null } }
          : section,
      ),
      ...(ids.length > 1
        ? [
            {
              id: "galeria",
              enabled: true,
              content: { title: "Fotos", images: ids.slice(1).map((_, at) => image(at + 1)) },
            },
          ]
        : []),
    ],
    pages,
  });
  return { business, config, photos, links: linksOf(config), images };
}

/** The part of the store a copy needs. It only reads. */
export type SiteReader = Pick<PipelineStore, "loadSite" | "listAssets" | "downloadAsset">;

/** For the model's eyes only: enough to see the photo, few tokens. */
const small = async (data: Uint8Array): Promise<ModelImage> => ({
  mediaType: "image/jpeg",
  data: (
    await sharp(data)
      .resize(1000, 1000, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 80 })
      .toBuffer()
  ).toString("base64"),
});

/**
 * An existing site drawn again beside itself (E64): the same answers, logo and photos as its last
 * build. Everything is read, nothing is written back.
 */
export async function prepareSite(
  reader: SiteReader,
  siteId: string,
  imagesDir: string,
  options: { choice?: DirectionId; page?: string } = {},
): Promise<PreparedBusiness> {
  const site = await reader.loadSite(siteId);
  const config = siteConfig13Schema.parse(site.config);
  const pages = (config.pages ?? []).filter((page) => page.enabled).map((page) => page.id);
  const page = options.page ?? pages[0];
  if (!page || !pages.includes(page as (typeof pages)[number])) {
    throw new Error(`page must be one of ${pages.join(", ") || "(this site has none)"}`);
  }
  const choice = options.choice ?? (config.design.approvedDirectionId as DirectionId | undefined);
  if (!choice) throw new Error("This site has no chosen direction: send one.");
  await mkdir(imagesDir, { recursive: true });
  const photos = new Map<string, Photo>();
  const seen = new Map<string, ModelImage>();
  let logo = "";
  const used = JSON.stringify(config);
  for (const asset of await reader.listAssets(siteId)) {
    if (!used.includes(asset.id)) continue;
    const isLogo = asset.id === config.brand.logoAsset;
    const clean = await cleanImage(await reader.downloadAsset(asset), {
      kind: isLogo ? "logo" : "image",
    });
    const name = isLogo ? "logo" : `foto-${photos.size + 1}`;
    await writeFile(join(imagesDir, `${name}.webp`), clean.data);
    if (!isLogo) {
      await sharp(clean.data)
        .resize(800, 1200, { fit: "cover" })
        .toFile(join(imagesDir, `${name}-em-pe.webp`));
    }
    photos.set(asset.id, {
      src: `/images/${name}.webp`,
      width: clean.width,
      height: clean.height,
      alt: "",
      ...(clean.frame && !isLogo ? { focus: clean.frame.focus } : {}),
    });
    seen.set(asset.id, await small(clean.data));
    if (isLogo) {
      const background = clean.logo?.background;
      logo =
        background?.kind === "solid"
          ? `it has its own solid background, ${background.hex}: on that same color it blends in, on any other it shows as a plate`
          : `it has a transparent background and ${clean.logo?.content.tone ?? "mixed"} content`;
    }
  }
  // The same order as the slots: the general photos first, then each item's.
  const bySrc = new Map([...photos].map(([id, photo]) => [photo.src, id]));
  const captions: string[] = [];
  const images: ModelImage[] = [];
  const attach = (id: string | undefined, caption: string) => {
    const image = id && seen.get(id);
    if (!image) return;
    seen.delete(id);
    images.push(image);
    captions.push(caption);
  };
  const general = contentOf(config, { photos, texts: {} }).photos as { photo: Photo }[];
  for (const [at, { photo }] of general.entries()) {
    attach(bySrc.get(photo.src), `photos.${at}.photo`);
  }
  // biome-ignore lint/suspicious/noExplicitAny: every section and page has its own shape; only items with a photo count.
  const lists = [...config.sections, ...(config.pages ?? [])].flatMap((item: any) =>
    item.enabled && item.id !== "galeria" ? (item.content.items ?? []) : [],
  ) as { name: string; image?: { assetId: string } | null }[];
  for (const item of lists) attach(item.image?.assetId, `item.photo of "${item.name}"`);
  attach(
    config.brand.logoAsset ?? undefined,
    `the logo, business.logo; ${logo}. Show it whole in the header with <img data-photo="business.logo">, never cropped or redrawn`,
  );
  return {
    business: { id: "site", choice, page },
    config,
    photos,
    links: linksOf(config),
    images,
    captions,
  };
}

/** Difficult data for a finished drawing: what a client may type later in "Meu site". */
export function stressed(
  prepared: PreparedBusiness,
): { name: string; prepared: PreparedBusiness }[] {
  const change = (name: string, edit: (config: SiteConfig13) => void, photos = prepared.photos) => {
    const config = structuredClone(prepared.config);
    edit(config);
    return { name, prepared: { ...prepared, config, photos } };
  };
  const services = (config: SiteConfig13) => {
    const section = config.sections.find((item) => item.id === "servicos");
    return section?.id === "servicos" ? section.content : undefined;
  };
  const portrait = new Map(
    [...prepared.photos].map(([id, photo]) => [
      id,
      id === prepared.config.brand.logoAsset
        ? photo
        : { ...photo, src: photo.src.replace(".webp", "-em-pe.webp"), width: 800, height: 1200 },
    ]),
  );
  return [
    change("long names and a full list", (config) => {
      config.business.name = "Comercial Nossa Senhora Aparecida e Filhos";
      const content = services(config);
      if (content) {
        const [first] = content.items;
        content.items = Array.from({ length: 24 }, (_, at) => ({
          ...first,
          name:
            at % 3 === 0
              ? "Atendimento em domicílio para empresas e condomínios"
              : `Item ${at + 1}`,
          price: at % 2 === 0 ? "A partir de R$ 1.250,00/unidade" : undefined,
        })) as typeof content.items;
      }
    }),
    change("one item, no price, no photo", (config) => {
      const content = services(config);
      if (content) {
        content.items = content.items.slice(0, 1).map((item) => ({ ...item, price: undefined }));
      }
      for (const section of config.sections) {
        if (section.id === "hero") section.content.image = null;
        if (section.id === "galeria") section.enabled = false;
      }
    }),
    ...(prepared.photos.size > 0 ? [change("portrait photos", () => {}, portrait)] : []),
  ];
}
