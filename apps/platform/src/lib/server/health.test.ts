import { describe, expect, it } from "vitest";
import { auditRow, who } from "./health";

describe("audit rows", () => {
  it("names the member as Você or by a short id, never by e-mail", () => {
    expect(who("t1", "t1")).toBe("Você");
    expect(who("0123456789abcdef", "t1")).toBe("Equipe (01234567)");
    expect(who(null, "t1")).toBe("Conta removida");
  });

  it("labels each action in pt-BR and keeps an unknown one as is", () => {
    const base = { id: 1, admin_id: "t1", created_at: "2026-12-04T10:00:00Z", detail: {} };
    expect(auditRow({ ...base, action: "generation_pause" }, "t1").label).toBe("Geração pausada");
    expect(auditRow({ ...base, action: "old_thing" }, "t1").label).toBe("old_thing");
  });
});
