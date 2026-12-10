import { describe, expect, it } from "vitest";
import { layoutSchema, normalizePath, pathIssues, pieceSchema } from "../../src/v1.2/index.js";

const circle = "M10 50A40 40 0 1 0 90 50A40 40 0 1 0 10 50Z";
const spiral = "M50 50C55 45 60 50 55 55S40 60 40 50Q45 30 60 35T80 50L90 50H95V60Z";

describe("path grammar (E56 PR 6b)", () => {
  it("accepts absolute paths inside the box", () => {
    expect(pathIssues(circle)).toEqual([]);
    expect(pathIssues(spiral)).toEqual([]);
    expect(pathIssues("M0,0 L100,100")).toEqual([]);
  });

  it("refuses relative commands, numbers outside the box, bad flags and wrong arity", () => {
    expect(pathIssues("m10 10l5 5")).not.toEqual([]);
    expect(pathIssues("M10 10L200 10")).not.toEqual([]);
    expect(pathIssues("M10 50A40 40 0 2 0 90 50")).not.toEqual([]);
    expect(pathIssues("M10 50A400 40 0 1 0 90 50")).not.toEqual([]);
    expect(pathIssues("M10 10L20")).not.toEqual([]);
    expect(pathIssues("L10 10")).not.toEqual([]);
    expect(pathIssues("M10 10 url(x)")).not.toEqual([]);
    expect(pathIssues(`M0 0${" L1 1".repeat(401)}`)).not.toEqual([]);
  });
});

describe("piece", () => {
  const piece = {
    fingerprint: "0123456789abcdef",
    motif: "espiral",
    viewBox: "0 0 100 100",
    parts: [
      { kind: "fill", d: circle },
      { kind: "stroke", d: spiral, strokeWidth: 2, dash: "4 3" },
    ],
  };

  it("accepts parts drawn by the grammar", () => {
    expect(pieceSchema.safeParse(piece).success).toBe(true);
  });

  it("refuses a malformed path, too many parts, a bad dash and an unknown motif", () => {
    const bad = (patch: object) => pieceSchema.safeParse({ ...piece, ...patch }).success;
    expect(bad({ parts: [{ kind: "fill", d: "M0 0L500 0" }] })).toBe(false);
    expect(bad({ parts: Array.from({ length: 13 }, () => ({ kind: "fill", d: circle })) })).toBe(
      false,
    );
    expect(bad({ parts: [{ kind: "stroke", d: circle, dash: "4;3" }] })).toBe(false);
    expect(bad({ motif: "pessoa" })).toBe(false);
    expect(bad({ viewBox: "0 0 500 500" })).toBe(false);
  });
});

describe("layouts", () => {
  it("accepts an arrangement the section has and refuses one it lacks", () => {
    const ok = layoutSchema.safeParse({
      servicos: { arrangement: "tabela", columns: 2, look: "card" },
    });
    expect(ok.success).toBe(true);
    const wrong = layoutSchema.safeParse({
      sobre: { arrangement: "tabela", columns: 1, look: "plain" },
    });
    expect(wrong.success).toBe(false);
    const off = layoutSchema.safeParse({
      faq: { arrangement: "lista", columns: 1, look: "plain" },
    });
    expect(off.success).toBe(false);
  });
});

describe("path grammar: stray characters (E56 PR 6b review)", () => {
  it("refuses a path with characters the grammar does not read", () => {
    expect(pathIssues("M--5 5L10 10")).not.toEqual([]);
    expect(pathIssues("M5 5L . 5 10 10")).not.toEqual([]);
    expect(pathIssues("M5 5L10 10x")).not.toEqual([]);
    expect(pathIssues("M5,5 L10,10Z")).toEqual([]);
  });

  it("writes a path in one spelling, so a respelled copy gets the same fingerprint", () => {
    expect(normalizePath("M10,10 L 20.50 30Z")).toBe(normalizePath("M10 10L20.5 30Z"));
  });

  it("keeps a piece small enough for the sanitizer's limit", () => {
    // 32 curves per part, 384 commands in all: inside the command limit, past 8 KB of SVG.
    const long = `M0 0${" C99.99 99.99 99.99 99.99 99.99 99.99".repeat(31)}`;
    expect(long.length).toBeLessThanOrEqual(1200);
    const parts = Array.from({ length: 12 }, () => ({ kind: "fill", d: long }));
    expect(
      pieceSchema.safeParse({
        fingerprint: "0a1b2c3d4e5f6a7b",
        motif: "espiral",
        viewBox: "0 0 100 100",
        parts,
      }).success,
    ).toBe(false);
  });
});
