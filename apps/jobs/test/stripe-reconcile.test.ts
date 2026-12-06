import { describe, expect, it, vi } from "vitest";
import { pingStripeReconcile } from "../src/stripe-reconcile.js";

describe("pingStripeReconcile", () => {
  it("skips while the platform address or the secret is missing", async () => {
    const fetcher = vi.fn();
    expect(await pingStripeReconcile({}, fetcher)).toEqual({ skipped: "not_configured" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("calls the platform's reconciliation route with the bearer secret", async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({ checked: 4, failed: 0, found: 1, opened: 1, resolved: 0 }),
    );
    const answer = await pingStripeReconcile(
      { PLATFORM_CRON_URL: "https://brotasites.com.br/", CRON_SECRET: "s3" },
      fetcher,
    );
    expect(answer).toEqual({ checked: 4, failed: 0, found: 1 });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://brotasites.com.br/api/cron/stripe-reconcile");
    expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe("Bearer s3");
  });

  it("passes on the platform's own skip (Stripe not on)", async () => {
    const answer = await pingStripeReconcile(
      { PLATFORM_CRON_URL: "https://x", CRON_SECRET: "s3" },
      async () => Response.json({ skipped: "not_configured" }),
    );
    expect(answer).toEqual({ skipped: "not_configured" });
  });

  it("fails on a refusal so the schedule shows the run as failed", async () => {
    await expect(
      pingStripeReconcile(
        { PLATFORM_CRON_URL: "https://x", CRON_SECRET: "s3" },
        async () => new Response("{}", { status: 503 }),
      ),
    ).rejects.toThrow("stripe-reconcile: http_503");
  });
});
