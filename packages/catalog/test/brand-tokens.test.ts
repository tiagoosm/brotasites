import { describe, expect, it } from "vitest";
import { fontPairs, motionPresets, shapes, tokenVariables, typeScales } from "../src/index.js";

// E57 PR 1: two derived tokens; a palette made before E57 renders the same.
const palette = {
  background: "#FFFFFF",
  surface: "#F4F4F4",
  text: "#1A1A1A",
  textMuted: "#555555",
  primary: "#1D3557",
  onPrimary: "#FFFFFF",
  accent: "#B7791F",
};
const base = {
  palette,
  fontPair: fontPairs[0] as (typeof fontPairs)[number],
  scale: typeScales[0] as (typeof typeScales)[number],
  shape: shapes[0] as (typeof shapes)[number],
  motion: motionPresets[0] as (typeof motionPresets)[number],
};

describe("brand tokens", () => {
  it("colors a display word with the primary when it reads on the page", () => {
    expect(tokenVariables(base)["--color-primary-text"]).toBe("#1D3557");
  });

  it("falls back to the text color for a pale primary", () => {
    const vars = tokenVariables({ ...base, palette: { ...palette, primary: "#FFE500" } });
    expect(vars["--color-primary-text"]).toBe("#1A1A1A");
  });

  it("sets the detail color only when there is one", () => {
    expect(tokenVariables(base)["--color-detail"]).toBeUndefined();
    expect(tokenVariables({ ...base, detail: "#F2C230" })["--color-detail"]).toBe("#F2C230");
  });
});
