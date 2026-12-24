import { z } from "zod";

// E56 PR 6b: the generated pieces (docs/superpowers/specs/2026-12-10-e56-pr6b-assets-blocks-design.md).
// The AI never writes SVG markup: it answers parts (a path and fill or stroke), checked here by a
// strict grammar, and our own writer turns them into SVG. Absolute commands only, every
// coordinate inside the 100×100 box (a small margin for strokes), so a piece cannot reach outside
// its box, carry text or point anywhere.

/** Abstract motifs only: never a person, a product, the place or the logo. */
export const motifs = [
  "estrela",
  "flor",
  "onda",
  "arco",
  "grade",
  "circulo",
  "gota",
  "espiral",
  "folha",
  "losango",
  "raio",
  "trama",
] as const;
export type Motif = (typeof motifs)[number];

export const MAX_PIECE_PARTS = 12;
export const MAX_PATH_LENGTH = 1200;
export const MAX_PATH_COMMANDS = 400;
const MIN = -10;
const MAX = 110;

/** Numbers each command takes (repeatable groups). */
const arity: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

const inBox = (value: number) => value >= MIN && value <= MAX;

const TOKEN = /[MLHVCSQTAZ]|-?(?:\d+\.?\d*|\.\d+)/g;

/**
 * E56 PR 6b: the drawn parts together, at most this many characters, so a piece always fits the
 * SVG sanitizer's 8 KB once written (`MAX_SVG_BYTES` in the catalog) with its attributes.
 */
export const MAX_PIECE_PATH_TOTAL = 6000;

/**
 * One spelling for a path: commands glued to their numbers, numbers in their shortest form and
 * one space between them. Two spellings of the same drawing get the same fingerprint.
 */
export function normalizePath(d: string): string {
  let out = "";
  let previousWasNumber = false;
  for (const token of d.match(TOKEN) ?? []) {
    const isNumber = !/^[A-Z]$/.test(token);
    if (isNumber) out += `${previousWasNumber ? " " : ""}${String(Number(token))}`;
    else out += token;
    previousWasNumber = isNumber;
  }
  return out;
}

/** Problems with a path `d`, or [] when it is valid. */
export function pathIssues(d: string, maxCommands = MAX_PATH_COMMANDS): string[] {
  if (d.length > MAX_PATH_LENGTH) return [`path longer than ${MAX_PATH_LENGTH} characters`];
  if (!/^[MLHVCSQTAZ0-9 ,.-]*$/.test(d)) {
    return ["only absolute commands (M L H V C S Q T A Z) and numbers are allowed"];
  }
  const tokens = d.match(TOKEN) ?? [];
  // Every character is a token or a separator: a stray "-" or "." would make the browser stop
  // drawing the path where it is.
  if (d.replace(TOKEN, "").replace(/[ ,]/g, "") !== "") return ["a character outside a number"];
  if (tokens.length === 0) return ["empty path"];
  if (tokens[0] !== "M") return ["a path starts with M"];
  let commands = 0;
  let index = 0;
  while (index < tokens.length) {
    const command = tokens[index] as string;
    const count = arity[command];
    if (count === undefined) return [`a number without a command at ${index}`];
    index++;
    commands++;
    if (count === 0) continue;
    let groups = 0;
    while (index < tokens.length && arity[tokens[index] as string] === undefined) {
      const values = tokens.slice(index, index + count).map(Number);
      if (values.length < count || values.some((value) => Number.isNaN(value))) {
        return [`${command} needs ${count} numbers`];
      }
      if (command === "A") {
        const [rx = 0, ry = 0, rotation = 0, large = 0, sweep = 0, x = 0, y = 0] = values;
        if (!(rx > 0 && rx <= MAX && ry > 0 && ry <= MAX)) return ["arc radius out of range"];
        if (Math.abs(rotation) > 360) return ["arc rotation out of range"];
        if (![0, 1].includes(large) || ![0, 1].includes(sweep)) return ["arc flags are 0 or 1"];
        if (!inBox(x) || !inBox(y)) return ["a point outside the box"];
      } else if (!values.every(inBox)) {
        return ["a point outside the box"];
      }
      index += count;
      groups++;
      if (groups > 1) commands++;
    }
    if (groups === 0) return [`${command} needs ${count} numbers`];
    if (commands > maxCommands) return [`more than ${maxCommands} commands`];
  }
  if (commands > maxCommands) return [`more than ${maxCommands} commands`];
  return [];
}

const pathSchema = z
  .string()
  .min(1)
  .max(MAX_PATH_LENGTH)
  .superRefine((d, ctx) => {
    for (const message of pathIssues(d)) ctx.addIssue({ code: "custom", message });
  });

export const piecePartSchema = z.strictObject({
  kind: z.enum(["fill", "stroke"]),
  d: pathSchema,
  strokeWidth: z.number().min(0.5).max(6).optional(),
  dash: z
    .string()
    .regex(/^\d{1,2}(?: \d{1,2}){0,3}$/)
    .optional(),
});

/** A generated piece as the identity keeps it (copied, so a site never depends on the bank). */
export const pieceSchema = z
  .strictObject({
    fingerprint: z.string().regex(/^[0-9a-f]{16}$/),
    motif: z.enum(motifs),
    viewBox: z.literal("0 0 100 100"),
    parts: z.array(piecePartSchema).min(1).max(MAX_PIECE_PARTS),
  })
  .superRefine((piece, ctx) => {
    const total = piece.parts.reduce(
      (sum, part) => sum + (part.d.match(/[MLHVCSQTAZ]/g)?.length ?? 0),
      0,
    );
    if (total > MAX_PATH_COMMANDS) {
      ctx.addIssue({ code: "custom", message: `more than ${MAX_PATH_COMMANDS} commands in all` });
    }
    const length = piece.parts.reduce((sum, part) => sum + part.d.length, 0);
    if (length > MAX_PIECE_PATH_TOTAL) {
      ctx.addIssue({
        code: "custom",
        message: `the paths together pass ${MAX_PIECE_PATH_TOTAL} characters`,
      });
    }
  });

export type Piece = z.infer<typeof pieceSchema>;
export type PiecePart = z.infer<typeof piecePartSchema>;

// Layouts: how the PR 4 blocks arrange a section's own content. No text field: the recipe copies
// the section's content, so facts only come from the form.

export const layoutArrangements = {
  sobre: ["split", "split-invertido", "empilhado"],
  servicos: [
    "cartoes",
    "tabela",
    "lista",
    // E63: large blocks that each open the talk, and a board led by the first services.
    "portas",
    "porta-grande",
    "portas-faixas",
    "quadro-lado",
    "quadro-topo",
    "quadro-dupla",
  ],
  "como-funciona": ["linha-do-tempo", "cartoes", "lista"],
  diferenciais: ["cartoes", "lista"],
  galeria: ["mosaico", "grade"],
  depoimentos: ["cartoes"],
} as const;
export type LayoutSection = keyof typeof layoutArrangements;
export const layoutSections = Object.keys(layoutArrangements) as LayoutSection[];
export const arrangements = [...new Set(Object.values(layoutArrangements).flat())] as [
  string,
  ...string[],
];

export const sectionLayoutSchema = z.strictObject({
  arrangement: z.enum(arrangements),
  columns: z.int().min(1).max(4),
  look: z.enum(["card", "plain"]),
});
export type SectionLayout = z.infer<typeof sectionLayoutSchema>;

export const layoutSchema = z
  .partialRecord(z.enum(layoutSections as [LayoutSection, ...LayoutSection[]]), sectionLayoutSchema)
  .superRefine((layouts, ctx) => {
    for (const [section, layout] of Object.entries(layouts)) {
      const allowed = layoutArrangements[section as LayoutSection] as readonly string[];
      if (layout && !allowed.includes(layout.arrangement)) {
        ctx.addIssue({
          code: "custom",
          path: [section, "arrangement"],
          message: `${section} has no ${layout.arrangement} arrangement`,
        });
      }
    }
  });
export type Layouts = z.infer<typeof layoutSchema>;
