import { beforeEach, describe, expect, it, vi } from "vitest";

// E52 PR 5: the trends route. Only the team reads it; the period comes from the address.

const state = vi.hoisted(() => ({ admin: true, period: "" as string, fail: false }));

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () =>
    state.admin
      ? { userId: "t1", db: {}, session: {} }
      : { error: Response.json({ error: "Esta área é só para a equipe." }, { status: 403 }) },
}));
vi.mock("@/lib/server/trends", () => ({
  trendsFromDb: async (_db: unknown, period: string) => {
    if (state.fail) throw new Error("boom");
    state.period = period;
    return { period };
  },
}));

const { GET } = await import("./route");
const get = (query = "") => GET(new Request(`https://brotasites.com.br/api/admin/trends${query}`));

beforeEach(() => {
  state.admin = true;
  state.period = "";
  state.fail = false;
});

describe("GET /api/admin/trends", () => {
  it("refuses anyone outside the team", async () => {
    state.admin = false;
    expect((await get()).status).toBe(403);
  });

  it("reads the period from the address, the day by default", async () => {
    await get("?periodo=mes");
    expect(state.period).toBe("mes");
    await get("?periodo=qualquer");
    expect(state.period).toBe("dia");
  });

  it("answers 503 when the reading fails", async () => {
    state.fail = true;
    expect((await get()).status).toBe(503);
  });
});
