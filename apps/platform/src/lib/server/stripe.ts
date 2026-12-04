import Stripe from "stripe";
import type { PlanId } from "@/config/pricing";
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
  amountCents: number;
  stripeSessionId: string | null;
  checkoutAttempt: number;
}

export interface StripeSessionView {
  status: "open" | "complete" | "expired" | null;
  url: string | null;
}

export interface CreatedSession {
  id: string;
  url: string;
  /** Epoch seconds. */
  expiresAt: number;
  livemode: boolean;
}

export interface CheckoutDeps {
  loadPayment(paymentId: string): Promise<CheckoutPaymentRow | null>;
  /** Session ids of the site's other pending Stripe payments. */
  otherOpenSessions(siteId: string, exceptPaymentId: string): Promise<string[]>;
  retrieveSession(sessionId: string): Promise<StripeSessionView | null>;
  expireSession(sessionId: string): Promise<void>;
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
}

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; status: 404 | 409 | 503; error: string };

export const checkoutErrors = {
  notFound: "Pagamento não encontrado. Volte para o seu site e aprove de novo.",
  notPending: "Este pagamento não está mais aberto. Atualize a página.",
  pixWaiting:
    "Já existe um Pix gerado para este pagamento. Pague o código que você recebeu ou espere ele vencer para gerar outro.",
  unavailable: "Não foi possível abrir o pagamento agora. Tente de novo em instantes.",
} as const;

export async function createOrReuseCheckout(
  deps: CheckoutDeps,
  input: CheckoutInput,
): Promise<CheckoutResult> {
  const payment = await deps.loadPayment(input.paymentId);
  if (!payment || payment.ownerId !== input.userId) {
    return { ok: false, status: 404, error: checkoutErrors.notFound };
  }
  if (payment.provider !== "stripe" || payment.status !== "pending") {
    return { ok: false, status: 409, error: checkoutErrors.notPending };
  }
  try {
    if (payment.stripeSessionId) {
      const current = await deps.retrieveSession(payment.stripeSessionId);
      if (current?.status === "open" && current.url) return { ok: true, url: current.url };
      // Complete but still pending: a Pix (or boleto) waits to be paid. A second session could
      // charge twice; the webhook settles this one (paid, or expired and open to a new try).
      if (current?.status === "complete") {
        return { ok: false, status: 409, error: checkoutErrors.pixWaiting };
      }
    }
    // A plan switch leaves the old payment pending: its open session must not take money.
    for (const sessionId of await deps.otherOpenSessions(payment.siteId, payment.id)) {
      await deps.expireSession(sessionId).catch(() => {});
    }
    const attempt = payment.checkoutAttempt + 1;
    const session = await deps.createSession(
      checkoutSessionParams({
        paymentId: payment.id,
        siteId: payment.siteId,
        plan: payment.plan,
        amountCents: payment.amountCents,
        email: input.email,
        platformUrl: input.platformUrl,
        now: input.now,
      }),
      `checkout-${payment.id}-${attempt}`,
    );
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
      const { data } = await admin
        .from("payments")
        .select(
          "id, site_id, provider, status, plan, amount_cents, stripe_session_id, checkout_attempt, sites(owner_id)",
        )
        .eq("id", paymentId)
        .maybeSingle();
      const row = data as {
        id: string;
        site_id: string | null;
        provider: string;
        status: string;
        plan: PlanId;
        amount_cents: number;
        stripe_session_id: string | null;
        checkout_attempt: number;
        sites: { owner_id: string } | null;
      } | null;
      if (!row?.site_id || !row.sites) return null;
      return {
        id: row.id,
        siteId: row.site_id,
        ownerId: row.sites.owner_id,
        provider: row.provider,
        status: row.status,
        plan: row.plan,
        amountCents: row.amount_cents,
        stripeSessionId: row.stripe_session_id,
        checkoutAttempt: row.checkout_attempt,
      };
    },
    async otherOpenSessions(siteId, exceptPaymentId) {
      const { data } = await admin
        .from("payments")
        .select("stripe_session_id")
        .eq("site_id", siteId)
        .eq("provider", "stripe")
        .eq("status", "pending")
        .neq("id", exceptPaymentId)
        .not("stripe_session_id", "is", null);
      return (data ?? []).map((item) => item.stripe_session_id as string);
    },
    async retrieveSession(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const known: readonly string[] = ["open", "complete", "expired"];
      const status = known.includes(session.status ?? "")
        ? (session.status as StripeSessionView["status"])
        : null;
      return { status, url: session.url };
    },
    async expireSession(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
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
