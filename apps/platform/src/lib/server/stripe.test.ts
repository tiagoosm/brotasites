import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { planAmountCents } from "@/config/pricing";
import { paymentProvider } from "./payments";
import {
  type CheckoutDeps,
  type CheckoutPaymentRow,
  checkoutErrors,
  createOrReuseCheckout,
  expireOtherCheckouts,
  pixInstructions,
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
  livemode: false,
};
const startedAt = new Date("2026-12-04T11:58:00Z");

function row(overrides: Partial<CheckoutPaymentRow> = {}): CheckoutPaymentRow {
  return {
    id: paymentId,
    siteId,
    ownerId: owner,
    provider: "stripe",
    status: "pending",
    plan: "completo",
    purpose: "publish",
    amountCents: planAmountCents("completo"),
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
    expireSession: vi.fn(async (): Promise<"expired" | "complete"> => "expired"),
    beginCheckout: vi.fn(async () => ({
      attempt: (payment?.checkoutAttempt ?? 0) + 1,
      startedAt,
    })),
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
    const d = deps(row({ plan: "premium", amountCents: planAmountCents("premium") }));
    const result = await createOrReuseCheckout(d, input);
    expect(result).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_new" });
    const [params, key] = d.createSession.mock.calls[0] as unknown as [
      { line_items: { price_data: { unit_amount: number } }[]; metadata: { plan: string } },
      string,
    ];
    expect(params.line_items[0]?.price_data.unit_amount).toBe(planAmountCents("premium"));
    expect(params.metadata.plan).toBe("premium");
    expect(key).toBe(`checkout-${paymentId}-1`);
    expect(d.beginCheckout).toHaveBeenCalledWith(paymentId, now, null);
    expect(d.recordCheckout).toHaveBeenCalledWith(
      paymentId,
      "cs_test_new",
      new Date((Math.floor(now.getTime() / 1000) + 3600) * 1000),
      false,
    );
  });

  it("refuses a publishing payment recorded at another price than the plan's today (E58)", async () => {
    // A pending row from before a price change (the test price set or reverted): opening it, or
    // its old open session, would charge the old amount.
    const stale = planAmountCents("completo") + 100;
    for (const stripeSessionId of [null, "cs_test_open"]) {
      const d = deps(row({ amountCents: stale, stripeSessionId }), {
        cs_test_open: {
          status: "open",
          url: "https://checkout.stripe.com/c/pay/cs_test_open",
          paymentStatus: "unpaid",
        },
      });
      expect(await createOrReuseCheckout(d, input)).toEqual({
        ok: false,
        status: 409,
        error: checkoutErrors.priceChanged,
      });
      expect(d.createSession).not.toHaveBeenCalled();
    }
  });

  it("reuses the open session, so a double click creates one session", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_open", checkoutAttempt: 1 }), {
      cs_test_open: {
        status: "open",
        paymentStatus: "unpaid",
        url: "https://checkout.stripe.com/c/pay/cs_test_open",
      },
    });
    expect(await createOrReuseCheckout(d, input)).toEqual({
      ok: true,
      url: "https://checkout.stripe.com/c/pay/cs_test_open",
    });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("opens a new session, with a new idempotency key, after the last one expired", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_old", checkoutAttempt: 2 }), {
      cs_test_old: { status: "expired", paymentStatus: "unpaid", url: null },
    });
    expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: true });
    const call = d.createSession.mock.calls[0] as unknown as [unknown, string];
    expect(call[1]).toBe(`checkout-${paymentId}-3`);
  });

  it("never opens a second session while a Pix of this payment waits to be paid", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_pix", checkoutAttempt: 1 }), {
      cs_test_pix: { status: "complete", paymentStatus: "unpaid", url: null },
    });
    expect(await createOrReuseCheckout(d, input)).toEqual({
      ok: false,
      status: 409,
      error: checkoutErrors.pixWaiting,
    });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("tells a client whose card went through that the payment is being confirmed", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_card", checkoutAttempt: 1 }), {
      cs_test_card: { status: "complete", paymentStatus: "paid", url: null },
    });
    expect(await createOrReuseCheckout(d, input)).toEqual({
      ok: false,
      status: 409,
      error: checkoutErrors.confirming,
    });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("refuses a failed payment, as any payment that is not pending", async () => {
    const d = deps(row({ status: "failed" }));
    expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: false, status: 409 });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("derives the session's expiry from the claimed start, so a retry sends the same request", async () => {
    const d = deps(row());
    await createOrReuseCheckout(d, input);
    const [params] = d.createSession.mock.calls[0] as unknown as [{ expires_at: number }];
    expect(params.expires_at).toBe(Math.floor(startedAt.getTime() / 1000) + 3600);
  });

  it("retries a checkout whose session was not recorded with the same key and request", async () => {
    const d = deps(row());
    d.recordCheckout.mockRejectedValueOnce(new Error("db blip"));
    expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: false, status: 503 });
    expect(
      await createOrReuseCheckout(d, { ...input, now: new Date(now.getTime() + 5000) }),
    ).toMatchObject({ ok: true });
    const [first, second] = d.createSession.mock.calls as unknown as [unknown, string][];
    expect(second?.[1]).toBe(first?.[1]);
    expect(JSON.stringify(second?.[0])).toBe(JSON.stringify(first?.[0]));
  });

  it("starts over once when another click recorded a session first", async () => {
    const d = deps(row());
    const recorded = row({ stripeSessionId: "cs_test_other", checkoutAttempt: 1 });
    d.loadPayment.mockResolvedValueOnce(row()).mockResolvedValueOnce(recorded);
    d.beginCheckout.mockRejectedValueOnce(new Error("checkout_changed"));
    d.retrieveSession.mockResolvedValue({
      status: "open",
      paymentStatus: "unpaid",
      url: "https://checkout.stripe.com/c/pay/cs_test_other",
    });
    expect(await createOrReuseCheckout(d, input)).toEqual({
      ok: true,
      url: "https://checkout.stripe.com/c/pay/cs_test_other",
    });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("ignores a stored session from the other Stripe mode (test vs live)", async () => {
    const d = deps(row({ stripeSessionId: "cs_test_old", checkoutAttempt: 1 }));
    const live = { ...input, livemode: true };
    d.createSession.mockResolvedValue({
      id: "cs_live_new",
      url: "https://checkout.stripe.com/c/pay/cs_live_new",
      expiresAt: 1,
      livemode: true,
    });
    expect(await createOrReuseCheckout(d, live)).toMatchObject({ ok: true });
    expect(d.retrieveSession).not.toHaveBeenCalled();
  });

  it("never records a session whose mode differs from the key's", async () => {
    const d = deps(row());
    const result = await createOrReuseCheckout(d, { ...input, livemode: true });
    expect(result).toMatchObject({ ok: false, status: 503 });
    expect(d.recordCheckout).not.toHaveBeenCalled();
  });

  it("refuses to open a new plan while the old plan's Pix waits to be paid", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_pix"]);
    d.expireSession.mockResolvedValue("complete");
    expect(await createOrReuseCheckout(d, input)).toEqual({
      ok: false,
      status: 409,
      error: checkoutErrors.otherPixWaiting,
    });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("opens nothing when the old plan's session could not be expired", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_plan"]);
    d.expireSession.mockRejectedValue(new Error("rate limited"));
    expect(await createOrReuseCheckout(d, input)).toMatchObject({ ok: false, status: 503 });
    expect(d.createSession).not.toHaveBeenCalled();
  });

  it("expires the open sessions of the site's other pending payments (a plan switch)", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_plan"]);
    await createOrReuseCheckout(d, input);
    expect(d.otherOpenSessions).toHaveBeenCalledWith(siteId, paymentId, "publish");
    expect(d.expireSession).toHaveBeenCalledWith("cs_test_old_plan");
  });

  it("opens a renewal's session for the renewal, leaving the publishing's alone (E54)", async () => {
    const d = deps(row({ purpose: "renewal", amountCents: 14900 }));
    await createOrReuseCheckout(d, { ...input, purpose: "renewal" });
    expect(d.otherOpenSessions).toHaveBeenCalledWith(siteId, paymentId, "renewal");
    const [params] = d.createSession.mock.calls[0] as unknown as [
      Stripe.Checkout.SessionCreateParams,
    ];
    expect(params.metadata).toMatchObject({ purpose: "renewal" });
    expect(params.line_items?.[0]?.price_data?.unit_amount).toBe(14900);
  });

  it("opens only what the caller came for: a renewal never through the publishing's route", async () => {
    const d = deps(row({ purpose: "renewal", amountCents: 14900 }));
    expect(await createOrReuseCheckout(d, { ...input, purpose: "publish" })).toEqual({
      ok: false,
      status: 404,
      error: checkoutErrors.notFound,
    });
    expect(d.createSession).not.toHaveBeenCalled();
    const publish = deps(row());
    expect((await createOrReuseCheckout(publish, { ...input, purpose: "renewal" })).ok).toBe(false);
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

describe("expireOtherCheckouts (the plan switch, in the approve route)", () => {
  it("expires the open sessions of the site's other pending payments of the key's mode", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_plan", "cs_live_other_mode"]);
    expect(await expireOtherCheckouts(d, siteId, paymentId, false)).toBe("expired");
    // The approve route's plan switch: publishing payments only.
    expect(d.otherOpenSessions).toHaveBeenCalledWith(siteId, paymentId, "publish");
    expect(d.expireSession).toHaveBeenCalledTimes(1);
    expect(d.expireSession).toHaveBeenCalledWith("cs_test_old_plan");
  });

  it("says when the old plan's Pix waits to be paid", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_pix"]);
    d.expireSession.mockResolvedValue("complete");
    expect(await expireOtherCheckouts(d, siteId, paymentId, false)).toBe("pix_waiting");
  });

  it("lets Stripe's failure through, so the caller decides", async () => {
    const d = deps(row());
    d.otherOpenSessions.mockResolvedValue(["cs_test_old_plan"]);
    d.expireSession.mockRejectedValue(new Error("down"));
    await expect(expireOtherCheckouts(d, siteId, paymentId, false)).rejects.toThrow("down");
  });
});

describe("pixInstructions (the Pix code again, after the tab closed)", () => {
  const pixDeps = (payment: CheckoutPaymentRow | null, url: string | null) => ({
    loadPayment: vi.fn(async () => payment),
    pixInstructionsUrl: vi.fn(async () => url),
  });
  const waiting = row({ stripeSessionId: "cs_test_pix" });
  const stripeUrl = "https://payments.stripe.com/pix/instructions/abc";

  it("answers Stripe's own page with the code, for the owner", async () => {
    const d = pixDeps(waiting, stripeUrl);
    expect(await pixInstructions(d, input)).toEqual({ ok: true, url: stripeUrl });
    expect(d.pixInstructionsUrl).toHaveBeenCalledWith("cs_test_pix");
  });

  it("answers 404 to anyone but the owner", async () => {
    const d = pixDeps(row({ stripeSessionId: "cs_test_pix", ownerId: siteId }), stripeUrl);
    expect(await pixInstructions(d, input)).toMatchObject({ ok: false, status: 404 });
    expect(d.pixInstructionsUrl).not.toHaveBeenCalled();
  });

  it("answers 409 when no Pix waits (not pending, no session, other mode, no code)", async () => {
    for (const payment of [
      row({ stripeSessionId: "cs_test_pix", status: "paid" }),
      row(),
      row({ stripeSessionId: "cs_live_pix" }),
    ]) {
      expect(await pixInstructions(pixDeps(payment, stripeUrl), input)).toMatchObject({
        ok: false,
        status: 409,
      });
    }
    expect(await pixInstructions(pixDeps(waiting, null), input)).toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it("never sends the client anywhere but Stripe over https", async () => {
    for (const url of [
      "http://payments.stripe.com/x",
      "https://evil.example/x",
      "https://stripe.com.evil.example/x",
      "javascript:alert(1)",
    ]) {
      expect(await pixInstructions(pixDeps(waiting, url), input)).toMatchObject({
        ok: false,
        status: 409,
      });
    }
  });

  it("answers 503 without Stripe's message when Stripe fails", async () => {
    const d = pixDeps(waiting, null);
    d.pixInstructionsUrl.mockRejectedValue(new Error("Invalid API Key provided: sk_test_1"));
    const result = await pixInstructions(d, input);
    expect(result).toMatchObject({ ok: false, status: 503 });
    expect(JSON.stringify(result)).not.toContain("sk_test");
  });
});
