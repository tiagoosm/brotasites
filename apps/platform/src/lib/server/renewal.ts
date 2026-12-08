import type { SupabaseClient } from "@supabase/supabase-js";
import { limits } from "@/config/limits";
import { isPlanId, type PlanId, planOf, pricing } from "@/config/pricing";
import { type RenewalWithdrawal, renewalWindow } from "@/lib/renewal";
import type { RenewalStatus } from "@/lib/renewal-view";
import { readSiteTerms, type SiteTerms } from "@/lib/server/domain-orders";
import type { CheckoutResult } from "@/lib/server/stripe";

// Opening a site's yearly renewal (E54): the owner only, inside the window (lib/renewal.ts), at the
// plan's renewal price from config/pricing.ts, for the 12 months after the hosting already paid.
// The database opens one pending payment per period (server_renewal_open); Stripe's Checkout is
// then opened exactly as for the publishing (E53), and only the webhook confirms it.

export interface RenewalSite {
  ownerId: string;
  /** The plan the publishing was paid with: the renewal keeps it. */
  plan: PlanId;
  terms: SiteTerms;
  /**
   * The newest renewal paid (or refunded since), with the refund request on it if any (E55):
   * whether the owner can still withdraw from it.
   */
  lastRenewal?: {
    paidAt: string;
    amountCents: number;
    request: { status: "requested" | "refunded"; requestedAt: string } | null;
    /** The start of the period it paid for: where the hosting ended before it. */
    coversFrom?: string | null;
  } | null;
}

/**
 * Within `guaranteeDays` of paying a renewal, the owner may withdraw from it; once asked, the page
 * says so until the team refunds it (the refund itself is a notice). The database checks the
 * window again (server_withdraw_renewal).
 */
export function renewalWithdrawalOf(
  last: RenewalSite["lastRenewal"],
  now: Date,
): RenewalWithdrawal | null {
  if (!last) return null;
  if (last.request) {
    return last.request.status === "requested"
      ? { state: "requested", requestedAt: last.request.requestedAt, amountCents: last.amountCents }
      : null;
  }
  const until = new Date(new Date(last.paidAt).getTime() + pricing.guaranteeDays * 86_400_000);
  if (now >= until) return null;
  // Paid after the end (in grace, E54): refunding it puts the site back where it was then.
  const previousEnd = last.coversFrom ?? null;
  const graceEndsAt = previousEnd
    ? new Date(new Date(previousEnd).getTime() + limits.renewal.graceDays * 86_400_000)
    : null;
  const afterRefund =
    !previousEnd || now < new Date(previousEnd)
      ? "online"
      : graceEndsAt && now < graceEndsAt
        ? "grace"
        : "offline";
  return {
    state: "available",
    until: until.toISOString(),
    amountCents: last.amountCents,
    previousEnd,
    graceEndsAt: graceEndsAt?.toISOString() ?? null,
    afterRefund,
  };
}

export interface RenewalDeps {
  loadSite(siteId: string): Promise<RenewalSite | null>;
  openPayment(input: {
    siteId: string;
    ownerId: string;
    plan: PlanId;
    amountCents: number;
    coversFrom: string;
  }): Promise<Record<string, unknown>>;
  checkout(paymentId: string): Promise<CheckoutResult>;
}

export const renewalErrors = {
  notFound: "Site não encontrado.",
  tooLate: "O prazo para renovar este site já terminou.",
  notRenewable: "Este site não pode ser renovado agora.",
  alreadyPaid: "A renovação deste período já foi paga. Atualize a página.",
  unavailable: "Não foi possível abrir a renovação agora. Tente de novo em instantes.",
} as const;

const day = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export async function openRenewal(
  deps: RenewalDeps,
  input: { siteId: string; userId: string; now: Date },
): Promise<CheckoutResult> {
  try {
    const site = await deps.loadSite(input.siteId);
    if (!site || site.ownerId !== input.userId) {
      return { ok: false, status: 404, error: renewalErrors.notFound };
    }
    const window = renewalWindow(site.terms, input.now);
    if (window.state === "too_early") {
      const opens = day.format(new Date(window.opensAt));
      return {
        ok: false,
        status: 409,
        error: `A renovação abre em ${opens}, ${limits.renewal.opensDaysBefore} dias antes do fim da hospedagem.`,
      };
    }
    if (window.state === "too_late")
      return { ok: false, status: 409, error: renewalErrors.tooLate };
    if (window.state !== "open") {
      return { ok: false, status: 409, error: renewalErrors.notRenewable };
    }
    const opened = await deps.openPayment({
      siteId: input.siteId,
      ownerId: site.ownerId,
      plan: site.plan,
      amountCents: planOf(site.plan).renewalPerYear * 100,
      coversFrom: window.coversFrom,
    });
    if (opened.result !== "opened" && opened.result !== "existing") {
      const reason = opened.reason;
      const error =
        reason === "already_paid" || reason === "stale"
          ? renewalErrors.alreadyPaid
          : reason === "not_found" || reason === "not_yours"
            ? renewalErrors.notFound
            : renewalErrors.notRenewable;
      return { ok: false, status: error === renewalErrors.notFound ? 404 : 409, error };
    }
    if (typeof opened.paymentId !== "string") throw new Error("no payment");
    return await deps.checkout(opened.paymentId);
  } catch {
    // The database's message can name tables or data: never passed on.
    return { ok: false, status: 503, error: renewalErrors.unavailable };
  }
}

export async function renewalStatus(
  deps: Pick<RenewalDeps, "loadSite">,
  input: { siteId: string; userId: string; now: Date },
): Promise<{ ok: true; status: RenewalStatus } | { ok: false; status: number; error: string }> {
  try {
    const site = await deps.loadSite(input.siteId);
    if (!site || site.ownerId !== input.userId) {
      return { ok: false, status: 404, error: renewalErrors.notFound };
    }
    const plan = planOf(site.plan);
    return {
      ok: true,
      status: {
        ...renewalWindow(site.terms, input.now),
        coveredUntil: site.terms.coveredUntil,
        priceCents: plan.renewalPerYear * 100,
        planName: plan.name,
        withdrawal: renewalWithdrawalOf(site.lastRenewal, input.now),
      },
    };
  } catch {
    return { ok: false, status: 503, error: renewalErrors.unavailable };
  }
}

/** The database side, with the secret key. The checkout is wired by the route. */
export function renewalStore(db: SupabaseClient): Pick<RenewalDeps, "loadSite" | "openPayment"> {
  return {
    async loadSite(siteId) {
      const site = await db.from("sites").select("owner_id").eq("id", siteId).maybeSingle();
      if (site.error) throw new Error("database");
      if (!site.data) return null;
      const publish = await db
        .from("payments")
        .select("plan")
        .eq("site_id", siteId)
        .eq("purpose", "publish")
        .eq("status", "paid")
        .order("paid_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (publish.error) throw new Error("database");
      const terms = await readSiteTerms(db, siteId);
      const plan = publish.data?.plan;
      if (!terms || !isPlanId(plan)) {
        // Not paid (or a plan the catalog no longer has): the window says so.
        return {
          ownerId: site.data.owner_id as string,
          plan: "completo",
          terms: { paidAt: null, coveredUntil: null, withdrawn: terms?.withdrawn ?? false },
        };
      }
      return {
        ownerId: site.data.owner_id as string,
        plan,
        terms,
        lastRenewal: await readLastRenewal(db, siteId),
      };
    },
    async openPayment(input) {
      const { data, error } = await db.rpc("server_renewal_open", {
        p_site_id: input.siteId,
        p_owner_id: input.ownerId,
        p_plan: input.plan,
        p_amount_cents: input.amountCents,
        p_covers_from: input.coversFrom,
      });
      if (error) throw new Error("server_renewal_open failed");
      return (data ?? {}) as Record<string, unknown>;
    },
  };
}

/** The newest renewal paid (or refunded since) and the refund request on it (E55). */
async function readLastRenewal(
  db: SupabaseClient,
  siteId: string,
): Promise<RenewalSite["lastRenewal"]> {
  const { data, error } = await db
    .from("payments")
    .select("status, paid_at, amount_cents, covers_from, refund_requests(status, requested_at)")
    .eq("site_id", siteId)
    .eq("purpose", "renewal")
    .in("status", ["paid", "refunded"])
    .not("paid_at", "is", null)
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("database");
  if (!data) return null;
  const row = data as {
    status: "paid" | "refunded";
    paid_at: string;
    amount_cents: number;
    covers_from: string | null;
    refund_requests:
      | { status: "requested" | "refunded"; requested_at: string }[]
      | { status: "requested" | "refunded"; requested_at: string }
      | null;
  };
  const request = Array.isArray(row.refund_requests)
    ? (row.refund_requests[0] ?? null)
    : row.refund_requests;
  return {
    paidAt: row.paid_at,
    amountCents: row.amount_cents,
    coversFrom: row.covers_from,
    // Refunded without a request (it should not happen): never offered again.
    request: request
      ? { status: request.status, requestedAt: request.requested_at }
      : row.status === "refunded"
        ? { status: "refunded", requestedAt: row.paid_at }
        : null,
  };
}
