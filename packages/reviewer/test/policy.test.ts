import { describe, expect, it } from "vitest";
import { parseReviewPolicy, reviewPolicyTable, waitsForPerson } from "../src/policy.js";

describe("review policy (E56 PR 3)", () => {
  it("is automatic by default: no category waits for a person, high risk included", () => {
    expect(parseReviewPolicy(undefined)).toBe("automatic");
    expect(parseReviewPolicy("")).toBe("automatic");
    for (const category of ["padaria", "psicologia", "advocacia", "outro", "desconhecida"]) {
      expect(waitsForPerson("automatic", category), category).toBe(false);
    }
  });

  it("hybrid holds only high risk; human holds everything", () => {
    expect(waitsForPerson("hybrid", "padaria")).toBe(false);
    expect(waitsForPerson("hybrid", "psicologia")).toBe(true);
    expect(waitsForPerson("human", "padaria")).toBe(true);
    expect(reviewPolicyTable.hybrid).toEqual({ low: false, medium: false, high: true });
  });

  it("refuses an unknown value instead of guessing", () => {
    expect(() => parseReviewPolicy("sometimes")).toThrow(/REVIEW_POLICY/);
  });
});
