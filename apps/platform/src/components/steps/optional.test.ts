import {
  brandAnswersSchema,
  businessAnswersSchema,
  contactAnswersSchema,
  contentAnswersSchema,
  type FormDraft,
  familyInfo,
  familyOf,
  offerMissing,
  priceProblem,
  sectionIds,
} from "@brotasites/schema/v1.2";
import { type ComponentType, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// E59: the "Opcional" badge says what the validation does. Each step is rendered with complete
// answers; for every field and block, the badge must be there exactly when the answers still
// pass with it blank. A field this file does not know fails the test.

const state = vi.hoisted(() => ({ draft: {} as unknown }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/",
}));
vi.mock("@/lib/form-store", () => ({
  useForm12: () => ({
    siteId: "s",
    account: { userId: "u" },
    site: null,
    draft: state.draft,
    completed: [],
    ready: true,
    missing: false,
    saveState: "idle",
    identityLocked: false,
    busy: false,
    updateDraft: () => {},
    completeStep: () => {},
    isReachable: () => true,
    reloadSite: async () => {},
  }),
}));

import { BrandStep } from "./brand-step";
import { BusinessStep } from "./business-step";
import { ContactStep, contactAnswers } from "./contact-step";
import { ContentStep, cleanContent } from "./content-step";

type Mark = { name: string; optional: boolean };

/** Every labelled field and every block, as "Bloco" or "Bloco / Campo". */
function marks(step: ComponentType, draft: FormDraft): Mark[] {
  state.draft = draft;
  const html = renderToStaticMarkup(createElement(step));
  const found = new Map<string, boolean>();
  let block = "";
  const tokens = /<legend[^>]*>([\s\S]*?)<\/legend>|<label[^>]*\sfor="[^>]*>([\s\S]*?)<\/label>/g;
  for (const [, legend, label] of html.matchAll(tokens)) {
    const text = (legend ?? label ?? "").replace(/<[^>]*>/g, " ").trim();
    const optional = /\bopcional\b/i.test(text);
    const clean = text.replace(/\s*\(?opcional\)?$/i, "").trim();
    if (legend !== undefined) block = clean;
    const name = legend !== undefined ? clean : `${block} / ${clean}`;
    // The same block twice (a card and the group inside it): the card's mark counts.
    if (!found.has(name)) found.set(name, optional);
  }
  return [...found].map(([name, optional]) => ({ name, optional }));
}

const photo = { assetId: "a1b2c3d4-0000-4000-8000-000000000001", alt: "Balcão" };
const item = { name: "Pão", description: "Bom", price: "R$ 2", category: "Salgados" };
const full: FormDraft = {
  business: {
    name: "Padaria do Zé",
    category: "padaria",
    city: "Pouso Alegre",
    state: "MG",
    description: "Pães e bolos.",
    foundedYear: 1998,
    story: { origin: "Em casa", unique: "Pão", praise: "Bolo", place: "Praça", bestseller: "Pão" },
  },
  brand: { logoAsset: photo.assetId, brandColors: ["#AA3300"], feelings: ["acolhedor"] },
  sections: sectionIds.filter((id) => id !== "hero"),
  pages: ["cardapio", "produtos", "pacotes", "promocoes", "equipe", "cursos-turmas", "marcas"],
  content: {
    services: [{ name: "Encomenda", description: "Bolos", price: "R$ 50" }],
    highlights: [{ title: "Entrega", text: "No bairro" }],
    faq: [{ question: "Abre domingo?", answer: "Abre." }],
    testimonials: [{ name: "Ana", context: "cliente", text: "Bom", authorized: true }],
    photos: [photo],
    catalog: {
      cardapio: [item],
      produtos: [item],
      pacotes: [item],
      promocoes: [item],
    },
    team: [{ name: "Zé", role: "Padeiro", bio: "Acorda cedo" }],
    courses: [{ name: "Pães", schedule: "Sábado", description: "Básico", price: "R$ 90" }],
    brands: ["Tramontina"],
    about: {
      history: "Desde 1998",
      values: ["Cuidado"],
      numbers: [{ value: "25 anos", label: "no bairro" }],
    },
  },
  contact: {
    whatsapp: "5535999990000",
    phone: "3534710000",
    email: "ze@exemplo.com",
    hasFixedAddress: true,
    street: "Rua das Flores",
    number: "10",
    district: "Centro",
    zip: "37550-000",
    serviceArea: ["Centro"],
    openingHours: { mode: "always", rules: [], note: "Feriados" },
    instagram: "padariadoze",
    facebook: "padariadoze",
  },
};

type Business = NonNullable<FormDraft["business"]>;
type Content = NonNullable<FormDraft["content"]>;
type Contact = NonNullable<FormDraft["contact"]>;
const inBusiness = (patch: Partial<Business>) => (draft: FormDraft) => ({
  ...draft,
  business: { ...draft.business, ...patch },
});
const inContent = (patch: Partial<Content>) => (draft: FormDraft) => ({
  ...draft,
  content: { ...draft.content, ...patch },
});
const inContact = (patch: Partial<Contact>) => (draft: FormDraft) => ({
  ...draft,
  contact: { ...draft.contact, ...patch },
});
/** Blanks one key of the first row of a list. */
const inRow = (list: keyof Content, key: string) => (draft: FormDraft) => {
  const [first, ...rest] = (draft.content?.[list] ?? []) as object[];
  return inContent({ [list]: [{ ...first, [key]: "" }, ...rest] })(draft);
};
const inCatalog = (page: string, key?: string) => (draft: FormDraft) => {
  const catalog = draft.content?.catalog as Record<string, object[]>;
  const rows = key ? [{ ...catalog[page]?.[0], [key]: "" }] : [];
  return inContent({ catalog: { ...catalog, [page]: rows } as Content["catalog"] })(draft);
};
const inAbout = (patch: object) => (draft: FormDraft) =>
  inContent({ about: { ...draft.content?.about, ...patch } })(draft);

/** Blanks the old text; where the price was asked (E64), the answer goes too. */
const noPrice = (blankText: (draft: FormDraft) => FormDraft) => (draft: FormDraft) =>
  JSON.parse(
    JSON.stringify(blankText(draft), (key, value) =>
      key === "cost" && value !== undefined ? null : value,
    ),
  ) as FormDraft;
/** The same answers with every price asked and given. */
const withCosts = (draft: FormDraft): FormDraft => {
  const cost = { kind: "valor" as const, cents: 1290 };
  const { services = [], courses = [], catalog = {} } = draft.content ?? {};
  return inContent({
    services: services.map((row) => ({ ...row, cost })),
    courses: courses.map((row) => ({ ...row, cost })),
    catalog: Object.fromEntries(
      Object.entries(catalog).map(([id, rows]) => [id, rows?.map((row) => ({ ...row, cost }))]),
    ),
  })(draft);
};

/** What leaving each field or block blank does to the answers. */
const blank: Record<string, (draft: FormDraft) => FormDraft> = {
  "O básico": inBusiness({ name: "", city: "", description: "" }),
  "O básico / Nome do negócio": inBusiness({ name: "" }),
  "O básico / Tipo de negócio": inBusiness({ category: undefined }),
  "O básico / Cidade": inBusiness({ city: "" }),
  "O básico / Estado": inBusiness({ state: undefined }),
  "O básico / Conte em poucas palavras o que você faz": inBusiness({ description: "" }),
  "O básico / Ano em que começou": inBusiness({ foundedYear: undefined }),
  "Deixe o site com a sua cara": inBusiness({ story: undefined }),
  "Deixe o site com a sua cara / Como o negócio começou?": inBusiness({ story: { origin: "" } }),
  "Deixe o site com a sua cara / O que só vocês fazem?": inBusiness({ story: { unique: "" } }),
  "Deixe o site com a sua cara / O que os clientes mais elogiam?": inBusiness({
    story: { praise: "" },
  }),
  "Deixe o site com a sua cara / Como é o lugar?": inBusiness({ story: { space: "" } }),
  "Deixe o site com a sua cara / Algum detalhe do bairro ou da cidade?": inBusiness({
    story: { place: "" },
  }),
  "Deixe o site com a sua cara / O que é mais pedido?": inBusiness({ story: { bestseller: "" } }),
  Logo: (draft) => ({ ...draft, brand: { ...draft.brand, logoAsset: null } }),
  "Cores da marca": (draft) => ({ ...draft, brand: { ...draft.brand, brandColors: [] } }),
  "Que sensação o site deve passar?": (draft) => ({
    ...draft,
    brand: { ...draft.brand, feelings: [] },
  }),
  Serviços: inContent({ services: [] }),
  "Serviços / Nome": inRow("services", "name"),
  "Serviços / Descrição": inRow("services", "description"),
  "Serviços / Preço": noPrice(inRow("services", "price")),
  Diferenciais: inContent({ highlights: [] }),
  "Diferenciais / Título": inRow("highlights", "title"),
  "Diferenciais / Detalhe": inRow("highlights", "text"),
  "Perguntas frequentes": inContent({ faq: [] }),
  "Perguntas frequentes / Pergunta": inRow("faq", "question"),
  "Perguntas frequentes / Resposta": inRow("faq", "answer"),
  Depoimentos: inContent({ testimonials: [] }),
  "Depoimentos / Nome do cliente": inRow("testimonials", "name"),
  "Depoimentos / Quem é": inRow("testimonials", "context"),
  "Depoimentos / Depoimento": inRow("testimonials", "text"),
  ...Object.fromEntries(
    [
      ["Cardápio", "cardapio"],
      ["Produtos", "produtos"],
      ["Pacotes", "pacotes"],
      ["Promoções", "promocoes"],
    ].flatMap(([name, page]) => [
      [name, inCatalog(page as string)],
      [`${name} / Nome`, inCatalog(page as string, "name")],
      [`${name} / Descrição`, inCatalog(page as string, "description")],
      [`${name} / Preço`, noPrice(inCatalog(page as string, "price"))],
      [`${name} / Grupo`, inCatalog(page as string, "category")],
    ]),
  ),
  "Cursos e turmas": inContent({ courses: [] }),
  "Cursos e turmas / Nome": inRow("courses", "name"),
  "Cursos e turmas / Dias e horários": inRow("courses", "schedule"),
  "Cursos e turmas / Descrição": inRow("courses", "description"),
  "Cursos e turmas / Preço": noPrice(inRow("courses", "price")),
  Equipe: inContent({ team: [] }),
  "Equipe / Nome": inRow("team", "name"),
  "Equipe / Função": inRow("team", "role"),
  "Equipe / Uma frase sobre a pessoa": inRow("team", "bio"),
  Marcas: inContent({ brands: [] }),
  "Mais sobre o negócio": inContent({ about: undefined }),
  "Mais sobre o negócio / A história": inAbout({ history: "" }),
  "Mais sobre o negócio / O que vocês valorizam": inAbout({ values: [] }),
  "Mais sobre o negócio / Número": inAbout({ numbers: [{ value: "", label: "no bairro" }] }),
  "Mais sobre o negócio / O que ele conta": inAbout({ numbers: [{ value: "25", label: "" }] }),
  Fotos: inContent({ photos: [] }),
  "Fotos / O que aparece na foto": inRow("photos", "alt"),
  Canais: inContact({ whatsapp: "", phone: "", email: "" }),
  "Canais / WhatsApp": inContact({ whatsapp: "" }),
  "Canais / Telefone": inContact({ phone: "" }),
  "Canais / E-mail": inContact({ email: "" }),
  "Onde fica": inContact({ street: "", number: "", district: "", zip: "", serviceArea: [] }),
  "Onde fica / Rua": inContact({ street: "" }),
  "Onde fica / Número": inContact({ number: "" }),
  "Onde fica / Bairro": inContact({ district: "" }),
  "Onde fica / CEP": inContact({ zip: "" }),
  "Onde fica / Bairros ou cidades que você atende": inContact({ serviceArea: [] }),
  "Como você atende? / Observação": inContact({ openingHours: { mode: "always", rules: [] } }),
  "Redes sociais": inContact({ instagram: "", facebook: "" }),
  "Redes sociais / Instagram": inContact({ instagram: "" }),
  "Redes sociais / Facebook": inContact({ facebook: "" }),
  "Registro profissional": inContact({ registration: undefined }),
  "Registro profissional / Conselho": inContact({ registration: { council: "", number: "1" } }),
  "Registro profissional / Número": inContact({ registration: { council: "CRP", number: "" } }),
};

/** Choices that always have an answer: there is nothing to leave blank. */
const alwaysAnswered = ["Horário de atendimento", "Como você atende?", "Confira antes de enviar"];
/** One line of a list the client can leave empty: the list's block has the mark. */
const wholeLine = ["Marcas / Nome da marca", "Mais sobre o negócio / O que vocês valorizam"];

const steps: [string, ComponentType, (draft: FormDraft) => boolean][] = [
  [
    "negocio",
    BusinessStep,
    (draft) => businessAnswersSchema.safeParse(draft.business).success && !offerMissing(draft),
  ],
  ["marca", BrandStep, (draft) => brandAnswersSchema.safeParse(draft.brand).success],
  [
    "conteudo",
    ContentStep,
    (draft) =>
      contentAnswersSchema.safeParse(cleanContent(draft.content ?? {}, draft)).success &&
      !offerMissing(draft) &&
      !priceProblem(draft),
  ],
  [
    "contato",
    ContactStep,
    (draft) => {
      const answers = contactAnswers(draft.contact ?? {});
      const family = familyOf(draft.business?.category);
      return (
        contactAnswersSchema.safeParse(answers).success &&
        (!(family && familyInfo[family].requiresRegistration) || Boolean(answers.registration))
      );
    },
  ],
];

const drafts: [string, FormDraft][] = [
  ["everything filled in", full],
  ["every price asked and given (E64)", withCosts(full)],
  [
    "only the services, one channel, no address",
    {
      ...full,
      pages: [],
      content: { services: [{ name: "Encomenda" }] },
      contact: {
        ...inContact({ phone: "", email: "", hasFixedAddress: false })(full).contact,
      },
    },
  ],
  [
    "only the description, only the phone, a regulated trade",
    {
      ...full,
      business: { ...full.business, category: "psicologia", description: "a".repeat(60) },
      content: {},
      contact: {
        ...inContact({ whatsapp: "", email: "" })(full).contact,
        registration: { council: "CRP", number: "1" },
      },
    },
  ],
];

describe("the optional badge and the validation (E59)", () => {
  for (const [name, draft] of drafts) {
    it.each(steps)(`agree on ${name}: %s`, (_slug, step, passes) => {
      expect(passes(draft)).toBe(true);
      const found = marks(step, draft).filter(
        (mark) => !alwaysAnswered.includes(mark.name) && !wholeLine.includes(mark.name),
      );
      expect(found.length).toBeGreaterThan(2);
      expect(found.filter((mark) => !blank[mark.name]).map((mark) => mark.name)).toEqual([]);
      // A field of an item only counts in an item the client started: blank rows are ignored.
      const started = { ...draft, content: { ...full.content, ...draft.content } };
      expect(found).toEqual(
        found.map((mark) => ({
          ...mark,
          optional: passes(
            blank[mark.name]?.(
              step === ContentStep && mark.name.includes(" / ") ? started : draft,
            ) ?? draft,
          ),
        })),
      );
    });
  }

  it("marks no alternative as optional while all of them are blank", () => {
    const empty: FormDraft = { business: { category: "roupas" }, pages: ["produtos"] };
    const optionalOf = (step: ComponentType) =>
      Object.fromEntries(marks(step, empty).map((mark) => [mark.name, mark.optional]));
    expect(optionalOf(BusinessStep)).toMatchObject({
      "O básico / Conte em poucas palavras o que você faz": false,
    });
    expect(optionalOf(ContentStep)).toMatchObject({ Produtos: false, Fotos: true });
    expect(optionalOf(ContactStep)).toMatchObject({
      "Canais / WhatsApp": false,
      "Canais / Telefone": false,
      "Canais / E-mail": false,
    });
  });

  it("writes the badge one way only", () => {
    for (const [, step] of steps) {
      state.draft = full;
      const html = renderToStaticMarkup(createElement(step));
      expect(html).not.toMatch(/<label[^>]*>[^<]*\(opcional\)/i);
    }
  });
});
