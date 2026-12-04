// What the payment screen shows (E53 PR 3), from the payment row the owner may read and nothing
// else the browser could change. `volta`, from Stripe's return address, only picks the words:
// it never makes a payment paid. Only the webhook (on the server) changes the row.

export interface PaymentRowView {
  status: string;
  provider: string;
  method: string | null;
  /** When the recorded Checkout Session or the Pix code stops accepting payment. */
  expiresAt: string | null;
  failureReason: string | null;
}

export type FailureReason = "pix_expired" | "boleto_expired" | "session_expired";

export type PaymentView =
  | { kind: "ready" }
  | { kind: "cancelled" }
  | { kind: "confirming" }
  /** expiresAt is null when Stripe gave no expiry for the code: it still waits to be paid. */
  | { kind: "pix_waiting"; expiresAt: Date | null; method: "pix" | "boleto" }
  | { kind: "expired"; reason: FailureReason }
  | { kind: "paid" }
  | { kind: "refunded" }
  | { kind: "closed" };

const REASONS: readonly string[] = ["pix_expired", "boleto_expired", "session_expired"];

export function paymentView(row: PaymentRowView, volta: string | null, now: Date): PaymentView {
  if (row.status === "paid") return { kind: "paid" };
  if (row.status === "refunded") return { kind: "refunded" };
  if (row.status !== "pending") return { kind: "closed" };
  if (row.provider !== "stripe") return { kind: "ready" };

  if (row.method === "pix" || row.method === "boleto") {
    const expiresAt = row.expiresAt ? new Date(row.expiresAt) : null;
    if (!expiresAt || expiresAt.getTime() > now.getTime()) {
      return { kind: "pix_waiting", expiresAt, method: row.method };
    }
    // The code expired; Stripe's event reopens the payment in a moment.
    return { kind: "confirming" };
  }
  if (row.failureReason) {
    const reason = REASONS.includes(row.failureReason)
      ? (row.failureReason as FailureReason)
      : "session_expired";
    return { kind: "expired", reason };
  }
  if (volta === "ok") return { kind: "confirming" };
  if (volta === "cancelado") return { kind: "cancelled" };
  return { kind: "ready" };
}

/** Whether the screen re-reads the row by itself in this state. */
export function polls(view: PaymentView): boolean {
  return view.kind === "confirming" || view.kind === "pix_waiting";
}

/** How long to wait before the next read: often at first, then calmly. */
export function pollDelayMs(elapsedMs: number): number {
  return elapsedMs < SLOW_AFTER_MS ? 4000 : 15000;
}

/** After this long confirming, the screen says it is taking longer than usual. */
export const SLOW_AFTER_MS = 120_000;
