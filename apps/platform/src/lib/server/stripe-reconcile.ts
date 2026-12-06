import type Stripe from "stripe";
import { getAdminSupabase } from "@/lib/supabase/admin";

// The daily reconciliation with Stripe (E53 PR 4). For the key's mode, every Stripe payment of
// the last RECONCILE_DAYS days is compared with what Stripe says: a payment paid at Stripe but
// pending here (a webhook lost), a refund at Stripe not recorded here, a refund recorded here
// that Stripe did not make in full (a failed refund, or money returned another way) and an
// amount that differs. Findings go to stripe_reconciliation and show in "Hoje" (so the alert
// email carries them). It reports only: no payment is ever changed here. A payment Stripe did
// not answer for is left unchecked, so its earlier findings stay open.

export const RECONCILE_DAYS = 35;
/** At most this many payments a run (oldest first are dropped). */
export const RECONCILE_LIMIT = 300;

export type ReconcileProblem =
  | "paid_not_recorded"
  | "refund_not_recorded"
  | "refund_missing"
  | "partial_refund"
  | "amount_mismatch";

export interface ReconcileRow {
  id: string;
  status: string;
  amountCents: number;
  sessionId: string | null;
  paymentIntentId: string | null;
  /** How its refund was recorded: through Stripe, or by hand (money returned another way). */
  refundVia: "stripe" | "manual" | null;
}

export interface ReconcileDeps {
  listPayments(livemode: boolean, since: Date): Promise<ReconcileRow[]>;
  retrieveSession(
    sessionId: string,
  ): Promise<{ paymentStatus: string | null; amountTotal: number | null }>;
  /** The PaymentIntent's latest charge: what was charged and how much of it was refunded. */
  retrieveCharge(
    paymentIntentId: string,
  ): Promise<{ amount: number; amountRefunded: number } | null>;
  save(
    checked: string[],
    found: { payment_id: string; problem: ReconcileProblem }[],
  ): Promise<{ opened: number; resolved: number }>;
}

export interface ReconcileResult {
  checked: number;
  failed: number;
  found: { payment_id: string; problem: ReconcileProblem }[];
  opened: number;
  resolved: number;
}

async function check(
  deps: ReconcileDeps,
  row: ReconcileRow,
): Promise<ReconcileProblem | null | "skip"> {
  if (row.status === "pending") {
    if (!row.sessionId) return "skip";
    const session = await deps.retrieveSession(row.sessionId);
    if (session.paymentStatus !== "paid") return null;
    return session.amountTotal === row.amountCents ? "paid_not_recorded" : "amount_mismatch";
  }
  if (!row.paymentIntentId) return "skip";
  const charge = await deps.retrieveCharge(row.paymentIntentId);
  if (!charge) return "skip";
  if (charge.amount !== row.amountCents) return "amount_mismatch";
  if (row.status === "paid" && charge.amountRefunded >= charge.amount) return "refund_not_recorded";
  if (row.status === "paid" && charge.amountRefunded > 0) return "partial_refund";
  // Money returned another way (a Pix past Stripe's 90 days) is not missing at Stripe.
  if (
    row.status === "refunded" &&
    row.refundVia !== "manual" &&
    charge.amountRefunded < charge.amount
  ) {
    return "refund_missing";
  }
  return null;
}

export async function reconcileStripe(
  deps: ReconcileDeps,
  input: { now: Date; livemode: boolean },
): Promise<ReconcileResult> {
  const since = new Date(input.now.getTime() - RECONCILE_DAYS * 86_400_000);
  const rows = await deps.listPayments(input.livemode, since);
  const checked: string[] = [];
  const found: ReconcileResult["found"] = [];
  let failed = 0;
  for (const row of rows) {
    let problem: Awaited<ReturnType<typeof check>>;
    try {
      problem = await check(deps, row);
    } catch {
      // Never Stripe's message: it can name keys or payer data.
      failed += 1;
      continue;
    }
    if (problem === "skip") continue;
    checked.push(row.id);
    if (problem) found.push({ payment_id: row.id, problem });
  }
  const saved = await deps.save(checked, found);
  return { checked: checked.length, failed, found, ...saved };
}

function refundVia(value: unknown): ReconcileRow["refundVia"] {
  const one = (Array.isArray(value) ? value[0] : value) as { via?: unknown } | null | undefined;
  return one?.via === "stripe" || one?.via === "manual" ? one.via : null;
}

/** The real dependencies: the payments table, Stripe's API and the service-only RPC. */
export function reconcileDeps(stripe: Stripe): ReconcileDeps | null {
  const db = getAdminSupabase();
  if (!db) return null;
  return {
    async listPayments(livemode, since) {
      const { data, error } = await db
        .from("payments")
        .select(
          "id, status, amount_cents, stripe_session_id, stripe_payment_intent_id, refund_requests(via)",
        )
        .eq("provider", "stripe")
        .eq("livemode", livemode)
        .in("status", ["pending", "paid", "refunded"])
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(RECONCILE_LIMIT);
      if (error) throw new Error("payments");
      return (data ?? []).map((row) => ({
        id: row.id as string,
        status: row.status as string,
        amountCents: Number(row.amount_cents),
        sessionId: (row.stripe_session_id as string | null) ?? null,
        paymentIntentId: (row.stripe_payment_intent_id as string | null) ?? null,
        refundVia: refundVia(row.refund_requests),
      }));
    },
    async retrieveSession(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      return { paymentStatus: session.payment_status ?? null, amountTotal: session.amount_total };
    },
    async retrieveCharge(paymentIntentId) {
      const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {
        expand: ["latest_charge"],
      });
      const charge = intent.latest_charge;
      if (!charge || typeof charge === "string") return null;
      return { amount: charge.amount, amountRefunded: charge.amount_refunded };
    },
    async save(checked, found) {
      const { data, error } = await db.rpc("server_stripe_reconcile_save", {
        p_checked: checked,
        p_found: found,
      });
      if (error) throw new Error("server_stripe_reconcile_save failed");
      const answer = (data ?? {}) as { opened?: number; resolved?: number };
      return { opened: answer.opened ?? 0, resolved: answer.resolved ?? 0 };
    },
  };
}
