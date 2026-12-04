import { describe, expect, it } from "vitest";
import { type PaymentRowView, paymentView } from "./payment-view";

const now = new Date("2026-12-04T12:00:00Z");
const row = (patch: Partial<PaymentRowView> = {}): PaymentRowView => ({
  status: "pending",
  provider: "stripe",
  method: null,
  expiresAt: null,
  failureReason: null,
  ...patch,
});

describe("paymentView", () => {
  it("a pending payment with nothing else is ready to pay", () => {
    expect(paymentView(row(), null, now)).toEqual({ kind: "ready" });
  });

  it("only the row says paid: coming back with volta=ok is still confirming", () => {
    expect(paymentView(row(), "ok", now)).toEqual({ kind: "confirming" });
    expect(paymentView(row({ status: "paid" }), "ok", now)).toEqual({ kind: "paid" });
    expect(paymentView(row({ status: "paid" }), null, now)).toEqual({ kind: "paid" });
  });

  it("refunded and other closed statuses are closed", () => {
    expect(paymentView(row({ status: "refunded" }), null, now)).toEqual({ kind: "refunded" });
    expect(paymentView(row({ status: "failed" }), "ok", now)).toEqual({ kind: "closed" });
  });

  it("a Pix with a code still valid waits, whatever volta says", () => {
    const expiresAt = "2026-12-04T13:00:00Z";
    for (const volta of [null, "ok", "cancelado"]) {
      expect(paymentView(row({ method: "pix", expiresAt }), volta, now)).toEqual({
        kind: "pix_waiting",
        expiresAt: new Date(expiresAt),
        method: "pix",
      });
    }
    expect(paymentView(row({ method: "boleto", expiresAt }), null, now)).toMatchObject({
      kind: "pix_waiting",
      method: "boleto",
    });
  });

  it("a Pix whose code passed its expiry is not waiting any more (the webhook will reopen it)", () => {
    expect(
      paymentView(row({ method: "pix", expiresAt: "2026-12-04T11:59:00Z" }), null, now),
    ).toEqual({ kind: "confirming" });
  });

  it("a Pix or boleto without a known expiry still waits to be paid (no date shown)", () => {
    expect(paymentView(row({ method: "pix" }), "ok", now)).toEqual({
      kind: "pix_waiting",
      expiresAt: null,
      method: "pix",
    });
    expect(paymentView(row({ method: "boleto" }), null, now)).toEqual({
      kind: "pix_waiting",
      expiresAt: null,
      method: "boleto",
    });
  });

  it("an attempt that ended unpaid offers to try again, with its reason", () => {
    for (const reason of ["pix_expired", "boleto_expired", "session_expired"] as const) {
      expect(paymentView(row({ failureReason: reason }), "ok", now)).toEqual({
        kind: "expired",
        reason,
      });
    }
  });

  it("an unknown failure reason reads as a session that ended", () => {
    expect(paymentView(row({ failureReason: "something" }), null, now)).toEqual({
      kind: "expired",
      reason: "session_expired",
    });
  });

  it("coming back with volta=cancelado says nothing was charged", () => {
    expect(paymentView(row(), "cancelado", now)).toEqual({ kind: "cancelled" });
  });

  it("an unknown volta is ignored", () => {
    expect(paymentView(row(), "pago", now)).toEqual({ kind: "ready" });
  });

  it("a test payment (stub) is ready or paid, never waiting on Stripe", () => {
    expect(paymentView(row({ provider: "stub" }), "ok", now)).toEqual({ kind: "ready" });
    expect(paymentView(row({ provider: "stub", status: "paid" }), null, now)).toEqual({
      kind: "paid",
    });
  });
});

describe("pollDelayMs", () => {
  it("polls every 4 s for 2 minutes, then every 15 s", async () => {
    const { pollDelayMs } = await import("./payment-view");
    expect(pollDelayMs(0)).toBe(4000);
    expect(pollDelayMs(119_000)).toBe(4000);
    expect(pollDelayMs(120_000)).toBe(15000);
  });
});
