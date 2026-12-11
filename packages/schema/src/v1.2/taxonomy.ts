// Families and categories of schema 1.2 (docs/categories.md). The category a client picks only
// selects the family and tunes the vocabulary; the family drives the default sections, the
// default call to action and how strictly the site is reviewed. Labels are product copy (pt-BR).
// E56: the rows live in category-data.ts (about 430 categories).
// Blocked categories are not here: the form refuses them before a category is ever set.

import { categoryRows } from "./category-data.js";

export const families = [
  "food",
  "beauty",
  "health",
  "automotive",
  "home-services",
  "retail",
  "education",
  "professionals",
  "events-creative",
  "pet-agro-institutions",
] as const;
export type Family = (typeof families)[number];

/** Section ids of schema 1.2, in the order a site shows them. */
export const sectionIds = [
  "hero",
  "sobre",
  "servicos",
  "como-funciona",
  "diferenciais",
  "galeria",
  "depoimentos",
  "faq",
  "cta-final",
  "contato",
] as const;
export type SectionId = (typeof sectionIds)[number];

/**
 * How a site is reviewed before publishing: `standard` follows the general rule (human review
 * at first), `reinforced` never publishes without human review, `mandatory` also needs the
 * professional registration.
 */
export type ReviewLevel = "standard" | "reinforced" | "mandatory";

/** Launch wave: 1 opens first; 3 only after legal validation. */
export type LaunchWave = 1 | 2 | 3;

export interface FamilyInfo {
  label: string;
  defaultCta: string;
  defaultSections: readonly SectionId[];
  /** E56 PR 5: the pages a new site of this family starts with (ids of schema 1.3). */
  recommendedPages: readonly string[];
  requiresRegistration: boolean;
}

export const familyInfo: Record<Family, FamilyInfo> = {
  food: {
    label: "Alimentação",
    defaultCta: "Pedir pelo WhatsApp",
    defaultSections: ["hero", "servicos", "galeria", "contato"],
    recommendedPages: ["cardapio", "sobre", "galeria", "contato"],
    requiresRegistration: false,
  },
  beauty: {
    label: "Beleza e bem-estar",
    defaultCta: "Marcar horário",
    defaultSections: ["hero", "servicos", "galeria", "sobre", "contato"],
    recommendedPages: ["servicos", "precos", "equipe", "galeria", "contato"],
    requiresRegistration: false,
  },
  health: {
    label: "Saúde regulada",
    defaultCta: "Agendar contato",
    defaultSections: ["hero", "servicos", "sobre", "contato"],
    recommendedPages: ["servicos", "sobre", "equipe", "faq", "contato"],
    requiresRegistration: true,
  },
  automotive: {
    label: "Automotivo",
    defaultCta: "Pedir orçamento",
    defaultSections: ["hero", "servicos", "galeria", "contato"],
    recommendedPages: ["servicos", "antes-depois", "galeria", "contato"],
    requiresRegistration: false,
  },
  "home-services": {
    label: "Casa e serviços técnicos",
    defaultCta: "Pedir orçamento",
    defaultSections: ["hero", "servicos", "como-funciona", "galeria", "contato"],
    recommendedPages: ["servicos", "areas-atendidas", "antes-depois", "galeria", "contato"],
    requiresRegistration: false,
  },
  retail: {
    label: "Comércio local",
    defaultCta: "Falar com a loja",
    defaultSections: ["hero", "diferenciais", "sobre", "contato"],
    recommendedPages: ["produtos", "marcas", "promocoes", "sobre", "contato"],
    requiresRegistration: false,
  },
  education: {
    label: "Educação e aulas",
    defaultCta: "Aula experimental",
    defaultSections: ["hero", "servicos", "sobre", "contato"],
    recommendedPages: ["cursos-turmas", "precos", "equipe", "faq", "contato"],
    requiresRegistration: false,
  },
  professionals: {
    label: "Profissionais liberais",
    defaultCta: "Falar com o profissional",
    defaultSections: ["hero", "servicos", "sobre", "faq", "contato"],
    recommendedPages: ["servicos", "sobre", "faq", "contato"],
    requiresRegistration: false,
  },
  "events-creative": {
    label: "Eventos e criativos",
    defaultCta: "Pedir orçamento",
    defaultSections: ["hero", "galeria", "servicos", "sobre", "contato"],
    recommendedPages: ["portfolio", "pacotes", "depoimentos", "contato"],
    requiresRegistration: false,
  },
  "pet-agro-institutions": {
    label: "Pet, agro e instituições",
    defaultCta: "Falar pelo WhatsApp",
    defaultSections: ["hero", "servicos", "galeria", "contato"],
    recommendedPages: ["servicos", "produtos", "galeria", "contato"],
    requiresRegistration: false,
  },
};

/** E56: the risk a category carries, read from its review level (PR 3 builds its policy on it). */
export type RiskLevel = "low" | "medium" | "high";

const riskByReview: Record<ReviewLevel, RiskLevel> = {
  standard: "low",
  reinforced: "medium",
  mandatory: "high",
};

export interface CategoryInfo {
  id: string;
  label: string;
  family: Family;
  review: ReviewLevel;
  wave: LaunchWave;
  /** E56: other names people type for it (search only). */
  synonyms: readonly string[];
  /** E56: words of the trade, for the AI's copy. */
  vocabulary: readonly string[];
  /** E56: the default button: the family's, unless the category has its own. */
  cta: string;
  /** E56: the sections on by default (the family's). */
  defaultSections: readonly SectionId[];
  risk: RiskLevel;
}

const firstWave: ReadonlySet<Family> = new Set([
  "food",
  "beauty",
  "automotive",
  "home-services",
  "events-creative",
]);

function waveOf(family: Family, review: ReviewLevel): LaunchWave {
  if (review !== "standard") return 3;
  return firstWave.has(family) ? 1 : 2;
}

/**
 * The former "Outro" category. E56: the form no longer offers it; it stays a valid id only so
 * configs written before still parse, and a stored draft with it is reclassified on read.
 */
export const OTHER_CATEGORY = "outro";

const list = (text: string) =>
  text
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);

export const categories: readonly CategoryInfo[] = families.flatMap((family) =>
  categoryRows[family].map(([id, label, synonyms, vocabulary, options]) => {
    const opts = typeof options === "string" ? { review: options } : (options ?? {});
    const review = opts.review ?? "standard";
    return {
      id,
      label,
      family,
      review,
      wave: waveOf(family, review),
      synonyms: list(synonyms),
      vocabulary: list(vocabulary),
      cta: opts.cta ?? familyInfo[family].defaultCta,
      defaultSections: familyInfo[family].defaultSections,
      risk: riskByReview[review],
    };
  }),
);

export const categoryIds: readonly string[] = [
  ...categories.map((category) => category.id),
  OTHER_CATEGORY,
];

const byId = new Map(categories.map((category) => [category.id, category]));

/** The category's data, or undefined for "outro" and unknown ids. */
export function categoryInfo(id: string): CategoryInfo | undefined {
  return byId.get(id);
}

/** Review level of a category; "outro" and unknown ids are always reviewed by a person. */
export function reviewLevel(id: string): ReviewLevel {
  return byId.get(id)?.review ?? "reinforced";
}

/** E56: the risk of a category; "outro" and unknown ids count as medium. */
export function riskOf(id: string): RiskLevel {
  return riskByReview[reviewLevel(id)];
}
