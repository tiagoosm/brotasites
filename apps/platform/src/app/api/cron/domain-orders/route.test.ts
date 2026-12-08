import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const runManagedDomainOrders = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ getAdminSupabase: () => ({ rpc }) }));
vi.mock("@/lib/server/domain-order-routine", () => ({
  runManagedDomainOrders: (...args: unknown[]) => runManagedDomainOrders(...args),
}));

const { GET, maxDuration } = await import("./route");
const { domainsConfig } = await import("@/config/domains");

const call = (authorization?: string) =>
  GET(
    new Request("http://localhost/api/cron/domain-orders", {
      headers: authorization ? { authorization } : {},
    }),
  );

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "s3cr3t-cron");
  rpc.mockReset();
  runManagedDomainOrders.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/domain-orders", () => {
  it("is stopped by Vercel well before its lock expires", () => {
    expect(maxDuration * 1000).toBeLessThan(domainsConfig.routineLockMinutes * 60_000);
  });

  it("refuses without the cron secret", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("runs the orders under the lock and records a good run", async () => {
    rpc.mockResolvedValue({ data: "run-1", error: null });
    runManagedDomainOrders.mockResolvedValue({ moved: 2 });
    const response = await call("Bearer s3cr3t-cron");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, orders: { moved: 2 } });
    expect(rpc.mock.calls.map(([name]) => name)).toEqual([
      "server_routine_start",
      "server_routine_finish",
    ]);
    expect(rpc.mock.calls[1]?.[1]).toMatchObject({
      p_name: "domain_orders",
      p_run_id: "run-1",
      p_ok: true,
    });
  });

  it("skips, moving nothing, while another run holds the lock", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const response = await call("Bearer s3cr3t-cron");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, skipped: "locked" });
    expect(runManagedDomainOrders).not.toHaveBeenCalled();
  });

  it("answers 503 with a fixed code when the run fails, and records the failure", async () => {
    rpc.mockResolvedValue({ data: "run-1", error: null });
    runManagedDomainOrders.mockRejectedValue(new Error("relation secret_table does not exist"));
    const response = await call("Bearer s3cr3t-cron");
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("secret_table");
    expect(rpc.mock.calls[1]?.[1]).toMatchObject({ p_ok: false, p_error: "routine_failed" });
  });
});
