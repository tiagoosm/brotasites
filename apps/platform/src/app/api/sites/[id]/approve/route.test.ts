import { beforeEach, describe, expect, it, vi } from "vitest";

// E67: publishing without paying is only for the team, on their own site. The server decides from
// the account behind the session; nothing the browser sends changes it.

const SITE = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  team: false as boolean | "unreadable",
  /** is_admin: false in a password-reset session, or without the second factor when it is on. */
  strongSession: true,
  dropped: false,
  provider: { id: "stripe" } as { id: string } | null,
  courtesyError: null as string | null,
  first: true,
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  audit: [] as Record<string, unknown>[],
  triggered: [] as string[],
}));

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("@/lib/server/session", async (original) => ({
  ...(await original<typeof import("@/lib/server/session")>()),
  ownSite: async () => ({
    user: { id: "user-1", email_confirmed_at: "2026-12-01T00:00:00Z" },
    site: { id: SITE },
    supabase: { rpc: async () => ({ data: state.strongSession, error: null }) },
  }),
}));
vi.mock("@/lib/server/payments", () => ({
  paymentProvider: () => state.provider,
  publishAmountCents: () => 29700,
}));
vi.mock("@/lib/server/jobs", () => ({
  triggerJob: async (id: string) => {
    state.triggered.push(id);
    return true;
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  getAdminSupabase: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({
          data: { dropped: state.dropped, sites: { published_at: null } },
          error: null,
        }),
        insert: async (row: Record<string, unknown>) => {
          if (table === "admin_audit") state.audit.push(row);
          return { error: null };
        },
      };
      return query;
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === "server_is_team_account") {
        return state.team === "unreadable"
          ? { data: null, error: { message: "down" } }
          : { data: state.team && args.p_user_id === "user-1", error: null };
      }
      state.rpc.push({ fn, args });
      if (fn === "server_publish_courtesy") {
        return state.courtesyError
          ? { data: null, error: { message: state.courtesyError } }
          : { data: { jobId: "job-1", courtesy: state.first }, error: null };
      }
      return { data: { paymentId: "payment-1" }, error: null };
    },
  }),
}));

const { POST } = await import("./route");
const send = async (body: unknown) => {
  const response = (await POST(
    new Request("https://x.test", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: SITE }) },
  )) as Response;
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

beforeEach(() => {
  Object.assign(state, {
    team: false,
    strongSession: true,
    dropped: false,
    provider: { id: "stripe" },
    courtesyError: null,
    first: true,
    rpc: [],
    audit: [],
    triggered: [],
  });
});

describe("approving a site", () => {
  it("a client always gets a payment, whatever the browser sends", async () => {
    const answer = await send({ plan: "completo", courtesy: true, team: true, admin: true });
    expect(answer).toEqual({ status: 200, body: { paymentId: "payment-1" } });
    expect(state.rpc.map((call) => call.fn)).toEqual(["server_approve"]);
    expect(state.audit).toEqual([]);
  });

  it("the team publishes without a plan and without Stripe, and it is logged", async () => {
    state.team = true;
    state.provider = null;
    const answer = await send({});
    expect(answer).toEqual({ status: 200, body: { published: true } });
    expect(state.rpc).toEqual([
      { fn: "server_publish_courtesy", args: { p_site_id: SITE, p_user_id: "user-1" } },
    ]);
    expect(state.triggered).toEqual(["job-1"]);
    expect(state.audit).toMatchObject([
      { admin_id: "user-1", action: "site_courtesy", target_kind: "site", target_id: SITE },
    ]);
  });

  it("does not log a courtesy for a new version or a site already paid for", async () => {
    state.team = true;
    state.first = false;
    expect((await send({})).body).toEqual({ published: true });
    expect(state.triggered).toEqual(["job-1"]);
    expect(state.audit).toEqual([]);
  });

  it("refuses a password-reset session of the team", async () => {
    state.team = true;
    state.strongSession = false;
    expect((await send({})).status).toBe(403);
    expect(state.rpc).toEqual([]);
  });

  it("still asks the team about a look that changed", async () => {
    state.team = true;
    state.dropped = true;
    expect((await send({})).status).toBe(409);
    expect((await send({ newLook: true })).status).toBe(200);
  });

  it("goes by the normal rule when the account cannot be read", async () => {
    state.team = "unreadable";
    expect((await send({})).status).toBe(400);
    expect((await send({ plan: "completo" })).body).toEqual({ paymentId: "payment-1" });
  });

  it("a second click says that the site is not waiting any more", async () => {
    state.team = true;
    state.courtesyError = "wrong_status";
    expect((await send({})).status).toBe(409);
    expect(state.audit).toEqual([]);
  });
});
