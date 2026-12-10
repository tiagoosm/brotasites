import { describe, expect, it } from "vitest";
import {
  createRandom,
  drawTuning,
  fontPairs,
  inTuningRange,
  motionPresets,
  personalities,
  shapes,
  tokenVariables,
  tuningRanges,
  typeScales,
} from "../src/index.js";

const tokens = {
  palette: {
    background: "#FFFFFF",
    surface: "#F4F4F4",
    text: "#1A1A1A",
    textMuted: "#555555",
    primary: "#1D3557",
    onPrimary: "#FFFFFF",
    accent: "#B7791F",
  },
  fontPair: fontPairs[0] as (typeof fontPairs)[number],
  scale: typeScales[0] as (typeof typeScales)[number],
  shape:
    shapes.find((shape) => Object.values(shape.radius).includes("999px")) ??
    (shapes[0] as (typeof shapes)[number]),
  motion: motionPresets[0] as (typeof motionPresets)[number],
};

describe("tuning in the CSS", () => {
  it("adds only neutral variables without tuning", () => {
    const vars = tokenVariables(tokens);
    expect(vars["--density"]).toBe("1");
    expect(vars["--asymmetry"]).toBe("0");
    expect(vars["--ornament-strength"]).toBe("1");
    expect(vars["--radius-md"]).toBe(tokens.shape.radius.md);
    expect(vars["--anim-shift"]).toBe(tokens.motion.variables["--anim-shift"]);
  });

  it("scales radii, display size and motion, and keeps pills round", () => {
    const vars = tokenVariables({
      ...tokens,
      tuning: { density: 1.1, display: 1.1, radius: 0, asymmetry: 0.5, ornament: 0.4, motion: 0 },
    });
    expect(vars["--density"]).toBe("1.10");
    expect(vars["--asymmetry"]).toBe("0.50");
    expect(vars["--ornament-strength"]).toBe("0.40");
    for (const [key, value] of Object.entries(tokens.shape.radius)) {
      const name = `--radius-${key}`;
      if (value === "999px") expect(vars[name]).toBe("999px");
      else expect(vars[name]).toBe(`calc(${value} * 0.00)`);
    }
    expect(vars["--step-display"]).toMatch(/^calc\(.+ \* 1\.10\)$/);
    expect(vars["--anim-shift"]).toBe(`calc(${tokens.motion.variables["--anim-shift"]} * 0.35)`);
  });
});

describe("tuning ranges", () => {
  it("draws inside each personality's ranges, which sit inside the schema's", () => {
    for (const personality of personalities) {
      for (let seed = 0; seed < 50; seed++) {
        const tuning = drawTuning(createRandom(`t${seed}`), personality);
        expect(inTuningRange(personality, tuning)).toBe(true);
      }
      expect(tuningRanges[personality].density[0]).toBeGreaterThanOrEqual(0.8);
      expect(tuningRanges[personality].radius[1]).toBeLessThanOrEqual(1.5);
    }
  });

  it("refuses values outside the personality's range", () => {
    const tuning = drawTuning(createRandom("x"), "elegante");
    expect(inTuningRange("elegante", { ...tuning, density: 0.8 })).toBe(false);
  });
});
