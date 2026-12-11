import { beforeEach, describe, expect, it, vi } from "vitest";

// E56 PR 6b: the bank of generated pieces in "Catálogo". The team sees every piece and retires
// or reactivates one; nobody else can. A stored piece that no longer passes the checks is listed
// without its drawing.

const piece = {
  fingerprint: "0a1b2c3d4e5f6a7b",
  motif: "espiral",
  viewBox: "0 0 100 100",
  parts: [{ kind: "fill", d: "M10 10L90 10L50 90Z" }],
};

const state = vi.hoisted(() => ({
  admin: true,
  updates: [] as { values: Record<string, unknown>; filters: [string, unknown][] }[],
  audits: [] as unknown[],
  updated: 1,
}));

function db() {
  return {
    from: () => ({
      select: () => ({
        order: () => ({
          limit: async () => ({
            data: [
              {
                fingerprint: piece.fingerprint,
                motif: "espiral",
                personality: "moderno",
                model: "simulated",
                prompt_version: "assets-2026-12-10.1",
                status: "active",
                created_at: "2026-12-10T10:00:00Z",
                piece,
              },
              {
                fingerprint: "1a1b2c3d4e5f6a7b",
                motif: "onda",
                personality: "elegante",
                model: "simulated",
                prompt_version: "assets-2026-12-10.1",
                status: "retired",
                created_at: "2026-12-09T10:00:00Z",
                piece: { ...piece, parts: [{ kind: "fill", d: "M0 0 url(x)" }] },
              },
            ],
            error: null,
          }),
        }),
      }),
      update: (values: Record<string, unknown>) => {
        const entry = { values, filters: [] as [string, unknown][] };
        state.updates.push(entry);
        const chain = {
          eq: (column: string, value: unknown) => {
            entry.filters.push([column, value]);
            return chain;
          },
          select: async () => ({
            data: Array.from({ length: state.updated }, () => ({ fingerprint: piece.fingerprint })),
            error: null,
          }),
        };
        return chain;
      },
    }),
  };
}

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () =>
    state.admin
      ? { userId: "t1", session: {}, db: db() }
      : { error: Response.json({ error: "Esta área é só para a equipe." }, { status: 403 }) },
}));
vi.mock("@/lib/server/audit", async (original) => ({
  ...(await original<typeof import("@/lib/server/audit")>()),
  recordAdminAction: async (_db: unknown, _user: string, entry: unknown) => {
    state.audits.push(entry);
  },
}));

const { GET, POST } = await import("./route");

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/admin/catalog/pieces", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  state.admin = true;
  state.updates = [];
  state.audits = [];
  state.updated = 1;
});

describe("/api/admin/catalog/pieces", () => {
  it("lists the pieces, with the drawing only when it still passes the checks", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { pieces: { fingerprint: string; piece: unknown }[] };
    expect(body.pieces).toHaveLength(2);
    expect(body.pieces[0]?.piece).toEqual(piece);
    expect(body.pieces[1]?.piece).toBeNull();
  });

  it("retires and reactivates a piece, and logs it", async () => {
    expect((await post({ fingerprint: piece.fingerprint, status: "retired" })).status).toBe(200);
    expect(state.updates[0]?.values).toMatchObject({ status: "retired", status_changed_by: "t1" });
    expect(state.updates[0]?.filters).toContainEqual(["fingerprint", piece.fingerprint]);
    expect((await post({ fingerprint: piece.fingerprint, status: "active" })).status).toBe(200);
    expect(state.audits).toHaveLength(2);
    expect(state.audits[0]).toMatchObject({
      action: "catalog_piece",
      targetKind: "catalog",
      targetId: piece.fingerprint,
    });
  });

  it("refuses a bad request, an unknown piece and anyone outside the team", async () => {
    expect((await post({ fingerprint: "x", status: "retired" })).status).toBe(400);
    expect((await post({ fingerprint: piece.fingerprint, status: "deleted" })).status).toBe(400);
    state.updated = 0;
    expect((await post({ fingerprint: piece.fingerprint, status: "retired" })).status).toBe(404);
    state.admin = false;
    expect((await GET()).status).toBe(403);
    expect((await post({ fingerprint: piece.fingerprint, status: "retired" })).status).toBe(403);
    expect(state.audits).toHaveLength(0);
  });
});
