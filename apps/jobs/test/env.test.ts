import { describe, expect, it } from "vitest";
import { depsFromEnv } from "../src/env.js";

describe("depsFromEnv", () => {
  it("ignores the retired review variables (E64): nobody approves a site", () => {
    expect(() => depsFromEnv({ REVIEW_POLICY: "human", REVIEW_SKIP_HUMAN: "true" })).toThrow(
      /SUPABASE/,
    );
  });
});
