import type { LogoFacts, PhotoFrame } from "@brotasites/generator";
import { luminance } from "@brotasites/schema";
import {
  immersivePhotoOf,
  type SiteConfig13,
  type SiteConfig13Input,
} from "@brotasites/schema/v1.3";

// E58 PR 3 (docs/schema-1.3.md, "Immersive hero"): a direction whose identity drew the immersive
// hero gets its photo's measured crop center and the scrim that keeps the text readable on the
// worst pixel (design.heroPhoto), on the palette as it ends (overrides included). Without a
// measure the scrim assumes black and white pixels; when no scrim is enough, nothing is stored
// and the template shows the full-bleed hero instead. Every other hero is left alone.
// The eligibility is checked again on every build (review of E58 PR 3): a hero photo replaced by
// a portrait or weak one, or a logo that now needs a light background, gets the full-bleed hero.

export interface PhotoFacts {
  strong: boolean;
  orientation: "square" | "portrait" | "landscape";
  frame?: PhotoFrame;
}

export function withImmersive<T extends SiteConfig13 | SiteConfig13Input>(
  config: T,
  photos: ReadonlyMap<string, PhotoFacts>,
  logoNeedsLight: boolean,
): T {
  const identity = config.design.identity;
  if (identity?.heroVariant !== "hero-immersive") return config;
  const hero = config.sections.find((section) => section.id === "hero");
  const assetId = hero?.id === "hero" ? hero.content.image?.assetId : undefined;
  const facts = assetId ? photos.get(assetId) : undefined;
  if (!facts?.strong || facts.orientation === "portrait" || logoNeedsLight) return config;
  const palette = { ...identity.palette, ...(config.design.overrides?.colors ?? {}) };
  const photo = immersivePhotoOf(
    { background: palette.background, text: palette.text },
    facts.frame,
  );
  if (!photo) return config;
  return { ...config, design: { ...config.design, heroPhoto: photo } };
}

/**
 * E58 PR 3: a logo whose marks are dark on white or on nothing needs a light background, so its
 * site never gets the immersive hero.
 */
export function logoNeedsLight(logo: Pick<LogoFacts, "content" | "background"> | undefined) {
  if (!logo || logo.content.tone !== "dark") return false;
  if (logo.background.kind === "transparent") return true;
  return logo.background.kind === "solid" && luminance(logo.background.hex) > 0.5;
}
