import { describe, expect, it, vi } from "vitest";
import { openRenewal, type RenewalDeps, renewalErrors, renewalStatus } from "./renewal";

const siteId = "22222222-2222-4222-8222-222222222222";
const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const paymentId = "33333333-3333-4333-8333-333333333333";
const end = "2027-01-10T12:00:00.000Z";
const inWindow = new Date("2026-12-20T12:00:00Z");

function deps(overrides: Partial<RenewalDeps> = {}) {
  return {
    loadSite: vi.fn(async () => ({
      ownerId: owner,
      plan: "completo" as const,
      terms: { paidAt: "2026-01-10T12:00:00.000Z", coveredUntil: end, withdrawn: false },
    })),
    openPayment: vi.fn(async () => ({ result: "opened", paymentId }) as Record<string, unknown>),
    checkout: vi.fn(async () => ({
      ok: true as const,
      url: "https://checkout.stripe.com/c/pay/x",
    })),
    ...overrides,
  };
}

describe("openRenewal", () => {
  it("opens the plan's renewal for the period after the current end, then Stripe's Checkout", async () => {
    const d = deps();
    const result = await openRenewal(d, { siteId, userId: owner, now: inWindow });
    expect(result).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/x" });
    // R$ 149 for Completo, from config/pricing.ts: never an amount from the request.
    expect(d.openPayment).toHaveBeenCalledWith({
      siteId,
      ownerId: owner,
      plan: "completo",
      amountCents: 14900,
      coversFrom: end,
    });
    expect(d.checkout).toHaveBeenCalledWith(paymentId);
  });

  it("reuses the pending renewal of the period", async () => {
    const d = deps({ openPayment: vi.fn(async () => ({ result: "existing", paymentId })) });
    expect((await openRenewal(d, { siteId, userId: owner, now: inWindow })).ok).toBe(true);
    expect(d.checkout).toHaveBeenCalledWith(paymentId);
  });

  it("hides another person's site, and a site that is gone", async () => {
    const theirs = deps();
    expect(
      await openRenewal(theirs, {
        siteId,
        userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        now: inWindow,
      }),
    ).toEqual({ ok: false, status: 404, error: renewalErrors.notFound });
    expect(theirs.openPayment).not.toHaveBeenCalled();
    const gone = deps({ loadSite: vi.fn(async () => null) });
    expect((await openRenewal(gone, { siteId, userId: owner, now: inWindow })).ok).toBe(false);
  });

  it("says when the renewal opens, before the window", async () => {
    const d = deps();
    const result = await openRenewal(d, {
      siteId,
      userId: owner,
      now: new Date("2026-10-01T12:00:00Z"),
    });
    expect(result).toEqual({
      ok: false,
      status: 409,
      error: "A renovação abre em 11/11/2026, 60 dias antes do fim da hospedagem.",
    });
    expect(d.openPayment).not.toHaveBeenCalled();
  });

  it("refuses after the grace period and for a withdrawn site", async () => {
    const late = await openRenewal(deps(), {
      siteId,
      userId: owner,
      now: new Date("2027-03-01T12:00:00Z"),
    });
    expect(late).toEqual({ ok: false, status: 409, error: renewalErrors.tooLate });
    const withdrawn = deps({
      loadSite: vi.fn(async () => ({
        ownerId: owner,
        plan: "completo" as const,
        terms: { paidAt: "2026-01-10T12:00:00.000Z", coveredUntil: end, withdrawn: true },
      })),
    });
    expect(await openRenewal(withdrawn, { siteId, userId: owner, now: inWindow })).toEqual({
      ok: false,
      status: 409,
      error: renewalErrors.notRenewable,
    });
  });

  it("answers the database's refusals in plain words", async () => {
    for (const [reason, error] of [
      ["already_paid", renewalErrors.alreadyPaid],
      ["stale", renewalErrors.alreadyPaid],
      ["wrong_status", renewalErrors.notRenewable],
      ["not_paid", renewalErrors.notRenewable],
      ["plan_mismatch", renewalErrors.notRenewable],
    ] as const) {
      const d = deps({ openPayment: vi.fn(async () => ({ result: "refused", reason })) });
      expect(await openRenewal(d, { siteId, userId: owner, now: inWindow })).toEqual({
        ok: false,
        status: 409,
        error,
      });
      expect(d.checkout).not.toHaveBeenCalled();
    }
  });

  it("answers 503 without the cause when the database fails", async () => {
    const d = deps({
      openPayment: vi.fn(async () => {
        throw new Error("secret detail");
      }),
    });
    expect(await openRenewal(d, { siteId, userId: owner, now: inWindow })).toEqual({
      ok: false,
      status: 503,
      error: renewalErrors.unavailable,
    });
  });
});

describe("renewalStatus", () => {
  it("answers the window, the end of hosting and the plan's price, for the owner only", async () => {
    const d = deps();
    expect(await renewalStatus(d, { siteId, userId: owner, now: inWindow })).toEqual({
      ok: true,
      status: {
        state: "open",
        coveredUntil: end,
        coversFrom: end,
        coversUntil: "2028-01-10T12:00:00.000Z",
        graceEndsAt: "2027-02-09T12:00:00.000Z",
        priceCents: 14900,
        planName: "Completo",
        withdrawal: null,
      },
    });
    expect(await renewalStatus(d, { siteId, userId: "someone-else", now: inWindow })).toEqual({
      ok: false,
      status: 404,
      error: renewalErrors.notFound,
    });
  });

  it("says when the renewal opens, and when the time to renew is over", async () => {
    const d = deps();
    const early = await renewalStatus(d, {
      siteId,
      userId: owner,
      now: new Date("2026-06-01T00:00:00Z"),
    });
    expect(early.ok && early.status).toMatchObject({
      state: "too_early",
      opensAt: "2026-11-11T12:00:00.000Z",
      coveredUntil: end,
    });
    const late = await renewalStatus(d, {
      siteId,
      userId: owner,
      now: new Date("2027-03-01T00:00:00Z"),
    });
    expect(late.ok && late.status).toMatchObject({ state: "too_late", coveredUntil: end });
  });

  it("never passes a database error on", async () => {
    const d = deps({
      loadSite: vi.fn(async () => {
        throw new Error("relation payments secret");
      }),
    });
    expect(await renewalStatus(d, { siteId, userId: owner, now: inWindow })).toEqual({
      ok: false,
      status: 503,
      error: renewalErrors.unavailable,
    });
  });
});

describe("renewalStatus: withdrawing from the last renewal (E55)", () => {
  const paidAt = "2026-12-18T12:00:00.000Z";
  const withRenewal = (request: { status: "requested" | "refunded"; requestedAt: string } | null) =>
    deps({
      loadSite: vi.fn(async () => ({
        ownerId: owner,
        plan: "completo" as const,
        terms: {
          paidAt: "2026-01-10T12:00:00.000Z",
          coveredUntil: "2028-01-10T12:00:00.000Z",
          withdrawn: false,
        },
        lastRenewal: { paidAt, amountCents: 14900, request },
      })),
    });

  it("offers it until 7 days after the renewal was paid, with the amount paid", async () => {
    const result = await renewalStatus(withRenewal(null), { siteId, userId: owner, now: inWindow });
    expect(result.ok && result.status.withdrawal).toEqual({
      state: "available",
      until: "2026-12-25T12:00:00.000Z",
      amountCents: 14900,
      previousEnd: null,
      graceEndsAt: null,
      afterRefund: "online",
    });
  });

  it("says where the site stands once refunded when the renewal was paid after the end (E55)", async () => {
    const paidInGrace = (coversFrom: string) =>
      deps({
        loadSite: vi.fn(async () => ({
          ownerId: owner,
          plan: "completo" as const,
          terms: {
            paidAt: "2025-12-01T12:00:00.000Z",
            coveredUntil: "2027-12-01T12:00:00.000Z",
            withdrawn: false,
          },
          lastRenewal: { paidAt, amountCents: 14900, request: null, coversFrom },
        })),
      });
    const inGrace = await renewalStatus(paidInGrace("2026-12-10T12:00:00.000Z"), {
      siteId,
      userId: owner,
      now: inWindow,
    });
    expect(inGrace.ok && inGrace.status.withdrawal).toMatchObject({
      previousEnd: "2026-12-10T12:00:00.000Z",
      graceEndsAt: "2027-01-09T12:00:00.000Z",
      afterRefund: "grace",
    });
    const pastGrace = await renewalStatus(paidInGrace("2026-11-01T12:00:00.000Z"), {
      siteId,
      userId: owner,
      now: inWindow,
    });
    expect(pastGrace.ok && pastGrace.status.withdrawal).toMatchObject({ afterRefund: "offline" });
  });

  it("stops offering it after the 7 days", async () => {
    const result = await renewalStatus(withRenewal(null), {
      siteId,
      userId: owner,
      now: new Date("2026-12-25T12:00:01Z"),
    });
    expect(result.ok && result.status.withdrawal).toBeNull();
  });

  it("says a request was received while it waits for the refund, and nothing once refunded", async () => {
    const asked = await renewalStatus(
      withRenewal({ status: "requested", requestedAt: "2026-12-19T10:00:00.000Z" }),
      { siteId, userId: owner, now: new Date("2027-01-05T00:00:00Z") },
    );
    expect(asked.ok && asked.status.withdrawal).toEqual({
      state: "requested",
      requestedAt: "2026-12-19T10:00:00.000Z",
      amountCents: 14900,
    });
    const done = await renewalStatus(
      withRenewal({ status: "refunded", requestedAt: "2026-12-19T10:00:00.000Z" }),
      { siteId, userId: owner, now: inWindow },
    );
    expect(done.ok && done.status.withdrawal).toBeNull();
  });

  it("has nothing to offer without a renewal", async () => {
    const result = await renewalStatus(deps(), { siteId, userId: owner, now: inWindow });
    expect(result.ok && result.status.withdrawal).toBeNull();
  });
});
