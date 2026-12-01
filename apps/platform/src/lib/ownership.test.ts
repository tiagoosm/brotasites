import { describe, expect, it } from "vitest";
import { brazilDate, exportRefusal, ownership } from "./ownership";

// E50: the copy opens only after the 7 guarantee days, and only in the plans that include it.

const paidAt = "2026-12-05T02:30:00Z"; // 23:30 of 04/12 in Brasília.

describe("ownership", () => {
  it("opens the copy exactly 7 days after the payment, not a second before", () => {
    const opens = new Date("2026-12-12T02:30:00Z");
    expect(ownership("completo", paidAt, new Date(opens.getTime() - 1000)).kind).toBe("waiting");
    expect(ownership("completo", paidAt, opens).kind).toBe("ready");
    expect(ownership("premium", paidAt, new Date(opens.getTime() + 1000)).kind).toBe("ready");
  });

  it("says the day it opens in Brasília's calendar", () => {
    const state = ownership("completo", paidAt, new Date("2026-12-06T12:00:00Z"));
    // 02:30 UTC of 12/12 is still 11/12 in Brasília.
    expect(state.kind === "waiting" && brazilDate(state.ownedFrom)).toBe("11/12/2026");
    expect(exportRefusal(state)).toBe(
      "A cópia fica disponível a partir de 11/12/2026, depois dos 7 dias de garantia.",
    );
  });

  it("never offers a copy on the Essencial plan, without suggesting a payment is missing", () => {
    const before = ownership("essencial", paidAt, new Date("2026-12-06T12:00:00Z"));
    const after = ownership("essencial", paidAt, new Date("2027-01-06T12:00:00Z"));
    expect(before).toMatchObject({ kind: "no-copy", owned: false });
    expect(after).toMatchObject({ kind: "no-copy", owned: true });
    expect(exportRefusal(after)).not.toMatch(/pagamento|pagar/);
  });

  it("needs a confirmed payment; old payments count as Completo", () => {
    expect(ownership("completo", null).kind).toBe("not-paid");
    expect(exportRefusal(ownership(null, null))).toBe(
      "O download fica disponível depois do pagamento.",
    );
    expect(ownership(null, paidAt, new Date("2027-01-01T00:00:00Z")).kind).toBe("ready");
    expect(
      exportRefusal(ownership("completo", paidAt, new Date("2027-01-01T00:00:00Z"))),
    ).toBeNull();
  });
});
