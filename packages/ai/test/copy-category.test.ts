import { describe, expect, it } from "vitest";
import { COPY_PROMPT_VERSION, copyInputFrom, copySystem } from "../src/index.js";
import { config } from "./helpers.js";

describe("the category in the copy (E56)", () => {
  it("uses the catalog label and the trade's vocabulary", () => {
    const input = copyInputFrom(config());
    expect(input.business.category).toBe("Padaria");
    expect(input.business.vocabulary).toEqual(["fornada", "pão quentinho", "café da manhã"]);
  });

  it("uses the label the client typed when there is one", () => {
    const site = config(0, (input) => {
      (input.business as { categoryLabel?: string }).categoryLabel =
        "Padaria de fermentação natural";
    });
    expect(copyInputFrom(site).business.category).toBe("Padaria de fermentação natural");
  });

  it("tells the writer what the vocabulary is for, in a new prompt version", () => {
    expect(copySystem("x")).toContain("vocabulary");
    expect(COPY_PROMPT_VERSION).not.toBe("copy-2026-11-13.1");
  });
});
