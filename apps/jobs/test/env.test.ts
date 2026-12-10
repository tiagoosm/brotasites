import { describe, expect, it, vi } from "vitest";
import { depsFromEnv } from "../src/env.js";

describe("depsFromEnv: REVIEW_POLICY (E56 PR 3)", () => {
  it("stops at start on an unknown policy, before anything else", () => {
    expect(() => depsFromEnv({ REVIEW_POLICY: "nobody" })).toThrow(/REVIEW_POLICY/);
  });

  it("says that REVIEW_SKIP_HUMAN is no longer read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => depsFromEnv({ REVIEW_SKIP_HUMAN: "true" })).toThrow(/SUPABASE/);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/REVIEW_SKIP_HUMAN is no longer read/));
    warn.mockRestore();
  });
});
