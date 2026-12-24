import type { PhotoQuality } from "@brotasites/catalog";
import type { Family, Feeling, RedoFeedback, SectionId } from "@brotasites/schema/v1.2";
import type { PreviousDirection } from "./redo.js";

// What the engine needs from the form answers. Only facts that shape the design: the text of
// the site is the AI's job (E8).

export interface EngineInput {
  name: string;
  city: string;
  category: string;
  family: Family;
  feelings: readonly Feeling[];
  brandColors: readonly string[];
  /** Optional colors extracted from the uploaded logo, not selected by the client. */
  extractedBrandColors?: readonly string[];
  photoEvidence?: readonly PhotoEvidence[];
  logoEvidence?: LogoEvidence | null;
  hasLogo: boolean;
  photos: PhotoQuality;
  /** E58 PR 3: the hero photo's size and shape (the first business photo), when there is one. */
  heroPhoto?: { strong: boolean; orientation: "square" | "portrait" | "landscape" };
  /**
   * E59: false when the client has photos but none as the main one, so no hero is drawn around a
   * photo. Left out otherwise.
   */
  heroHasPhoto?: false;
  /** E58 PR 3: the logo needs a light background (dark marks on white or transparent). */
  logoNeedsLight?: boolean;
  /** Sections after the hero; the family's defaults when omitted. */
  sections?: readonly SectionId[];
  /** E63: the ones with content to draw today, so an empty one never leads; all when omitted. */
  drawnSections?: readonly SectionId[];
  /** 0 for the first directions, +1 on every redo. */
  round: number;
  /** E41: every direction of the earlier rounds of this site (none in round 0). */
  previous?: readonly PreviousDirection[];
  /** E41: what the client did not like about the last round (optional chips and note). */
  feedback?: RedoFeedback;
}

export interface PhotoEvidence {
  dominantColors: readonly string[];
  light: "dark" | "balanced" | "bright";
  saturation: "muted" | "balanced" | "vivid";
  orientation: "square" | "portrait" | "landscape";
  strong: boolean;
}

export interface LogoEvidence {
  dominantColors: readonly string[];
  backgroundRemoved: boolean;
}

/** The photos a section can count on: the hero has none when no main photo was chosen (E59). */
export const photosFor = (
  input: Pick<EngineInput, "photos" | "heroHasPhoto">,
  section: SectionId,
): PhotoQuality => (section === "hero" && input.heroHasPhoto === false ? "none" : input.photos);

/** Lowercase, no accents, single spaces: "  Padaria do ZÉ " and "padaria do ze" seed alike. */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * The seed of a round: name, city, category and round, so a redo gives new directions, and the
 * chips of the redo (E41), so the same answers, round and chips give the same directions.
 */
export function seedFor(
  input: Pick<EngineInput, "name" | "city" | "category" | "round" | "feedback">,
): string {
  const parts = [normalizeText(input.name), normalizeText(input.city), input.category, input.round];
  const reasons = input.feedback?.reasons ?? [];
  return [...parts, ...(reasons.length > 0 ? [reasons.join(",")] : [])].join("|");
}

export function effectiveBrandColors(
  input: Pick<EngineInput, "brandColors" | "extractedBrandColors" | "photoEvidence">,
): string[] {
  const selected = input.brandColors ?? [];
  // E57 PR 1: the client's own colors win alone; the logo and photos only fill an empty choice.
  if (selected.length > 0) {
    return [...new Set(selected.map((color) => color.toUpperCase()))].slice(0, 3);
  }
  const extracted = input.extractedBrandColors ?? [];
  const photos = (input.photoEvidence ?? [])
    .filter((photo) => photo.strong)
    .flatMap((photo) => photo.dominantColors);
  return [
    ...new Map(
      [...extracted, ...photos].map((color) => [color.toUpperCase(), color.toUpperCase()]),
    ).keys(),
  ].slice(0, 3);
}

export function preferredPaletteMode(
  input: Pick<EngineInput, "photoEvidence" | "feedback">,
): "light" | "dark" | undefined {
  const evidence = input.photoEvidence ?? [];
  if (evidence.length === 0) return undefined;
  const strong = evidence.filter((photo) => photo.strong);
  const sample = strong.length > 0 ? strong : evidence;
  const dark = sample.filter((photo) => photo.light === "dark").length;
  const bright = sample.filter((photo) => photo.light === "bright").length;
  if (dark > bright) return "dark";
  if (bright > dark) return "light";
  return undefined;
}
