import { describe, expect, it, vi } from "vitest";
import {
  event,
  paymentId,
  rawCharge,
  rawDispute,
  rawPixWaiting,
  rawSession,
} from "./__fixtures__/stripe";
import {
  chargeFacts,
  disputeFacts,
  processStripeEvent,
  sessionFacts,
  type WebhookDeps,
} from "./stripe-webhook";

function deps(session: ReturnType<typeof rawSession> = rawSession()) {
  return {
    claimEvent: vi.fn(async () => true),
    finishEvent: vi.fn(async () => {}),
    retrieveSession: vi.fn(async () => sessionFacts(session)),
    retrieveCharge: vi.fn(async () => chargeFacts(rawCharge)),
    retrieveDispute: vi.fn(async () => disputeFacts(rawDispute)),
    settle: vi.fn(async () => ({ result: "paid", jobId: "job-1" }) as Record<string, unknown>),
    refunded: vi.fn(async () => ({ result: "refunded" }) as Record<string, unknown>),
    disputed: vi.fn(async () => ({ result: "disputed" }) as Record<string, unknown>),
    disputeClosed: vi.fn(async () => ({ result: "closed" }) as Record<string, unknown>),
    triggerJob: vi.fn(async () => {}),
    afterPaid: vi.fn(async () => {}),
  } satisfies WebhookDeps;
}

describe("sessionFacts", () => {
  it("reads a paid card session, with Stripe's fee and the net amount", () => {
    expect(sessionFacts(rawSession())).toMatchObject({
      id: "cs_test_paid",
      paymentId,
      paymentStatus: "paid",
      amountTotal: 29700,
      currency: "brl",
      livemode: false,
      paymentIntentId: "pi_test_paid",
      method: "card",
      feeCents: 1188,
      netCents: 28512,
    });
  });

  it("reads a waiting Pix: the method and the code's own expiry", () => {
    expect(sessionFacts(rawPixWaiting())).toMatchObject({
      paymentStatus: "unpaid",
      method: "pix",
      feeCents: null,
      pixExpiresAt: new Date(1796400000 * 1000),
    });
  });

  it("trusts no payment id unless the reference and the metadata agree", () => {
    expect(sessionFacts(rawSession({ client_reference_id: "not-a-uuid" })).paymentId).toBeNull();
    const other = rawSession({ metadata: { payment_id: "33333333-3333-4333-8333-333333333333" } });
    expect(sessionFacts(other).paymentId).toBeNull();
  });
});

describe("processStripeEvent", () => {
  it("marks a paid session paid, from the re-fetched session, and starts publishing", async () => {
    const d = deps();
    const result = await processStripeEvent(
      d,
      event("checkout.session.completed", "cs_test_paid"),
      false,
    );
    expect(result.status).toBe(200);
    expect(d.retrieveSession).toHaveBeenCalledWith("cs_test_paid");
    expect(d.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentId,
        sessionId: "cs_test_paid",
        outcome: "paid",
        amountCents: 29700,
        currency: "brl",
        paymentIntentId: "pi_test_paid",
        method: "card",
        feeCents: 1188,
        netCents: 28512,
      }),
    );
    expect(d.triggerJob).toHaveBeenCalledWith("job-1");
    expect(d.finishEvent).toHaveBeenCalledWith(expect.stringMatching(/^evt_/), true, null);
  });

  it("does nothing for an event already processed", async () => {
    const d = deps();
    d.claimEvent.mockResolvedValue(false);
    const result = await processStripeEvent(
      d,
      event("checkout.session.completed", "cs_test_paid"),
      false,
    );
    expect(result.status).toBe(200);
    expect(d.retrieveSession).not.toHaveBeenCalled();
    expect(d.settle).not.toHaveBeenCalled();
  });

  it("ignores an event of the other mode, without touching the ledger", async () => {
    const d = deps();
    const live = event("checkout.session.completed", "cs_live_x", { livemode: true });
    expect((await processStripeEvent(d, live, false)).status).toBe(200);
    expect(d.claimEvent).not.toHaveBeenCalled();
    expect(d.settle).not.toHaveBeenCalled();
  });

  it("records a waiting Pix without paying it", async () => {
    const d = deps(rawPixWaiting());
    d.settle.mockResolvedValue({ result: "awaiting" });
    await processStripeEvent(d, event("checkout.session.completed", "cs_test_pix"), false);
    expect(d.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "awaiting",
        method: "pix",
        expiresAt: new Date(1796400000 * 1000),
      }),
    );
    expect(d.triggerJob).not.toHaveBeenCalled();
  });

  it("pays a Pix when its async payment succeeds", async () => {
    const d = deps(rawSession({ id: "cs_test_pix" }));
    await processStripeEvent(
      d,
      event("checkout.session.async_payment_succeeded", "cs_test_pix"),
      false,
    );
    expect(d.settle).toHaveBeenCalledWith(expect.objectContaining({ outcome: "paid" }));
  });

  it("reopens the payment when the Pix fails or the session expires", async () => {
    for (const [type, reason] of [
      ["checkout.session.async_payment_failed", "pix_expired"],
      ["checkout.session.expired", "session_expired"],
    ] as const) {
      const d = deps(rawPixWaiting());
      d.settle.mockResolvedValue({ result: "reopened" });
      await processStripeEvent(d, event(type, "cs_test_pix"), false);
      expect(d.settle).toHaveBeenCalledWith(expect.objectContaining({ outcome: "unpaid", reason }));
    }
  });

  it("says a boleto that was not paid failed as a boleto, not as a Pix", async () => {
    const boleto = rawSession({
      id: "cs_test_boleto",
      payment_status: "unpaid",
      payment_intent: {
        id: "pi_b",
        object: "payment_intent",
        latest_charge: null,
        payment_method_types: ["boleto"],
        next_action: null,
      },
    });
    const d = deps(boleto);
    await processStripeEvent(
      d,
      event("checkout.session.async_payment_failed", "cs_test_boleto"),
      false,
    );
    expect(d.settle).toHaveBeenCalledWith(expect.objectContaining({ reason: "boleto_expired" }));
  });

  it("ignores a session that is not the platform's (no reference, no metadata)", async () => {
    const d = deps(rawSession({ client_reference_id: null, metadata: {} }));
    await processStripeEvent(d, event("checkout.session.completed", "cs_test_link"), false);
    expect(d.settle).not.toHaveBeenCalled();
    expect(d.finishEvent).toHaveBeenCalledWith(expect.any(String), true, null);
  });

  it("records a problem, never a payment, when the session's reference does not match", async () => {
    const d = deps(rawSession({ client_reference_id: "not-a-uuid" }));
    const result = await processStripeEvent(
      d,
      event("checkout.session.completed", "cs_test_paid"),
      false,
    );
    expect(result.status).toBe(200);
    expect(d.settle).not.toHaveBeenCalled();
    expect(d.finishEvent).toHaveBeenCalledWith(expect.any(String), true, "reference_mismatch");
  });

  it("records a problem when the re-fetched session is of the other mode", async () => {
    const d = deps(rawSession({ livemode: true }));
    await processStripeEvent(d, event("checkout.session.completed", "cs_test_paid"), false);
    expect(d.settle).not.toHaveBeenCalled();
    expect(d.finishEvent).toHaveBeenCalledWith(expect.any(String), true, "mode_mismatch");
  });

  it("records the database's problem code (an amount that differs)", async () => {
    const d = deps();
    d.settle.mockResolvedValue({ result: "problem", problem: "amount_mismatch" });
    await processStripeEvent(d, event("checkout.session.completed", "cs_test_paid"), false);
    expect(d.triggerJob).not.toHaveBeenCalled();
    expect(d.finishEvent).toHaveBeenCalledWith(expect.any(String), true, "amount_mismatch");
  });

  it("answers 500 and leaves the event open when processing fails, so Stripe retries", async () => {
    const d = deps();
    d.settle.mockRejectedValue(new Error("connection refused"));
    const result = await processStripeEvent(
      d,
      event("checkout.session.completed", "cs_test_paid"),
      false,
    );
    expect(result.status).toBe(500);
    expect(d.finishEvent).toHaveBeenCalledWith(expect.any(String), false, "processing_failed");
  });

  it("brings the paid site's hosting up to date after a payment, also on a repeat (E54)", async () => {
    const d = deps();
    await processStripeEvent(d, event("checkout.session.completed", "cs_test_card"), false);
    expect(d.afterPaid).toHaveBeenCalledWith(paymentId);
    // A delivery after a failed hosting update: already paid, the update runs again.
    const again = deps();
    again.settle.mockResolvedValue({ result: "already_paid" });
    await processStripeEvent(again, event("checkout.session.completed", "cs_test_card"), false);
    expect(again.afterPaid).toHaveBeenCalledWith(paymentId);
  });

  it("does not touch the hosting when nothing was paid", async () => {
    const d = deps(rawPixWaiting());
    d.settle.mockResolvedValue({ result: "awaiting" });
    await processStripeEvent(d, event("checkout.session.completed", "cs_test_pix"), false);
    expect(d.afterPaid).not.toHaveBeenCalled();
  });

  it("answers 500 when the hosting update fails, so Stripe delivers again", async () => {
    const d = deps();
    d.afterPaid.mockRejectedValue(new Error("KV down"));
    const result = await processStripeEvent(
      d,
      event("checkout.session.completed", "cs_test_card"),
      false,
    );
    expect(result).toEqual({ status: 500 });
  });

  it("records a full refund from the re-fetched charge", async () => {
    const d = deps();
    await processStripeEvent(d, event("charge.refunded", "ch_test_paid"), false);
    expect(d.retrieveCharge).toHaveBeenCalledWith("ch_test_paid");
    expect(d.refunded).toHaveBeenCalledWith("pi_test_paid", 29700);
  });

  it("records a dispute from the re-fetched dispute", async () => {
    const d = deps();
    await processStripeEvent(d, event("charge.dispute.created", "dp_test_1"), false);
    expect(d.retrieveDispute).toHaveBeenCalledWith("dp_test_1");
    expect(d.disputed).toHaveBeenCalledWith("pi_test_paid", "dp_test_1");
  });

  it("records how a dispute ended, from the re-fetched dispute", async () => {
    const d = deps();
    d.retrieveDispute.mockResolvedValueOnce(disputeFacts({ ...rawDispute, status: "lost" }));
    await processStripeEvent(d, event("charge.dispute.closed", "dp_test_1"), false);
    expect(d.retrieveDispute).toHaveBeenCalledWith("dp_test_1");
    expect(d.disputeClosed).toHaveBeenCalledWith("pi_test_paid", "dp_test_1", "lost");
    expect(d.disputed).not.toHaveBeenCalled();
  });

  it("a dispute closed with a status Stripe has not closed is a problem, not an outcome", async () => {
    const d = deps();
    d.retrieveDispute.mockResolvedValueOnce(
      disputeFacts({ ...rawDispute, status: "needs_response" }),
    );
    await processStripeEvent(d, event("charge.dispute.closed", "dp_test_1"), false);
    expect(d.disputeClosed).not.toHaveBeenCalled();
    expect(d.finishEvent).toHaveBeenCalledWith(expect.any(String), true, "dispute_not_closed");
  });

  it("answers 200 to an event type it does not handle, recording nothing", async () => {
    const d = deps();
    expect((await processStripeEvent(d, event("customer.created", "cus_1"), false)).status).toBe(
      200,
    );
    expect(d.claimEvent).not.toHaveBeenCalled();
  });
});
