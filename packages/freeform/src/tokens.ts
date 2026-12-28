import { fontOf, fontStack, fonts, hexToOklch, LATIN_UNICODE_RANGE } from "@brotasites/catalog";
import { contrastRatio } from "@brotasites/schema";
import type { Problem } from "./problems.js";

// Colors and fonts of a drawing: data, not CSS, so the client's color change (E59) keeps working.

export const COLOR_ROLES = [
  "background",
  "surface",
  "text",
  "muted",
  "primary",
  "onPrimary",
  "accent",
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

export interface Tokens {
  colors: Record<ColorRole, string>;
  /** Up to 4 more, named by the drawing: "--c-<name>". */
  extra: Record<string, string>;
  fonts: { title: string; body: string; detail?: string };
}

const HEX = /^#[0-9a-f]{6}$/i;
const kebab = (role: string) => role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** Reads the tokens the model answered; undefined when a required one is missing or invalid. */
export function readTokens(value: unknown): { tokens?: Tokens; problems: Problem[] } {
  const problems: Problem[] = [];
  const bad = (detail: string) => problems.push({ kind: "tokens", detail });
  const input = (typeof value === "object" && value ? value : {}) as {
    colors?: Record<string, unknown>;
    extra?: Record<string, unknown>;
    fonts?: Record<string, unknown>;
  };
  const colors = {} as Record<ColorRole, string>;
  for (const role of COLOR_ROLES) {
    const hex = input.colors?.[role];
    if (typeof hex === "string" && HEX.test(hex)) colors[role] = hex.toUpperCase();
    else bad(`colors.${role} must be a #RRGGBB color`);
  }
  const extra: Record<string, string> = {};
  for (const [name, hex] of Object.entries(input.extra ?? {}).slice(0, 4)) {
    if (/^[a-z][a-z0-9-]{0,20}$/.test(name) && typeof hex === "string" && HEX.test(hex)) {
      extra[name] = hex.toUpperCase();
    } else bad(`extra.${name.slice(0, 20)} must be a #RRGGBB color with a simple name`);
  }
  const known = new Set(fonts.map((font) => font.id));
  const font = (role: string) => {
    const id = input.fonts?.[role];
    if (typeof id === "string" && known.has(id)) return id;
    if (id !== undefined || role !== "detail") bad(`fonts.${role} must be one of the font ids`);
    return undefined;
  };
  const title = font("title");
  const body = font("body");
  const detail = font("detail");
  if (problems.length > 0 || !title || !body) return { problems };
  for (const [front, back] of [
    ["text", "background"],
    ["text", "surface"],
    ["muted", "background"],
    ["onPrimary", "primary"],
  ] as const) {
    const ratio = contrastRatio(colors[front], colors[back]);
    if (ratio < 4.5) bad(`${front} on ${back} has contrast ${ratio.toFixed(1)}:1, needs 4.5:1`);
  }
  return {
    tokens: { colors, extra, fonts: { title, body, ...(detail ? { detail } : {}) } },
    problems,
  };
}

type SitePalette = Omit<Record<ColorRole, string>, "muted"> & { textMuted: string };

/** The drawing's colors as the site's palette, for the panel where the client changes them. */
export const paletteOf = ({ colors }: Tokens): SitePalette => {
  const { muted, ...rest } = colors;
  return { ...rest, textMuted: muted };
};

/**
 * The colors with the client's change (E59). An extra color that was one of the changed ones
 * changes with it: to the client they are the same color.
 */
export function withPalette(tokens: Tokens, palette: SitePalette): Tokens {
  const { textMuted, ...rest } = palette;
  const colors = { ...rest, muted: textMuted } as Tokens["colors"];
  const changed = new Map(
    COLOR_ROLES.filter((role) => colors[role] !== tokens.colors[role]).map((role) => [
      tokens.colors[role],
      colors[role],
    ]),
  );
  const extra = Object.fromEntries(
    Object.entries(tokens.extra).map(([name, hex]) => [name, changed.get(hex) ?? hex]),
  );
  return { ...tokens, colors, extra };
}

export type DirectionId = "fiel-a-marca" | "evolucao" | "contraste";

const hueGap = (a: string, b: string) => {
  const gap = Math.abs(hexToOklch(a).h - hexToOklch(b).h) % 360;
  return Math.min(gap, 360 - gap);
};

/** E59: what each direction may do with the colors the client chose. */
export function brandProblems(
  direction: DirectionId,
  brandColors: readonly string[],
  tokens: Tokens,
): Problem[] {
  const brand = brandColors.map((hex) => hex.toUpperCase());
  if (brand.length === 0) return [];
  const all = [...Object.values(tokens.colors), ...Object.values(tokens.extra)];
  const missing = brand.filter((hex) => !all.includes(hex));
  const fail = (detail: string): Problem[] => [{ kind: "tokens", detail }];
  if (direction === "fiel-a-marca") {
    return missing.length > 0
      ? fail(`the client's colors must be exact: ${missing.join(", ")}`)
      : [];
  }
  if (direction === "contraste") {
    return missing.length === brand.length
      ? fail("at least one of the client's colors must be exact and visible")
      : [];
  }
  const [first] = brand;
  // A gray has no hue to keep.
  if (!first || hexToOklch(first).c < 0.03) return [];
  return hueGap(first, tokens.colors.primary) > 15
    ? fail(`primary must stay within 15 degrees of the hue of ${first}`)
    : [];
}

export const fontIds = (tokens: Tokens) =>
  [
    ...new Set([tokens.fonts.title, tokens.fonts.body, tokens.fonts.detail].filter((id) => !!id)),
  ] as string[];

/** Font files a drawing needs, relative to the catalog's fonts folder. */
export const fontFiles = (tokens: Tokens) =>
  fontIds(tokens).flatMap((id) => fontOf(id).files.map((file) => `${id}/${file.file}`));

export function tokensCss(tokens: Tokens, fontsUrl = "/fonts/"): string {
  const faces = fontIds(tokens).flatMap((id) =>
    fontOf(id).files.map(
      (file) =>
        `@font-face{font-family:"${fontOf(id).name}";src:url("${fontsUrl}${id}/${file.file}") format("woff2");font-style:${file.style};font-weight:${file.weight};font-display:swap;unicode-range:${LATIN_UNICODE_RANGE}}`,
    ),
  );
  const variables = [
    ...COLOR_ROLES.map((role) => `--${kebab(role)}:${tokens.colors[role]}`),
    ...Object.entries(tokens.extra).map(([name, hex]) => `--c-${name}:${hex}`),
    `--font-title:${fontStack(tokens.fonts.title)}`,
    `--font-body:${fontStack(tokens.fonts.body)}`,
    `--font-detail:${fontStack(tokens.fonts.detail ?? tokens.fonts.body)}`,
  ];
  return `${faces.join("\n")}\n:root{${variables.join(";")}}`;
}
