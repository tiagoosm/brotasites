import { describe, expect, it, vi } from "vitest";
import { pingDomainOrders } from "../src/domain-orders.js";

const env = { PLATFORM_CRON_URL: "https://brotasites.com.br/", CRON_SECRET: "s3" };

describe("pingDomainOrders", () => {
  it("skips while the platform address or the secret is missing", async () => {
    const fetcher = vi.fn();
    expect(await pingDomainOrders({ CRON_SECRET: "s3" }, fetcher)).toEqual({
      skipped: "not_configured",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("calls the platform's domain routine with the bearer secret", async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({ ok: true, orders: { moved: 3 } }),
    );
    expect(await pingDomainOrders(env, fetcher)).toEqual({ ran: true });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://brotasites.com.br/api/cron/domain-orders");
    expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe("Bearer s3");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("reports a run skipped because another one holds the lock", async () => {
    const answer = await pingDomainOrders(env, async () =>
      Response.json({ ok: true, skipped: "locked" }),
    );
    expect(answer).toEqual({ skipped: "locked" });
  });

  it("fails on a refusal so the schedule shows the run as failed", async () => {
    await expect(
      pingDomainOrders(env, async () => new Response("{}", { status: 503 })),
    ).rejects.toThrow("domain-orders: http_503");
  });
});
