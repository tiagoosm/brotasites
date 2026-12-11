import { describe, expect, it } from "vitest";
import {
  buildOrnament,
  createRandom,
  ornamentIds,
  ornamentMotifs,
  ornamentSvg,
  pieceOrnament,
  sanitizeSvg,
  setHasMotif,
} from "../src/index.js";

const piece = {
  fingerprint: "0123456789abcdef",
  motif: "espiral" as const,
  viewBox: "0 0 100 100" as const,
  parts: [{ kind: "stroke" as const, d: "M50 50Q60 40 70 50T90 50", strokeWidth: 2 }],
};

describe("motifs (E56 PR 6b)", () => {
  it("tag the catalog's ornaments with motifs only the catalog covers", () => {
    expect(setHasMotif("seals", "estrela")).toBe(true);
    expect(setHasMotif("seals", "espiral")).toBe(false);
    for (const motif of Object.values(ornamentMotifs)) {
      expect(["espiral", "folha", "losango", "raio", "trama"]).not.toContain(motif);
    }
  });
});

describe("sanitizeSvg", () => {
  it("accepts what our writer draws, catalog and pieces alike", () => {
    for (const id of ornamentIds) {
      const svg = ornamentSvg(buildOrnament(id, createRandom(id)));
      expect(sanitizeSvg(svg)).toBe(svg);
    }
    const svg = ornamentSvg(pieceOrnament(piece));
    expect(svg).toContain("ornament-ai-0123456789abcdef");
    expect(sanitizeSvg(svg)).toBe(svg);
  });

  it("refuses scripts, foreign objects, external references, handlers, entities and size", () => {
    const base =
      '<svg class="ornament" viewBox="0 0 100 100" aria-hidden="true" focusable="false">';
    const refused = [
      `${base}<script>alert(1)</script></svg>`,
      `${base}<foreignObject></foreignObject></svg>`,
      `${base}<path fill="url(#x)" d="M0 0Z"/></svg>`,
      `${base}<path href="x" d="M0 0Z"/></svg>`,
      `${base}<path onload="x" d="M0 0Z"/></svg>`,
      `${base}<path fill="currentColor" d="M0 0Z&#x3C;"/></svg>`,
      `${base}<path fill="currentColor" d="${"M0 0L1 1".repeat(1200)}"/></svg>`,
      '<svg viewBox="0 0 100 100"><path d="M0 0Z"/></svg><script/>',
      // Names an object inherits must not pass the tag list.
      `${base}<constructor/></svg>`,
      `${base}<toString class="x"/></svg>`,
    ];
    for (const svg of refused) expect(sanitizeSvg(svg)).toBeNull();
  });
});

describe("the largest piece (E56 PR 6b review)", () => {
  it("still fits the sanitizer's limit once written", async () => {
    const { MAX_PIECE_PATH_TOTAL, MAX_PIECE_PARTS, pieceSchema } = await import(
      "@brotasites/schema/v1.2"
    );
    const per = Math.floor(MAX_PIECE_PATH_TOTAL / MAX_PIECE_PARTS);
    const curve = "C99.9 99.9 99.9 99.9 99.9 99.9";
    const d = `M0 0${curve.repeat(Math.floor((per - 4) / curve.length))}`;
    const piece = pieceSchema.parse({
      fingerprint: "0a1b2c3d4e5f6a7b",
      motif: "espiral",
      viewBox: "0 0 100 100",
      parts: Array.from({ length: MAX_PIECE_PARTS }, () => ({
        kind: "stroke",
        d,
        strokeWidth: 5.5,
        dash: "99 99 99 99",
      })),
    });
    expect(sanitizeSvg(ornamentSvg(pieceOrnament(piece), "ornament-hero-corner"))).not.toBeNull();
  });
});
