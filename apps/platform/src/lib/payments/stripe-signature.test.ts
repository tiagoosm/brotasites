import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { verifyStripeEvent } from "./stripe-signature";

const secret = `whsec_${"t".repeat(32)}`;
const stripe = new Stripe(`sk_test_${"k".repeat(24)}`);
const payload = JSON.stringify({
  id: "evt_test_sig",
  object: "event",
  type: "checkout.session.completed",
  livemode: false,
  data: { object: { id: "cs_test_paid" } },
});
const header = (body: string) =>
  stripe.webhooks.generateTestHeaderString({ payload: body, secret });

describe("verifyStripeEvent", () => {
  it("accepts the raw body Stripe signed", () => {
    expect(verifyStripeEvent(stripe, payload, header(payload), secret)?.id).toBe("evt_test_sig");
  });

  it("refuses a body changed after signing, even by one character", () => {
    const changed = payload.replace("cs_test_paid", "cs_test_paie");
    expect(verifyStripeEvent(stripe, changed, header(payload), secret)).toBeNull();
  });

  it("refuses a missing signature, another secret, or a re-serialized body", () => {
    expect(verifyStripeEvent(stripe, payload, null, secret)).toBeNull();
    expect(
      verifyStripeEvent(stripe, payload, header(payload), `whsec_${"x".repeat(32)}`),
    ).toBeNull();
    const reformatted = JSON.stringify(JSON.parse(payload), null, 2);
    expect(verifyStripeEvent(stripe, reformatted, header(payload), secret)).toBeNull();
  });
});
