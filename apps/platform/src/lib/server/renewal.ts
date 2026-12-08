import type { SupabaseClient } from "@supabase/supabase-js";
import { limits } from "@/config/limits";
import { isPlanId, type PlanId, planOf } from "@/config/pricing";
import { renewalWindow } from "@/lib/renewal";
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
      return { ownerId: site.data.owner_id as string, plan, terms };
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
