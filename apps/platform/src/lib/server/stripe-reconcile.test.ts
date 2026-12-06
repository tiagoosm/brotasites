import { describe, expect, it, vi } from "vitest";
import {
  RECONCILE_DAYS,
  type ReconcileDeps,
  type ReconcileRow,
  reconcileStripe,
} from "./stripe-reconcile";

const now = new Date("2026-12-04T12:00:00Z");

function row(overrides: Partial<ReconcileRow> = {}): ReconcileRow {
  return {
    id: "p-1",
    status: "paid",
    amountCents: 29700,
    sessionId: "cs_test_1",
    paymentIntentId: "pi_test_1",
    refundVia: null,
    ...overrides,
  };
}

function deps(rows: ReconcileRow[], overrides: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    listPayments: vi.fn(async () => rows),
    retrieveSession: vi.fn(async () => ({ paymentStatus: "unpaid", amountTotal: 29700 })),
    retrieveCharge: vi.fn(async () => ({ amount: 29700, amountRefunded: 0 })),
    save: vi.fn(async () => ({ opened: 0, resolved: 0 })),
    ...overrides,
  };
}

describe("reconcileStripe", () => {
  it(`reads the key's mode, ${RECONCILE_DAYS} days back`, async () => {
    const d = deps([]);
    await reconcileStripe(d, { now, livemode: true });
    expect(d.listPayments).toHaveBeenCalledWith(
      true,
      new Date(now.getTime() - RECONCILE_DAYS * 86_400_000),
    );
  });

  it("finds nothing when the database and Stripe agree, and still saves the run", async () => {
    const d = deps([
      row(),
      row({ id: "p-2", status: "pending", paymentIntentId: null }),
      row({ id: "p-3", status: "refunded" }),
    ]);
    // p-1 is paid and p-3 refunded at Stripe too.
    vi.mocked(d.retrieveCharge)
      .mockResolvedValueOnce({ amount: 29700, amountRefunded: 0 })
      .mockResolvedValueOnce({ amount: 29700, amountRefunded: 29700 });
    const result = await reconcileStripe(d, { now, livemode: false });
    expect(result).toMatchObject({ checked: 3, found: [], failed: 0 });
    expect(d.save).toHaveBeenCalledWith(["p-1", "p-2", "p-3"], []);
  });

  it("a pending payment Stripe says is paid was not recorded (a webhook lost)", async () => {
    const d = deps([row({ status: "pending", paymentIntentId: null })], {
      retrieveSession: vi.fn(async () => ({ paymentStatus: "paid", amountTotal: 29700 })),
    });
    const result = await reconcileStripe(d, { now, livemode: false });
    expect(result.found).toEqual([{ payment_id: "p-1", problem: "paid_not_recorded" }]);
  });

  it("a paid payment Stripe refunded in full: the refund was not recorded", async () => {
    const d = deps([row()], {
      retrieveCharge: vi.fn(async () => ({ amount: 29700, amountRefunded: 29700 })),
    });
    expect((await reconcileStripe(d, { now, livemode: false })).found).toEqual([
      { payment_id: "p-1", problem: "refund_not_recorded" },
    ]);
  });

  it("a refunded payment Stripe did not refund in full (a failed refund)", async () => {
    const d = deps([row({ status: "refunded" })], {
      retrieveCharge: vi.fn(async () => ({ amount: 29700, amountRefunded: 0 })),
    });
    expect((await reconcileStripe(d, { now, livemode: false })).found).toEqual([
      { payment_id: "p-1", problem: "refund_missing" },
    ]);
  });

  it("a refund the team made another way (recorded by hand) is not flagged as missing", async () => {
    const d = deps([row({ status: "refunded", refundVia: "manual" })], {
      retrieveCharge: vi.fn(async () => ({ amount: 29700, amountRefunded: 0 })),
    });
    expect((await reconcileStripe(d, { now, livemode: false })).found).toEqual([]);
  });

  it("a partial refund at Stripe on a paid payment is a finding", async () => {
    const d = deps([row()], {
      retrieveCharge: vi.fn(async () => ({ amount: 29700, amountRefunded: 10000 })),
    });
    expect((await reconcileStripe(d, { now, livemode: false })).found).toEqual([
      { payment_id: "p-1", problem: "partial_refund" },
    ]);
  });

  it("an amount that differs from Stripe's", async () => {
    const paid = deps([row()], {
      retrieveCharge: vi.fn(async () => ({ amount: 100, amountRefunded: 0 })),
    });
    expect((await reconcileStripe(paid, { now, livemode: false })).found).toEqual([
      { payment_id: "p-1", problem: "amount_mismatch" },
    ]);
    const pending = deps([row({ status: "pending", paymentIntentId: null })], {
      retrieveSession: vi.fn(async () => ({ paymentStatus: "paid", amountTotal: 100 })),
    });
    expect((await reconcileStripe(pending, { now, livemode: false })).found).toEqual([
      { payment_id: "p-1", problem: "amount_mismatch" },
    ]);
  });

  it("a payment Stripe did not answer for is left unchecked, so its findings stay open", async () => {
    const d = deps([row(), row({ id: "p-2" })], {
      retrieveCharge: vi
        .fn()
        .mockRejectedValueOnce(new Error("Stripe down: sk_test_***"))
        .mockResolvedValueOnce({ amount: 29700, amountRefunded: 0 }),
    });
    const result = await reconcileStripe(d, { now, livemode: false });
    expect(result).toMatchObject({ checked: 1, failed: 1 });
    expect(d.save).toHaveBeenCalledWith(["p-2"], []);
    expect(JSON.stringify(result)).not.toContain("sk_");
  });

  it("a paid payment without a PaymentIntent cannot be checked and is left alone", async () => {
    const d = deps([row({ paymentIntentId: null })]);
    const result = await reconcileStripe(d, { now, livemode: false });
    expect(result).toMatchObject({ checked: 0, failed: 0 });
    expect(d.retrieveCharge).not.toHaveBeenCalled();
  });
});
