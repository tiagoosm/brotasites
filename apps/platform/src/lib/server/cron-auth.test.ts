import { describe, expect, it } from "vitest";
import { cronAuthorized } from "./cron-auth";

describe("cronAuthorized", () => {
  it("accepts only the exact bearer secret", () => {
    expect(cronAuthorized("Bearer s3", "s3")).toBe(true);
    expect(cronAuthorized("Bearer s4", "s3")).toBe(false);
    expect(cronAuthorized("Bearer s3x", "s3")).toBe(false);
    expect(cronAuthorized(null, "s3")).toBe(false);
  });

  it("refuses everyone while no secret is set", () => {
    expect(cronAuthorized("Bearer ", undefined)).toBe(false);
    expect(cronAuthorized("Bearer ", "")).toBe(false);
  });
});
