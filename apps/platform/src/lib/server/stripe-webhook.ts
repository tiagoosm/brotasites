import type Stripe from "stripe";
import { setHostingState } from "@/lib/server/hosting";
import { triggerJob } from "@/lib/server/jobs";
import { getAdminSupabase } from "@/lib/supabase/admin";

// Stripe's webhook, processed (E53 PR 2). The route verified the signature; here each event is
// claimed once, the object it names is fetched again from Stripe's API (nothing in the event body
// is trusted), and the database applies the outcome under the payment's lock. A mismatch is a
// "problem": recorded on the event for the team, never retried and never a payment. A failure
// (database or Stripe down) answers 500, so Stripe delivers the event again.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const METHODS = ["card", "pix", "boleto"] as const;
type Method = (typeof METHODS)[number];

export interface SessionFacts {
  id: string;
  /** The payment's id, only when client_reference_id and metadata.payment_id agree. */
  paymentId: string | null;
  /** Whether the session claims to be the platform's at all (a reference or our metadata). */
  ours: boolean;
  paymentStatus: string | null;
  amountTotal: number | null;
  currency: string | null;
  livemode: boolean;
  paymentIntentId: string | null;
  method: Method | null;
  feeCents: number | null;
  netCents: number | null;
  /** When a waiting Pix code stops being payable. */
  pixExpiresAt: Date | null;
}

export interface ChargeFacts {
  paymentIntentId: string | null;
  amountRefunded: number;
  livemode: boolean;
}

export interface DisputeFacts {
  id: string;
  paymentIntentId: string | null;
  livemode: boolean;
  /** Stripe's dispute status; "won", "lost" and "warning_closed" mean it ended. */
  status: string | null;
}

const CLOSED_DISPUTE = new Set(["won", "lost", "warning_closed"]);

export interface SettleInput {
  paymentId: string;
  sessionId: string;
  outcome: "paid" | "awaiting" | "unpaid";
  amountCents: number | null;
  currency: string | null;
  livemode: boolean;
  paymentIntentId: string | null;
  method: Method | null;
  feeCents: number | null;
  netCents: number | null;
  expiresAt: Date | null;
  reason: string | null;
}

/** What the database functions answer: { result, jobId?, problem? }. */
export type DbResult = Record<string, unknown>;

export interface WebhookDeps {
  claimEvent(eventId: string, type: string): Promise<boolean>;
  finishEvent(eventId: string, processed: boolean, error: string | null): Promise<void>;
  retrieveSession(sessionId: string): Promise<SessionFacts>;
  retrieveCharge(chargeId: string): Promise<ChargeFacts>;
  retrieveDispute(disputeId: string): Promise<DisputeFacts>;
  settle(input: SettleInput): Promise<DbResult>;
  refunded(paymentIntentId: string, amountRefunded: number): Promise<DbResult>;
  disputed(paymentIntentId: string, disputeId: string): Promise<DbResult>;
  disputeClosed(paymentIntentId: string, disputeId: string, status: string): Promise<DbResult>;
  triggerJob(jobId: string): Promise<void>;
  /**
   * After a payment is recorded paid (also on a repeat, so a failed update runs again): a paid
   * renewal puts a site that was in grace back to "active" in the Worker's KV (E54). Throws when
   * the update fails: the event answers 500 and Stripe delivers it again.
   */
  afterPaid(paymentId: string): Promise<void>;
}

export interface StripeEventLike {
  id: string;
  type: string;
  livemode: boolean;
  data: { object: unknown };
}

type Obj = Record<string, unknown>;
const obj = (value: unknown): Obj | null =>
  value && typeof value === "object" ? (value as Obj) : null;
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);
const int = (value: unknown): number | null => (Number.isInteger(value) ? (value as number) : null);
const idOf = (value: unknown): string | null => str(value) ?? str(obj(value)?.id);

/** The facts the webhook needs from a Checkout Session fetched with its PaymentIntent expanded. */
export function sessionFacts(raw: unknown): SessionFacts {
  const session = obj(raw) ?? {};
  const reference = str(session.client_reference_id);
  const metadata = obj(session.metadata);
  const paymentId =
    reference && UUID.test(reference) && str(metadata?.payment_id) === reference ? reference : null;
  const intent = obj(session.payment_intent);
  const charge = obj(intent?.latest_charge);
  const balance = obj(charge?.balance_transaction);
  const pix = obj(obj(intent?.next_action)?.pix_display_qr_code);
  const declared =
    str(obj(charge?.payment_method_details)?.type) ??
    (pix ? "pix" : str((intent?.payment_method_types as unknown[] | undefined)?.[0]));
  const method = METHODS.find((known) => known === declared) ?? null;
  const brl = str(balance?.currency) === "brl";
  const expires = int(pix?.expires_at);
  return {
    id: str(session.id) ?? "",
    paymentId,
    ours: Boolean(reference || str(metadata?.payment_id)),
    paymentStatus: str(session.payment_status),
    amountTotal: int(session.amount_total),
    currency: str(session.currency),
    livemode: session.livemode === true,
    paymentIntentId: idOf(session.payment_intent),
    method,
    feeCents: brl ? int(balance?.fee) : null,
    netCents: brl ? int(balance?.net) : null,
    pixExpiresAt: expires ? new Date(expires * 1000) : null,
  };
}

export function chargeFacts(raw: unknown): ChargeFacts {
  const charge = obj(raw) ?? {};
  return {
    paymentIntentId: idOf(charge.payment_intent),
    amountRefunded: int(charge.amount_refunded) ?? 0,
    livemode: charge.livemode === true,
  };
}

export function disputeFacts(raw: unknown): DisputeFacts {
  const dispute = obj(raw) ?? {};
  return {
    id: str(dispute.id) ?? "",
    paymentIntentId: idOf(dispute.payment_intent),
    livemode: dispute.livemode === true,
    status: str(dispute.status),
  };
}

const SESSION_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);
const HANDLED = new Set([
  ...SESSION_EVENTS,
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed",
]);

/** Applies one event. Returns the problem code, or null when it was applied cleanly. */
async function apply(
  deps: WebhookDeps,
  event: StripeEventLike,
  keyLivemode: boolean,
): Promise<string | null> {
  const objectId = str(obj(event.data.object)?.id);
  if (!objectId) return "no_object";

  if (SESSION_EVENTS.has(event.type)) {
    const session = await deps.retrieveSession(objectId);
    if (session.livemode !== keyLivemode) return "mode_mismatch";
    // A Payment Link or a charge made in Stripe's dashboard is not the platform's: left alone.
    if (!session.ours) return null;
    if (!session.paymentId) return "reference_mismatch";
    const base = {
      paymentId: session.paymentId,
      sessionId: session.id,
      amountCents: session.amountTotal,
      currency: session.currency,
      livemode: session.livemode,
      paymentIntentId: session.paymentIntentId,
      method: session.method,
      feeCents: session.feeCents,
      netCents: session.netCents,
      expiresAt: null,
      reason: null,
    };
    let input: SettleInput;
    if (event.type === "checkout.session.expired") {
      input = { ...base, outcome: "unpaid", reason: "session_expired" };
    } else if (event.type === "checkout.session.async_payment_failed") {
      input = {
        ...base,
        outcome: "unpaid",
        reason: session.method === "boleto" ? "boleto_expired" : "pix_expired",
      };
    } else if (session.paymentStatus === "paid") {
      input = { ...base, outcome: "paid" };
    } else if (event.type === "checkout.session.completed" && session.paymentStatus === "unpaid") {
      input = { ...base, outcome: "awaiting", expiresAt: session.pixExpiresAt };
    } else {
      return "not_paid";
    }
    const result = await deps.settle(input);
    if (typeof result.jobId === "string") await deps.triggerJob(result.jobId);
    if (result.result === "paid" || result.result === "already_paid") {
      await deps.afterPaid(input.paymentId);
    }
    return str(result.problem);
  }

  if (event.type === "charge.refunded") {
    const charge = await deps.retrieveCharge(objectId);
    if (charge.livemode !== keyLivemode) return "mode_mismatch";
    if (!charge.paymentIntentId) return "unknown_payment";
    return str((await deps.refunded(charge.paymentIntentId, charge.amountRefunded)).problem);
  }

  // charge.dispute.created and charge.dispute.closed
  const dispute = await deps.retrieveDispute(objectId);
  if (dispute.livemode !== keyLivemode) return "mode_mismatch";
  if (!dispute.paymentIntentId) return "unknown_payment";
  if (event.type === "charge.dispute.closed") {
    if (!dispute.status || !CLOSED_DISPUTE.has(dispute.status)) return "dispute_not_closed";
    return str(
      (await deps.disputeClosed(dispute.paymentIntentId, dispute.id, dispute.status)).problem,
    );
  }
  return str((await deps.disputed(dispute.paymentIntentId, dispute.id)).problem);
}

export async function processStripeEvent(
  deps: WebhookDeps,
  event: StripeEventLike,
  keyLivemode: boolean,
): Promise<{ status: 200 | 500 }> {
  // The other mode's events (a test endpoint pointed at live, or the reverse) are not ours.
  if (event.livemode !== keyLivemode || !HANDLED.has(event.type)) return { status: 200 };
  try {
    if (!(await deps.claimEvent(event.id, event.type))) return { status: 200 };
  } catch {
    return { status: 500 };
  }
  try {
    const problem = await apply(deps, event, keyLivemode);
    await deps.finishEvent(event.id, true, problem);
    return { status: 200 };
  } catch {
    // Never Stripe's or the database's message: it can name keys or data.
    await deps.finishEvent(event.id, false, "processing_failed").catch(() => {});
    return { status: 500 };
  }
}

/** The real dependencies: Stripe's API and the service-only database functions. */
export function webhookDeps(stripe: Stripe): WebhookDeps | null {
  const admin = getAdminSupabase();
  if (!admin) return null;
  const rpc = async (name: string, args: Record<string, unknown>): Promise<DbResult> => {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw new Error(`${name} failed`);
    return (data ?? {}) as DbResult;
  };
  return {
    async claimEvent(eventId, type) {
      // An error must throw (500, Stripe retries), never read as "already processed".
      const { data, error } = await admin.rpc("server_stripe_event_claim", {
        p_event_id: eventId,
        p_type: type,
      });
      if (error) throw new Error("server_stripe_event_claim failed");
      return data === true;
    },
    async finishEvent(eventId, processed, error) {
      const { error: failed } = await admin.rpc("server_stripe_event_done", {
        p_event_id: eventId,
        p_processed: processed,
        p_error: error,
      });
      if (failed) throw new Error("server_stripe_event_done failed");
    },
    async retrieveSession(sessionId) {
      return sessionFacts(
        await stripe.checkout.sessions.retrieve(sessionId, {
          expand: ["payment_intent.latest_charge.balance_transaction"],
        }),
      );
    },
    async retrieveCharge(chargeId) {
      return chargeFacts(await stripe.charges.retrieve(chargeId));
    },
    async retrieveDispute(disputeId) {
      return disputeFacts(await stripe.disputes.retrieve(disputeId));
    },
    settle(input) {
      return rpc("server_stripe_settle", {
        p_payment_id: input.paymentId,
        p_session_id: input.sessionId,
        p_outcome: input.outcome,
        p_amount_cents: input.amountCents,
        p_currency: input.currency,
        p_livemode: input.livemode,
        p_payment_intent: input.paymentIntentId,
        p_method: input.method,
        p_fee_cents: input.feeCents,
        p_net_cents: input.netCents,
        p_expires_at: input.expiresAt?.toISOString() ?? null,
        p_reason: input.reason,
      });
    },
    refunded(paymentIntentId, amountRefunded) {
      return rpc("server_stripe_refunded", {
        p_payment_intent: paymentIntentId,
        p_amount_refunded: amountRefunded,
      });
    },
    disputed(paymentIntentId, disputeId) {
      return rpc("server_stripe_disputed", {
        p_payment_intent: paymentIntentId,
        p_dispute_id: disputeId,
      });
    },
    disputeClosed(paymentIntentId, disputeId, status) {
      return rpc("server_stripe_dispute_closed", {
        p_payment_intent: paymentIntentId,
        p_dispute_id: disputeId,
        p_status: status,
      });
    },
    async triggerJob(jobId) {
      await triggerJob(jobId);
    },
    async afterPaid(paymentId) {
      const { data, error } = await admin
        .from("payments")
        .select("purpose, sites(status, subdomain)")
        .eq("id", paymentId)
        .maybeSingle();
      if (error) throw new Error("payments read failed");
      const row = data as {
        purpose: string;
        sites: { status: string; subdomain: string | null } | null;
      } | null;
      // The database moved a site in grace back to live (server_confirm_payment); the Worker
      // follows. Writing "active" again for a site already live changes nothing.
      if (row?.purpose !== "renewal" || row.sites?.status !== "live" || !row.sites.subdomain)
        return;
      await setHostingState(row.sites.subdomain, "active");
    },
  };
}
