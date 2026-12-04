import { describe, expect, it, vi } from "vitest";
import { pingServiceUsage } from "../src/service-usage.js";

describe("pingServiceUsage", () => {
  it("skips while the platform address or the secret is missing", async () => {
    const fetcher = vi.fn();
    expect(await pingServiceUsage({}, fetcher)).toEqual({ skipped: "not_configured" });
    expect(await pingServiceUsage({ PLATFORM_CRON_URL: "https://x" }, fetcher)).toEqual({
      skipped: "not_configured",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("calls the platform's cron route with the bearer secret", async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({ saved: 9, missing: [], failed: [] }),
    );
    const answer = await pingServiceUsage(
      { PLATFORM_CRON_URL: "https://brotasites.com.br/", CRON_SECRET: "s3" },
      fetcher,
    );
    expect(answer).toEqual({ saved: 9, failed: [] });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://brotasites.com.br/api/cron/services");
    expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe("Bearer s3");
  });

  it("fails on a refusal so the schedule shows the run as failed, without the secret", async () => {
    await expect(
      pingServiceUsage(
        { PLATFORM_CRON_URL: "https://x", CRON_SECRET: "s3" },
        async () => new Response("{}", { status: 401 }),
      ),
    ).rejects.toThrow("service-usage: http_401");
  });
});
