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
    ];
    for (const svg of refused) expect(sanitizeSvg(svg)).toBeNull();
  });
});
