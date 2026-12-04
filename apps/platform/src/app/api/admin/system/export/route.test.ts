import { beforeEach, describe, expect, it, vi } from "vitest";

// E52 PR 6: the spreadsheets. A site name a client typed never opens as a formula; the download
// is written to the team's log; only the two known lists exist.

const state = vi.hoisted(() => ({ audits: [] as Record<string, unknown>[], fail: false }));

const sites = [
  {
    id: "s1",
    subdomain: "padaria-do-ze",
    status: "live",
    created_at: "2026-12-01T12:00:00Z",
    published_at: null,
    site_configs: { name: '=HYPERLINK("x")' },
  },
];

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () => ({
    userId: "t1",
    session: {},
    db: {
      from: () => ({
        select: () => {
          const query = {
            order: () => query,
            range: async () =>
              state.fail ? { data: null, error: { message: "x" } } : { data: sites, error: null },
          };
          return query;
        },
      }),
    },
  }),
}));
vi.mock("@/lib/server/audit", () => ({
  recordAdminAction: async (_db: unknown, _id: string, entry: Record<string, unknown>) => {
    state.audits.push(entry);
    return true;
  },
}));

const { GET } = await import("./route");
const get = (kind: string) =>
  GET(new Request(`https://brotasites.com.br/api/admin/system/export?tipo=${kind}`));

beforeEach(() => {
  state.audits = [];
  state.fail = false;
});

describe("GET /api/admin/system/export", () => {
  it("answers a CSV file the team's Excel opens, with formulas as text", async () => {
    const answer = await get("sites");
    expect(answer.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(answer.headers.get("content-disposition")).toMatch(
      /^attachment; filename="brotasites-sites-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const bytes = new Uint8Array(await answer.arrayBuffer());
    // The BOM, so Excel reads UTF-8 (a text() read would drop it).
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("Nome;Endereço;Situação")).toBe(true);
    expect(text).toContain(`"'=HYPERLINK(""x"")";padaria-do-ze;live`);
  });

  it("writes the download to the team's log", async () => {
    await get("sites");
    expect(state.audits).toEqual([
      {
        action: "export_csv",
        targetKind: "system",
        detail: { tipo: "sites", rows: 1, truncated: false },
      },
    ]);
  });

  it("refuses an unknown list and answers 503 when reading fails", async () => {
    expect((await get("contas")).status).toBe(400);
    state.fail = true;
    expect((await get("registro")).status).toBe(503);
    expect(state.audits).toEqual([]);
  });
});
