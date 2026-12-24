import { hashString, ornamentSets, type Variant } from "@brotasites/catalog";
import type { Identity, SectionId } from "@brotasites/schema/v1.2";

// The admin's catalog decisions (docs/catalog-promotion.md, E11): a composition or a variant is
// "recommended" (drawn more often) or "retired" (never drawn). Weights have a cap and the draw
// keeps exploring: the `contraste` direction never takes a recommended composition, and the other
// two take one only part of the time, so well over 20% of suggestions stay outside them. Weights
// never override contrast, photo requirements, distances or review: they only steer the draw.

export type CatalogState = "recommended" | "retired";

/** The choices that make a composition, as stored with a recommendation. */
export interface CompositionChoices {
  personality: string;
  heroVariant: string;
  sectionVariants: Partial<Record<SectionId, string>>;
  fontPair: string;
  ornamentSet: string;
}

export interface CatalogWeights {
  /** Variant id -> state. */
  variants: Record<string, CatalogState>;
  /** Composition key -> state. */
  compositions: Record<string, CatalogState>;
  /** The recommended compositions themselves, so the engine can draw them. */
  recommended: CompositionChoices[];
  /**
   * E56 PR 7: variant id -> weight learned from the clients (choices, redos, approvals), between
   * LEARNED_MIN and LEARNED_MAX. The admin's state, when there is one, wins.
   */
  learned?: Record<string, number>;
}

/** E56 PR 7: what clients did with the directions that used a variant. */
export interface VariantSignals {
  /** Directions shown with it. */
  suggested: number;
  /** Directions with it that the client chose. */
  chosen: number;
  /** Directions with it shown in a round the client asked to redo. */
  redone: number;
  /** Chosen directions whose finished site the client approved. */
  approved: number;
}

/** Fewer shows than this say nothing: the weight stays 1. */
export const LEARNED_MIN_SUGGESTED = 5;
/** Learned weights never retire (that is the admin's) and never beat a recommendation. */
export const LEARNED_MIN = 0.5;
export const LEARNED_MAX = 2;

/**
 * The learned weight: the share of choices (an approval counts again, a redo half against),
 * against the one-in-three a direction gets by chance, with a prior of 2 in 6.
 */
export function learnedWeight(signals: VariantSignals): number {
  if (signals.suggested < LEARNED_MIN_SUGGESTED) return 1;
  const rate =
    (signals.chosen + signals.approved + 2) / (signals.suggested + signals.redone / 2 + 6);
  const weight = Math.min(LEARNED_MAX, Math.max(LEARNED_MIN, 3 * rate));
  return Math.round(weight * 100) / 100;
}

export const NO_WEIGHTS: CatalogWeights = { variants: {}, compositions: {}, recommended: [] };

/** How much more often a recommended variant is drawn (the cap). */
export const RECOMMENDED_WEIGHT = 3;
/** The share of draws, in the directions that may use one, that take a recommended composition. */
export const RECOMMENDED_SHARE = 0.6;
/** Suggestions drawn outside the recommended compositions: at least this share. */
export const MIN_EXPLORATION = 0.2;

/** 16 hex characters naming a composition (the variant of each section, fonts, ornaments). */
export function compositionKey(choices: CompositionChoices): string {
  const sections = Object.entries(choices.sectionVariants)
    .filter(([, id]) => id)
    .sort(([a], [b]) => a.localeCompare(b));
  const canonical = JSON.stringify([
    choices.personality,
    choices.heroVariant,
    sections,
    choices.fontPair,
    choices.ornamentSet,
  ]);
  const a = hashString(canonical).toString(16).padStart(8, "0");
  const b = hashString(`composition|${canonical}`).toString(16).padStart(8, "0");
  return a + b;
}

export function choicesOfIdentity(identity: Identity): CompositionChoices {
  return {
    personality: identity.personality,
    heroVariant: identity.heroVariant,
    sectionVariants: identity.sectionVariants,
    fontPair: identity.fontPair,
    ornamentSet: identity.ornamentSet,
  };
}

/**
 * The draw weight of a variant: 0 when retired, the cap when recommended (the admin's states),
 * else what the clients taught (E56 PR 7), else 1.
 */
export function variantWeight(id: string, weights: CatalogWeights): number {
  const state = weights.variants[id];
  if (state === "retired") return 0;
  if (state === "recommended") return RECOMMENDED_WEIGHT;
  const learned = weights.learned?.[id];
  return learned !== undefined && Number.isFinite(learned)
    ? Math.min(LEARNED_MAX, Math.max(LEARNED_MIN, learned))
    : 1;
}

/**
 * The catalog without retired variants. A section that would lose its last variant for a family
 * keeps them: an empty section is worse than an old variant, and the admin sees the warning.
 */
export function activeVariants(
  variants: readonly Variant[],
  weights: CatalogWeights,
): readonly Variant[] {
  if (Object.keys(weights.variants).length === 0) return variants;
  return variants.filter((variant) => {
    if (variantWeight(variant.id, weights) > 0) return true;
    const families = variant.families === "all" ? ["all"] : variant.families;
    return families.every(
      (family) =>
        !variants.some(
          (other) =>
            other.section === variant.section &&
            variantWeight(other.id, weights) > 0 &&
            (other.families === "all" ||
              family === "all" ||
              (other.families as readonly string[]).includes(family)),
        ),
    );
  });
}

/**
 * The team's decision on a composition. E62: new directions draw no ornament, so a decision made
 * on the same composition with ornaments (its key holds the set) still counts; retired wins.
 */
export function compositionState(
  choices: CompositionChoices,
  weights: CatalogWeights,
): CatalogWeights["compositions"][string] | undefined {
  const sets =
    choices.ornamentSet === "none" ? ornamentSets.map((set) => set.id) : [choices.ornamentSet];
  const states = sets.map(
    (ornamentSet) => weights.compositions[compositionKey({ ...choices, ornamentSet })],
  );
  return states.find((state) => state === "retired") ?? states.find((state) => state);
}

export function isRetired(identity: Identity, weights: CatalogWeights): boolean {
  return compositionState(choicesOfIdentity(identity), weights) === "retired";
}

export function isRecommended(identity: Identity, weights: CatalogWeights): boolean {
  return compositionState(choicesOfIdentity(identity), weights) === "recommended";
}
