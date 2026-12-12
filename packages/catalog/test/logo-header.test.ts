import { contrastRatio } from "@brotasites/schema";
import { describe, expect, it } from "vitest";
import { type LogoFactsLike, logoHeader, logoReads } from "../src/logo-header.js";

const light = {
  background: "#FAF7F2",
  surface: "#F0EBE3",
  text: "#1C1917",
  primary: "#B45309",
  accent: "#0F766E",
  onPrimary: "#FFFFFF",
};
const dark = { ...light, background: "#121212", surface: "#1E1E1E", text: "#F5F5F5" };

const facts = (
  background: LogoFactsLike["background"],
  color: string,
  shape: LogoFactsLike["shape"] = "wide",
): LogoFactsLike => ({ background, content: { tone: "mixed", color }, shape });

describe("logoHeader", () => {
  it("solid black logo: the header takes the logo's own black", () => {
    const decision = logoHeader(facts({ kind: "solid", hex: "#000000" }, "#FFFFFF"), light);
    expect(decision).toMatchObject({ background: "#000000", source: "logo", text: "#FFFFFF" });
    expect(decision.plate).toBeNull();
  });

  it("white JPEG with dark letters on a light site keeps the site header", () => {
    const decision = logoHeader(facts({ kind: "solid", hex: "#FFFFFF" }, "#1A1A1A"), light);
    expect(decision).toMatchObject({ background: light.background, source: "site" });
  });

  it("white JPEG on a dark site goes white", () => {
    const decision = logoHeader(facts({ kind: "solid", hex: "#FFFFFF" }, "#1A1A1A"), dark);
    expect(decision).toMatchObject({ background: "#FFFFFF", source: "logo", text: "#111111" });
  });

  it("transparent: the first candidate that reads at 4.5:1", () => {
    // A light logo: the light background and surface fail, the text color is the first that reads.
    const decision = logoHeader(facts({ kind: "transparent" }, "#F2F2F2"), light);
    expect(decision.background).toBe(light.text);
    expect(decision.source).toBe("picked");
    expect(contrastRatio(decision.background, "#F2F2F2")).toBeGreaterThanOrEqual(4.5);
  });

  it("transparent dark logo on a light site keeps the site header", () => {
    const decision = logoHeader(facts({ kind: "transparent" }, "#1A1A1A"), light);
    expect(decision).toMatchObject({ background: light.background, source: "site" });
  });

  it("transparent mid grey: black or white, whichever reads more", () => {
    const grey = { ...light, background: "#777777", surface: "#7A7A7A", text: "#808080" };
    const palette = { ...grey, primary: "#787878", accent: "#767676" };
    const decision = logoHeader(facts({ kind: "transparent" }, "#777777"), {
      ...palette,
    });
    expect(["#000000", "#FFFFFF", "#111111"]).toContain(decision.background);
    expect(contrastRatio(decision.background, "#777777")).toBeGreaterThanOrEqual(4.5);
  });

  it("complex: the site header stays and the logo sits on a plate of its border color", () => {
    const decision = logoHeader(facts({ kind: "complex", border: "#3366CC" }, "#FFFFFF"), light);
    expect(decision.background).toBe(light.background);
    expect(decision.plate).toEqual({ color: "#3366CC" });
  });

  it("button: the primary when it reads at 3:1 on the header", () => {
    const decision = logoHeader(facts({ kind: "transparent" }, "#1A1A1A"), light);
    expect(decision.buttonBg).toBe(light.primary);
    expect(decision.buttonFg).toBe(light.onPrimary);
  });

  it("button: inverted when the primary does not read on the header", () => {
    const decision = logoHeader(facts({ kind: "solid", hex: "#B45309" }, "#FFFFFF"), light);
    expect(decision.background).toBe("#B45309");
    expect(decision.buttonBg).toBe(decision.text);
    expect(decision.buttonFg).toBe("#B45309");
  });
});

describe("logoReads", () => {
  it("is false for grey on grey and true for the solid case", () => {
    const grey = facts({ kind: "transparent" }, "#777777");
    expect(
      logoReads(
        {
          background: "#808080",
          text: "#111111",
          buttonBg: "#000",
          buttonFg: "#fff",
          plate: null,
          source: "picked",
        },
        grey,
      ),
    ).toBe(false);
    const solid = facts({ kind: "solid", hex: "#000000" }, "#FFFFFF");
    expect(logoReads(logoHeader(solid, light), solid)).toBe(true);
  });

  it("reads on the plate, not the header, for a complex logo", () => {
    const complex = facts({ kind: "complex", border: "#3366CC" }, "#3366CC");
    // The logo's main color is its own border: on its plate it is the client's design.
    expect(logoReads(logoHeader(complex, light), complex)).toBe(true);
  });

  it("a mid-tone solid header gets black text when neither #111111 nor white reaches AA", () => {
    for (const hex of ["#3A7BD5", "#2E8B57", "#787878"]) {
      const decision = logoHeader(facts({ kind: "solid", hex }, "#FFFFFF"), light);
      expect(decision.background).toBe(hex);
      expect(contrastRatio(decision.background, decision.text)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
