import { z } from "zod";
import { bestCategoryFor } from "./category-search.js";
import { type OpeningHours, openingHoursSchema } from "./hours.js";
import { type PageChoices, pageChoicesFor } from "./page-matrix.js";
import { PHOTO_LIMITS, type PhotoPlaces, placePhotos } from "./photo-places.js";
import {
  allowsPrices,
  costAnswered,
  costSchema,
  PRICE_TEXT_MAX,
  type Priced,
  priceText,
} from "./price.js";
import {
  assetIdSchema,
  cleanText,
  emailSchema,
  facebookSchema,
  hexColorSchema,
  instagramSchema,
  phoneSchema,
  stateSchema,
  subdomainSchema,
  whatsappSchema,
  zipSchema,
} from "./primitives.js";
import { type Cta, iconNames, SERVICES_MAX } from "./sections.js";
import { feelings, type Identity, type SiteConfigInput } from "./site-config.js";
import {
  categories,
  categoryIds,
  categoryInfo,
  type Family,
  familyInfo,
  type LaunchWave,
  OTHER_CATEGORY,
  type SectionId,
  sectionIds,
} from "./taxonomy.js";

// The 5-step form of docs/form-flow.md and how its answers become a 1.2 config. After the 5
// steps come two phases that are not steps: choosing one of the 3 directions and publishing
// (the address, the approval, the payment), on the site's own pages. The draft is saved at
// every step, so every field is optional here; each step checks its own answers with
// the step schemas, and `missingToGenerate` checks the minimum before the client sends them.
// Messages are user-facing (pt-BR).

export const formSteps12 = [
  {
    slug: "negocio",
    title: "Seu negócio",
    question: "Qual é o seu negócio?",
    description: "Quanto mais detalhe real, mais o site fica com a sua cara.",
  },
  {
    slug: "marca",
    title: "Marca e sensação",
    question: "Como você quer que o seu negócio pareça?",
    description: "Logo e cores são opcionais. Sem logo, criamos um monograma.",
  },
  {
    // E56 PR 5b: the step is about pages now; the slug stays (links and saved progress).
    slug: "secoes",
    title: "Páginas",
    question: "Quais páginas o seu site vai ter?",
    description: "As recomendadas para o seu negócio já vêm ligadas.",
  },
  {
    slug: "conteudo",
    title: "Conteúdo",
    question: "O que você oferece?",
    description: "Escreva do seu jeito: a gente arruma o texto.",
  },
  {
    slug: "contato",
    title: "Contato",
    question: "Como os clientes falam com você?",
    description: "Pelo menos um canal: WhatsApp, telefone ou e-mail.",
  },
] as const;

export type FormStepSlug12 = (typeof formSteps12)[number]["slug"];

/**
 * The steps a saved draft lists as done, as the 5-step form knows them. Drafts saved before
 * 2026-11-05 may also list "direcao" and "endereco" (the old steps 6 and 7): they are dropped,
 * never an error, and the answers stay as they were.
 */
export function knownSteps(completed: readonly unknown[] | null | undefined): FormStepSlug12[] {
  const known = new Set<string>(formSteps12.map((step) => step.slug));
  return (completed ?? []).filter(
    (slug): slug is FormStepSlug12 => typeof slug === "string" && known.has(slug),
  );
}

/** The questions that make a site specific (docs/form-flow.md, step 1). */
export const storyQuestions = [
  ["origin", "Como o negócio começou?"],
  ["unique", "O que só vocês fazem?"],
  ["praise", "O que os clientes mais elogiam?"],
  ["space", "Como é o lugar?"],
  ["place", "Algum detalhe do bairro ou da cidade?"],
  ["bestseller", "O que é mais pedido?"],
] as const;
export type StoryKey = (typeof storyQuestions)[number][0];

/** What a short answer means once the question is gone (E64): "O mais pedido: pão de queijo". */
const storyLeads: Partial<Record<StoryKey, string>> = {
  unique: "Só aqui",
  praise: "Os clientes elogiam",
  space: "O lugar",
  bestseller: "O mais pedido",
};
/** Up to this many words an answer is a fragment; longer ones are the client's own sentence. */
const FRAGMENT_WORDS = 6;

/** The story answers as sentences, each one clear without its question. */
function storySentences(story: Partial<Record<StoryKey, string>> | undefined): string[] {
  return storyQuestions.flatMap(([key]) => {
    const answer = story?.[key]?.trim();
    if (!answer) return [];
    const lead = storyLeads[key];
    const fragment = answer.split(/\s+/).length <= FRAGMENT_WORDS && !/[.!?…]$/.test(answer);
    return [sentence(lead && fragment ? `${lead}: ${answer}` : answer)];
  });
}

/** The first `max` characters, ending at a whole sentence when there is one. */
function wholeSentences(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (end > max / 2 ? cut.slice(0, end + 1) : cut).trim();
}

const text = (max: number, message?: string) =>
  z
    .string()
    .trim()
    .max(max, message ?? `Use até ${max} caracteres.`);

export const photoAnswerSchema = z.object({
  assetId: assetIdSchema,
  alt: text(160),
  // E56: "portfolio", "antes" and "depois" feed those pages (before and after pair in order).
  use: z.enum(["hero", "sobre", "galeria", "portfolio", "antes", "depois"]).optional(),
  // E59: which before and after go together, once the client arranged the photos.
  pair: z
    .int()
    .min(0)
    .max(PHOTO_LIMITS.general - 1)
    .optional(),
  showsPeople: z.boolean().optional(),
  peopleConsent: z.boolean().optional(),
  showsMinor: z.boolean().optional(),
  minorConsent: z.boolean().optional(),
  /**
   * E64: light, color and crop corrected on the site's copy (the original file stays). On for
   * every photo sent since then; a photo from before has no answer and stays as it was.
   */
  adjust: z.boolean().optional(),
});
export type PhotoAnswer = z.infer<typeof photoAnswerSchema>;
/** E59: the photo of one product, service, course or person. */
const itemPhotoSchema = photoAnswerSchema.omit({ use: true, pair: true });

/**
 * E56: the page kinds the form can turn on (schema 1.3 own pages; the about page's extras ride
 * the "sobre" section). Kept here as plain ids so 1.2's form does not import 1.3.
 */
export const formPageIds = [
  "produtos",
  "cardapio",
  "pacotes",
  "promocoes",
  "portfolio",
  "equipe",
  "cursos-turmas",
  "antes-depois",
  "areas-atendidas",
  "marcas",
] as const;
export type FormPageId = (typeof formPageIds)[number];
export const catalogPageIds = ["produtos", "cardapio", "pacotes", "promocoes"] as const;
export type CatalogPageId = (typeof catalogPageIds)[number];
/** Lists a draft may hold: "precos" is only what `readDraft` could not join (E64), never shown. */
const catalogListIds = [...catalogPageIds, "precos"] as const;
/** Before-and-after only shows real jobs, never in beauty or health (schema 1.3). */
export const beforeAfterFormFamilies: readonly Family[] = [
  "home-services",
  "automotive",
  "events-creative",
];

/** Two full lists of before E64 (48 each) fit in Produtos. */
const CATALOG_LIST_MAX = 96;

const named = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Use até ${max} caracteres.`);

export const catalogAnswerSchema = z.object({
  name: named(60, "Dê um nome ao item."),
  description: text(200).optional(),
  /** The free text of before E64; `cost` replaces it once answered. */
  price: text(PRICE_TEXT_MAX).optional(),
  cost: costSchema.nullable().optional(),
  category: text(40).optional(),
  photo: itemPhotoSchema.optional(),
});

export const businessAnswersSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do negócio.").max(80, "Use até 80 caracteres."),
  // E56: "outro" is no longer a choice; it stays in the config schema only for old configs.
  category: z.enum(
    categoryIds.filter((id) => id !== OTHER_CATEGORY) as [string, ...string[]],
    "Escolha o tipo de negócio.",
  ),
  /** E56: the name the client typed in "Não achei o meu"; the site's text uses it. */
  categoryLabel: z
    .string()
    .trim()
    .min(2, "Use pelo menos 2 letras.")
    .max(60, "Use até 60 caracteres.")
    .optional(),
  city: z.string().trim().min(2, "Informe a cidade.").max(80, "Use até 80 caracteres."),
  state: stateSchema,
  description: text(500, "Use até 500 caracteres."),
  foundedYear: z
    .int("Use só números.")
    .min(1900, "Confira o ano.")
    .refine((year) => year <= new Date().getFullYear(), "O ano não pode estar no futuro.")
    .optional(),
  story: z
    .partialRecord(
      z.enum(storyQuestions.map(([key]) => key) as [StoryKey, ...StoryKey[]]),
      text(200),
    )
    .optional(),
});

export const brandAnswersSchema = z.object({
  logoAsset: assetIdSchema.nullable(),
  brandColors: z.array(hexColorSchema).max(3, "Escolha até 3 cores."),
  feelings: z
    .array(z.enum(feelings))
    .max(2, "Escolha até 2 sensações.")
    .refine((list) => new Set(list).size === list.length, "Cada sensação só uma vez."),
});

export const contentAnswersSchema = z
  .object({
    services: z
      .array(
        z.object({
          name: z
            .string()
            .trim()
            .min(1, "Dê um nome ao serviço.")
            .max(60, "Use até 60 caracteres."),
          description: text(200).optional(),
          price: text(PRICE_TEXT_MAX).optional(),
          cost: costSchema.nullable().optional(),
          photo: itemPhotoSchema.optional(),
        }),
      )
      .max(SERVICES_MAX, `Use até ${SERVICES_MAX} serviços.`),
    highlights: z
      .array(
        z.object({
          title: z
            .string()
            .trim()
            .min(1, "Dê um título ao diferencial.")
            .max(60, "Use até 60 caracteres."),
          text: text(200).optional(),
        }),
      )
      .max(8, "Use até 8 diferenciais."),
    faq: z
      .array(
        z.object({
          question: z
            .string()
            .trim()
            .min(1, "Escreva a pergunta.")
            .max(120, "Use até 120 caracteres."),
          answer: z
            .string()
            .trim()
            .min(1, "Escreva a resposta da pergunta.")
            .max(400, "Use até 400 caracteres."),
        }),
      )
      .max(10, "Use até 10 perguntas."),
    testimonials: z
      .array(
        z.object({
          name: z
            .string()
            .trim()
            .min(1, "Informe o nome de quem deu o depoimento.")
            .max(60, "Use até 60 caracteres."),
          context: text(60).optional(),
          text: z
            .string()
            .trim()
            .min(1, "Escreva o depoimento.")
            .max(300, "Use até 300 caracteres."),
          authorized: z.literal(true, "Confirme que a pessoa autorizou o uso do depoimento."),
        }),
      )
      .max(6, "Use até 6 depoimentos."),
    photos: z
      .array(photoAnswerSchema)
      .max(PHOTO_LIMITS.general, `Use até ${PHOTO_LIMITS.general} fotos.`),
    /** E59: the client saw where each photo shows; the site then follows it to the letter. */
    photosPlaced: z.literal(true).optional(),
    // E56: what the pages need. Optional so drafts from before pages still pass.
    catalog: z
      .partialRecord(
        z.enum(catalogListIds),
        z
          .array(catalogAnswerSchema)
          .max(CATALOG_LIST_MAX, `Use até ${CATALOG_LIST_MAX} itens por página.`),
      )
      .optional(),
    team: z
      .array(
        z.object({
          name: named(60, "Escreva o nome da pessoa."),
          role: text(60).optional(),
          bio: text(130).optional(),
          photo: itemPhotoSchema.optional(),
        }),
      )
      .max(16, "Use até 16 pessoas.")
      .optional(),
    courses: z
      .array(
        z.object({
          name: named(60, "Dê um nome ao curso ou à turma."),
          description: text(130).optional(),
          schedule: text(60).optional(),
          price: text(PRICE_TEXT_MAX).optional(),
          cost: costSchema.nullable().optional(),
          photo: itemPhotoSchema.optional(),
        }),
      )
      .max(24, "Use até 24 cursos ou turmas.")
      .optional(),
    brands: z.array(named(40, "Escreva o nome da marca.")).max(30, "Use até 30 marcas.").optional(),
    about: z
      .object({
        history: text(1200).optional(),
        values: z.array(named(80, "Escreva o valor.")).max(6, "Use até 6 valores.").optional(),
        // Numbers only from the client ("25 anos"), never written by the AI.
        numbers: z
          .array(
            z.object({
              value: named(12, "Escreva o número, como 25 anos."),
              label: named(40, "Diga o que o número conta."),
            }),
          )
          .max(4, "Use até 4 números.")
          .optional(),
      })
      .optional(),
  })
  .superRefine((content, ctx) => {
    const check = (photo: PhotoAnswer | undefined, path: (string | number)[], person = false) => {
      if (photo && (photo.showsPeople || person) && !photo.peopleConsent) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "peopleConsent"],
          message: person
            ? "Confirme que cada pessoa da equipe autorizou o uso da foto."
            : "Confirme que as pessoas da foto autorizaram o uso.",
        });
      }
      if (photo?.showsMinor && !photo.minorConsent) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "minorConsent"],
          message: "Confirme que os responsáveis autorizaram o uso da foto.",
        });
      }
    };
    content.photos.forEach((photo, index) => {
      check(photo, ["photos", index]);
    });
    const lists: [string, { photo?: PhotoAnswer }[]][] = [
      ["services", content.services],
      ["courses", content.courses ?? []],
      ["team", content.team ?? []],
    ];
    for (const [name, items] of lists)
      items.forEach((item, index) => {
        check(item.photo, [name, index, "photo"], name === "team");
      });
    for (const [id, items] of Object.entries(content.catalog ?? {}))
      items?.forEach((item, index) => {
        check(item.photo, ["catalog", id, index, "photo"]);
      });
    if (itemPhotos(content).length > PHOTO_LIMITS.items) {
      ctx.addIssue({
        code: "custom",
        path: ["photos"],
        message: `Use até ${PHOTO_LIMITS.items} fotos nos itens.`,
      });
    }
  });

export const contactAnswersSchema = z
  .object({
    whatsapp: whatsappSchema.optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional(),
    hasFixedAddress: z.boolean(),
    street: text(120).optional(),
    number: text(20).optional(),
    district: text(80).optional(),
    zip: zipSchema.optional(),
    serviceArea: z
      .array(
        z
          .string()
          .trim()
          .min(2, "Escreva o nome do bairro ou da cidade.")
          .max(60, "Use até 60 caracteres por bairro ou cidade."),
      )
      .max(10, "Use até 10 bairros ou cidades."),
    openingHours: openingHoursSchema,
    instagram: instagramSchema.optional(),
    facebook: facebookSchema.optional(),
    registration: z
      .object({
        council: z
          .string()
          .trim()
          .min(2, "Informe o conselho, como CRP ou CRO.")
          .max(20, "Use até 20 caracteres."),
        number: z
          .string()
          .trim()
          .min(1, "Informe o número do registro.")
          .max(30, "Use até 30 caracteres."),
      })
      .optional(),
  })
  .superRefine((contact, ctx) => {
    if (!contact.whatsapp && !contact.phone && !contact.email) {
      ctx.addIssue({
        code: "custom",
        path: ["whatsapp"],
        message: "Informe pelo menos um contato: WhatsApp, telefone ou e-mail.",
      });
    }
    if (contact.hasFixedAddress && !contact.street) {
      ctx.addIssue({ code: "custom", path: ["street"], message: "Informe a rua do endereço." });
    }
    if (!contact.hasFixedAddress && contact.serviceArea.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["serviceArea"],
        message: "Informe os bairros ou cidades que você atende.",
      });
    }
  });

/** Everything the form saved so far. Each part is checked by its step's schema when completed. */
export interface FormDraft {
  business?: Partial<z.input<typeof businessAnswersSchema>>;
  brand?: Partial<z.input<typeof brandAnswersSchema>>;
  /** Sections after the hero the client left on; the family's defaults until they choose. */
  sections?: SectionId[];
  /** E56: the own pages the client left on; the family's recommended ones until they choose. */
  pages?: FormPageId[];
  content?: Partial<z.input<typeof contentAnswersSchema>>;
  contact?: Partial<z.input<typeof contactAnswersSchema>>;
  /** The address on BASE_DOMAIN. */
  site?: { subdomain?: string };
  /**
   * Colors the client changes after approving a direction (the identity stays locked). The
   * build keeps them only with AA contrast, pulling them to the nearest passing tone if needed.
   */
  colorOverrides?: Partial<Record<"primary" | "accent", string>>;
  /** E59 PR 5: changes made on the finished site (v1.3/edits.ts). */
  edits?: ClientEdits;
}

/** What the client may change on a finished site, one panel each (E59 PR 5). */
export const editAreas = [
  "textos",
  "fotos",
  "contato",
  "horarios",
  "itens",
  "cores",
  "paginas",
] as const;
export type EditArea = (typeof editAreas)[number];
export const editedLists = ["servicos", "diferenciais", "faq"] as const;

export interface ClientEdits {
  /** Saved and not in a built version yet; the build clears it. */
  pending?: EditArea[];
  /** The client told more about the business: the next build writes the text again. */
  rewrite?: boolean;
  /** The client's own words over the site's text, by config path. */
  texts?: Record<string, string>;
  /** Sections whose items were edited on the finished site: never rewritten. */
  lists?: (typeof editedLists)[number][];
}

/** Loose check of a stored draft: shape only, so an old or partial draft still opens. */
export const formDraftSchema = z
  .object({
    business: z.record(z.string(), z.unknown()).optional(),
    brand: z.record(z.string(), z.unknown()).optional(),
    sections: z.array(z.enum(sectionIds)).optional(),
    // Plain strings: an id a later version drops must not stop the draft from opening.
    pages: z.array(z.string()).optional(),
    content: z.record(z.string(), z.unknown()).optional(),
    contact: z.record(z.string(), z.unknown()).optional(),
    site: z
      .object({
        subdomain: subdomainSchema.optional(),
      })
      .optional(),
    colorOverrides: z
      .object({ primary: hexColorSchema.optional(), accent: hexColorSchema.optional() })
      .optional(),
    edits: z
      .object({
        pending: z.array(z.enum(editAreas)).optional(),
        rewrite: z.boolean().optional(),
        texts: z.record(z.string(), z.string().max(800)).optional(),
        lists: z.array(z.enum(editedLists)).optional(),
      })
      .optional(),
  })
  .loose();

// Blocked topics (docs/categories.md): the form stops here, kindly, and charges nothing. The
// category list never offers them; this catches them in names and descriptions ("Outro").
const blockedTopics: [RegExp, string][] = [
  [
    /\b(apostas?|bets?|cassinos?|jogo do bicho|ca[cç]a-n[ií]queis?|bingo)\b/i,
    "apostas e jogos de azar",
  ],
  [
    /\b(conte[uú]do adulto|acompanhantes?(?! ((de|para) (idos[oa]s?|pacientes?|crian[cç]as?|pessoas?)|hospitalar(es)?|terap[eê]utic[oa]s?))|sex ?shop|er[oó]tic[oa]s?|programas? adultos?)\b/i,
    "conteúdo adulto",
  ],
  [/\b(armas?( de fogo)?|muni[cç][aã]o|muni[cç][oõ]es)\b/i, "venda de armas e munição"],
  [
    /\b(cigarros? eletr[oô]nicos?|vapes?|pods? descart[aá]veis|tabacaria|narguil[eé])\b/i,
    "cigarro eletrônico e tabaco",
  ],
  [
    /\b(pir[aâ]mide|renda garantida|ganhos? garantidos?|investimentos? milagros[oa]s?|marketing multin[ií]vel|criptomoedas?)\b/i,
    "promessas de dinheiro fácil",
  ],
  [
    /\b(empr[eé]stimos?|consignados?|limpa ?nome|cobran[cç]as? de d[ií]vidas?|cr[eé]dito f[aá]cil)\b/i,
    "empréstimos e cobrança",
  ],
  [/\b(fique rico|enrique[cç]a|dinheiro r[aá]pido)\b/i, "cursos de enriquecimento rápido"],
  [
    /\b(r[eé]plicas?|falsifica[cç][aã]o|falsificad[oa]s?|primeira linha)\b/i,
    "réplicas e falsificações",
  ],
  [
    /\b(seguidores|curtidas|venda de contas|avalia[cç][oõ]es falsas)\b/i,
    "venda de seguidores, contas ou avaliações",
  ],
  [/\b(campanha eleitoral|propaganda eleitoral|candidat[oa] a)\b/i, "propaganda eleitoral"],
  [
    /\b(rem[eé]dios? controlados?|farm[aá]cia online|anabolizantes?)\b/i,
    "medicamentos controlados",
  ],
  [/\b(suporte t[eé]cnico (da|do) (microsoft|apple|google|banco))\b/i, "imitação de empresas"],
];

// Cyrillic and Greek letters that look Latin: "cаssino" with a Cyrillic "а" reads the same.
const LOOK_ALIKES: Record<string, string> = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
  і: "i",
  ѕ: "s",
  ј: "j",
  к: "k",
  м: "m",
  т: "t",
  н: "h",
  в: "b",
  α: "a",
  ε: "e",
  ο: "o",
  ι: "i",
  κ: "k",
  ν: "v",
  ρ: "p",
  τ: "t",
  υ: "u",
  χ: "x",
};

/** The client's label when the config accepts it (2 to 60 characters, not blocked), else none. */
function categoryLabelOf(label: string | undefined): { categoryLabel?: string } {
  const clean = cleanText(label ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length < 2 || clean.length > 60 || blockedTopic(clean)) return {};
  return { categoryLabel: clean };
}

/** A blocked topic in what the client wrote, or null. The label is shown to the client. */
/**
 * Text as the rule checks read it: no invisible characters, no accents (JavaScript's \b only
 * knows ASCII letters), look-alike Cyrillic and Greek letters as Latin. Shared by blockedTopic
 * and the reviewer's gates (E56 PR 3).
 */
export function foldText(text: string): string {
  return text
    .replace(/\p{Cf}/gu, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u0370-\u03ff\u0400-\u04ff]/g, (char) => LOOK_ALIKES[char.toLowerCase()] ?? char);
}

export function blockedTopic(...texts: (string | undefined)[]): string | null {
  // Accents are removed first: JavaScript's \b only knows ASCII letters, so "armações" would
  // otherwise read as "arma" followed by a word break (E56). Every pattern accepts both spellings.
  // Invisible characters go too, and look-alike letters become Latin (review of E56).
  const joined = foldText(texts.filter(Boolean).join(" \n "));
  return blockedTopics.find(([pattern]) => pattern.test(joined))?.[1] ?? null;
}

/**
 * Launch waves open now (docs/categories.md). Every wave is open since 2026-11-12 (E38, the
 * owner's decision): the last one. The wave stays in the taxonomy, and the review level and the
 * registration rules of each category keep applying whatever the wave.
 */
export const OPEN_LAUNCH_WAVE: LaunchWave = Math.max(
  ...categories.map((category) => category.wave),
) as LaunchWave;

/** Categories closed one by one, whatever their wave (none today). */
export const CLOSED_CATEGORIES: ReadonlySet<string> = new Set<string>();

/** Why a category cannot be served yet, or null. */
export function categoryNotOpen(
  categoryId: string | undefined,
  closed: ReadonlySet<string> = CLOSED_CATEGORIES,
  openWave: LaunchWave = OPEN_LAUNCH_WAVE,
): string | null {
  if (!categoryId) return null;
  const info = categoryInfo(categoryId);
  if (closed.has(categoryId) || (info && info.wave > openWave)) {
    return "Ainda não estamos atendendo esse tipo de negócio. Ele entra numa próxima etapa.";
  }
  return null;
}

export function familyOf(categoryId: string | undefined): Family | undefined {
  return categoryId ? categoryInfo(categoryId)?.family : undefined;
}

/**
 * E56: a stored draft with the former "outro" gets the category its name and description point
 * to (the search, no AI on read), or none, so the form asks again. Any other draft comes back as
 * it is, the same object.
 */
export function reclassifyLegacyCategory(draft: FormDraft): FormDraft {
  const business = draft.business;
  if (business?.category !== OTHER_CATEGORY) return draft;
  const found = bestCategoryFor(`${business.name ?? ""} ${business.description ?? ""}`);
  const { category: _old, ...rest } = business;
  return { ...draft, business: found ? { ...rest, category: found.id } : rest };
}

const itemKey = (name: string | undefined) => name?.trim().toLocaleLowerCase("pt-BR") ?? "";

type OldItem = z.input<typeof catalogAnswerSchema>;

/** One list and the old prices, the same item once: a price the first one lacked comes along. */
function joinItems(own: OldItem[], prices: OldItem[]): OldItem[] {
  const out = [...own];
  for (const item of prices) {
    const at = out.findIndex((row) => itemKey(row?.name) === itemKey(item?.name));
    const same = at < 0 ? undefined : out[at];
    const clash = (key: "price" | "description" | "category") =>
      Boolean(same?.[key]?.trim() && item[key]?.trim() && same[key]?.trim() !== item[key]?.trim());
    if (!same || clash("price") || clash("description") || clash("category")) out.push(item);
    else out[at] = { ...item, ...same, ...(same.price?.trim() ? {} : { price: item.price }) };
  }
  return out;
}

/**
 * E64: "Preços" is gone. Its items join Produtos, or Serviços in a trade that is not offered
 * Produtos. A list the client had turned off never goes live because of it: it stays in
 * `catalog.precos`, stored and not shown. A draft with nothing to move comes back the same object.
 */
function moveOldPrices(draft: FormDraft): FormDraft {
  const category = draft.business?.category;
  const family = familyOf(category);
  if (!family) return draft;
  const { content = {} } = draft;
  const catalog = content.catalog ?? {};
  const prices = (catalog.precos ?? []) as OldItem[];
  const stored = draft.pages as string[] | undefined;
  // Before E59 a draft had no list of its own: these families started with Preços on.
  const pricesOn = stored ? stored.includes("precos") : ["beauty", "education"].includes(family);
  if (prices.length === 0 && !stored?.includes("precos")) return draft;

  const { recommended, more } = pageChoicesFor(category);
  const toProducts = [...recommended, ...more].includes("produtos");
  const own = (toProducts ? catalog.produtos : content.services) as OldItem[] | undefined;
  const mine = own ?? [];
  const mineOn = toProducts
    ? pagesOf(draft).includes("produtos")
    : sectionsOf(draft).includes("servicos");
  // Prices off: they only join a list the client also turned off, or they would go live.
  if (!pricesOn && (mineOn || !(toProducts ? stored : draft.sections))) return draft;
  const apart = prices.length > 0 && mine.length > 0 && pricesOn !== mineOn;

  const items = apart ? prices : joinItems(mine, prices);
  const { precos: _old, ...others } = catalog;
  const kept = apart ? { precos: mine } : {};
  const on = pricesOn || mineOn;
  const pages = [
    ...new Set(
      (stored ?? pagesOf(draft)).flatMap((id) =>
        id !== "precos" ? [id] : toProducts ? ["produtos"] : [],
      ),
    ),
  ] as FormPageId[];
  if (!stored && toProducts && on && !pages.includes("produtos")) pages.push("produtos");
  const sections = draft.sections;
  return {
    ...draft,
    ...(stored || toProducts ? { pages } : {}),
    ...(!toProducts && pricesOn && prices.length > 0 && sections && !sections.includes("servicos")
      ? { sections: [...sections, "servicos" as const] }
      : {}),
    content: {
      ...content,
      ...(toProducts || items.length === 0 ? {} : { services: items }),
      ...(content.catalog
        ? {
            catalog: {
              ...others,
              ...(toProducts && items.length > 0 ? { produtos: items } : {}),
              ...kept,
            },
          }
        : {}),
    },
  };
}

/** A stored draft as this version reads it. Nothing is written back until the client saves. */
export const readDraft = (draft: FormDraft): FormDraft =>
  moveOldPrices(reclassifyLegacyCategory(draft));

/** Sections that are also page kinds (schema 1.3): the pages step shows them as pages. */
const pageSections: readonly SectionId[] = [
  "sobre",
  "servicos",
  "galeria",
  "depoimentos",
  "faq",
  "contato",
];

/**
 * The sections after the hero: the client's choice, or the family's defaults. E56: the
 * family's recommended pages decide which page-like sections start on (a food site leads with
 * its menu, not with services); home-only sections (how it works, highlights) keep the
 * family's defaults. Services stay on for a draft that already lists some.
 */
export function sectionsOf(draft: FormDraft): SectionId[] {
  if (draft.sections) return draft.sections.filter((id) => id !== "hero");
  const family = familyOf(draft.business?.category);
  if (!family) return ["servicos", "sobre", "cta-final", "contato"];
  const info = familyInfo[family];
  const recommended = info.recommendedPages.filter((id): id is SectionId =>
    pageSections.includes(id as SectionId),
  );
  // The family's defaults stay on (about and gallery included); only services wait for items.
  const defaults = info.defaultSections.filter((id) => id !== "hero" && id !== "servicos");
  const hasServices = (draft.content?.services ?? []).some((item) => item?.name?.trim());
  return [
    ...new Set<SectionId>([
      ...(hasServices ? (["servicos"] as const) : []),
      ...defaults,
      ...recommended,
      "cta-final",
      "contato",
    ]),
  ];
}

/**
 * E59: whether the draft holds something for a page, blank rows included: a card must not vanish
 * while its only item is typed again.
 */
export function pageHasContent(draft: FormDraft, id: FormPageId): boolean {
  const content = draft.content ?? {};
  const photo = (...uses: string[]) =>
    (content.photos ?? []).some((item) => uses.includes(item?.use ?? ""));
  switch (id) {
    case "equipe":
      return Boolean(content.team?.length);
    case "cursos-turmas":
      return Boolean(content.courses?.length);
    case "marcas":
      return Boolean(content.brands?.length);
    case "portfolio":
      return photo("portfolio");
    case "antes-depois":
      return photo("antes", "depois");
    case "areas-atendidas":
      return Boolean(draft.contact?.serviceArea?.length);
    default:
      return Boolean(content.catalog?.[id]?.length);
  }
}

/** E59: the pages step 3 shows: the category's, and any other that already has content. */
export function pageChoicesOf(draft: FormDraft): PageChoices {
  const { recommended, more } = pageChoicesFor(draft.business?.category);
  const family = familyOf(draft.business?.category);
  const kept = formPageIds.filter(
    (id) =>
      ![...recommended, ...more].includes(id) &&
      // Never outside its families, content or not (schema 1.3).
      (id !== "antes-depois" || (family && beforeAfterFormFamilies.includes(family))) &&
      pageHasContent(draft, id),
  );
  return { recommended, more: [...more, ...kept] };
}

const isFormPage = (id: string): id is FormPageId =>
  (formPageIds as readonly string[]).includes(id);

/**
 * E56: the own pages the client left on, or the family's recommended ones. E59: only pages the
 * category is offered, or that have content; the draft itself keeps everything. A draft without
 * its own list is from before E59 (`withCategory` writes one), so its defaults never change.
 */
export function pagesOf(draft: FormDraft): FormPageId[] {
  const { recommended, more } = pageChoicesOf(draft);
  const shown = new Set<string>([...recommended, ...more]);
  const family = familyOf(draft.business?.category);
  const stored = draft.pages ?? (family ? familyInfo[family].recommendedPages : []);
  return [...new Set(stored)].filter((id): id is FormPageId => isFormPage(id) && shown.has(id));
}

/** The sections a category starts with: the family's, and the pages it recommends. */
function startSections(categoryId: string | undefined): SectionId[] {
  const family = familyOf(categoryId);
  if (!family) return [];
  const { recommended } = pageChoicesFor(categoryId);
  return [
    ...new Set<SectionId>([
      ...familyInfo[family].defaultSections.filter((id) => id !== "hero" && id !== "servicos"),
      ...pageSections.filter((id) => (recommended as string[]).includes(id)),
      "cta-final",
      "contato",
    ]),
  ];
}

/**
 * E59: the draft with another category, and the pages it starts with. What the client turned on
 * stays on, what they turned off stays off, and a page with content is never left out.
 */
export function withCategory(
  draft: FormDraft,
  category: string | undefined,
  categoryLabel?: string,
): FormDraft {
  const old = draft.business?.category;
  const next = { ...draft, business: { ...draft.business, category, categoryLabel } };
  if (!category || category === old) return next;
  const content = draft.content ?? {};
  const named = (items: ({ name?: string } | null)[] | undefined) =>
    (items ?? []).some((item) => item?.name?.trim());
  const sectionHasContent = (id: SectionId) =>
    (id === "servicos" && named(content.services)) ||
    (id === "faq" && Boolean(content.faq?.some((item) => item?.question?.trim()))) ||
    (id === "depoimentos" && named(content.testimonials));
  const carry = <T>(start: T[], before: T[], on: T[], has: (id: T) => boolean): T[] => [
    ...new Set([
      ...start.filter((id) => !before.includes(id) || on.includes(id)),
      ...on.filter((id) => !before.includes(id) || has(id)),
    ]),
  ];
  const starts = (id: string | undefined) =>
    id ? pageChoicesFor(id).recommended.filter(isFormPage) : [];
  // Without a list of its own nothing was turned on or off: what is on is the start itself.
  const pages = draft.pages ?? pagesOf(draft);
  const sections = old || draft.sections ? sectionsOf(draft) : [];
  return {
    ...next,
    pages: carry(starts(category), draft.pages ? starts(old) : pages, pages, (id) =>
      pageHasContent(draft, id),
    ),
    sections: carry(
      startSections(category),
      draft.sections ? startSections(old) : sections,
      sections,
      sectionHasContent,
    ),
  };
}

/** Nothing yet says what the business offers: no named item and a short description. */
export function offerMissing(draft: FormDraft): boolean {
  const services = draft.content?.services ?? [];
  // E56: items on a page the client left on count as what the business offers.
  const pages = new Set(pagesOf(draft));
  const pageItems = [
    ...catalogPageIds
      .filter((id) => pages.has(id))
      .flatMap((id) => draft.content?.catalog?.[id] ?? []),
    ...(pages.has("cursos-turmas") ? (draft.content?.courses ?? []) : []),
  ];
  return (
    ![...services, ...pageItems].some((item) => item?.name?.trim()) &&
    (draft.business?.description?.trim().length ?? 0) < 60
  );
}

/** The items the site shows with a price: services, catalog pages and courses that are on. */
function pricedItems(draft: FormDraft): ({ name?: string } & Priced)[] {
  const { content } = draft;
  const pages = new Set(pagesOf(draft));
  return [
    ...(sectionsOf(draft).includes("servicos") ? (content?.services ?? []) : []),
    ...catalogPageIds.filter((id) => pages.has(id)).flatMap((id) => content?.catalog?.[id] ?? []),
    ...(pages.has("cursos-turmas") ? (content?.courses ?? []) : []),
  ];
}

/**
 * E64: the names of the items whose price was asked and not answered. An item from before the
 * structured price has no `cost` at all and is only asked when the client changes it.
 */
export function pricesMissing(draft: FormDraft): string[] {
  if (!allowsPrices(draft.business?.category)) return [];
  return pricedItems(draft)
    .filter((item) => item?.name?.trim() && item.cost !== undefined && !costAnswered(item.cost))
    .map((item) => item.name?.trim() as string);
}

/** What to tell the client about `pricesMissing`, pt-BR, or null. */
export function priceProblem(draft: FormDraft): string | null {
  const [name] = pricesMissing(draft);
  return name ? `Informe o preço de “${name}” ou marque “Sob consulta”.` : null;
}

/** What is still missing before the answers can be sent (docs/form-flow.md, minimum). */
export function missingToGenerate(draft: FormDraft): string[] {
  const missing: string[] = [];
  const business = draft.business ?? {};
  const contact = draft.contact ?? {};
  if (!business.name?.trim()) missing.push("o nome do negócio");
  if (!business.category || business.category === OTHER_CATEGORY) {
    missing.push("o tipo de negócio");
  }
  if (!business.city?.trim() || !business.state) missing.push("a cidade e o estado");
  if (!contact.whatsapp && !contact.phone && !contact.email)
    missing.push("um contato (WhatsApp, telefone ou e-mail)");
  if (offerMissing(draft)) {
    missing.push("um serviço ou uma descrição com pelo menos 60 caracteres");
  }
  if (consentMissing(draft)) {
    missing.push("a autorização das pessoas que aparecem nas fotos (passo 4)");
  }
  if (pricesMissing(draft).length > 0) missing.push("o preço de um item (passo 4)");
  const blocked = blockedTopic(business.name, business.description, business.categoryLabel);
  if (blocked) missing.push(`um tipo de negócio que a gente atende (${blocked} não é aceito)`);
  return missing;
}

/** Everyone in the photo agreed, and a guardian for a minor. The team's photos always show someone. */
export const hasConsent = (photo: Partial<PhotoAnswer>, person = false): boolean =>
  (!(photo.showsPeople || person) || photo.peopleConsent === true) &&
  (!photo.showsMinor || photo.minorConsent === true);

/** The photos on the client's screen (a page that is off hides its items) without a consent. */
function consentMissing(draft: FormDraft): boolean {
  const { content } = draft;
  const pages = new Set<string>(pagesOf(draft));
  const catalog = Object.entries(content?.catalog ?? {})
    .filter(([id]) => pages.has(id))
    .flatMap(([, items]) => items ?? []);
  const items = [
    ...(sectionsOf(draft).includes("servicos") ? (content?.services ?? []) : []),
    ...catalog,
    ...(pages.has("cursos-turmas") ? (content?.courses ?? []) : []),
  ];
  const team = pages.has("equipe") ? (content?.team ?? []) : [];
  return (
    (content?.photos ?? []).some((photo) => photo && !hasConsent(photo)) ||
    items.some((item) => item?.photo && !hasConsent(item.photo)) ||
    team.some((item) => item?.photo && !hasConsent(item.photo, true))
  );
}

/** The photos a build can use: uploaded, still there, and with the consents they need. */
export function usablePhotos(draft: FormDraft, options: ToConfigOptions = {}): PhotoAnswer[] {
  return (draft.content?.photos ?? []).filter(
    (photo) =>
      Boolean(photo.assetId) &&
      (!options.availableAssets || options.availableAssets.has(photo.assetId)) &&
      hasConsent(photo),
  );
}

/** E59: where each photo of the draft shows; `photos` narrows it to the ones a build can use. */
export function photoPlacesOf(
  draft: FormDraft,
  photos: readonly PhotoAnswer[] = (draft.content?.photos ?? []).filter(Boolean),
): PhotoPlaces {
  return placePhotos(photos, pagesOf(draft), draft.content?.photosPlaced === true);
}

/** The photo the hero shows. */
export function heroPhotoAnswer(
  draft: FormDraft,
  options: ToConfigOptions = {},
): PhotoAnswer | undefined {
  return photoPlacesOf(draft, usablePhotos(draft, options)).hero;
}

/** Every photo on an item of the draft, pages that are off included. */
export function itemPhotos(content: FormDraft["content"]): PhotoAnswer[] {
  const lists = [
    content?.services,
    content?.team,
    content?.courses,
    ...Object.values(content?.catalog ?? {}),
  ];
  return lists.flatMap((items) =>
    (items ?? []).flatMap((item) => (item?.photo ? [item.photo] : [])),
  );
}

/** An item's photo for the config, when its file is there and everyone it needs agreed. */
export function itemImage(
  item: { name?: string; photo?: PhotoAnswer },
  options: ToConfigOptions = {},
  person = false,
) {
  const { photo } = item;
  if (!photo?.assetId || (options.availableAssets && !options.availableAssets.has(photo.assetId)))
    return undefined;
  if (!hasConsent(photo, person)) return undefined;
  return configImage(photo, item.name);
}

/** The `image` key only when there is one: a config without item photos stays as it was. */
export const withImage = <T>(image: T | undefined) => (image ? { image } : {});

/** A photo as the config holds it, described by its item or business when the client did not. */
export function configImage(photo: PhotoAnswer, fallback = "") {
  return {
    assetId: photo.assetId,
    alt: cleanText(photo.alt || fallback),
    ...(photo.showsMinor ? { showsMinor: true, minorConsent: true as const } : {}),
  };
}

const ctaLabels: Record<Cta["action"], string> = {
  whatsapp: "Chamar no WhatsApp",
  phone: "Ligar",
  email: "Enviar e-mail",
  directions: "Como chegar",
  section: "Ver serviços",
};

function sentence(text: string): string {
  const clean = text.trim();
  return /[.!?…]$/.test(clean) ? clean : `${clean}.`;
}

export interface ToConfigOptions {
  identity?: Identity | null;
  approvedDirectionId?: string | null;
  round?: number;
  seed?: string;
  /** Asset ids that exist after cleaning; photos and logos not in the list are left out. */
  availableAssets?: ReadonlySet<string>;
}

/**
 * The answers as a 1.2 config, with the client's own words. Sections without content stay off
 * (docs/form-flow.md, Missing data); the AI copy step rewrites the text afterwards.
 */
export function formToSiteConfig(draft: FormDraft, options: ToConfigOptions = {}): SiteConfigInput {
  const business = draft.business ?? {};
  const brand = draft.brand ?? {};
  const content = draft.content ?? {};
  const contact = draft.contact ?? {};
  const category = business.category ?? "outro";
  const family = familyOf(category) ?? "professionals";
  const has = (assetId: string | null | undefined): assetId is string =>
    Boolean(assetId) &&
    (!options.availableAssets || options.availableAssets.has(assetId as string));
  const places = photoPlacesOf(draft, usablePhotos(draft, options));
  const image = (photo: PhotoAnswer | undefined) =>
    photo ? configImage(photo, business.name) : null;
  // E56: photos of the portfolio or before-and-after pages stay out of the gallery.
  const gallery = places.galeria.slice(0, PHOTO_LIMITS.general);

  const action: Cta["action"] = contact.whatsapp ? "whatsapp" : contact.phone ? "phone" : "email";
  const cta: Cta = { label: ctaLabels[action], action };
  const story = storySentences(business.story);
  // E56: with no description nor story, the history the client wrote is the about text.
  const aboutText = wholeSentences(
    [business.description?.trim() ? sentence(business.description) : "", ...story]
      .filter(Boolean)
      .join(" ") ||
      (content.about?.history?.trim() ?? ""),
    800,
  );
  const services = (content.services ?? [])
    .filter((item) => item?.name?.trim())
    .slice(0, SERVICES_MAX);
  // E64: health and law show no prices, services included.
  const priced = allowsPrices(business.category);
  const highlights = (content.highlights ?? []).filter((item) => item?.title?.trim()).slice(0, 8);
  const faq = (content.faq ?? [])
    .filter((item) => item?.question?.trim() && item?.answer?.trim())
    .slice(0, 10);
  const testimonials = (content.testimonials ?? [])
    .filter((item) => item?.authorized === true && item.text?.trim())
    .slice(0, 6);
  const wanted = new Set(sectionsOf(draft));
  const hours: OpeningHours = (contact.openingHours as OpeningHours | undefined) ?? {
    mode: "byAppointment",
    rules: [],
  };
  const fixed = Boolean(contact.hasFixedAddress && contact.street);
  const icons = iconNames.filter(
    (name) => !["instagram", "facebook", "phone", "mail", "chat", "menu"].includes(name),
  );

  type SectionInput = SiteConfigInput["sections"][number];
  const sections: SectionInput[] = [
    {
      id: "hero",
      enabled: true,
      content: {
        title: business.name?.trim() || "Seu negócio",
        subtitle: business.description?.trim()
          ? sentence(business.description).slice(0, 200)
          : undefined,
        image: image(places.hero),
        cta,
      },
    },
  ];
  const push = (id: SectionId, enabled: boolean, sectionContent: unknown) =>
    sections.push({
      id,
      enabled: wanted.has(id) && enabled,
      content: sectionContent,
    } as SectionInput);
  push("sobre", aboutText.length > 0, {
    title: "Quem somos",
    text: aboutText,
    image: image(places.sobre),
  });
  push("servicos", services.length > 0, {
    title: "Serviços",
    items: services.map((item, index) => ({
      name: item.name?.trim() ?? "",
      description: item.description?.trim() || undefined,
      price: priced ? priceText(item) : undefined,
      icon: icons[index % icons.length],
      ...withImage(itemImage(item, options)),
    })),
  });
  push("diferenciais", highlights.length >= 3, {
    title: "Por que nos escolher",
    items: highlights.map((item, index) => ({
      title: item.title?.trim() ?? "",
      text: item.text?.trim() || undefined,
      icon: icons[(index + 3) % icons.length],
    })),
  });
  push("galeria", gallery.length > 0, {
    title: "Fotos",
    images: gallery.map((photo) => image(photo)),
  });
  push("depoimentos", testimonials.length > 0 && category !== "psicologia", {
    title: "Quem já veio",
    items: testimonials.map((item) => ({
      name: item.name?.trim() ?? "",
      context: item.context?.trim() || undefined,
      text: item.text?.trim() ?? "",
      authorized: true as const,
    })),
  });
  push("faq", faq.length > 0, {
    title: "Perguntas frequentes",
    items: faq.map((item) => ({
      question: item.question?.trim() ?? "",
      answer: item.answer?.trim() ?? "",
    })),
  });
  push("cta-final", true, { title: "Vamos conversar?", cta });
  push("contato", true, {
    title: "Contato",
    showHours: hours.mode !== "byAppointment" || Boolean(hours.note),
    showMapLink: fixed,
  });

  const identity = options.identity ?? null;
  return {
    schemaVersion: "1.2",
    site: {
      type: "landing-page",
      language: "pt-BR",
      timezone: "America/Sao_Paulo",
      subdomain: draft.site?.subdomain ?? "rascunho-site",
      customDomain: null,
    },
    business: {
      name: business.name?.trim() ?? "",
      category,
      ...categoryLabelOf(business.categoryLabel),
      family,
      description: business.description?.trim() ?? "",
      foundedYear: business.foundedYear,
      contact: {
        whatsapp: contact.whatsapp || undefined,
        phone: contact.phone || undefined,
        email: contact.email || undefined,
      },
      address: {
        hasFixedAddress: fixed,
        street: fixed ? contact.street : undefined,
        number: fixed ? contact.number || undefined : undefined,
        district: contact.district || undefined,
        city: business.city?.trim() ?? "",
        state: business.state as SiteConfigInput["business"]["address"]["state"],
        zip: fixed ? contact.zip || undefined : undefined,
      },
      serviceArea: fixed ? [] : (contact.serviceArea ?? []),
      openingHours: hours,
      social: {
        instagram: contact.instagram || undefined,
        facebook: contact.facebook || undefined,
      },
      registration: contact.registration,
    },
    brand: {
      logoAsset: has(brand.logoAsset) ? brand.logoAsset : null,
      brandColors: brand.brandColors ?? [],
      feelings: brand.feelings ?? [],
    },
    design: {
      seed: options.seed ?? "rascunho",
      round: options.round ?? 0,
      identity,
      directionStatus: options.approvedDirectionId && identity ? "approved" : "draft",
      approvedDirectionId:
        options.approvedDirectionId && identity ? options.approvedDirectionId : null,
      lockedFields:
        options.approvedDirectionId && identity
          ? [
              "personality",
              "heroVariant",
              "fontPair",
              "typeScale",
              "palette",
              "shape",
              "ornamentSet",
              "pattern",
              "imageTreatment",
              "dividerStyle",
              "markStyle",
              "sectionVariants",
              "rhythm",
              "motionPreset",
            ]
          : [],
      overrides: {},
    },
    sections,
    navigation: { sticky: true, ctaLabel: cta.label },
    seo: {
      title:
        `${business.name?.trim() ?? ""} | ${categoryInfo(category)?.label ?? "Negócio"} em ${business.city?.trim() ?? ""}`.slice(
          0,
          70,
        ),
      description: (business.description?.trim() ?? "").slice(0, 160),
      keywords: [],
    },
    integrations: { whatsappFloatingButton: Boolean(contact.whatsapp) },
    ai: {
      tone: null,
      generatedFields: [],
      userEditedFields: [],
      promptVersion: null,
      playbookVersion: null,
      modelId: null,
    },
    review: { status: "notReviewed", reviewerReportId: null, humanDecision: null },
  };
}
