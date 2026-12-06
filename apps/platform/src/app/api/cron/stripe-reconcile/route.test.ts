import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const call = (authorization?: string) =>
  GET(
    new Request("http://localhost/api/cron/stripe-reconcile", {
      headers: authorization ? { authorization } : {},
    }),
  );

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/stripe-reconcile", () => {
  it("refuses without the cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cr3t-cron");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  it("skips, changing nothing, while Stripe is not the provider", async () => {
    vi.stubEnv("CRON_SECRET", "s3cr3t-cron");
    vi.stubEnv("PAYMENTS_MODE", "stub");
    const response = await call("Bearer s3cr3t-cron");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ skipped: "not_configured" });
  });
});
