import { beforeEach, describe, expect, it, vi } from "vitest";

// E56 PR 3: sites released with no person, whose reviewer opinion was below the bar, for
// sampling. Optional: it never blocks a site.

const state = vi.hoisted(() => ({
  admin: true,
  filters: [] as [string, string, unknown][],
}));

function query(rows: unknown[]) {
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      state.filters.push(["eq", column, value]);
      return chain;
    },
    gte: (column: string, value: unknown) => {
      state.filters.push(["gte", column, value]);
      return chain;
    },
    order: () => chain,
    limit: async () => ({ data: rows, error: null }),
  };
  return chain;
}

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () =>
    state.admin
      ? {
          userId: "t1",
          session: {},
          db: {
            from: () =>
              query([
                {
                  site_id: "s1",
                  status: "changesNeeded",
                  created_at: "2026-12-10T10:00:00Z",
                  report: {
                    sampled: true,
                    agentScore: 48,
                    cascade: { stage: 1 },
                    findings: [
                      { check: "agent:fit", origin: "agent", message: "Tom formal." },
                      { check: "overflow", origin: "check", message: "x" },
                    ],
                  },
                  sites: {
                    status: "awaiting_approval",
                    site_configs: { draft: { business: { name: "Padaria do Zé" } } },
                  },
                },
                {
                  site_id: "s1",
                  created_at: "2026-12-09T10:00:00Z",
                  report: { sampled: true, agentScore: 30, findings: [] },
                  sites: null,
                },
              ]),
          },
        }
      : { error: Response.json({ error: "Esta área é só para a equipe." }, { status: 403 }) },
}));

const { GET } = await import("./route");

describe("GET /api/admin/queue/sample", () => {
  beforeEach(() => {
    state.admin = true;
    state.filters = [];
  });

  it("lists the last 30 days of sampled reports with the score and the agent's notes", async () => {
    const response = (await GET()) as Response;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      {
        siteId: "s1",
        name: "Padaria do Zé",
        status: "awaiting_approval",
        agentScore: 48,
        stage: 1,
        notes: ["Tom formal."],
        at: "2026-12-10T10:00:00Z",
      },
    ]);
    expect(state.filters).toContainEqual(["eq", "report->>sampled", "true"]);
    const since = state.filters.find(([op]) => op === "gte")?.[2] as string;
    const days = (Date.now() - new Date(since).getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(30);
  });

  it("is only for the team", async () => {
    state.admin = false;
    expect(((await GET()) as Response).status).toBe(403);
  });
});
