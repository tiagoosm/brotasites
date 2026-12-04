import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// E52 PR 3: the services routes. Only the team reads and refreshes; a refresh within 5 minutes
// of the last collection is refused; the cron route needs the bearer secret.

const state = vi.hoisted(() => ({
  admin: true,
  newest: null as string | null,
  rows: [] as Record<string, unknown>[],
  collected: 0,
}));

function query(result: () => unknown) {
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "gte", "order", "limit"]) chain[name] = () => chain;
  chain.maybeSingle = async () => ({ data: result(), error: null });
  // biome-ignore lint/suspicious/noThenProperty: a fake of the query builder, which is awaitable
  chain.then = (resolve: (value: unknown) => void) => resolve({ data: result(), error: null });
  return chain;
}

// The refresh reads the newest row (maybeSingle); the page reads the list.
const db = {
  from: () => query(() => (state.rows.length > 0 ? state.rows : { collected_at: state.newest })),
};

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () =>
    state.admin
      ? { userId: "t1", db, session: db }
      : { error: Response.json({ error: "Esta área é só para a equipe." }, { status: 403 }) },
}));
vi.mock("@/lib/server/services/run", () => ({
  collectServiceUsage: async () => {
    state.collected += 1;
    return { saved: 9, missing: [], failed: [] };
  },
  missingSettings: () => ["cloudflare_analytics"],
}));
vi.mock("@/lib/supabase/admin", () => ({ getAdminSupabase: () => db }));
// No email in tests: the cron's alert step is replaced (its rules: lib/server/alert-email.test.ts).
vi.mock("@/lib/server/alert-email", () => ({
  emailTeamAlerts: async () => ({
    sent: 0,
    skipped: "not_configured",
    failed: false,
    unreadable: 0,
  }),
}));

const { GET } = await import("./route");
const { POST } = await import("./refresh/route");
const cron = await import("../../cron/services/route");

const post = () =>
  new Request("https://brotasites.com.br/api/admin/services/refresh", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });

beforeEach(() => {
  state.admin = true;
  state.newest = null;
  state.rows = [];
  state.collected = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/admin/services", () => {
  it("refuses anyone outside the team", async () => {
    state.admin = false;
    expect((await GET()).status).toBe(403);
  });

  it("names the missing Cloudflare token instead of showing zeros", async () => {
    state.rows = [
      {
        service: "ai",
        metric: "spend_today",
        day: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()),
        value: "2.5",
        limit_value: "20",
        cost_usd: "2.5",
        quality: "real",
        collected_at: "2026-12-03T11:17:00Z",
      },
    ];
    const response = await GET();
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body.collectedAt).toBe("2026-12-03T11:17:00Z");
    const ai = body.services[0].metrics[0];
    expect(ai).toMatchObject({ value: 2.5, limit: 20, level: "ok" });
    const requests = body.services[2].metrics.find(
      (m: { key: string }) => m.key === "workers_requests",
    );
    expect(requests).toMatchObject({ value: null, missingReason: "not_configured" });
  });
});

describe("POST /api/admin/services/refresh", () => {
  it("refuses a second refresh within 5 minutes", async () => {
    state.newest = new Date(Date.now() - 60_000).toISOString();
    const response = await POST(post());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "too_soon" });
    expect(state.collected).toBe(0);
  });

  it("collects when the last run is older", async () => {
    state.newest = new Date(Date.now() - 10 * 60_000).toISOString();
    const response = await POST(post());
    expect(response.status).toBe(200);
    expect(state.collected).toBe(1);
  });

  it("refuses anyone outside the team", async () => {
    state.admin = false;
    expect((await POST(post())).status).toBe(403);
    expect(state.collected).toBe(0);
  });
});

describe("GET /api/cron/services", () => {
  it("needs the bearer secret", async () => {
    vi.stubEnv("CRON_SECRET", "segredo");
    const without = await cron.GET(new Request("https://x/api/cron/services"));
    expect(without.status).toBe(401);
    const wrong = await cron.GET(
      new Request("https://x/api/cron/services", { headers: { authorization: "Bearer outro" } }),
    );
    expect(wrong.status).toBe(401);
    expect(state.collected).toBe(0);
    const right = await cron.GET(
      new Request("https://x/api/cron/services", { headers: { authorization: "Bearer segredo" } }),
    );
    expect(right.status).toBe(200);
    expect(state.collected).toBe(1);
    expect((await right.json()).alerts).toMatchObject({ skipped: "not_configured" });
  });
});
