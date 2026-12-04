import { describe, expect, it, vi } from "vitest";
import { AUDIT_LABELS, auditDetail, recordAdminAction } from "./audit";

function fakeDb(error: { message: string } | null = null) {
  const inserted: unknown[] = [];
  return {
    inserted,
    db: {
      from: (table: string) => ({
        insert: async (row: unknown) => {
          inserted.push({ table, row });
          return { error };
        },
      }),
    },
  };
}

describe("auditDetail", () => {
  it("keeps short enumerations and numbers", () => {
    expect(auditDetail({ state: "retired", days: 7, ok: true })).toEqual({
      state: "retired",
      days: 7,
      ok: true,
    });
  });

  it("never keeps a note, an e-mail, a reason or a long text", () => {
    expect(
      auditDetail({
        note: "cliente pediu",
        reason: "x",
        email: "a@b.c",
        contact: "ze@padaria.com.br",
        long: "a".repeat(61),
        nested: { a: 1 },
        kind: "variant",
      }),
    ).toEqual({ kind: "variant" });
  });
});

describe("recordAdminAction", () => {
  it("writes one row with who, what and on what", async () => {
    const { db, inserted } = fakeDb();
    const ok = await recordAdminAction(db as never, "u1", {
      action: "site_retry",
      targetKind: "site",
      targetId: "s1",
      detail: { note: "segredo", kind: "build" },
    });
    expect(ok).toBe(true);
    expect(inserted).toEqual([
      {
        table: "admin_audit",
        row: {
          admin_id: "u1",
          action: "site_retry",
          target_kind: "site",
          target_id: "s1",
          detail: { kind: "build" },
        },
      },
    ]);
  });

  it("never throws when the write fails, and logs only the action's name", async () => {
    const { db } = fakeDb({ message: "boom with data" });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await recordAdminAction(db as never, "u1", { action: "generation_pause" })).toBe(false);
    expect(log).toHaveBeenCalledWith("admin audit not written: generation_pause");
    log.mockRestore();
  });

  it("has a pt-BR label for every action", () => {
    for (const label of Object.values(AUDIT_LABELS)) expect(label).toMatch(/^[A-ZÀ-Ú]/);
  });
});

describe("detailSummary", () => {
  it("says the stored enumerations in pt-BR", async () => {
    const { detailSummary } = await import("./audit");
    expect(detailSummary({ decision: "approve", status: "awaiting_approval" })).toBe("aprovado");
    expect(detailSummary({ days: 7 })).toBe("7 dias");
    expect(detailSummary({ tipo: "sites", rows: 12, truncated: false })).toBe("sites, 12 linhas");
    expect(detailSummary({ kind: "variant", state: "retired" })).toBe("variante, aposentada");
  });
});
