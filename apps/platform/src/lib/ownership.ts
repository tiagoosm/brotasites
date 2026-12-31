import { type PlanId, planOf, pricing } from "@/config/pricing";

// "O site é seu" (E50, owner's decision of 2026-11-30): the site belongs to the client, and the
// copy to download (.zip) opens, only after the guarantee days counted from the confirmed
// payment, when a withdrawal with a full refund is no longer possible. During those days the
// site is online, but the purchase can still be undone. The Essencial plan has no copy. The
// server (api/sites/[id]/export) and the pages read the same rule from here.

const DAY_MS = 86_400_000;

export type Ownership =
  | { kind: "not-paid" }
  /** The plan has no copy to download; the site still belongs to the client after the days. */
  | { kind: "no-copy"; ownedFrom: Date; owned: boolean }
  /** During the guarantee: the copy opens at `ownedFrom`. */
  | { kind: "waiting"; ownedFrom: Date }
  | { kind: "ready"; ownedFrom: Date };

/** When the site becomes the client's: the payment's confirmation plus the guarantee days. */
export function ownedFrom(paidAt: string | Date): Date {
  return new Date(new Date(paidAt).getTime() + pricing.guaranteeDays * DAY_MS);
}

export function ownership(
  plan: PlanId | null | undefined,
  paidAt: string | null | undefined,
  now: Date = new Date(),
  /** E67: the team's own site or a courtesy, with no purchase to undo: the copy is open. */
  free = false,
): Ownership {
  if (free) return { kind: "ready", ownedFrom: now };
  if (!paidAt || Number.isNaN(new Date(paidAt).getTime())) return { kind: "not-paid" };
  const from = ownedFrom(paidAt);
  const owned = now.getTime() >= from.getTime();
  // Payments from before the plans were the single price, the Completo plan now.
  if (!planOf(plan ?? "completo").downloadIncluded) {
    return { kind: "no-copy", ownedFrom: from, owned };
  }
  return owned ? { kind: "ready", ownedFrom: from } : { kind: "waiting", ownedFrom: from };
}

/** "12/12/2026", in Brazil's calendar (São Paulo). */
export function brazilDate(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

/** The server's refusals for the copy, in the client's words. */
export function exportRefusal(state: Ownership): string | null {
  if (state.kind === "not-paid") return "O download fica disponível depois do pagamento.";
  if (state.kind === "no-copy") {
    return "O plano deste site não inclui a cópia para baixar. O site continua no ar normalmente.";
  }
  if (state.kind === "waiting") {
    return `A cópia fica disponível a partir de ${brazilDate(state.ownedFrom)}, depois dos ${pricing.guaranteeDays} dias de garantia.`;
  }
  return null;
}

/** After a withdrawal (desistência), there is no copy: the purchase was undone. */
export const withdrawnRefusal =
  "Você desistiu da compra dentro da garantia, então a cópia do site não fica disponível.";
