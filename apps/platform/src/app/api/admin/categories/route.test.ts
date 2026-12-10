import { beforeEach, describe, expect, it, vi } from "vitest";

// E56: the team's queue of requested categories. Only the team reads it.

const state = vi.hoisted(() => ({ admin: true, days: 0 }));

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () =>
    state.admin
      ? {
          userId: "t1",
          db: {},
          session: {
            rpc: async (_fn: string, args: { p_days: number }) => {
              state.days = args.p_days;
              return {
                data: [
                  {
                    normalized: "escola de capoeira",
                    text: "Escola de capoeira",
                    count: 4,
                    confirmed: 3,
                    confirmed_category: "artes-marciais",
                    result: {
                      status: "found",
                      categoryId: "artes-marciais",
                      family: "education",
                      risk: "low",
                      source: "ai",
                    },
                    last_at: "2026-12-10T10:00:00Z",
                  },
                ],
                error: null,
              };
            },
          },
        }
      : { error: Response.json({ error: "Esta área é só para a equipe." }, { status: 403 }) },
}));

const { GET } = await import("./route");
const get = (query = "") =>
  GET(new Request(`https://brotasites.com.br/api/admin/categories${query}`)) as Promise<Response>;

beforeEach(() => {
  state.admin = true;
  state.days = 0;
});

describe("GET /api/admin/categories", () => {
  it("refuses anyone outside the team", async () => {
    state.admin = false;
    expect((await get()).status).toBe(403);
  });

  it("groups the requests with a draft row, over 30 days by default", async () => {
    const body = await (await get("?dias=qualquer")).json();
    expect(state.days).toBe(30);
    expect(body.groups[0]).toMatchObject({
      text: "Escola de capoeira",
      count: 4,
      confirmed: 3,
      confirmedCategory: "artes-marciais",
    });
    expect(body.groups[0].snippet).toContain('"escola-capoeira"');
  });

  it("reads 7 or 90 days from the address", async () => {
    await get("?dias=7");
    expect(state.days).toBe(7);
    await get("?dias=90");
    expect(state.days).toBe(90);
  });
});
