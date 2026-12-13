import { describe, expect, it } from "vitest";
import { FINISH_CHECKS, FINISH_MIN, finishScore } from "../src/finish.js";

describe("finish score (E57 PR 5)", () => {
  it("gives 5 when every check passes", () => {
    expect(finishScore([...FINISH_CHECKS], false)).toBe(5);
  });

  it("never goes under 1", () => {
    expect(finishScore([], false)).toBe(1);
  });

  it("caps an overlap at 2", () => {
    expect(finishScore([...FINISH_CHECKS], true)).toBe(2);
  });

  it("counts one point per check", () => {
    expect(finishScore(["identity", "piece"], false)).toBe(2);
  });

  it("asks for 4", () => {
    expect(FINISH_MIN).toBe(4);
  });
});
