import type { Palette, Tuning } from "@brotasites/schema/v1.2";
import { primaryTextColor } from "./exact-brand.js";
import { type FontPair, fontFaceCss, fontStack } from "./fonts.js";
import type { MotionPreset } from "./motion.js";
import { PATTERN_STRENGTH } from "./patterns.js";
import { scaleVariables, type TypeScale } from "./scale.js";
import { type Shape, shapeVariables } from "./shapes.js";
import { tuningVariables } from "./tuning.js";

// Turns the chosen tokens into the CSS custom properties the templates read.

export interface Tokens {
  palette: Palette;
  fontPair: FontPair;
  scale: TypeScale;
  shape: Shape;
  motion: MotionPreset;
  /** E56 PR 6a: the identity's continuous parameters; absent means today's look. */
  tuning?: Tuning;
  /** E57 PR 1: the client's 3rd color, for ornaments; absent falls back to the accent. */
  detail?: string;
}

const kebab = (role: string) => role.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

export function tokenVariables(tokens: Tokens): Record<string, string> {
  const colors = Object.fromEntries(
    Object.entries(tokens.palette).map(([role, hex]) => [`--color-${kebab(role)}`, hex]),
  );
  const variables: Record<string, string> = {
    ...colors,
    // E57 PR 1: a pale brand primary cannot color a display word; the text color does instead.
    "--color-primary-text": primaryTextColor(tokens.palette),
    ...(tokens.detail ? { "--color-detail": tokens.detail } : {}),
    "--pattern-color": `color-mix(in oklab, var(--color-text) ${PATTERN_STRENGTH}%, transparent)`,
    "--font-heading": fontStack(tokens.fontPair.heading),
    "--font-body": fontStack(tokens.fontPair.body),
    "--font-label": fontStack(tokens.fontPair.label),
    "--heading-weight": String(tokens.fontPair.headingWeight),
    ...scaleVariables(tokens.scale),
    ...shapeVariables(tokens.shape),
    ...tokens.motion.variables,
  };
  return { ...variables, ...tuningVariables(tokens.tuning, variables) };
}

/** @font-face rules plus a :root block with every token. */
export function tokensCss(tokens: Tokens, fontBaseUrl = "/fonts/"): string {
  const variables = Object.entries(tokenVariables(tokens))
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return `${fontFaceCss(tokens.fontPair, fontBaseUrl)}\n:root{${variables}}`;
}
