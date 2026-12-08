import type { SupabaseClient } from "@supabase/supabase-js";
import { domainsConfig, offeredEndingsText } from "@/config/domains";
import { pricing } from "@/config/pricing";
import { domainRegistrationAutomated } from "@/lib/domains/automated";
import { registrantFromEnv } from "@/lib/domains/registrant";
import { registrarFor } from "@/lib/domains/registrar";
import { availableDomains, domainCandidates } from "@/lib/domains/suggestions";
import {
  createDomainOrder,
  type OrderRefusal,
  OrderRefused,
  type OrderState,
} from "./domain-orders";
import { currentDomain, DomainRefusal, notIncluded } from "./domains";

// The managed domain as the client sees it (E51 part 3): whether it is offered, the names that
// can be registered now, the confirmation, and the order's progress in plain words. The client
// never sees the registrar, the price paid, the order's key or the team's alerts.

/** The four steps the client follows; "failed" offers other names. */
export type ClientStep = "confirmed" | "registering" | "preparing" | "active" | "failed";

export function clientStep(state: OrderState): ClientStep {
  switch (state) {
    case "requested":
      return "confirmed";
    case "registering":
    case "registry_pending":
      return "registering";
    case "registered":
    case "dns_pending":
    case "activating":
      return "preparing";
    case "active":
    case "expiring":
      return "active";
    default:
      return "failed";
  }
}

/**
 * The date a confirmed order starts registering, while it waits the guarantee days
 * (registerWhen "afterGuarantee", E54): the routine sets the order's next attempt to it on its
 * first look, within 15 minutes. Null when it does not wait (or not yet known: "em breve").
 */
export function confirmedWait(
  state: OrderState,
  registerWhen: "payment" | "afterGuarantee",
  nextAttemptAt: string,
  now: Date = new Date(),
): string | null {
  if (state !== "requested" || registerWhen !== "afterGuarantee") return null;
  return new Date(nextAttemptAt).getTime() > now.getTime() ? nextAttemptAt : null;
}

export interface ClientOrder {
  domain: string;
  step: ClientStep;
  /** The date the registration starts, after the guarantee days (see confirmedWait). */
  registersFrom: string | null;
  /** The registry of .com.br answers later: said so while it does. */
  slowRegistry: boolean;
  createdAt: string;
}

export interface ManagedDomainView {
  /** BrotaSites registers domains now (lib/domains/automated.ts). */
  automated: boolean;
  /** The site's plan includes a domain (Completo, Premium). */
  included: boolean;
  /** The client connected their own domain instead (E25): that flow is shown. */
  ownDomain: boolean;
  order: ClientOrder | null;
}

/** Where the site's managed domain stands. Throws DomainRefusal when the site is not theirs. */
export async function managedDomainView(
  db: SupabaseClient,
  siteId: string,
  userId: string,
  env: Record<string, string | undefined> = process.env,
): Promise<ManagedDomainView> {
  const current = await currentDomain(db, siteId, userId);
  const { data } = await db
    .from("domain_orders")
    .select("domain, state, tld, created_at, next_attempt_at")
    .eq("site_id", siteId)
    // A domain withdrawn or let go is history: the client may pick another (E51 part 4).
    .not("state", "in", "(cancelled,expired)")
    .order("created_at", { ascending: false })
    .limit(1);
  // Without the domain_orders table (migration not applied): no order, nothing breaks.
  const row = (data?.[0] ?? null) as {
    domain: string;
    state: OrderState;
    tld: string;
    created_at: string;
    next_attempt_at: string;
  } | null;
  return {
    automated: domainRegistrationAutomated(env),
    included: current.included,
    ownDomain: current.domain !== null,
    order: row
      ? {
          domain: row.domain,
          step: clientStep(row.state),
          registersFrom: confirmedWait(
            row.state,
            domainsConfig.lifecycle.registerWhen,
            row.next_attempt_at,
          ),
          slowRegistry:
            row.tld === ".com.br" &&
            (row.state === "registering" || row.state === "registry_pending"),
          createdAt: row.created_at,
        }
      : null,
  };
}

/** 3 to 6 names the site can have now, from its business name, city and what was typed. */
export async function suggestionsFor(
  db: SupabaseClient,
  siteId: string,
  typed: string | undefined,
): Promise<{ domain: string }[]> {
  const { data } = await db
    .from("site_configs")
    .select("name:draft->business->>name, city:draft->business->contact->address->>city")
    .eq("site_id", siteId)
    .maybeSingle();
  const site = (data ?? {}) as { name?: string | null; city?: string | null };
  const candidates = domainCandidates({
    name: site.name ?? undefined,
    city: site.city ?? undefined,
    typed,
  });
  return availableDomains(candidates, (domain) => registrarFor(domain));
}

/** The client's words for each refusal (never a registrar's text). */
export const orderRefusals: Record<OrderRefusal, [number, string]> = {
  bad_request: [400, `Use um nome terminado em ${offeredEndingsText()}, sem www e sem subdomínio.`],
  unsupported: [
    400,
    `Use um nome terminado em ${offeredEndingsText()}, sem www e sem subdomínio. Para usar um .com.br que você já tem, conecte o seu domínio.`,
  ],
  not_confirmed: [400, "Confirme o domínio digitando o nome exatamente como aparece."],
  name_mismatch: [
    400,
    "O nome digitado não é igual ao domínio escolhido. Confira letra por letra.",
  ],
  unavailable: [409, "Esse domínio não está mais disponível. Escolha outro nome."],
  premium: [409, "Esse é um domínio premium e não está incluído. Escolha outro nome."],
  price_limit: [409, "Esse domínio não está incluído no plano. Escolha outro nome."],
  daily_limit: [
    429,
    "Não conseguimos registrar novos domínios agora. Tente de novo amanhã; o site continua no ar no endereço do BrotaSites.",
  ],
  registrar_unavailable: [
    503,
    "O registro de domínios está indisponível agora. Tente de novo em instantes.",
  ],
  site_not_found: [404, "Não encontramos este site na sua conta."],
  not_paid: [409, "O domínio fica disponível depois que o site for publicado."],
  plan_without_domain: [409, notIncluded],
  order_exists: [409, "Este site já tem um domínio. Atualize a página para ver como ele está."],
  domain_taken: [409, "Esse domínio já está em uso em outro site. Escolha outro nome."],
};

/** The client confirmed a name: the order, with every money lock (domain-orders.ts). */
export async function orderManagedDomain(
  db: SupabaseClient,
  input: {
    siteId: string;
    userId: string;
    domain: string;
    confirmedName: string;
    confirm: boolean;
  },
  env: Record<string, string | undefined> = process.env,
): Promise<ClientOrder> {
  if (!domainRegistrationAutomated(env)) throw new OrderRefused("registrar_unavailable");
  const { included } = await currentDomain(db, input.siteId, input.userId);
  if (!included) throw new OrderRefused("plan_without_domain");
  const order = await createDomainOrder(db, input, {
    registrarFor: (domain) => registrarFor(domain, env),
    registrant: () => registrantFromEnv(env),
    env,
  });
  return {
    domain: order.domain,
    step: clientStep(order.state),
    slowRegistry: false,
    registersFrom: await guaranteeEnd(db, input.siteId),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Right after the order, before the routine set its date: the end of the publishing's guarantee
 * when the registration waits for it (the routine waits the same days, domain-orders.ts).
 */
async function guaranteeEnd(db: SupabaseClient, siteId: string): Promise<string | null> {
  if (domainsConfig.lifecycle.registerWhen !== "afterGuarantee") return null;
  const { data } = await db
    .from("payments")
    .select("paid_at")
    .eq("site_id", siteId)
    .eq("purpose", "publish")
    .eq("status", "paid")
    .order("paid_at", { ascending: false })
    .limit(1);
  const paidAt = (data?.[0] as { paid_at?: string | null } | undefined)?.paid_at;
  if (!paidAt) return null;
  const end = new Date(new Date(paidAt).getTime() + pricing.guaranteeDays * 86_400_000);
  return confirmedWait("requested", "afterGuarantee", end.toISOString());
}

/** A refusal for the route: status and the client's words. */
export function orderRefusal(error: unknown): [number, string] | null {
  if (error instanceof OrderRefused) return orderRefusals[error.code];
  if (error instanceof DomainRefusal) return [error.status, error.message];
  return null;
}
