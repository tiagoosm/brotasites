import { createHash } from "node:crypto";
import {
  createRandom,
  ornamentSvg,
  type Personality,
  pieceOrnament,
  sanitizeSvg,
} from "@brotasites/catalog";
import {
  MAX_PATH_LENGTH,
  MAX_PIECE_PARTS,
  type Motif,
  normalizePath,
  type Piece,
  type PiecePart,
  pathIssues,
  pieceSchema,
} from "@brotasites/schema/v1.2";
import { z } from "zod";

// E56 PR 6b, generated pieces (docs/catalog-promotion.md): an ornament drawn by the model only
// when neither the direction's set nor the bank has the motif it asked for. The answer is
// structured parts, never SVG text: the path grammar (schema), the sanitizer (catalog) and the
// bank's retired list decide whether it is drawn. A piece that passes goes into the bank with its
// fingerprint, so the next site with that motif and personality reuses it at no cost.

/** A piece in the bank, with where it came from. */
export interface BankPiece {
  piece: Piece;
  personality: Personality;
  model: string;
  promptVersion: string;
  /** The site whose round drew it. */
  siteId: string;
}

export interface AssetBank {
  /** An active piece with this motif drawn for this personality, if any. */
  find(motif: Motif, personality: Personality): Promise<BankPiece | undefined>;
  /** True when the team retired this fingerprint: it is never drawn again. */
  isRetired(fingerprint: string): Promise<boolean>;
  /** Stores a piece that passed every check (an existing fingerprint is left as it is). */
  add(piece: BankPiece): Promise<void>;
}

/** The bank in memory: tests, development and the simulated mode. */
export class MemoryAssetBank implements AssetBank {
  readonly pieces = new Map<string, BankPiece & { status: "active" | "retired" }>();

  async find(motif: Motif, personality: Personality) {
    for (const item of this.pieces.values()) {
      if (
        item.status === "active" &&
        item.piece.motif === motif &&
        item.personality === personality
      ) {
        return item;
      }
    }
    return undefined;
  }

  async isRetired(fingerprint: string) {
    return this.pieces.get(fingerprint)?.status === "retired";
  }

  async add(piece: BankPiece) {
    if (!this.pieces.has(piece.piece.fingerprint)) {
      this.pieces.set(piece.piece.fingerprint, { ...piece, status: "active" });
    }
  }

  retire(fingerprint: string) {
    const item = this.pieces.get(fingerprint);
    if (item) item.status = "retired";
  }
}

/** The bank's identity of a drawing: 16 hex of the sha256 of its parts. */
export function pieceFingerprint(parts: readonly PiecePart[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
}

/** What the model answers: parts only (the viewBox and the fingerprint are ours). */
export const assetsAnswerSchema = z.strictObject({
  parts: z
    .array(
      z.strictObject({
        kind: z.enum(["fill", "stroke"]),
        d: z.string().max(MAX_PATH_LENGTH),
        strokeWidth: z.number().nullable(),
        dash: z.string().nullable(),
      }),
    )
    .min(1)
    .max(MAX_PIECE_PARTS),
});
export type AssetsAnswer = z.infer<typeof assetsAnswerSchema>;

/** The answer as a piece, or why it cannot be drawn. */
export function pieceFromAnswer(
  answer: AssetsAnswer,
  motif: Motif,
): { piece?: Piece; problems: string[] } {
  // The model's own text is checked first: normalizing drops what it cannot read, and that must
  // never turn a refused path into an accepted one.
  const raw = answer.parts.flatMap((part, index) =>
    pathIssues(part.d).map((issue) => `parts.${index}.d: ${issue}`),
  );
  if (raw.length > 0) return { problems: raw.slice(0, 10) };
  const parts = answer.parts.map((part) => ({
    kind: part.kind,
    // One spelling, so a respelled copy of a retired drawing has the same fingerprint.
    d: normalizePath(part.d),
    ...(part.kind === "stroke" ? { strokeWidth: part.strokeWidth ?? 2 } : {}),
    ...(part.dash ? { dash: part.dash } : {}),
  }));
  const parsed = pieceSchema.safeParse({
    fingerprint: pieceFingerprint(parts),
    motif,
    viewBox: "0 0 100 100",
    parts,
  });
  if (!parsed.success) {
    return {
      problems: parsed.error.issues
        .slice(0, 10)
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
    };
  }
  if (sanitizeSvg(ornamentSvg(pieceOrnament(parsed.data))) === null) {
    return { problems: ["the drawing does not pass the SVG sanitizer"] };
  }
  return { piece: parsed.data, problems: [] };
}

const r = (value: number) => Math.round(value * 10) / 10;

/** The simulated model's drawing: a small seeded rosette of the motif, inside the box. */
export function simulatedPieceAnswer(motif: Motif, personality: Personality): AssetsAnswer {
  const random = createRandom(`${motif}|${personality}`);
  const petals = 3 + random.int(0, 3);
  const outer = random.range(30, 45);
  const points = Array.from({ length: petals * 2 }, (_, index) => {
    const angle = (Math.PI * index) / petals;
    const radius = index % 2 === 0 ? outer : outer * 0.45;
    return `${r(50 + radius * Math.cos(angle))} ${r(50 + radius * Math.sin(angle))}`;
  });
  return {
    parts: [
      { kind: "fill", d: `M${points.join("L")}Z`, strokeWidth: null, dash: null },
      {
        kind: "stroke",
        d: `M${r(50 - outer)} 50A${r(outer)} ${r(outer)} 0 1 1 ${r(50 + outer)} 50`,
        strokeWidth: 2,
        dash: motif === "trama" ? "4 3" : null,
      },
    ],
  };
}
