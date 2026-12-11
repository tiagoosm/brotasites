import { beforeEach, describe, expect, it, vi } from "vitest";

// E56 PR 8, "IA e gosto": only the team reads it; the period is 7, 30 or 90 days; a report's
// config (the client's content) never reaches the browser.

const state = vi.hoisted(() => ({
  admin: true,
  since: [] as string[],
  tables: [] as string[],
}));

const rows: Record<string, unknown[]> = {
  review_reports: [
    {
      site_id: "s1",
      status: "needsAttention",
      created_at: "2026-12-09T10:00:00Z",
      report: {
        agentScore: 52,
        criteria: { hierarchy: 50, rhythm: 50, legibility: 60, briefFit: 50, imageUse: 50 },
        belowBar: true,
        escalated: true,
        config: { business: { name: "Padaria do Zé", phone: "35999990000" } },
        findings: [{ check: "overflow", blocking: true, message: "Texto do cliente aqui" }],
      },
      sites: { subdomain: "padaria-do-ze" },
    },
  ],
  site_directions: [
    {
      site_id: "s1",
      direction: "evolucao",
      identity: {
        heroVariant: "hero-a",
        fontPair: "f",
        palette: { primary: "#111111", accent: "#d9822b" },
      },
      features: {},
      sites: { category: "padaria" },
    },
  ],
  catalog_learned_weights: [],
  ai_eval_runs: [],
};

function chain(table: string) {
  const result = { data: rows[table] ?? [], error: null };
  const builder: Record<string, unknown> = {
    // biome-ignore lint/suspicious/noThenProperty: a fake of the query builder, which is awaitable
    then: (resolve: (value: typeof result) => unknown) => resolve(result),
  };
  for (const method of ["select", "order", "limit", "eq", "in"]) {
    builder[method] = () => builder;
  }
  builder.gte = (_column: string, value: string) => {
    state.since.push(value);
    return builder;
  };
  return builder;
}

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () =>
    state.admin
      ? {
          userId: "t1",
          session: {},
          db: {
            from: (table: string) => {
              state.tables.push(table);
              return chain(table);
            },
          },
        }
      : { error: Response.json({ error: "Esta área é só para a equipe." }, { status: 403 }) },
}));

const { GET } = await import("./route");
const get = (query = "") =>
  GET(new Request(`https://brotasites.com.br/api/admin/ai-quality${query}`)) as Promise<Response>;

describe("GET /api/admin/ai-quality", () => {
  beforeEach(() => {
    state.admin = true;
    state.since = [];
    state.tables = [];
  });

  it("is for the team only", async () => {
    state.admin = false;
    expect((await get()).status).toBe(403);
  });

  it("reads 30 days unless asked for 7 or 90", async () => {
    const days = async (query: string) => {
      state.since = [];
      const body = (await (await get(query)).json()) as { days: number };
      const since = new Date(state.since[0] ?? "").getTime();
      return { days: body.days, back: Math.round((Date.now() - since) / 86_400_000) };
    };
    expect(await days("?dias=7")).toEqual({ days: 7, back: 7 });
    expect(await days("?dias=90")).toEqual({ days: 90, back: 90 });
    expect(await days("?dias=12")).toEqual({ days: 30, back: 30 });
  });

  it("answers the numbers and never the client's content", async () => {
    const response = await get();
    const text = await response.text();
    const body = JSON.parse(text);
    expect(body.quality).toMatchObject({
      scored: 1,
      belowBar: 1,
      incidents: { byCheck: [{ check: "overflow", count: 1 }] },
      variety: { directions: 1 },
    });
    expect(body.quality.lowest[0]).toMatchObject({ subdomain: "padaria-do-ze", score: 52 });
    expect(text).not.toContain("Padaria do Zé");
    expect(text).not.toContain("35999990000");
    expect(text).not.toContain("Texto do cliente");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(new Set(state.tables)).toEqual(
      new Set(["review_reports", "site_directions", "catalog_learned_weights", "ai_eval_runs"]),
    );
  });
});
