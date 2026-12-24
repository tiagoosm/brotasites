import {
  type BrandRule,
  type Climate,
  compatibleFontPairs,
  createRandom,
  drawTuning,
  generatePalette,
  grammar,
  type Harmony,
  harmonyWeights,
  heroLook,
  IMMERSIVE_FAMILIES,
  imageTreatments,
  MIN_PALETTE_DISTANCE,
  type PaletteMode,
  type Personality,
  paletteDistance,
  personalityPalettes,
  type Random,
  type Variant,
  variantsFor,
} from "@brotasites/catalog";
import {
  familyInfo,
  type Identity,
  type Palette,
  type SectionId,
  type Tuning,
} from "@brotasites/schema/v1.2";
import { type DesignFeatures, designDistance, featuresOf, fingerprintOf } from "./features.js";
import {
  type EngineInput,
  effectiveBrandColors,
  photosFor,
  preferredPaletteMode,
  seedFor,
} from "./input.js";
import { directionPersonalities } from "./personality.js";
import {
  avoidFor,
  modeFromReasons,
  NO_AVOID,
  previousFeatures,
  type RedoAvoid,
  redoScore,
} from "./redo.js";
import { roundColorIssues, suitsTrade, usableClimates } from "./round-colors.js";
import {
  activeVariants,
  type CatalogWeights,
  type CompositionChoices,
  isRecommended,
  isRetired,
  NO_WEIGHTS,
  RECOMMENDED_SHARE,
  variantWeight,
} from "./weights.js";

// The 3 directions of a round: "fiel-a-marca" keeps the client's brand color and first
// feeling, "evolucao" uses the second feeling, "contraste" takes a third personality and, where
// it can, the opposite light mode; what the feelings leave open comes from the trade's trios
// (starting-points.ts, E62), and a hero look repeats in a round only when no other fits. E59 PR 2: colors the client chose are exact in the
// first, evolved in the second, and in the third one of them stands on an inverted page
// (`brandOptions`). Each direction is redrawn (with a
// sub-seed, so it stays deterministic) until it is far enough from the other directions and
// from the sites of the same family in the same city.

export const directionIds = ["fiel-a-marca", "evolucao", "contraste"] as const;
export type DirectionId = (typeof directionIds)[number];

export const directionLabels: Record<DirectionId, string> = {
  "fiel-a-marca": "Do seu jeito",
  evolucao: "Um passo além",
  contraste: "Outro caminho",
};

/** Minimum distance between the 3 directions of a round. */
export const MIN_DIRECTION_DISTANCE = 0.45;
/** Minimum distance from any site of the same family in the same city (drafts included). */
export const MIN_SITE_DISTANCE = 0.3;
const MAX_ATTEMPTS = 24;
/** E62 PR 2: without chosen colors the 3 palettes have rules of their own to meet (round-colors.ts). */
const MAX_CLIMATE_ATTEMPTS = 48;
/** How many more times a round whose palettes do not fit together is drawn. */
const MAX_ROUND_REDRAWS = 4;

export interface Direction {
  id: DirectionId;
  label: string;
  seed: string;
  identity: Identity;
  features: DesignFeatures;
  /** E56 PR 6a: the color harmony the palette came from (not stored in the identity). */
  harmony?: Harmony;
  /** E62 PR 2: the climate of the palette, when the client chose no color (not stored either). */
  climate?: string;
}

export class EngineError extends Error {}

export type Weighted = readonly (readonly [string, number])[];

function weighted(random: Random, list: Weighted): string {
  return random.weighted(list, ([, weight]) => weight)[0];
}

/** Sections whose place never moves: the hero first, the closing call and contact last. */
const FIXED_SECTIONS: readonly SectionId[] = ["hero", "cta-final", "contato"];

/** E63: sections that can be what a page is about: the request, the work, the person, the facts. */
const SUBJECTS: readonly SectionId[] = ["servicos", "galeria", "sobre", "diferenciais"];

/** The section under the hero in a direction already drawn. */
function leadOf(input: EngineInput, identity: Pick<Identity, "tuning">): SectionId | undefined {
  return identity.tuning?.sectionOrder?.[0] ?? middleSections(input)[0];
}

/** The sections that may move and are drawn: an empty one, or a gallery without photos, is not. */
const middleSections = (input: EngineInput): SectionId[] =>
  (input.sections ?? familyInfo[input.family].defaultSections).filter(
    (id) =>
      !FIXED_SECTIONS.includes(id) &&
      (input.drawnSections?.includes(id) ?? true) &&
      (id !== "galeria" || input.photos !== "none"),
  );

/**
 * E56 PR 6a: a direction's harmony and tuning, drawn from their own sub-seed so the catalog
 * picks of a seed stay what they were. Half the time the home's middle sections are shuffled.
 * E63: the page then opens on a subject the `others` of the round do not lead with, when it has one.
 */
export function drawStyle(
  seed: string,
  input: EngineInput,
  personality: Personality,
  others: readonly Pick<Identity, "tuning">[] = [],
): { harmony: Harmony; tuning: Tuning } {
  const random = createRandom(`${seed}|style`);
  const harmony = weighted(random, harmonyWeights[personality]) as Harmony;
  const tuning = drawTuning(random, personality);
  const middle = middleSections(input);
  if (middle.length > 1 && random.next() < 0.5) {
    const order = [...middle];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random.next() * (i + 1));
      [order[i], order[j]] = [order[j] as SectionId, order[i] as SectionId];
    }
    tuning.sectionOrder = order;
  }
  const taken = others.map((other) => leadOf(input, other));
  const free = middle.filter((id) => SUBJECTS.includes(id) && !taken.includes(id));
  const lead = tuning.sectionOrder?.[0] ?? (middle[0] as SectionId);
  if (free.length > 0 && !free.includes(lead)) {
    const first = random.pick(free);
    const rest = (tuning.sectionOrder ?? middle).filter((id) => id !== first);
    tuning.sectionOrder = [first, ...rest];
  }
  return { harmony, tuning };
}

/** The variants a section may use: the direction's personality, else any personality. */
/** E58 PR 3: share of an eligible site's directions that get the immersive hero (1 in 4 or 5). */
export const IMMERSIVE_SHARE = 0.22;

/**
 * E58 PR 3: the immersive hero needs a strong wide or square hero photo, a family it suits and a
 * logo that needs no light background (the photo, not a light band, sits under the header).
 */
export function immersiveEligible(
  input: Pick<EngineInput, "family" | "heroPhoto" | "logoNeedsLight" | "photos">,
): boolean {
  return (
    input.photos === "good" &&
    input.heroPhoto?.strong === true &&
    input.heroPhoto.orientation !== "portrait" &&
    IMMERSIVE_FAMILIES.includes(input.family) &&
    input.logoNeedsLight !== true
  );
}

export function allowedVariants(
  variants: readonly Variant[],
  section: SectionId,
  input: EngineInput,
  personality: Personality,
): Variant[] {
  const eligible = immersiveEligible(input);
  const usable = variants.filter((variant) => variant.onlyWhen !== "immersive" || eligible);
  const exact = variantsFor(usable, section, input.family, personality, photosFor(input, section));
  if (exact.length > 0) return exact;
  return variantsFor(usable, section, input.family, undefined, photosFor(input, section));
}

/** Draw weight: the immersive hero takes IMMERSIVE_SHARE of the draw whatever the others weigh. */
function drawWeights(allowed: readonly Variant[], weights: CatalogWeights): number[] {
  const base = allowed.map((variant) => Math.max(variantWeight(variant.id, weights), 0.0001));
  const index = allowed.findIndex((variant) => variant.onlyWhen === "immersive");
  if (index < 0 || allowed.length === 1) return base;
  const others = base.reduce((sum, weight, i) => (i === index ? sum : sum + weight), 0);
  base[index] = (others * IMMERSIVE_SHARE) / (1 - IMMERSIVE_SHARE);
  return base;
}

function pickVariant(
  random: Random,
  variants: readonly Variant[],
  section: SectionId,
  input: EngineInput,
  personality: Personality,
  weights: CatalogWeights,
  avoid: ReadonlySet<string> = new Set(),
  /** E62: the looks this round already shows, left out when anything else still fits. */
  shown: ReadonlySet<string> = new Set(),
): string | undefined {
  const all = allowedVariants(variants, section, input, personality);
  // E41 "Layout diferente": leave out what earlier rounds used, when anything else fits.
  const fresh = all.filter((variant) => !avoid.has(variant.id));
  const kept = fresh.length > 0 ? fresh : all;
  const unseen = kept.filter((variant) => !shown.has(heroLook(variant.id)));
  const allowed = unseen.length > 0 ? unseen : kept;
  if (allowed.length === 0) return undefined;
  // With no recommendation every weight is 1, which draws exactly like random.pick.
  const drawn = drawWeights(allowed, weights);
  return random.weighted(allowed, (variant) => drawn[allowed.indexOf(variant)] ?? 0.0001).id;
}

/** A recommended composition this direction can use as it is, or undefined. */
function fittingRecommended(
  input: EngineInput,
  variants: readonly Variant[],
  personality: Personality,
  weights: CatalogWeights,
): CompositionChoices[] {
  const sections = (input.sections ?? familyInfo[input.family].defaultSections).filter(
    (section) => section !== "hero",
  );
  const fits = (section: SectionId, id: string | undefined) =>
    id !== undefined &&
    allowedVariants(variants, section, input, personality).some((variant) => variant.id === id);
  return weights.recommended.filter(
    (choices) =>
      choices.personality === personality &&
      fits("hero", choices.heroVariant) &&
      sections.every(
        (section) =>
          allowedVariants(variants, section, input, personality).length === 0 ||
          fits(section, choices.sectionVariants[section]),
      ) &&
      compatibleFontPairs(personality).some((pair) => pair.id === choices.fontPair),
  );
}

/** Image treatments the personality allows for the photos the client has. */
export function allowedTreatments(input: EngineInput, personality: Personality): Weighted {
  if (input.photos === "none") return [["none", 1]];
  const allowed = grammar[personality].imageTreatments.filter(([id]) => {
    const treatment = imageTreatments.find((item) => item.id === id);
    return input.photos === "good" || !treatment?.needsGoodPhoto;
  });
  return allowed.length > 0 ? allowed : [["none", 1]];
}

export interface DrawOptions {
  personality: Personality;
  mode?: PaletteMode;
  keepBrandColor: boolean;
  hueShift: number;
  /** E59 PR 2: the client chose colors; what this direction does with them. */
  brandRule?: BrandRule;
  /** E57 PR 1: the client asked for this mode in a redo; the palette never flips it. */
  keepMode?: boolean;
  /** E56 PR 6a. */
  harmony?: Harmony;
  tuning?: Tuning;
  /** E62 PR 2: the page to build when the client chose no color. */
  climate?: Climate;
}

function drawIdentity(
  random: Random,
  input: EngineInput,
  variants: readonly Variant[],
  options: DrawOptions,
  weights: CatalogWeights = NO_WEIGHTS,
  base?: CompositionChoices,
  avoid: RedoAvoid = NO_AVOID,
  apartFrom: readonly Palette[] = [],
  shown: ReadonlySet<string> = new Set(),
): Identity {
  const { personality } = options;
  const rules = grammar[personality];
  const allPairs = compatibleFontPairs(personality);
  // E41 "Outras fontes": a pair earlier rounds did not use, when the personality has one.
  const freshPairs = allPairs.filter((pair) => !avoid.fontPairs.has(pair.id));
  const fontPairs = freshPairs.length > 0 ? freshPairs : allPairs;

  const heroVariant =
    base?.heroVariant ??
    pickVariant(random, variants, "hero", input, personality, weights, avoid.heroVariants, shown);
  if (!heroVariant) throw new EngineError(`No hero variant for the family ${input.family}`);
  const sections = input.sections ?? familyInfo[input.family].defaultSections;
  const sectionVariants: Identity["sectionVariants"] = {};
  for (const section of sections) {
    if (section === "hero") continue;
    const variant =
      base?.sectionVariants[section] ??
      pickVariant(random, variants, section, input, personality, weights, avoid.sectionVariants);
    if (variant) sectionVariants[section] = variant;
  }

  const fontPair = base?.fontPair ?? random.pick(fontPairs).id;
  const identity: Omit<Identity, "fingerprint"> = {
    personality,
    heroVariant,
    fontPair,
    typeScale: weighted(random, rules.scales),
    palette: generatePalette({
      personality,
      random,
      mode: options.mode,
      brandColors: effectiveBrandColors(input),
      keepBrandColor: options.keepBrandColor,
      hueShift: options.hueShift,
      ...(options.brandRule ? { brandRule: options.brandRule, apartFrom } : {}),
      ...(options.keepMode ? { keepMode: true } : {}),
      ...(options.harmony ? { harmony: options.harmony } : {}),
      ...(options.climate ? { climate: options.climate } : {}),
    }),
    shape: weighted(random, rules.shapes),
    // Never the recommended one's: it may come from before E62, which draws no ornament.
    ornamentSet: weighted(random, rules.ornamentSets),
    pattern: weighted(random, rules.patterns),
    imageTreatment: weighted(random, allowedTreatments(input, personality)),
    dividerStyle: weighted(random, rules.dividers),
    markStyle: input.hasLogo ? "logo" : weighted(random, rules.marks),
    sectionVariants,
    rhythm: weighted(random, rules.rhythms),
    motionPreset: "default",
    ...(options.tuning ? { tuning: options.tuning } : {}),
  };
  return { ...identity, fingerprint: fingerprintOf(featuresOf(identity)) };
}

/** Palette options of a direction: brand color kept, hue moved, or the opposite mode. */
export function optionsFor(
  id: DirectionId,
  personality: Personality,
  random: Random,
  firstMode: PaletteMode,
  /** E41: "Mais claro" or "Mais escuro" sets every direction's mode the personality allows. */
  forcedMode?: PaletteMode,
): DrawOptions {
  const modes = personalityPalettes[personality].modes;
  const options = baseOptions(id, personality, random, firstMode, modes);
  if (forcedMode && modes.includes(forcedMode)) {
    return { ...options, mode: forcedMode, keepMode: true };
  }
  return options;
}

function baseOptions(
  id: DirectionId,
  personality: Personality,
  random: Random,
  firstMode: PaletteMode,
  modes: readonly PaletteMode[],
): DrawOptions {
  if (id === "fiel-a-marca") {
    return { personality, mode: modes[0], keepBrandColor: true, hueShift: 0 };
  }
  if (id === "evolucao") {
    const turn = random.range(25, 60) * (random.next() < 0.5 ? -1 : 1);
    return { personality, mode: firstMode, keepBrandColor: false, hueShift: Math.round(turn) };
  }
  const flipped: PaletteMode = firstMode === "light" ? "dark" : "light";
  return {
    personality,
    mode: modes.includes(flipped) ? flipped : modes[0],
    keepBrandColor: false,
    hueShift: Math.round(random.range(120, 240)),
  };
}

const ruleOf: Record<DirectionId, BrandRule> = {
  "fiel-a-marca": "exact",
  evolucao: "evolved",
  contraste: "contrast",
};

/**
 * A direction's options once the photos and the chosen colors had their say. The photos may set
 * the mode, except in "contraste" around chosen colors: it always inverts "fiel-a-marca". Only
 * the client ("Mais claro", "Mais escuro") sets its mode.
 */
export function brandOptions(
  id: DirectionId,
  input: Pick<EngineInput, "brandColors" | "photoEvidence" | "feedback">,
  options: DrawOptions,
  firstMode: PaletteMode,
  forcedMode?: PaletteMode,
): DrawOptions {
  const next = { ...options };
  const photoMode = forcedMode ? undefined : preferredPaletteMode(input);
  if (photoMode && personalityPalettes[options.personality].modes.includes(photoMode)) {
    next.mode = photoMode;
  }
  if (input.brandColors.length === 0) return next;
  next.brandRule = ruleOf[id];
  if (id === "contraste") {
    next.mode = forcedMode ?? (firstMode === "light" ? "dark" : "light");
    next.keepMode = forcedMode !== undefined;
  }
  return next;
}

/** The features with the mark of what was done with the chosen colors, if any. */
export function markBrand(features: DesignFeatures, rule: BrandRule | undefined): DesignFeatures {
  if (!rule) return features;
  return rule === "exact" ? { ...features, exactBrand: true } : { ...features, brandRule: rule };
}

export interface DirectionsResult {
  seed: string;
  directions: Direction[];
  /** pt-BR notes for the admin when a distance could not be reached. */
  warnings: string[];
}

/**
 * Draws the 3 directions of a round. `neighbors` are the designs of other sites of the same
 * family and city (from the uniqueness registry).
 */
export function drawDirections(
  input: EngineInput,
  catalog: readonly Variant[],
  neighbors: readonly DesignFeatures[] = [],
  weights: CatalogWeights = NO_WEIGHTS,
): DirectionsResult {
  const seed = seedFor(input);
  const result = drawRound(input, catalog, neighbors, weights, seed);
  // E62 PR 2: the first two directions may leave no color for the third. The round is drawn again.
  for (let redraw = 1; redraw <= MAX_ROUND_REDRAWS && !colorsFitRound(input, result); redraw++) {
    const again = drawRound(input, catalog, neighbors, weights, `${seed}|round${redraw}`);
    if (colorsFitRound(input, again)) return { ...again, seed };
  }
  return result;
}

function colorsFitRound(input: EngineInput, { directions }: DirectionsResult): boolean {
  if (input.brandColors.length > 0) return true;
  const looks = directions.map((direction) => direction.identity);
  return looks.every(
    (look, index) => roundColorIssues(look, looks.slice(0, index), input.family).length === 0,
  );
}

function drawRound(
  input: EngineInput,
  catalog: readonly Variant[],
  neighbors: readonly DesignFeatures[],
  weights: CatalogWeights,
  seed: string,
): DirectionsResult {
  const variants = activeVariants(catalog, weights);
  const personalities = directionPersonalities(input);
  // E41: the earlier rounds of this site, and what the client did not like.
  const previous = input.previous ?? [];
  const earlier = previousFeatures(previous);
  const reasons = input.feedback?.reasons ?? [];
  const avoid = avoidFor(reasons, previous);
  const forcedMode = modeFromReasons(reasons);
  const directions: Direction[] = [];
  const warnings: string[] = [];
  let firstMode: PaletteMode = "light";
  const attempts = input.brandColors.length > 0 ? MAX_ATTEMPTS : MAX_CLIMATE_ATTEMPTS;

  directionIds.forEach((id, index) => {
    const personality = personalities[index] as Personality;
    const shown = new Set(directions.map((other) => heroLook(other.identity.heroVariant)));
    let fitted = false;
    let best: { direction: Direction; score: number; toEarlier: number } | undefined;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const subSeed = `${seed}|${id}|${attempt}`;
      const random = createRandom(subSeed);
      const drawn = optionsFor(id, personality, random, firstMode, forcedMode);
      // E62 PR 2: without a color of the client's, the page is one of the personality's climates.
      const climate: Climate | undefined =
        input.brandColors.length > 0
          ? undefined
          : createRandom(`${subSeed}|climate`).pick(
              usableClimates(
                // The photos' mode is a wish: given up when no palette fits the round with it.
                attempt < attempts / 2 || fitted ? input : { ...input, photoEvidence: [] },
                id,
                personality,
                firstMode,
              ),
            );
      const options: DrawOptions = {
        ...brandOptions(id, input, drawn, firstMode, forcedMode),
        ...drawStyle(
          subSeed,
          input,
          personality,
          directions.map((other) => other.identity),
        ),
        ...(climate ? { climate, mode: climate.mode } : {}),
      };
      // `contraste` always explores; the others take a recommended composition part of the time.
      const recommended =
        id === "contraste"
          ? []
          : fittingRecommended(input, variants, personality, weights).filter(
              (choices) => !shown.has(heroLook(choices.heroVariant)),
            );
      const base =
        recommended.length > 0 && random.next() < RECOMMENDED_SHARE
          ? random.pick(recommended)
          : undefined;
      const identity = drawIdentity(
        random,
        input,
        variants,
        options,
        weights,
        // A recommended composition would undo "Layout diferente" or "Outras fontes".
        avoid.heroVariants.size + avoid.fontPairs.size > 0 ? undefined : base,
        avoid,
        directions.map((other) => other.identity.palette),
        shown,
      );
      const features = featuresOf(identity);
      const toDirections = Math.min(
        1,
        ...directions.map((other) => designDistance(features, other.features)),
      );
      // E59 PR 2: around the same chosen colors, the palettes must also look different.
      const toPalettes = options.brandRule
        ? Math.min(
            1,
            ...directions.map((other) => paletteDistance(identity.palette, other.identity.palette)),
          )
        : 1;
      const toSites = Math.min(1, ...neighbors.map((other) => designDistance(features, other)));
      // Normalized so 1 means both minimums are met; the best attempt wins if none meets them.
      // A retired composition never wins over one that is not.
      // E41: also far from, and visibly different from, every direction of earlier rounds.
      const toEarlier = redoScore(features, earlier);
      const colorsFit: boolean =
        !climate ||
        roundColorIssues(
          identity,
          directions.map((other) => other.identity),
          input.family,
        ).length === 0;
      fitted ||= colorsFit;
      // E63: a wish for the first two, given up like the photos' mode; a logo's color always wins.
      const suits =
        !climate ||
        id === "contraste" ||
        attempt >= attempts / 2 ||
        (input.extractedBrandColors?.length ?? 0) > 0 ||
        suitsTrade(identity.palette, input.family);
      const score =
        Math.min(
          toDirections / MIN_DIRECTION_DISTANCE,
          toPalettes / MIN_PALETTE_DISTANCE,
          toSites / MIN_SITE_DISTANCE,
          toEarlier,
          // E59 PR 2: each direction has its own font pair.
          directions.some((other) => other.identity.fontPair === identity.fontPair) ? 0.9 : 1,
          // E62 PR 2: 3 palettes a visitor tells apart, none of them the same habit twice.
          colorsFit ? 1 : 0.8,
          suits ? 1 : 0.95,
          // `contraste` never lands on a recommended composition by chance either.
          id === "contraste" && isRecommended(identity, weights) ? 0.9 : 1,
        ) - (isRetired(identity, weights) ? 2 : 0);
      const direction: Direction = {
        id,
        label: directionLabels[id],
        seed: subSeed,
        identity,
        features: markBrand(features, options.brandRule),
        harmony: options.harmony,
        ...(climate ? { climate: climate.id } : {}),
      };
      if (!best || score > best.score) best = { direction, score, toEarlier };
      if (score >= 1) break;
    }
    if (!best) throw new EngineError("No direction drawn");
    if (best.score < 1) {
      warnings.push(
        best.toEarlier < 1
          ? `A direção "${directionLabels[id]}" ficou parecida com uma rodada anterior.`
          : `A direção "${directionLabels[id]}" ficou abaixo da distância mínima.`,
      );
    }
    if (index === 0) firstMode = best.direction.features.mode;
    directions.push(best.direction);
  });

  return { seed, directions, warnings };
}
