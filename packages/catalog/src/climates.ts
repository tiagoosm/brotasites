import {
  type PaletteMode,
  type PaletteRecipe,
  type PersonalityPalettes,
  personalityPalettes,
} from "./palette-recipes.js";
import type { Personality } from "./personality.js";
import type { Random } from "./random.js";

// E62 PR 2 (docs/art-direction.md, "Color climates"): the pages a personality may have when the
// client chose no color. Each one is a palette recipe with the hues its buttons may take. The
// first of each list are the recipes from before E62. The engine draws one, or the art director
// picks one. On a dark page a pale red reads as pink: only acolhedor and elegante use it.
// Contrast and color blindness are enforced afterwards, as for every palette.

export interface Climate {
  id: string;
  mode: PaletteMode;
  /** The page in a few words, for the art director. */
  look: string;
  recipe: PaletteRecipe;
  /** Hue ranges (degrees) of the primary when neither a logo nor a photo gives one. */
  hues: readonly [number, number][];
}

const before = (id: string, personality: Personality, mode: PaletteMode, look: string): Climate => {
  const config: PersonalityPalettes = personalityPalettes[personality];
  return {
    id,
    mode,
    look,
    recipe: (mode === "dark" ? config.dark : config.light) ?? config.light,
    hues: config.hues,
  };
};

export const climates: Record<Personality, readonly Climate[]> = {
  acolhedor: [
    before("creme-da-casa", "acolhedor", "light", "warm cream"),
    {
      id: "manha-clara",
      mode: "light",
      look: "bluish white, clear morning",
      hues: [
        [15, 50],
        [340, 360],
        [215, 250],
      ],
      recipe: {
        background: { l: 0.98, c: 0.008, fixedHue: 225 },
        surface: { l: 0.94, c: 0.025, fixedHue: 225 },
        text: { l: 0.25, c: 0.03, fixedHue: 240 },
        textMuted: { l: 0.45, c: 0.03, fixedHue: 240 },
        primary: { l: 0.53, c: 0.15 },
        accent: { l: 0.62, c: 0.12, hueShift: 35 },
      },
    },
    {
      id: "jardim",
      mode: "light",
      look: "pale green",
      hues: [
        [145, 175],
        [15, 45],
      ],
      recipe: {
        background: { l: 0.96, c: 0.028, fixedHue: 145 },
        surface: { l: 0.915, c: 0.045, fixedHue: 145 },
        text: { l: 0.25, c: 0.035, fixedHue: 155 },
        textMuted: { l: 0.43, c: 0.035, fixedHue: 155 },
        primary: { l: 0.46, c: 0.12 },
        accent: { l: 0.62, c: 0.12, hueShift: 35 },
      },
    },
    {
      id: "rosado",
      mode: "light",
      look: "pale pink",
      hues: [
        [345, 375],
        [195, 230],
      ],
      recipe: {
        background: { l: 0.955, c: 0.022, fixedHue: 10 },
        surface: { l: 0.91, c: 0.042, fixedHue: 10 },
        text: { l: 0.26, c: 0.04, fixedHue: 0 },
        textMuted: { l: 0.44, c: 0.04, fixedHue: 0 },
        primary: { l: 0.5, c: 0.13 },
        accent: { l: 0.62, c: 0.12, hueShift: 35 },
      },
    },
    {
      id: "fim-de-tarde",
      mode: "dark",
      look: "deep aubergine with peach",
      hues: [
        [45, 85],
        [10, 30],
        [165, 195],
      ],
      recipe: {
        background: { l: 0.29, c: 0.06, fixedHue: 305 },
        surface: { l: 0.35, c: 0.07, fixedHue: 305 },
        text: { l: 0.96, c: 0.015, fixedHue: 60 },
        textMuted: { l: 0.83, c: 0.03, fixedHue: 20 },
        primary: { l: 0.83, c: 0.11 },
        accent: { l: 0.74, c: 0.12, hueShift: 35 },
      },
    },
    {
      id: "cacau",
      mode: "dark",
      look: "chocolate brown with gold",
      hues: [
        [70, 95],
        [150, 185],
      ],
      recipe: {
        background: { l: 0.31, c: 0.045, fixedHue: 45 },
        surface: { l: 0.37, c: 0.05, fixedHue: 45 },
        text: { l: 0.96, c: 0.015, fixedHue: 70 },
        textMuted: { l: 0.84, c: 0.03, fixedHue: 60 },
        primary: { l: 0.85, c: 0.1 },
        accent: { l: 0.75, c: 0.11, hueShift: 35 },
      },
    },
  ],
  elegante: [
    before("papel", "elegante", "light", "off-white paper, deep muted buttons"),
    before("noite-dourada", "elegante", "dark", "near-black with gold"),
    {
      id: "prata",
      mode: "light",
      look: "cool silver gray",
      hues: [
        [245, 290],
        [335, 365],
        [165, 200],
      ],
      recipe: {
        background: { l: 0.95, c: 0.006, fixedHue: 250 },
        surface: { l: 0.905, c: 0.01, fixedHue: 250 },
        text: { l: 0.2, c: 0.015, fixedHue: 260 },
        textMuted: { l: 0.43, c: 0.015, fixedHue: 260 },
        primary: { l: 0.36, c: 0.09 },
        accent: { l: 0.58, c: 0.04, fixedHue: 250 },
      },
    },
    {
      id: "verde-profundo",
      mode: "dark",
      look: "deep green with pale gold",
      hues: [
        [75, 110],
        [40, 60],
        [195, 235],
      ],
      recipe: {
        background: { l: 0.28, c: 0.045, fixedHue: 165 },
        surface: { l: 0.335, c: 0.05, fixedHue: 165 },
        text: { l: 0.96, c: 0.012, fixedHue: 120 },
        textMuted: { l: 0.82, c: 0.025, fixedHue: 150 },
        primary: { l: 0.86, c: 0.07 },
        accent: { l: 0.72, c: 0.06, fixedHue: 165 },
      },
    },
    {
      id: "vinho",
      mode: "dark",
      look: "deep wine with pale peach",
      hues: [
        [35, 80],
        [0, 20],
        [195, 235],
        [120, 150],
      ],
      recipe: {
        background: { l: 0.28, c: 0.075, fixedHue: 10 },
        surface: { l: 0.335, c: 0.085, fixedHue: 10 },
        text: { l: 0.96, c: 0.012, fixedHue: 40 },
        textMuted: { l: 0.83, c: 0.025, fixedHue: 20 },
        primary: { l: 0.87, c: 0.05 },
        accent: { l: 0.7, c: 0.09, fixedHue: 15 },
      },
    },
  ],
  moderno: [
    before("nitido", "moderno", "light", "cool white, vivid buttons"),
    before("noite", "moderno", "dark", "near-black, tinted, vivid buttons"),
    {
      id: "cinza-claro",
      mode: "light",
      look: "light gray with white cards",
      hues: [
        [10, 35],
        [250, 285],
        [145, 165],
      ],
      recipe: {
        background: { l: 0.925, c: 0.004, fixedHue: 260 },
        surface: { l: 0.975, c: 0.002, fixedHue: 260 },
        text: { l: 0.18, c: 0.01, fixedHue: 260 },
        textMuted: { l: 0.42, c: 0.012, fixedHue: 260 },
        primary: { l: 0.5, c: 0.21 },
        accent: { l: 0.6, c: 0.15, hueShift: 150 },
      },
    },
    {
      id: "azul-profundo",
      mode: "dark",
      look: "deep blue with a bright color",
      hues: [
        [45, 105],
        [140, 170],
        [295, 320],
      ],
      recipe: {
        background: { l: 0.29, c: 0.08, fixedHue: 262 },
        surface: { l: 0.35, c: 0.09, fixedHue: 262 },
        text: { l: 0.97, c: 0.01, fixedHue: 250 },
        textMuted: { l: 0.83, c: 0.03, fixedHue: 255 },
        primary: { l: 0.83, c: 0.13 },
        accent: { l: 0.76, c: 0.13, hueShift: 150 },
      },
    },
  ],
  robusto: [
    before("brasa", "robusto", "dark", "near-black with a warm ember color"),
    before("areia", "robusto", "light", "warm sand"),
    {
      id: "aco",
      mode: "light",
      look: "cool steel gray",
      hues: [
        [235, 262],
        [0, 35],
        [150, 175],
      ],
      recipe: {
        background: { l: 0.945, c: 0.009, fixedHue: 240 },
        surface: { l: 0.895, c: 0.016, fixedHue: 240 },
        text: { l: 0.18, c: 0.02, fixedHue: 245 },
        textMuted: { l: 0.41, c: 0.025, fixedHue: 245 },
        primary: { l: 0.46, c: 0.14 },
        accent: { l: 0.3, c: 0.05, fixedHue: 245 },
      },
    },
    {
      id: "petroleo",
      mode: "dark",
      look: "dark petrol blue with amber",
      hues: [
        [45, 90],
        [190, 215],
      ],
      recipe: {
        background: { l: 0.27, c: 0.04, fixedHue: 230 },
        surface: { l: 0.325, c: 0.045, fixedHue: 230 },
        text: { l: 0.96, c: 0.01, fixedHue: 220 },
        textMuted: { l: 0.81, c: 0.025, fixedHue: 225 },
        primary: { l: 0.8, c: 0.12 },
        accent: { l: 0.7, c: 0.08, fixedHue: 225 },
      },
    },
    {
      id: "mata",
      mode: "dark",
      look: "dark forest green with lime or amber",
      hues: [
        [95, 125],
        [50, 80],
      ],
      recipe: {
        background: { l: 0.28, c: 0.045, fixedHue: 150 },
        surface: { l: 0.335, c: 0.05, fixedHue: 150 },
        text: { l: 0.96, c: 0.012, fixedHue: 120 },
        textMuted: { l: 0.81, c: 0.03, fixedHue: 140 },
        primary: { l: 0.84, c: 0.15 },
        accent: { l: 0.7, c: 0.09, fixedHue: 150 },
      },
    },
  ],
  ousado: [
    before("oposto-claro", "ousado", "light", "pale page in the opposite color of the buttons"),
    before("cor-cheia", "ousado", "dark", "deep saturated page"),
    {
      id: "branco-vivo",
      mode: "light",
      look: "white page, colored bands, vivid buttons",
      hues: [[0, 360]],
      recipe: {
        background: { l: 0.985, c: 0.003, fixedHue: 300 },
        surface: { l: 0.92, c: 0.075, hueShift: 120 },
        text: { l: 0.18, c: 0.03 },
        textMuted: { l: 0.4, c: 0.04 },
        primary: { l: 0.55, c: 0.23 },
        accent: { l: 0.6, c: 0.17, hueShift: 120 },
      },
    },
    {
      id: "pagina-pintada",
      mode: "light",
      look: "page painted in a bright pastel, deep buttons",
      hues: [
        [260, 300],
        [325, 365],
        [15, 35],
      ],
      recipe: {
        background: { l: 0.88, c: 0.13, hueShift: 180 },
        surface: { l: 0.945, c: 0.06, hueShift: 180 },
        text: { l: 0.2, c: 0.05 },
        textMuted: { l: 0.35, c: 0.06 },
        primary: { l: 0.4, c: 0.17 },
        accent: { l: 0.5, c: 0.17, hueShift: 120 },
      },
    },
  ],
};

export const climateIds: readonly string[] = Object.values(climates).flatMap((list) =>
  list.map((climate) => climate.id),
);

/** The personality's climates in a mode, or all of them. */
export function climatesFor(personality: Personality, mode?: PaletteMode): readonly Climate[] {
  const list = climates[personality];
  return mode ? list.filter((climate) => climate.mode === mode) : list;
}

export function drawClimate(random: Random, personality: Personality, mode?: PaletteMode): Climate {
  return random.pick(climatesFor(personality, mode));
}
