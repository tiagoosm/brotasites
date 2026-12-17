import Stripe from "stripe";
import { type PlanId, planAmountCents } from "@/config/pricing";
import { checkoutSessionParams } from "@/lib/payments/checkout-params";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { getAdminSupabase } from "@/lib/supabase/admin";

// Stripe on the server (E53). Opening a payment: the route checks who asks, then
// createOrReuseCheckout reads the payment row and either sends the client back to the session
// already open or creates one with an idempotency key. Amount and plan come only from the row.
// The Stripe and database calls are injected, so the rules are tested without the network.

export interface CheckoutPaymentRow {
  id: string;
  siteId: string;
  /** The site's owner (sites.owner_id). */
  ownerId: string;
  provider: string;
  status: string;
  plan: PlanId;
  /** What the payment buys: the publishing or a yearly renewal (E54). */
  purpose: "publish" | "renewal";
  amountCents: number;
  stripeSessionId: string | null;
  checkoutAttempt: number;
}

export interface StripeSessionView {
  status: "open" | "complete" | "expired" | null;
  /** Whether the money arrived: "paid" (a card), "unpaid" (a Pix or boleto still waiting). */
  paymentStatus: "paid" | "unpaid" | "no_payment_required" | null;
  url: string | null;
}

export interface CreatedSession {
  id: string;
  url: string;
  /** Epoch seconds. */
  expiresAt: number;
  livemode: boolean;
}

export interface CheckoutClaim {
  /** The idempotency counter: one per session the server asked Stripe for. */
  attempt: number;
  /** When this attempt started: the session's expiry derives from it, never from the clock. */
  startedAt: Date;
}

export interface CheckoutDeps {
  loadPayment(paymentId: string): Promise<CheckoutPaymentRow | null>;
  /**
   * Session ids of the site's other pending Stripe payments for the same purpose: a renewal
   * never expires a publishing's session, nor the reverse.
   */
  otherOpenSessions(
    siteId: string,
    exceptPaymentId: string,
    purpose: CheckoutPaymentRow["purpose"],
  ): Promise<string[]>;
  retrieveSession(sessionId: string): Promise<StripeSessionView | null>;
  /** Expires the session if open; says how it ended. Throws when Stripe does not answer. */
  expireSession(sessionId: string): Promise<"expired" | "complete">;
  /**
   * Claims the next attempt in the database (server_begin_checkout): a retry or a second click
   * gets the same attempt and start, so Stripe sees the same key with the same request. Throws
   * "checkout_changed" when a session was recorded since `seenSessionId` was read.
   */
  beginCheckout(paymentId: string, now: Date, seenSessionId: string | null): Promise<CheckoutClaim>;
  createSession(
    params: Stripe.Checkout.SessionCreateParams,
    idempotencyKey: string,
  ): Promise<CreatedSession>;
  recordCheckout(
    paymentId: string,
    sessionId: string,
    expiresAt: Date,
    livemode: boolean,
  ): Promise<void>;
}

export interface CheckoutInput {
  paymentId: string;
  userId: string;
  /** The account's email, for Stripe's receipt. */
  email: string;
  platformUrl: string;
  now: Date;
  /** Whether the server's key is live: sessions of the other mode are never reused or recorded. */
  livemode: boolean;
  /**
   * What the caller's route opens (default the publishing): a renewal opens only through its own
   * route, which checks the window and the site first (E54).
   */
  purpose?: CheckoutPaymentRow["purpose"];
}

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; status: 404 | 409 | 503; error: string };

export const checkoutErrors = {
  notFound: "Pagamento não encontrado. Volte para o seu site e aprove de novo.",
  notPending: "Este pagamento não está mais aberto. Atualize a página.",
  pixWaiting:
    "Já existe um Pix gerado para este pagamento. Pague o código que você recebeu. Se ele vencer, volte aqui para gerar outro.",
  confirming:
    "Este pagamento já foi feito e está sendo confirmado. Atualize a página em instantes.",
  otherPixWaiting:
    "Já existe um Pix gerado para o outro plano deste site. Pague esse código ou espere ele vencer para trocar de plano.",
  unavailable: "Não foi possível abrir o pagamento agora. Tente de novo em instantes.",
  noPix: "Não há um Pix aguardando para este pagamento. Atualize a página.",
  priceChanged:
    "O preço deste plano mudou desde que você aprovou. Volte para o seu site e aprove de novo.",
} as const;

/** Whether a Checkout Session id belongs to the given mode (cs_live_... or cs_test_...). */
function sameMode(sessionId: string, livemode: boolean): boolean {
  return sessionId.startsWith(livemode ? "cs_live_" : "cs_test_");
}

export async function createOrReuseCheckout(
  deps: CheckoutDeps,
  input: CheckoutInput,
  retried = false,
): Promise<CheckoutResult> {
  try {
    const payment = await deps.loadPayment(input.paymentId);
    if (
      !payment ||
      payment.ownerId !== input.userId ||
      payment.purpose !== (input.purpose ?? "publish")
    ) {
      return { ok: false, status: 404, error: checkoutErrors.notFound };
    }
    if (payment.provider !== "stripe" || payment.status !== "pending") {
      return { ok: false, status: 409, error: checkoutErrors.notPending };
    }
    // E58: a publishing row recorded at another price (before the test price was set or after
    // it was reverted) never charges, nor does its old open session: approving again records
    // today's amount. Renewals carry their own amount (E54).
    if (payment.purpose === "publish" && payment.amountCents !== planAmountCents(payment.plan)) {
      return { ok: false, status: 409, error: checkoutErrors.priceChanged };
    }
    // A session of the other mode (test rows after going live) cannot be read with this key.
    const stored =
      payment.stripeSessionId && sameMode(payment.stripeSessionId, input.livemode)
        ? payment.stripeSessionId
        : null;
    if (stored) {
      const current = await deps.retrieveSession(stored);
      if (current?.status === "open" && current.url) return { ok: true, url: current.url };
      if (current?.status === "complete") {
        // Paid by card, webhook still on its way; or a Pix (or boleto) waits to be paid. A
        // second session could charge twice: the webhook settles this one.
        const error =
          current.paymentStatus === "unpaid"
            ? checkoutErrors.pixWaiting
            : checkoutErrors.confirming;
        return { ok: false, status: 409, error };
      }
    }
    // A plan switch leaves the old payment pending: its session must not take money. Fail
    // closed: nothing new opens unless every old session is confirmed expired.
    if (
      (await expireOtherCheckouts(
        deps,
        payment.siteId,
        payment.id,
        input.livemode,
        payment.purpose,
      )) === "pix_waiting"
    ) {
      return { ok: false, status: 409, error: checkoutErrors.otherPixWaiting };
    }
    let claim: CheckoutClaim;
    try {
      claim = await deps.beginCheckout(payment.id, input.now, payment.stripeSessionId);
    } catch (error) {
      // Another click recorded a session after this one read the row: start over once, which
      // finds that session open and reuses it.
      if (!retried && error instanceof Error && error.message.includes("checkout_changed")) {
        return createOrReuseCheckout(deps, input, true);
      }
      throw error;
    }
    const session = await deps.createSession(
      checkoutSessionParams({
        paymentId: payment.id,
        siteId: payment.siteId,
        plan: payment.plan,
        purpose: payment.purpose,
        amountCents: payment.amountCents,
        email: input.email,
        platformUrl: input.platformUrl,
        now: claim.startedAt,
      }),
      `checkout-${payment.id}-${claim.attempt}`,
    );
    if (session.livemode !== input.livemode) throw new Error("Stripe mode mismatch");
    await deps.recordCheckout(
      payment.id,
      session.id,
      new Date(session.expiresAt * 1000),
      session.livemode,
    );
    return { ok: true, url: session.url };
  } catch {
    // Stripe's message can name the key or the account: never passed on, never logged.
    return { ok: false, status: 503, error: checkoutErrors.unavailable };
  }
}

/**
 * Expires the open Checkout Sessions of the site's other pending Stripe payments (the old plan's,
 * after a plan switch), of the key's mode only. "pix_waiting" when one was already completed (a
 * Pix or boleto waits to be paid). Throws when Stripe does not answer: the caller decides.
 */
export async function expireOtherCheckouts(
  deps: Pick<CheckoutDeps, "otherOpenSessions" | "expireSession">,
  siteId: string,
  exceptPaymentId: string,
  livemode: boolean,
  purpose: CheckoutPaymentRow["purpose"] = "publish",
): Promise<"expired" | "pix_waiting"> {
  for (const sessionId of await deps.otherOpenSessions(siteId, exceptPaymentId, purpose)) {
    if (!sameMode(sessionId, livemode)) continue;
    if ((await deps.expireSession(sessionId)) === "complete") return "pix_waiting";
  }
  return "expired";
}

export interface PixDeps {
  loadPayment: CheckoutDeps["loadPayment"];
  /** Stripe's page with the Pix code (or boleto) of the session's payment, or null when none waits. */
  pixInstructionsUrl(sessionId: string): Promise<string | null>;
}

/** Whether an address is Stripe's own page, over https. */
function isStripePage(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "stripe.com" || parsed.hostname.endsWith(".stripe.com"))
    );
  } catch {
    return false;
  }
}

/**
 * The Pix code again (E53 PR 3): a client who closed Stripe's tab while a Pix waits gets the
 * address of Stripe's own page with the code. Only the owner, only a pending Stripe payment with
 * a session of the key's mode, and only an https address on stripe.com.
 */
export async function pixInstructions(
  deps: PixDeps,
  input: Pick<CheckoutInput, "paymentId" | "userId" | "livemode">,
): Promise<CheckoutResult> {
  try {
    const payment = await deps.loadPayment(input.paymentId);
    if (!payment || payment.ownerId !== input.userId) {
      return { ok: false, status: 404, error: checkoutErrors.notFound };
    }
    const session = payment.stripeSessionId;
    if (
      payment.provider !== "stripe" ||
      payment.status !== "pending" ||
      !session ||
      !sameMode(session, input.livemode)
    ) {
      return { ok: false, status: 409, error: checkoutErrors.noPix };
    }
    const url = await deps.pixInstructionsUrl(session);
    if (!url || !isStripePage(url)) return { ok: false, status: 409, error: checkoutErrors.noPix };
    return { ok: true, url };
  } catch {
    return { ok: false, status: 503, error: checkoutErrors.unavailable };
  }
}

/** Reads the Pix code's page from Stripe: the session's PaymentIntent, fetched again. */
export function pixDeps(stripe: Stripe): PixDeps | null {
  const deps = checkoutDeps(stripe);
  if (!deps) return null;
  return {
    loadPayment: deps.loadPayment,
    async pixInstructionsUrl(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ["payment_intent"],
      });
      const intent = session.payment_intent;
      if (!intent || typeof intent === "string" || intent.status !== "requires_action") return null;
      return (
        intent.next_action?.pix_display_qr_code?.hosted_instructions_url ??
        intent.next_action?.boleto_display_details?.hosted_voucher_url ??
        null
      );
    },
  };
}

/** The Stripe client, or null when the keys are missing or malformed. Server only. */
export function stripeClient(): Stripe | null {
  const env = stripeEnv();
  if (!env.ok) return null;
  return new Stripe(env.secretKey, { maxNetworkRetries: 2, appInfo: { name: "BrotaSites" } });
}

/** The real dependencies: Supabase with the secret key and Stripe's API. */
export function checkoutDeps(stripe: Stripe): CheckoutDeps | null {
  const admin = getAdminSupabase();
  if (!admin) return null;
  return {
    async loadPayment(paymentId) {
      const { data, error } = await admin
        .from("payments")
        .select(
          "id, site_id, purpose, provider, status, plan, amount_cents, stripe_session_id, checkout_attempt, sites(owner_id)",
        )
        .eq("id", paymentId)
        .maybeSingle();
      if (error) throw new Error("payments read failed");
      const row = data as {
        id: string;
        site_id: string | null;
        purpose: string;
        provider: string;
        status: string;
        plan: PlanId;
        amount_cents: number;
        stripe_session_id: string | null;
        checkout_attempt: number;
        sites: { owner_id: string } | null;
      } | null;
      // Only what this checkout knows how to charge (a domain's purpose never comes here).
      if (!row?.site_id || !row.sites) return null;
      if (row.purpose !== "publish" && row.purpose !== "renewal") return null;
      return {
        id: row.id,
        siteId: row.site_id,
        ownerId: row.sites.owner_id,
        provider: row.provider,
        status: row.status,
        plan: row.plan,
        purpose: row.purpose,
        amountCents: row.amount_cents,
        stripeSessionId: row.stripe_session_id,
        checkoutAttempt: row.checkout_attempt,
      };
    },
    async otherOpenSessions(siteId, exceptPaymentId, purpose) {
      const { data, error } = await admin
        .from("payments")
        .select("stripe_session_id")
        .eq("site_id", siteId)
        .eq("purpose", purpose)
        .eq("provider", "stripe")
        .eq("status", "pending")
        .neq("id", exceptPaymentId)
        .not("stripe_session_id", "is", null);
      if (error) throw new Error("payments read failed");
      return (data ?? []).map((item) => item.stripe_session_id as string);
    },
    async retrieveSession(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const known: readonly string[] = ["open", "complete", "expired"];
      const status = known.includes(session.status ?? "")
        ? (session.status as StripeSessionView["status"])
        : null;
      const paid: readonly string[] = ["paid", "unpaid", "no_payment_required"];
      const paymentStatus = paid.includes(session.payment_status)
        ? (session.payment_status as StripeSessionView["paymentStatus"])
        : null;
      return { status, paymentStatus, url: session.url };
    },
    async expireSession(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status === "complete") return "complete";
      if (session.status === "open") {
        const expired = await stripe.checkout.sessions.expire(sessionId);
        if (expired.status !== "expired") throw new Error("Checkout Session not expired");
      }
      return "expired";
    },
    async beginCheckout(paymentId, now, seenSessionId) {
      const { data, error } = await admin.rpc("server_begin_checkout", {
        p_payment_id: paymentId,
        p_now: now.toISOString(),
        p_seen_session_id: seenSessionId,
      });
      if (error)
        throw new Error(
          error.message.includes("checkout_changed")
            ? "checkout_changed"
            : "server_begin_checkout failed",
        );
      const claim = (Array.isArray(data) ? data[0] : data) as
        | { attempt: number; started_at: string }
        | undefined;
      if (!claim) throw new Error("server_begin_checkout returned nothing");
      return { attempt: claim.attempt, startedAt: new Date(claim.started_at) };
    },
    async createSession(params, idempotencyKey) {
      const session = await stripe.checkout.sessions.create(params, { idempotencyKey });
      if (!session.url) throw new Error("Checkout Session without a URL");
      return {
        id: session.id,
        url: session.url,
        expiresAt: session.expires_at,
        livemode: session.livemode,
      };
    },
    async recordCheckout(paymentId, sessionId, expiresAt, livemode) {
      const { error } = await admin.rpc("server_record_checkout", {
        p_payment_id: paymentId,
        p_session_id: sessionId,
        p_expires_at: expiresAt.toISOString(),
        p_livemode: livemode,
      });
      if (error) throw new Error("server_record_checkout failed");
    },
  };
}
