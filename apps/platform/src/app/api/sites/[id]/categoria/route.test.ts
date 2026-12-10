import { beforeEach, describe, expect, it, vi } from "vitest";

// E56, "Não achei o meu": the client's words for their trade. Blocked text stops here, the
// request is stored with the daily limit, the jobs classify it, and the search answers when the
// jobs are off or late. The client confirms the category in the end.

const SITE = "11111111-1111-4111-8111-111111111111";
const REQUEST = "22222222-2222-4222-8222-222222222222";

const state = vi.hoisted(() => ({
  owned: true,
  triggered: true,
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  rateLimited: false,
  row: null as null | { status: string; result: unknown; text: string; created_at: string },
}));

vi.mock("@/lib/server/session", async (original) => ({
  ...(await original<typeof import("@/lib/server/session")>()),
  ownSite: async () =>
    state.owned
      ? {
          user: { id: "user-1" },
          site: { id: SITE },
          supabase: {
            from: () => {
              const query = {
                select: () => query,
                eq: () => query,
                maybeSingle: async () => ({ data: state.row, error: null }),
              };
              return query;
            },
          },
        }
      : { error: Response.json({ error: "Site não encontrado." }, { status: 404 }) },
}));
vi.mock("@/lib/server/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/server/rate-limit")>()),
  withinLimits: async () => true,
}));
vi.mock("@/lib/server/jobs", () => ({
  triggerCategoryClassify: async () => state.triggered,
}));
vi.mock("@/lib/supabase/admin", () => ({
  getAdminSupabase: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpc.push({ fn, args });
      if (fn === "server_request_category") {
        return state.rateLimited
          ? { data: { ok: false, reason: "rate_limited" }, error: null }
          : { data: { ok: true, id: REQUEST }, error: null };
      }
      if (fn === "server_finish_category_request") {
        if (state.row) state.row = { ...state.row, status: "done", result: args.p_result };
        return { data: true, error: null };
      }
      return { data: null, error: null };
    },
  }),
}));

const { GET, POST } = await import("./route");
const url = `https://brotasites.com.br/api/sites/${SITE}/categoria`;
const params = { params: Promise.resolve({ id: SITE }) };
const send = (_kind: "POST" | "confirm", body: unknown) =>
  POST(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://brotasites.com.br" },
      body: JSON.stringify(body),
    }),
    params,
  ) as Promise<Response>;

beforeEach(() => {
  state.owned = true;
  state.triggered = true;
  state.rpc = [];
  state.rateLimited = false;
  state.row = null;
});

describe("POST /api/sites/[id]/categoria", () => {
  it("refuses a blocked topic before storing anything", async () => {
    const response = await send("POST", { text: "Loja de vapes" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      state: "done",
      result: { status: "blocked", topic: "cigarro eletrônico e tabaco", source: "rules" },
    });
    expect(state.rpc).toHaveLength(0);
  });

  it("stores the request with the daily limit and hands it to the jobs", async () => {
    const response = await send("POST", { text: "Muay Thai feminino" });
    expect(await response.json()).toEqual({ requestId: REQUEST, state: "pending" });
    expect(state.rpc[0]).toEqual({
      fn: "server_request_category",
      args: {
        p_site_id: SITE,
        p_user_id: "user-1",
        p_text: "Muay Thai feminino",
        p_normalized: "muay thai feminino",
        p_daily_limit: 10,
      },
    });
  });

  it("answers with the search when the jobs are off", async () => {
    state.triggered = false;
    const body = await (await send("POST", { text: "Escolinha de futebol" })).json();
    expect(body).toMatchObject({
      requestId: REQUEST,
      state: "done",
      result: { status: "found", categoryId: "escolinha-futebol", source: "search" },
    });
    expect(state.rpc.map((call) => call.fn)).toEqual([
      "server_request_category",
      "server_finish_category_request",
    ]);
  });

  it("says when the daily limit is reached", async () => {
    state.rateLimited = true;
    const response = await send("POST", { text: "Crossfit" });
    expect(response.status).toBe(429);
    expect((await response.json()).error).toMatch(/limite/);
  });

  it("refuses text that is too short or too long, and someone else's site", async () => {
    expect((await send("POST", { text: "ab" })).status).toBe(400);
    expect((await send("POST", { text: "x".repeat(121) })).status).toBe(400);
    state.owned = false;
    expect((await send("POST", { text: "Crossfit" })).status).toBe(404);
  });
});

describe("GET /api/sites/[id]/categoria?pedido=", () => {
  const get = (id = REQUEST) =>
    GET(new Request(`${url}?pedido=${id}`), params) as Promise<Response>;

  it("returns the answer once the jobs wrote it", async () => {
    state.row = {
      status: "done",
      result: {
        status: "found",
        categoryId: "muay-thai",
        family: "education",
        risk: "low",
        source: "ai",
      },
      text: "Muay thai",
      created_at: new Date().toISOString(),
    };
    expect(await (await get()).json()).toMatchObject({
      state: "done",
      result: { categoryId: "muay-thai" },
    });
  });

  it("keeps waiting while the jobs are on time", async () => {
    state.row = {
      status: "pending",
      result: null,
      text: "Muay thai",
      created_at: new Date().toISOString(),
    };
    expect(await (await get()).json()).toEqual({ requestId: REQUEST, state: "pending" });
    expect(state.rpc).toHaveLength(0);
  });

  it("answers with the search when the jobs are late", async () => {
    state.row = {
      status: "pending",
      result: null,
      text: "Aulas de jiu-jitsu",
      created_at: new Date(Date.now() - 60_000).toISOString(),
    };
    expect(await (await get()).json()).toMatchObject({
      state: "done",
      result: { categoryId: "jiu-jitsu", source: "search" },
    });
  });

  it("finds nothing for an unknown or malformed request", async () => {
    expect((await get()).status).toBe(404);
    expect((await get("nope")).status).toBe(404);
  });
});

describe("POST /api/sites/[id]/categoria (confirm)", () => {
  it("keeps the category the client accepted", async () => {
    const response = await send("confirm", { requestId: REQUEST, categoryId: "muay-thai" });
    expect(response.status).toBe(200);
    expect(state.rpc[0]).toEqual({
      fn: "server_confirm_category",
      args: { p_id: REQUEST, p_user_id: "user-1", p_category: "muay-thai" },
    });
  });

  it("refuses a category outside the catalog, 'outro' included", async () => {
    expect((await send("confirm", { requestId: REQUEST, categoryId: "outro" })).status).toBe(400);
    expect((await send("confirm", { requestId: REQUEST, categoryId: "kickboxing" })).status).toBe(
      400,
    );
  });
});
