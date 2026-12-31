import { beforeEach, describe, expect, it, vi } from "vitest";

// The copy of the site: after the guarantee days in the plans with one; at once for the team's
// own sites and for a courtesy (E67).

const state = vi.hoisted(() => ({
  team: false,
  courtesy: false,
  payment: null as null | { plan: string; paid_at: string },
  withdrawn: false,
}));

vi.mock("@/lib/server/session", async (original) => ({
  ...(await original<typeof import("@/lib/server/session")>()),
  ownSite: async () => ({
    user: { id: "user-1" },
    site: { id: "s", status: "live", subdomain: "padaria" },
    supabase: {
      from: (table: string) => {
        const rows =
          table === "payments"
            ? state.payment
              ? [state.payment]
              : []
            : table === "refund_requests"
              ? state.withdrawn
                ? [{ id: "r" }]
                : []
              : state.courtesy
                ? [{ site_id: "s" }]
                : [];
        const query = Object.assign(Promise.resolve({ data: rows, error: null }), {
          select: () => query,
          eq: () => query,
          order: () => query,
          limit: () => query,
        });
        return query;
      },
    },
  }),
}));
vi.mock("@/lib/server/hosting", () => ({ exportLink: () => "https://previa.test/zip" }));
vi.mock("@/lib/supabase/admin", () => ({
  getAdminSupabase: () => ({ rpc: async () => ({ data: state.team, error: null }) }),
}));

const { GET } = await import("./route");
const status = async () => {
  const context = { params: Promise.resolve({ id: "s" }) };
  return ((await GET(new Request("https://x.test"), context)) as Response).status;
};

beforeEach(() => {
  Object.assign(state, { team: false, courtesy: false, payment: null, withdrawn: false });
});

describe("downloading the site", () => {
  it("a client waits for the guarantee days, and needs a payment", async () => {
    expect(await status()).toBe(409);
    state.payment = { plan: "completo", paid_at: new Date().toISOString() };
    expect(await status()).toBe(409);
    state.payment = { plan: "essencial", paid_at: "2026-01-01T00:00:00Z" };
    expect(await status()).toBe(409);
    state.payment = { plan: "completo", paid_at: "2026-01-01T00:00:00Z" };
    expect(await status()).toBe(200);
  });

  it("the team's own sites and a courtesy open at once", async () => {
    state.team = true;
    expect(await status()).toBe(200);
    state.team = false;
    state.courtesy = true;
    expect(await status()).toBe(200);
  });

  it("a purchase undone has no copy, not even for the team", async () => {
    state.team = true;
    state.withdrawn = true;
    expect(await status()).toBe(409);
  });
});
