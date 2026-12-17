import type { SiteConfig } from "@brotasites/schema/v1.2";
import { HERO_LIMITS, isCompactHero, isNameHero } from "@brotasites/schema/v1.3";
import { hoursSummary } from "./hours";

// E57 PR 3: the compact hero (`design.heroText: "compact"`, written by formToSiteConfig13).
// Its tags are facts the client gave, never text the AI wrote.

/**
 * Whether the config asks for the compact composition: the compact hero (E57) and the name hero
 * (E58 PR 2) share it; stored configs without a marker do not.
 */
export function compactHero(config: { design: object }): boolean {
  return isCompactHero(config) || isNameHero(config);
}

/** E58 PR 2: the name hero, the business name and one line of facts, no tags. */
export function nameHero(config: { design: object }): boolean {
  return isNameHero(config);
}

/**
 * E58 PR 3: the arch layout of a direction drawn since the name hero shows its photo as a
 * rectangle in an offset frame, never cut into an arch. Older directions keep the arch.
 */
export function framedArch(layout: string, config: { design: object }): boolean {
  return layout === "arch" && nameHero(config);
}

/** A tag longer than this cannot sit on one line of a phone (it never wraps). */
const TAG_MAX_CHARS = 28;
const fits = (text: string | undefined) => {
  const value = text?.trim() ?? "";
  return value.length > 0 && [...value].length <= TAG_MAX_CHARS ? value : "";
};

/**
 * Up to 3 short facts: the district (or the city), "Desde <year>", the hours summary. A district
 * too long for a tag gives way to the city; a city too long is left out.
 */
export function heroTags(config: Pick<SiteConfig, "business" | "design">): string[] {
  if (nameHero(config)) return [];
  const { business } = config;
  const place = fits(business.address.district) || fits(business.address.city);
  return [
    place,
    business.foundedYear ? `Desde ${business.foundedYear}` : "",
    hoursSummary(business.openingHours) ?? "",
  ]
    .filter((tag) => tag.length > 0)
    .slice(0, HERO_LIMITS.tags);
}

/** Width of the compact hero's text column on a computer, in px (27rem, HeroCompact.astro). */
const TEXT_COLUMN_PX = 432;
/** Slack for words that do not fill a line exactly. */
const WRAP_SLACK = 1.25;
const CAP_STEPS = [28, 32, 36, 40, 44, 48, 52, 56, 60, 64] as const;
export type HeroTitleCap = `hero-cap-${(typeof CAP_STEPS)[number]}`;

/**
 * The title's size cap as a class (HeroText.astro), from its length and the heading font's
 * width in em per character (headingWidthEm). Short titles are drawn large; the title keeps to
 * 2 lines (3 when longer than 18 characters) and its longest word fits the column whole, so the
 * text block stays compact even in a wide display font. On phones a CSS guard shrinks it more.
 */
export function heroTitleCap(title: string, widthEm: number, maxLines?: 2): HeroTitleCap {
  const words = title.trim().split(/\s+/);
  const length = [...title.trim()].length;
  const longest = Math.max(...words.map((word) => [...word].length));
  // E58 PR 2: the name hero holds only the name, a line and the button, so the name is bigger.
  const byLength =
    maxLines === 2
      ? length <= 18
        ? 64
        : length <= 32
          ? 56
          : 48
      : length <= 18
        ? 52
        : length <= 32
          ? 44
          : 40;
  // E58 PR 2: the name hero keeps the business name to 2 lines, drawn smaller, never cut.
  const lines = maxLines ?? (length <= 18 ? 2 : 3);
  const byLines = (lines * TEXT_COLUMN_PX) / (length * widthEm * WRAP_SLACK);
  const byWord = TEXT_COLUMN_PX / (longest * widthEm * 1.1);
  const size = Math.min(byLength, byLines, byWord);
  const step = [...CAP_STEPS].reverse().find((cap) => cap <= size) ?? CAP_STEPS[0];
  return `hero-cap-${step}`;
}

/** E58 PR 2: the name's length as a class, rounded up to 4 characters (12 to 80, HeroText). */
export function nameCharsClass(title: string): `name-c${number}` {
  const length = [...title.trim()].length;
  return `name-c${Math.min(80, Math.max(12, Math.ceil(length / 4) * 4))}`;
}
