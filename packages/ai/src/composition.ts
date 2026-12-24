import {
  climateIds,
  climates,
  compatibleFontPairs,
  grammar,
  harmonies,
  harmonyWeights,
  imageTreatments,
  type Personality,
  personalities,
  tuningRanges,
  type Variant,
  variantsFor,
} from "@brotasites/catalog";
import {
  allowedTreatments,
  allowedVariants,
  type DirectionChoice,
  type DirectionId,
  directionIds,
  type EngineInput,
  photosFor,
} from "@brotasites/engine";
import {
  familyInfo,
  type LayoutSection,
  type Layouts,
  layoutArrangements,
  layoutSections,
  type Motif,
  type SectionId,
  type Tuning,
} from "@brotasites/schema/v1.2";
import { z } from "zod";

// The art director's answer (docs/ai-and-reviewer.md, Art director): the 3 directions as
// catalog ids only. The schema is built per request from what this site may use (family and
// photos), so every value is a closed enum: no free text, no URL, no code. The engine then
// checks the finer rules (personality fit, AA, distances) in composeDirections.

const enumOf = (ids: readonly string[]) => z.enum(ids as [string, ...string[]]);
const unique = (ids: Iterable<string>) => [...new Set(ids)].sort();

/** Sections after the hero that have variants for this site. */
export function pageSections(input: EngineInput, variants: readonly Variant[]): SectionId[] {
  return (input.sections ?? familyInfo[input.family].defaultSections).filter(
    (section) =>
      section !== "hero" &&
      variantsFor(variants, section, input.family, undefined, photosFor(input, section)).length > 0,
  );
}

/** E56 PR 6a: the home's sections whose order may change (not the hero nor the closing ones). */
export function movableSections(input: EngineInput): SectionId[] {
  const fixed: readonly SectionId[] = ["hero", "cta-final", "contato"];
  return (input.sections ?? familyInfo[input.family].defaultSections).filter(
    (section) => !fixed.includes(section),
  );
}

/** E56 PR 6b: the page's sections whose blocks the art director may arrange. */
export function layoutSectionsOf(input: EngineInput): LayoutSection[] {
  const page = input.sections ?? familyInfo[input.family].defaultSections;
  return layoutSections.filter((section) => page.includes(section));
}

/** "nenhum": the direction keeps its set's ornaments. */
export const NO_MOTIF = "nenhum";

// The schema holds the outer bounds; each personality's narrower range is checked by the engine.
const tuningFields = {
  density: z.number().min(0.8).max(1.2),
  display: z.number().min(0.9).max(1.15),
  radius: z.number().min(0).max(1.5),
  asymmetry: z.number().min(0).max(1),
  ornament: z.number().min(0).max(1),
  motion: z.number().min(0).max(1),
};

export function compositionSchema(input: EngineInput, variants: readonly Variant[]) {
  const forSection = (section: SectionId) =>
    unique(
      variantsFor(variants, section, input.family, undefined, photosFor(input, section)).map(
        (v) => v.id,
      ),
    );
  if (forSection("hero").length === 0) throw new Error(`No hero variant for ${input.family}`);
  const sections = pageSections(input, variants);
  const movable = movableSections(input);
  const arrangeable = layoutSectionsOf(input);
  const tokens = (pick: (personality: Personality) => readonly (readonly [string, number])[]) =>
    enumOf(unique(personalities.flatMap((p) => pick(p).map(([id]) => id))));
  const direction = z.strictObject({
    personality: z.enum(personalities),
    heroVariant: enumOf(forSection("hero")),
    sectionVariants: z.strictObject(
      Object.fromEntries(sections.map((section) => [section, enumOf(forSection(section))])),
    ),
    fontPair: enumOf(unique(personalities.flatMap((p) => compatibleFontPairs(p).map((f) => f.id)))),
    typeScale: tokens((p) => grammar[p].scales),
    shape: tokens((p) => grammar[p].shapes),
    ornamentSet: tokens((p) => grammar[p].ornamentSets),
    pattern: tokens((p) => grammar[p].patterns),
    imageTreatment: tokens((p) => allowedTreatments(input, p)),
    dividerStyle: tokens((p) => grammar[p].dividers),
    rhythm: tokens((p) => grammar[p].rhythms),
    markStyle: tokens((p) => grammar[p].marks),
    // E62 PR 2: the page behind the colors; read only when the client chose none.
    climate: enumOf(climateIds),
    harmony: z.enum(harmonies),
    tuning: z.strictObject({
      ...tuningFields,
      // Empty: the sections keep their usual order.
      // No movable section: an always-empty list (z.never() has no JSON schema type).
      sectionOrder:
        movable.length > 0
          ? z.array(enumOf(movable)).max(movable.length)
          : z.array(z.string()).max(0),
    }),
    // E62: no motif, since new directions draw no ornament (and pay for no generated piece).
    // E56 PR 6b: a motif the direction's ornaments should show, and block arrangements for the
    // sections the art director wants laid out differently (a section left out keeps its variant).
    motif: z.enum([NO_MOTIF]),
    layouts: z
      .strictObject(
        Object.fromEntries(
          arrangeable.map((section) => [
            section,
            z
              .strictObject({
                arrangement: enumOf(layoutArrangements[section]),
                columns: z.int().min(1).max(4),
                look: z.enum(["card", "plain"]),
              })
              .optional(),
          ]),
        ),
      )
      .optional(),
  });
  return z.strictObject(
    Object.fromEntries(directionIds.map((id) => [id, direction])) as Record<
      DirectionId,
      typeof direction
    >,
  );
}

export type Composition = z.infer<ReturnType<typeof compositionSchema>>;

export function choicesOf(composition: Composition): DirectionChoice[] {
  return directionIds.map((id) => {
    const item = composition[id];
    return {
      id,
      personality: item.personality,
      heroVariant: item.heroVariant,
      sectionVariants: item.sectionVariants as Partial<Record<SectionId, string>>,
      fontPair: item.fontPair,
      typeScale: item.typeScale,
      shape: item.shape,
      ornamentSet: item.ornamentSet,
      pattern: item.pattern,
      imageTreatment: item.imageTreatment,
      dividerStyle: item.dividerStyle,
      rhythm: item.rhythm,
      markStyle: item.markStyle,
      climate: item.climate,
      harmony: item.harmony,
      tuning: tuningOf(item.tuning),
      ...layoutsOf(item.layouts),
    };
  });
}

function layoutsOf(layouts: Composition[DirectionId]["layouts"]): { layouts?: Layouts } {
  const entries = Object.entries(layouts ?? {}).filter(([, layout]) => layout !== undefined);
  return entries.length > 0 ? { layouts: Object.fromEntries(entries) as Layouts } : {};
}

/** E56 PR 6b: the motif each direction asked for, when it asked for one. */
export function motifsOf(composition: Composition): Partial<Record<DirectionId, Motif>> {
  return Object.fromEntries(
    directionIds
      .map((id) => [id, composition[id].motif] as const)
      .filter(([, motif]) => motif !== NO_MOTIF),
  ) as Partial<Record<DirectionId, Motif>>;
}

function tuningOf(tuning: Composition[DirectionId]["tuning"]): Tuning {
  const { sectionOrder, ...rest } = tuning;
  return sectionOrder.length > 0 ? { ...rest, sectionOrder: sectionOrder as SectionId[] } : rest;
}

const neutralTuning: Tuning = {
  density: 1,
  display: 1,
  // Inside every personality's range (catalog tuningRanges).
  radius: 0.8,
  asymmetry: 0.3,
  ornament: 0.7,
  motion: 0.7,
};

/** The inverse of choicesOf, for the simulated model and the tests. */
export function compositionOf(
  choices: readonly DirectionChoice[],
  motifFor: Partial<Record<DirectionId, Motif>> = {},
): Record<string, unknown> {
  return Object.fromEntries(
    choices.map((choice) => {
      const { id, markStyle, climate, harmony, tuning, ornamentPiece: _piece, ...rest } = choice;
      const { sectionOrder = [], ...values } = tuning ?? neutralTuning;
      return [
        id,
        {
          ...rest,
          markStyle: markStyle ?? "monogram-circle",
          climate: climate ?? climates[choice.personality][0]?.id,
          harmony: harmony ?? "analoga",
          tuning: { ...values, sectionOrder },
          motif: motifFor[id] ?? NO_MOTIF,
        },
      ];
    }),
  );
}

/**
 * The catalog the art director chooses from, per personality: what suits it (with the
 * grammar's weights) and which variants it may use on this page. Our own data, not the client's.
 */
export function catalogMenu(input: EngineInput, variants: readonly Variant[]) {
  const sections: SectionId[] = ["hero", ...pageSections(input, variants)];
  return Object.fromEntries(
    personalities.map((personality) => {
      const rules = grammar[personality];
      const variantList = (section: SectionId) => {
        // The engine's own list: it also leaves the immersive hero out when it cannot be used.
        const list = allowedVariants(variants, section, input, personality);
        return list.map((variant) => variant.id);
      };
      return [
        personality,
        {
          fontPairs: compatibleFontPairs(personality).map((pair) => pair.id),
          typeScales: rules.scales,
          shapes: rules.shapes,
          ornamentSets: rules.ornamentSets,
          patterns: rules.patterns,
          imageTreatments: allowedTreatments(input, personality).map(([id, weight]) => [
            id,
            weight,
            imageTreatments.find((item) => item.id === id)?.needsGoodPhoto
              ? "needs a good photo"
              : "",
          ]),
          dividers: rules.dividers,
          rhythms: rules.rhythms,
          markStyles: input.hasLogo ? [["logo", 1]] : rules.marks,
          climates: climates[personality].map(({ id, mode, look }) => [id, mode, look]),
          harmonies: harmonyWeights[personality],
          tuning: tuningRanges[personality],
          variants: Object.fromEntries(sections.map((section) => [section, variantList(section)])),
        },
      ];
    }),
  );
}
