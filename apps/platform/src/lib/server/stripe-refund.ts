import type Stripe from "stripe";
import { getAdminSupabase } from "@/lib/supabase/admin";

// The team's "Reembolsar na Stripe" (E53 PR 4). The request and its payment are read on the
// server; nothing the browser sends picks the amount or the payment. The full amount is refunded
// under an idempotency key made from the request, so a second click or a retry gets the same
// refund back instead of a second one. Once Stripe accepts it, server_refund_done marks the
// request and the payment refunded, writes the team decision and tells the client.
// Stripe's messages are never shown or logged: they can name keys or payer data.

/** Stripe accepts a Pix refund within this many days of the payment (docs: /payments/pix). */
export const PIX_REFUND_DAYS = 90;

export interface RefundRequestRow {
  id: string;
  status: "requested" | "refunded";
  amountCents: number;
  provider: string;
  paymentStatus: string;
  paymentIntentId: string | null;
  livemode: boolean;
  method: string | null;
  paidAt: string | null;
}

export type RefundState = "pending" | "requires_action" | "succeeded" | "failed" | "canceled";

export interface RefundDeps {
  loadRequest(requestId: string): Promise<RefundRequestRow | null>;
  createRefund(input: {
    paymentIntentId: string;
    amountCents: number;
    requestId: string;
    idempotencyKey: string;
  }): Promise<{ id: string; status: RefundState | string }>;
  markRefunded(requestId: string, adminId: string, note: string): Promise<{ changed: boolean }>;
}

export const refundErrors = {
  notFound: "Pedido de devolução não encontrado. Atualize a página.",
  notStripe:
    "Este pagamento não foi feito pela Stripe. Devolva o valor por outro meio e use “Marcar como devolvido”.",
  otherMode:
    "Este pagamento é do outro modo da Stripe (teste ou real) e não pode ser devolvido por esta instalação.",
  notPaid: "Este pagamento não está pago, então não há o que devolver.",
  pixTooOld: `A Stripe só devolve um Pix até ${PIX_REFUND_DAYS} dias depois do pagamento. Devolva por transferência e use “Marcar como devolvido”.`,
  refused:
    "A Stripe recusou o reembolso. Nada foi devolvido; confira o pagamento no painel da Stripe.",
  unavailable:
    "A Stripe não respondeu. Nada foi registrado; tente de novo em alguns minutos (o reembolso nunca sai em dobro).",
  notRecorded:
    "A Stripe recebeu o reembolso, mas não foi possível registrá-lo aqui. Tente de novo: o reembolso não sai em dobro.",
} as const;

export type RefundResult =
  | { ok: true; refundId: string | null; state: RefundState | "already"; changed: boolean }
  | { ok: false; status: 404 | 409 | 502 | 503; error: string };

const ACCEPTED = new Set(["pending", "requires_action", "succeeded"]);

export async function refundOnStripe(
  deps: RefundDeps,
  input: { requestId: string; adminId: string; now: Date; livemode: boolean },
): Promise<RefundResult> {
  const request = await deps.loadRequest(input.requestId);
  if (!request) return { ok: false, status: 404, error: refundErrors.notFound };
  if (request.status === "refunded") {
    return { ok: true, refundId: null, state: "already", changed: false };
  }
  if (request.provider !== "stripe" || !request.paymentIntentId) {
    return { ok: false, status: 409, error: refundErrors.notStripe };
  }
  if (request.livemode !== input.livemode) {
    return { ok: false, status: 409, error: refundErrors.otherMode };
  }
  if (request.paymentStatus !== "paid") {
    return { ok: false, status: 409, error: refundErrors.notPaid };
  }
  if (request.method === "pix") {
    const paidAt = request.paidAt ? new Date(request.paidAt).getTime() : Number.NaN;
    const limit = PIX_REFUND_DAYS * 86_400_000;
    if (!Number.isFinite(paidAt) || input.now.getTime() - paidAt > limit) {
      return { ok: false, status: 409, error: refundErrors.pixTooOld };
    }
  }

  let refund: { id: string; status: string };
  try {
    refund = await deps.createRefund({
      paymentIntentId: request.paymentIntentId,
      amountCents: request.amountCents,
      requestId: request.id,
      idempotencyKey: `refund-request-${request.id}`,
    });
  } catch {
    return { ok: false, status: 502, error: refundErrors.unavailable };
  }
  if (!ACCEPTED.has(refund.status)) {
    return { ok: false, status: 502, error: refundErrors.refused };
  }
  const note =
    refund.status === "succeeded"
      ? `Reembolso na Stripe: ${refund.id}`
      : `Reembolso na Stripe: ${refund.id} (em processamento)`;
  try {
    const { changed } = await deps.markRefunded(request.id, input.adminId, note);
    return { ok: true, refundId: refund.id, state: refund.status as RefundState, changed };
  } catch {
    return { ok: false, status: 503, error: refundErrors.notRecorded };
  }
}

/** The real dependencies: the refund request and its payment, Stripe's refunds, the RPC. */
export function refundDeps(stripe: Stripe): RefundDeps | null {
  const db = getAdminSupabase();
  if (!db) return null;
  return {
    async loadRequest(requestId) {
      const { data, error } = await db
        .from("refund_requests")
        .select(
          "id, status, amount_cents, payments(provider, status, stripe_payment_intent_id, livemode, method, paid_at)",
        )
        .eq("id", requestId)
        .maybeSingle();
      if (error) throw new Error("refund_requests");
      if (!data) return null;
      const payment = (Array.isArray(data.payments) ? data.payments[0] : data.payments) as Record<
        string,
        unknown
      > | null;
      return {
        id: data.id as string,
        status: data.status as RefundRequestRow["status"],
        amountCents: Number(data.amount_cents),
        provider: (payment?.provider as string | undefined) ?? "",
        paymentStatus: (payment?.status as string | undefined) ?? "",
        paymentIntentId: (payment?.stripe_payment_intent_id as string | null | undefined) ?? null,
        livemode: payment?.livemode === true,
        method: (payment?.method as string | null | undefined) ?? null,
        paidAt: (payment?.paid_at as string | null | undefined) ?? null,
      };
    },
    async createRefund({ paymentIntentId, amountCents, requestId, idempotencyKey }) {
      const refund = await stripe.refunds.create(
        {
          payment_intent: paymentIntentId,
          amount: amountCents,
          reason: "requested_by_customer",
          metadata: { refund_request_id: requestId },
        },
        { idempotencyKey },
      );
      return { id: refund.id, status: refund.status ?? "" };
    },
    async markRefunded(requestId, adminId, note) {
      const { data, error } = await db.rpc("server_refund_done", {
        p_request_id: requestId,
        p_admin_id: adminId,
        p_note: note,
      });
      if (error) throw new Error("server_refund_done failed");
      return { changed: (data as { changed?: boolean } | null)?.changed !== false };
    },
  };
}
