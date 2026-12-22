import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { wordFitClass } from "../src/v12/lib/title-fit";

describe("wordFitClass (E60)", () => {
  const units = (text: string) => Number(wordFitClass(text).slice("fit-w".length));

  it("goes by the widest word, not the longest", () => {
    expect(units("Quem")).toBe(7);
    expect(wordFitClass("MMA filial")).toBe(wordFitClass("MMA"));
  });

  it("counts each side of a hyphen between letters", () => {
    expect(wordFitClass("Pós-operatório")).toBe(wordFitClass("operatório"));
    expect(units("2024-2025")).toBeGreaterThan(units("2024"));
  });

  it("stays inside the classes the stylesheet defines", () => {
    const css = readFileSync(new URL("../src/v12/site.css", import.meta.url), "utf8");
    for (const text of ["", "a", "Otorrinolaringologista", "M".repeat(60)]) {
      expect(css).toContain(`.${wordFitClass(text)} {`);
    }
  });
});
