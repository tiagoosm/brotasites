import { describe, expect, it, vi } from "vitest";
import {
  PIX_REFUND_DAYS,
  type RefundDeps,
  type RefundRequestRow,
  refundErrors,
  refundOnStripe,
  refusalKind,
} from "./stripe-refund";

const requestId = "33333333-3333-4333-8333-333333333333";
const adminId = "44444444-4444-4444-8444-444444444444";
const now = new Date("2026-12-04T12:00:00Z");
const input = { requestId, adminId, now, livemode: false };

function row(overrides: Partial<RefundRequestRow> = {}): RefundRequestRow {
  return {
    id: requestId,
    status: "requested",
    amountCents: 29700,
    provider: "stripe",
    paymentStatus: "paid",
    paymentIntentId: "pi_test_123",
    livemode: false,
    method: "card",
    paidAt: "2026-12-01T12:00:00Z",
    ...overrides,
  };
}

function deps(overrides: Partial<RefundDeps> = {}): RefundDeps {
  return {
    loadRequest: vi.fn(async () => row()),
    createRefund: vi.fn(async () => ({ id: "re_test_1", status: "succeeded" })),
    markRefunded: vi.fn(async () => ({ changed: true })),
    ...overrides,
  };
}

describe("refundOnStripe", () => {
  it("refunds the full amount once, keyed by the request, and marks it refunded", async () => {
    const d = deps();
    const result = await refundOnStripe(d, input);
    expect(result).toEqual({ ok: true, refundId: "re_test_1", state: "succeeded", changed: true });
    expect(d.createRefund).toHaveBeenCalledWith({
      paymentIntentId: "pi_test_123",
      amountCents: 29700,
      requestId,
      idempotencyKey: `refund-request-${requestId}`,
    });
    expect(d.markRefunded).toHaveBeenCalledWith(
      requestId,
      adminId,
      "Reembolso na Stripe: re_test_1",
    );
  });

  it("a refund still on its way (pending, waiting for the client's bank) is recorded and says so", async () => {
    for (const status of ["pending", "requires_action"] as const) {
      const d = deps({ createRefund: vi.fn(async () => ({ id: "re_test_2", status })) });
      const result = await refundOnStripe(d, input);
      expect(result).toMatchObject({ ok: true, state: status });
      expect(d.markRefunded).toHaveBeenCalledWith(
        requestId,
        adminId,
        "Reembolso na Stripe: re_test_2 (em processamento)",
      );
    }
  });

  it("a refund Stripe failed or cancelled changes nothing", async () => {
    for (const status of ["failed", "canceled"] as const) {
      const d = deps({ createRefund: vi.fn(async () => ({ id: "re_x", status })) });
      expect(await refundOnStripe(d, input)).toEqual({
        ok: false,
        status: 502,
        error: refundErrors.refused,
      });
      expect(d.markRefunded).not.toHaveBeenCalled();
    }
  });

  it("Stripe not answering is uncertain: it says to check Stripe first, never passes its message on", async () => {
    const d = deps({
      createRefund: vi.fn(async () => {
        throw new Error("Invalid API Key provided: sk_test_***");
      }),
    });
    const result = await refundOnStripe(d, input);
    expect(result).toEqual({ ok: false, status: 502, error: refundErrors.uncertain });
    expect(refundErrors.uncertain).toMatch(/painel da Stripe/);
    expect(JSON.stringify(result)).not.toContain("sk_");
    expect(d.markRefunded).not.toHaveBeenCalled();
    const busy = deps({ createRefund: vi.fn(async () => ({ refused: "uncertain" as const })) });
    expect(await refundOnStripe(busy, input)).toEqual({
      ok: false,
      status: 502,
      error: refundErrors.uncertain,
    });
  });

  it("a request Stripe refuses outright changes nothing and says so", async () => {
    const d = deps({ createRefund: vi.fn(async () => ({ refused: "refused" as const })) });
    expect(await refundOnStripe(d, input)).toEqual({
      ok: false,
      status: 502,
      error: refundErrors.refused,
    });
    expect(d.markRefunded).not.toHaveBeenCalled();
  });

  it("a charge Stripe already refunded (in its dashboard) is recorded, not refunded again", async () => {
    const d = deps({
      createRefund: vi.fn(async () => ({ refused: "already_refunded" as const })),
    });
    expect(await refundOnStripe(d, input)).toEqual({
      ok: true,
      refundId: null,
      state: "already",
      changed: true,
    });
    expect(d.markRefunded).toHaveBeenCalledWith(
      requestId,
      adminId,
      "Já estava reembolsado na Stripe.",
    );
  });

  it("an unknown request is not found", async () => {
    const d = deps({ loadRequest: vi.fn(async () => null) });
    expect(await refundOnStripe(d, input)).toMatchObject({ ok: false, status: 404 });
  });

  it("a request already refunded asks Stripe nothing", async () => {
    const d = deps({ loadRequest: vi.fn(async () => row({ status: "refunded" })) });
    expect(await refundOnStripe(d, input)).toEqual({
      ok: true,
      refundId: null,
      state: "already",
      changed: false,
    });
    expect(d.createRefund).not.toHaveBeenCalled();
  });

  it("refuses a payment that is not Stripe's or has no PaymentIntent", async () => {
    for (const patch of [{ provider: "stub" }, { paymentIntentId: null }]) {
      const d = deps({ loadRequest: vi.fn(async () => row(patch)) });
      expect(await refundOnStripe(d, input)).toEqual({
        ok: false,
        status: 409,
        error: refundErrors.notStripe,
      });
      expect(d.createRefund).not.toHaveBeenCalled();
    }
  });

  it("refuses a payment of the other mode (test versus live key)", async () => {
    const d = deps({ loadRequest: vi.fn(async () => row({ livemode: true })) });
    expect(await refundOnStripe(d, input)).toEqual({
      ok: false,
      status: 409,
      error: refundErrors.otherMode,
    });
    expect(d.createRefund).not.toHaveBeenCalled();
  });

  it("refuses a payment that was never paid", async () => {
    const d = deps({ loadRequest: vi.fn(async () => row({ paymentStatus: "pending" })) });
    expect(await refundOnStripe(d, input)).toMatchObject({ ok: false, status: 409 });
    expect(d.createRefund).not.toHaveBeenCalled();
  });

  it(`a Pix is refunded only within ${PIX_REFUND_DAYS} days of the payment`, async () => {
    const day = 86_400_000;
    const inside = new Date(now.getTime() - (PIX_REFUND_DAYS * day - 60_000)).toISOString();
    const outside = new Date(now.getTime() - (PIX_REFUND_DAYS * day + 60_000)).toISOString();
    const ok = deps({ loadRequest: vi.fn(async () => row({ method: "pix", paidAt: inside })) });
    expect(await refundOnStripe(ok, input)).toMatchObject({ ok: true });
    const late = deps({ loadRequest: vi.fn(async () => row({ method: "pix", paidAt: outside })) });
    expect(await refundOnStripe(late, input)).toEqual({
      ok: false,
      status: 409,
      error: refundErrors.pixTooOld,
    });
    expect(late.createRefund).not.toHaveBeenCalled();
    // A card has no such window here.
    const card = deps({ loadRequest: vi.fn(async () => row({ method: "card", paidAt: outside })) });
    expect(await refundOnStripe(card, input)).toMatchObject({ ok: true });
  });

  it("a database failure after Stripe refunded says to retry (the key keeps it single)", async () => {
    const d = deps({
      markRefunded: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    expect(await refundOnStripe(d, input)).toEqual({
      ok: false,
      status: 503,
      error: refundErrors.notRecorded,
    });
  });
});

describe("refusalKind", () => {
  it("tells an outright refusal from an uncertain answer, by type and code only", () => {
    expect(
      refusalKind({ type: "StripeInvalidRequestError", code: "charge_already_refunded" }),
    ).toBe("already_refunded");
    expect(refusalKind({ type: "StripeInvalidRequestError", code: "idempotency_key_in_use" })).toBe(
      "uncertain",
    );
    expect(refusalKind({ type: "StripeInvalidRequestError", code: "resource_missing" })).toBe(
      "refused",
    );
    expect(refusalKind({ type: "StripeConnectionError" })).toBe("uncertain");
    expect(refusalKind({ type: "StripeAPIError" })).toBe("uncertain");
    expect(refusalKind(new Error("boom"))).toBe("uncertain");
  });
});
