import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { describeSignatureFailure, verifyStripeEvent } from "./stripe-signature";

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

describe("describeSignatureFailure", () => {
  const now = Math.floor(Date.now() / 1000);

  it("says the header is missing", () => {
    expect(describeSignatureFailure(payload, null, secret, now).reason).toBe("no-header");
  });

  it("says the header has no timestamp or v1 signature", () => {
    expect(describeSignatureFailure(payload, "garbage", secret, now).reason).toBe(
      "malformed-header",
    );
  });

  it("says no signature matches when the secret is another one, and never echoes it", () => {
    const facts = describeSignatureFailure(
      payload,
      header(payload),
      `whsec_${"x".repeat(32)}`,
      now,
    );
    expect(facts.reason).toBe("no-match");
    expect(facts.v1Count).toBe(1);
    expect(facts.bodyBytes).toBe(Buffer.byteLength(payload));
    expect(facts.bodyLivemode).toBe(false);
    expect(JSON.stringify(facts)).not.toContain("x".repeat(8));
    expect(JSON.stringify(facts)).not.toContain("t".repeat(8));
  });

  it("says the timestamp is too old when the signature matches but is stale", () => {
    const old = stripe.webhooks.generateTestHeaderString({
      payload,
      secret,
      timestamp: now - 3600,
    });
    const facts = describeSignatureFailure(payload, old, secret, now);
    expect(facts.reason).toBe("stale-timestamp");
    expect(facts.ageSeconds).toBe(3600);
  });
});
