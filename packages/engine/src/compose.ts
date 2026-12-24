import {
  type Climate,
  compatibleFontPairs,
  createRandom,
  generatePalette,
  grammar,
  type Harmony,
  heroLook,
  inTuningRange,
  type PaletteMode,
  type Personality,
  type Variant,
} from "@brotasites/catalog";
import {
  contrastIssues,
  familyInfo,
  type Identity,
  type Layouts,
  layoutSchema,
  type Palette,
  type Piece,
  pieceSchema,
  type SectionId,
  type Tuning,
} from "@brotasites/schema/v1.2";
import {
  allowedTreatments,
  allowedVariants,
  brandOptions,
  type Direction,
  type DirectionId,
  type DirectionsResult,
  directionIds,
  directionLabels,
  drawStyle,
  EngineError,
  MIN_DIRECTION_DISTANCE,
  MIN_SITE_DISTANCE,
  markBrand,
  optionsFor,
} from "./directions.js";
import { type DesignFeatures, designDistance, featuresOf, fingerprintOf } from "./features.js";
import { type EngineInput, effectiveBrandColors, seedFor } from "./input.js";
import {
  avoidFor,
  lastRoundPersonalities,
  modeFromReasons,
  previousFeatures,
  redoScore,
  VISIBLE_AXES_REQUIRED,
  visibleDifferences,
} from "./redo.js";
import { roundColorIssues, suitsTrade, usableClimates } from "./round-colors.js";
import { activeVariants, type CatalogWeights, compositionState, NO_WEIGHTS } from "./weights.js";

// The engine's check of a composition proposed by someone else (the AI art director, E8). The
// proposal names catalog ids only; the engine still owns everything that must hold: every id
// fits the family, the photos and the direction's personality, the palette comes from the
// engine (so AA always holds) and the 3 directions keep the minimum distances. Anything off and
// the whole proposal is rejected with the reasons, so the caller can retry or use the engine.

export interface DirectionChoice {
  id: DirectionId;
  personality: Personality;
  heroVariant: string;
  sectionVariants: Partial<Record<SectionId, string>>;
  fontPair: string;
  typeScale: string;
  shape: string;
  ornamentSet: string;
  pattern: string;
  imageTreatment: string;
  dividerStyle: string;
  rhythm: string;
  /** Ignored when the client sent a logo (the mark is the logo). */
  markStyle?: string;
  /** E56 PR 6a: drawn from the seed when the composition leaves them out. */
  harmony?: Harmony;
  /** E62 PR 2: only when the client chose no color; drawn when the composition leaves it out. */
  climate?: string;
  tuning?: Tuning;
  /** E56 PR 6b: block arrangements per section, only for sections on the page. */
  layouts?: Layouts;
  /** E56 PR 6b: a generated piece drawn in place of the set's first ornament. */
  ornamentPiece?: Piece;
}

/** How many hues the engine tries for a climate before it refuses the composition. */
const HUE_ATTEMPTS = 24;

export class CompositionRejected extends EngineError {
  constructor(readonly reasons: string[]) {
    super(`Composition rejected: ${reasons.join("; ")}`);
  }
}

const allows = (list: readonly (readonly [string, number])[], id: string) =>
  list.some(([item, weight]) => item === id && weight > 0);

function checkChoice(
  choice: DirectionChoice,
  input: EngineInput,
  variants: readonly Variant[],
): string[] {
  const reasons: string[] = [];
  const where = choice.id;
  const { personality } = choice;
  const rules = grammar[personality];
  if (!rules) return [`${where}: unknown personality ${personality}`];

  const variantOk = (section: SectionId, id: string | undefined) =>
    id !== undefined &&
    allowedVariants(variants, section, input, personality).some((item) => item.id === id);
  if (!variantOk("hero", choice.heroVariant)) {
    reasons.push(`${where}: hero ${choice.heroVariant} does not fit`);
  }
  const sections: SectionId[] = (input.sections ?? familyInfo[input.family].defaultSections).filter(
    (section) => section !== "hero",
  );
  for (const section of sections) {
    const available = allowedVariants(variants, section, input, personality);
    if (available.length === 0) continue;
    if (!variantOk(section, choice.sectionVariants[section])) {
      reasons.push(`${where}: ${section} ${choice.sectionVariants[section] ?? "missing"}`);
    }
  }
  for (const section of Object.keys(choice.sectionVariants)) {
    if (!sections.includes(section as SectionId)) {
      reasons.push(`${where}: section ${section} is not on the page`);
    }
  }
  if (!compatibleFontPairs(personality).some((pair) => pair.id === choice.fontPair)) {
    reasons.push(`${where}: font pair ${choice.fontPair}`);
  }
  const fields = [
    ["typeScale", rules.scales],
    ["shape", rules.shapes],
    ["ornamentSet", rules.ornamentSets],
    ["pattern", rules.patterns],
    ["dividerStyle", rules.dividers],
    ["rhythm", rules.rhythms],
  ] as const;
  for (const [field, list] of fields) {
    if (!allows(list, choice[field])) reasons.push(`${where}: ${field} ${choice[field]}`);
  }
  if (!allows(allowedTreatments(input, personality), choice.imageTreatment)) {
    reasons.push(`${where}: imageTreatment ${choice.imageTreatment}`);
  }
  if (!input.hasLogo && choice.markStyle && !allows(rules.marks, choice.markStyle)) {
    reasons.push(`${where}: markStyle ${choice.markStyle}`);
  }
  if (choice.tuning && !inTuningRange(personality, choice.tuning)) {
    reasons.push(`${where}: tuning out of range for ${personality}`);
  }
  if (choice.layouts) {
    for (const section of Object.keys(choice.layouts)) {
      if (!sections.includes(section as SectionId)) {
        reasons.push(`${where}: layout for ${section}, which is not on the page`);
      }
    }
    const parsed = layoutSchema.safeParse(choice.layouts);
    if (!parsed.success) {
      reasons.push(
        ...parsed.error.issues.map(
          (issue) => `${where}: layout ${issue.path.join(".")} ${issue.message}`,
        ),
      );
    }
  }
  if (choice.ornamentPiece && !pieceSchema.safeParse(choice.ornamentPiece).success) {
    reasons.push(`${where}: the generated piece is not valid`);
  }
  const fixed: readonly SectionId[] = ["hero", "cta-final", "contato"];
  if (choice.tuning?.sectionOrder?.some((id) => fixed.includes(id))) {
    reasons.push(`${where}: the section order moves a fixed section (hero, cta-final, contato)`);
  }
  return reasons;
}

/**
 * Turns a proposed composition into the 3 directions of a round, or throws CompositionRejected.
 * `neighbors` are the designs of other sites of the same family and city.
 */
export function composeDirections(
  input: EngineInput,
  variants: readonly Variant[],
  choices: readonly DirectionChoice[],
  neighbors: readonly DesignFeatures[] = [],
  weights: CatalogWeights = NO_WEIGHTS,
): DirectionsResult {
  const ids = choices.map((choice) => choice.id);
  if (ids.length !== 3 || directionIds.some((id) => !ids.includes(id))) {
    throw new CompositionRejected(["the 3 directions must be fiel-a-marca, evolucao, contraste"]);
  }
  const active = activeVariants(variants, weights);
  const reasons = choices.flatMap((choice) => [
    ...checkChoice(choice, input, active),
    ...(compositionState(choice, weights) === "retired"
      ? [`${choice.id}: this composition was retired`]
      : []),
  ]);
  // E41: a redo must rotate personalities and follow the chips, as the engine does.
  const previous = input.previous ?? [];
  const chips = input.feedback?.reasons ?? [];
  const last = lastRoundPersonalities(previous);
  if (last.size > 0) {
    const fresh = choices.filter((choice) => !last.has(choice.personality)).length;
    if (fresh < 2) {
      reasons.push(
        `at least 2 personalities must be new against the round before (${[...last].join(", ")})`,
      );
    }
  }
  const avoid = avoidFor(chips, previous);
  for (const choice of choices) {
    const heroes = allowedVariants(active, "hero", input, choice.personality);
    if (
      avoid.heroVariants.has(choice.heroVariant) &&
      heroes.some((hero) => !avoid.heroVariants.has(hero.id))
    ) {
      reasons.push(
        `${choice.id}: the client asked for another layout; hero ${choice.heroVariant} was used before`,
      );
    }
    const pairs = compatibleFontPairs(choice.personality);
    if (
      avoid.fontPairs.has(choice.fontPair) &&
      pairs.some((pair) => !avoid.fontPairs.has(pair.id))
    ) {
      reasons.push(
        `${choice.id}: the client asked for other fonts; ${choice.fontPair} was used before`,
      );
    }
  }
  // E62: the 3 directions open in 3 different ways while another hero fits.
  const looks = new Set(choices.map((choice) => heroLook(choice.heroVariant)));
  for (const [index, choice] of choices.entries()) {
    const twin = choices
      .slice(0, index)
      .find((other) => heroLook(other.heroVariant) === heroLook(choice.heroVariant));
    if (!twin) continue;
    const free = [choice, twin].flatMap((item) =>
      allowedVariants(active, "hero", input, item.personality)
        .filter((hero) => !looks.has(heroLook(hero.id)) && !avoid.heroVariants.has(hero.id))
        .map((hero) => `${hero.id} (${item.id})`),
    );
    if (free.length > 0) {
      reasons.push(
        `${choice.id} and ${twin.id} open with the same hero look (${choice.heroVariant}); free: ${free.join(", ")}`,
      );
    }
  }
  if (reasons.length > 0) throw new CompositionRejected(reasons);
  const forcedMode = modeFromReasons(chips);
  const earlier = previousFeatures(previous);

  const seed = seedFor(input);
  const directions: Direction[] = [];
  let firstMode: PaletteMode = "light";
  // E62 PR 2: what is wrong with the climates of all 3 directions, told at once.
  const colorReasons: string[] = [];
  for (const id of directionIds) {
    const choice = choices.find((item) => item.id === id) as DirectionChoice;
    const subSeed = `${seed}|${id}|composed`;
    const random = createRandom(subSeed);
    const drawn = optionsFor(id, choice.personality, random, firstMode, forcedMode);
    const options = brandOptions(id, input, drawn, firstMode, forcedMode);
    const style = drawStyle(
      subSeed,
      input,
      choice.personality,
      directions.map((other) => other.identity),
    );
    const harmony = choice.harmony ?? style.harmony;
    // E62 PR 2: the climate is the art director's; the engine looks for a hue that fits the round.
    const others = directions.map((other) => other.identity);
    const paletteOf = (from: Climate) => {
      let first: { palette: Palette; issues: string[] } | undefined;
      let fits: { palette: Palette; issues: string[] } | undefined;
      const anyHue = id === "contraste" || (input.extractedBrandColors?.length ?? 0) > 0;
      for (let attempt = 0; attempt < HUE_ATTEMPTS; attempt++) {
        const hue = createRandom(`${subSeed}|hue|${attempt}`);
        const { hueShift } = optionsFor(id, choice.personality, hue, firstMode, forcedMode);
        const palette = generatePalette({
          personality: choice.personality,
          random: hue,
          climate: from,
          mode: from.mode,
          brandColors: effectiveBrandColors(input),
          keepBrandColor: options.keepBrandColor,
          hueShift,
          harmony,
        });
        const issues = roundColorIssues(
          { palette, fontPair: choice.fontPair },
          others,
          input.family,
        );
        // E63: the climate is the art director's; among its hues, one that suits the trade first.
        if (issues.length === 0 && (anyHue || suitsTrade(palette, input.family))) {
          return { palette, issues };
        }
        if (issues.length === 0) fits ??= { palette, issues };
        first ??= { palette, issues };
      }
      return (fits ?? first) as { palette: Palette; issues: string[] };
    };
    let climate: Climate | undefined;
    let climatePalette: Palette | undefined;
    if (input.brandColors.length === 0) {
      const usable = usableClimates(input, id, choice.personality, firstMode);
      const chosen = usable.find((item) => item.id === choice.climate);
      climate = chosen ?? createRandom(`${subSeed}|climate`).pick(usable);
      const built = paletteOf(climate);
      climatePalette = built.palette;
      if ((choice.climate && !chosen) || built.issues.length > 0) {
        const fitting = usable.filter((item) => paletteOf(item).issues.length === 0);
        const why = built.issues.length > 0 ? `gives ${built.issues.join(", ")}` : "does not fit";
        colorReasons.push(
          `${id}: climate ${choice.climate ?? climate.id} ${chosen ? why : "does not fit"}; use one of ${(fitting.length > 0 ? fitting : usable).map((item) => item.id).join(", ")}`,
        );
      }
    }
    const marks = grammar[choice.personality].marks;
    const identity: Omit<Identity, "fingerprint"> = {
      personality: choice.personality,
      heroVariant: choice.heroVariant,
      fontPair: choice.fontPair,
      typeScale: choice.typeScale,
      palette:
        climatePalette ??
        generatePalette({
          personality: choice.personality,
          random,
          mode: options.mode,
          brandColors: effectiveBrandColors(input),
          keepBrandColor: options.keepBrandColor,
          hueShift: options.hueShift,
          ...(options.brandRule
            ? {
                brandRule: options.brandRule,
                apartFrom: directions.map((other) => other.identity.palette),
              }
            : {}),
          ...(options.keepMode ? { keepMode: true } : {}),
          harmony,
        }),
      shape: choice.shape,
      ornamentSet: choice.ornamentSet,
      pattern: choice.pattern,
      imageTreatment: choice.imageTreatment,
      dividerStyle: choice.dividerStyle,
      markStyle: input.hasLogo ? "logo" : (choice.markStyle ?? (marks[0]?.[0] as string)),
      sectionVariants: { ...choice.sectionVariants },
      rhythm: choice.rhythm,
      motionPreset: "default",
      tuning: choice.tuning ?? style.tuning,
      ...(choice.layouts && Object.keys(choice.layouts).length > 0
        ? { layouts: structuredClone(choice.layouts) }
        : {}),
      ...(choice.ornamentPiece ? { ornamentPiece: structuredClone(choice.ornamentPiece) } : {}),
    };
    if (contrastIssues(identity.palette).length > 0) {
      throw new CompositionRejected([`${id}: palette below AA`]);
    }
    const features = featuresOf(identity);
    if (id === "fiel-a-marca") firstMode = features.mode;
    directions.push({
      id,
      label: directionLabels[id],
      seed: subSeed,
      identity: { ...identity, fingerprint: fingerprintOf(features) },
      features: markBrand(features, options.brandRule),
      harmony,
      ...(climate ? { climate: climate.id } : {}),
    });
  }

  if (colorReasons.length > 0) throw new CompositionRejected(colorReasons);
  const distance: string[] = [];
  directions.forEach((direction, index) => {
    for (const other of directions.slice(index + 1)) {
      const value = designDistance(direction.features, other.features);
      if (value < MIN_DIRECTION_DISTANCE) {
        distance.push(`${direction.id} and ${other.id} too close (${value.toFixed(2)})`);
      }
      if (direction.identity.fontPair === other.identity.fontPair) {
        distance.push(`${direction.id} and ${other.id} share the font pair`);
      }
    }
    if (redoScore(direction.features, earlier) < 1) {
      const visible = Math.min(
        ...earlier.map((other) => visibleDifferences(direction.features, other).length),
      );
      distance.push(
        `${direction.id} repeats an earlier round (needs ${VISIBLE_AXES_REQUIRED} visible changes: hue, light or dark, fonts, hero, personality; has ${visible})`,
      );
    }
    for (const neighbor of neighbors) {
      const value = designDistance(direction.features, neighbor);
      if (value < MIN_SITE_DISTANCE) {
        distance.push(`${direction.id} too close to another site (${value.toFixed(2)})`);
      }
    }
  });
  if (distance.length > 0) throw new CompositionRejected(distance);
  return { seed, directions, warnings: [] };
}

/** The choices behind a direction, as a composition would propose them. */
export function choiceOf(direction: Direction): DirectionChoice {
  const { identity } = direction;
  return {
    id: direction.id,
    personality: identity.personality,
    heroVariant: identity.heroVariant,
    sectionVariants: { ...identity.sectionVariants },
    fontPair: identity.fontPair,
    typeScale: identity.typeScale,
    shape: identity.shape,
    ornamentSet: identity.ornamentSet,
    pattern: identity.pattern,
    imageTreatment: identity.imageTreatment,
    dividerStyle: identity.dividerStyle,
    rhythm: identity.rhythm,
    markStyle: identity.markStyle === "logo" ? undefined : identity.markStyle,
    ...(identity.tuning ? { tuning: identity.tuning } : {}),
    ...(direction.harmony ? { harmony: direction.harmony } : {}),
    ...(direction.climate ? { climate: direction.climate } : {}),
    ...(identity.layouts ? { layouts: identity.layouts } : {}),
    ...(identity.ornamentPiece ? { ornamentPiece: identity.ornamentPiece } : {}),
  };
}
