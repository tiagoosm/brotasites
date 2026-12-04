import { describe, expect, it, vi } from "vitest";
import { paymentProvider } from "./payments";
import {
  type CheckoutDeps,
  type CheckoutPaymentRow,
  createOrReuseCheckout,
  type StripeSessionView,
} from "./stripe";

const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const paymentId = "11111111-1111-4111-8111-111111111111";
const siteId = "22222222-2222-4222-8222-222222222222";
const now = new Date("2026-12-04T12:00:00Z");
const input = {
  paymentId,
  userId: owner,
  email: "cliente@exemplo.com.br",
  platformUrl: "https://brotasites.com.br",
  now,
};

function row(overrides: Partial<CheckoutPaymentRow> = {}): CheckoutPaymentRow {
  return {
    id: paymentId,
    siteId,
    ownerId: owner,
    provider: "stripe",
    status: "pending",
    plan: "completo",
    amountCents: 29700,
    stripeSessionId: null,
    checkoutAttempt: 0,
    ...overrides,
  };
}

function deps(
  payment: CheckoutPaymentRow | null,
  sessions: Record<string, StripeSessionView> = {},
) {
  return {
    loadPayment: vi.fn(async () => payment),
    otherOpenSessions: vi.fn(async () => [] as string[]),
    retrieveSession: vi.fn(async (id: string) => sessions[id] ?? null),
    expireSession: vi.fn(async () => {}),
    createSession: vi.fn(async () => ({
      id: "cs_test_new",
      url: "https://checkout.stripe.com/c/pay/cs_test_new",
      expiresAt: Math.floor(now.getTime() / 1000) + 3600,
      livemode: false,
    })),
    recordCheckout: vi.fn(async () => {}),
  } satisfies CheckoutDeps;
}

describe("paymentProvider", () => {
  it("offers the test payment only outside production", () => {
    expect(paymentProvider({ PAYMENTS_MODE: "stub" })?.id).toBe("stub");
    expect(paymentProvider({ PAYMENTS_MODE: "stub", VERCEL_ENV: "production" })).toBeNull();
  });

  it("uses Stripe with PAYMENTS_MODE=stripe, and nothing otherwise", () => {
    expect(paymentProvider({ PAYMENTS_MODE: "stripe", VERCEL_ENV: "production" })?.id).toBe(
      "stripe",
    );
    expect(paymentProvider({ PAYMENTS_MODE: "asaas" })).toBeNull();
    expect(paymentProvider({})).toBeNull();
  });
});

describe("createOrReuseCheckout", () => {
  it("answers 404 for a payment that is missing or someone else's", async () => {
    expect(await createOrReuseCheckout(deps(null), input)).toMatchObject({
      ok: false,
      status: 404,
    });
    const theirs = deps(row({ ownerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }));
    expect(await createOrReuseCheckout(theirs, input)).toMatchObject({ ok: false, status: 404 });
    expect(theirs.createSession).not.toHaveBeenCalled();
  });

  it("refuses a payment that is not a pending Stripe payment", async () => {
    for (const payment of [
      row({ status: "paid" }),
      row({ status: "refunded" }),
      row({ provider: "stub" }),
    ]) {
      const d = deps(payment);
      expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: false, status: 409 });
      expect(d.createSession).not.toHaveBeenCalled();
    }
  });

  it("charges the amount and plan recorded on the payment", async () => {
    const d = deps(row({ plan: "premium", amountCents: 49700 }));
    const result = await createOrReuseCheckout(d, input);
    expect(result).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_new" });
    const [params, key] = d.createSession.mock.calls[0] as unknown as [
      { line_items: { price_data: { unit_amount: number } }[]; metadata: { plan: string } },
      string,
    ];
    expect(params.line_items[0]?.price_data.unit_amount).toBe(49700);
    expect(params.metadata.plan).toBe("premium");
    expect(key).toBe(`checkout-${paymentId}-1`);
    expect(d.recordCheckout).toHaveBeenCalledWith(
      paymentId,
      "cs_test_new",
      new Date((Math.floor(now.getTime() / 1000) + 3600) * 1000),
      false,
    );
  });

  it("reuses the open session, so a double click creates one session", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_open", checkoutAttempt: 1 }), {
      cs_test_open: { status: "open", url: "https://checkout.stripe.com/c/pay/cs_test_open" },
    });
    expect(await createOrReuseCheckout(d, input)).toEqual({
      ok: true,
      url: "https://checkout.stripe.com/c/pay/cs_test_open",
    });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("opens a new session, with a new idempotency key, after the last one expired", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_old", checkoutAttempt: 2 }), {
      cs_test_old: { status: "expired", url: null },
    });
    expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: true });
    const call = d.createSession.mock.calls[0] as unknown as [unknown, string];
    expect(call[1]).toBe(`checkout-${paymentId}-3`);
  });

  it("never opens a second session while a Pix of this payment waits to be paid", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_pix", checkoutAttempt: 1 }), {
      cs_test_pix: { status: "complete", url: null },
    });
    expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: false, status: 409 });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("expires the open sessions of the site's other pending payments (a plan switch)", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_plan"]);
    await createOrReuseCheckout(d, input);
    expect(d.otherOpenSessions).toHaveBeenCalledWith(siteId, paymentId);
    expect(d.expireSession).toHaveBeenCalledWith("cs_test_old_plan");
  });

  it("answers 503 in Portuguese when Stripe fails, without its message", async () => {
    const d = deps(row());
    d.createSession.mockRejectedValue(new Error("Invalid API Key provided: sk_test_123"));
    const result = await createOrReuseCheckout(d, input);
    expect(result).toMatchObject({ ok: false, status: 503 });
    expect(JSON.stringify(result)).not.toContain("sk_test");
    expect(d.recordCheckout).not.toHaveBeenCalled();
  });
});
