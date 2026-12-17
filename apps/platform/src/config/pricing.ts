import { offeredEndingsText } from "./domains";

// Every price and condition shown on the site, in one place: the home page plans, the help
// answers, the terms, the checkout and the client's dashboard read from here, and the server
// computes the amount charged from the plan (never from a value sent by the browser).
// Model: a one-time payment per site, no monthly plan. Three plans (owner's decision of
// 2026-11-30, E50): Essencial, Completo (highlighted) and Premium.

export const planIds = ["essencial", "completo", "premium"] as const;
export type PlanId = (typeof planIds)[number];

export interface Plan {
  name: string;
  /** One line under the name. */
  tagline: string;
  /** One-time payment, in BRL. */
  price: number;
  /**
   * Launch price, in BRL. When set, the page shows `price` crossed out next to it and this is
   * what the client pays.
   */
  launchPrice: number | null;
  /**
   * Test price, in BRL (E58). When set, the server charges this and the site's payment screen
   * shows it as "Preço de teste"; the home page, terms, help and renewals keep `price`. It is
   * for the owner to try a real payment; `pnpm check:launch` warns while any plan has one.
   */
  testPrice: number | null;
  /** Hosting included with the payment. */
  hostingMonths: number;
  /**
   * Changes through the dashboard included after publishing: for `days` or `months`, and at
   * most `perMonth` changes a month when set (only shown when enforced, see
   * `adjustmentsPerMonthEnforced`).
   */
  adjustments: { days?: number; months?: number; perMonth?: number };
  /** How the team answers (a service commitment of the owner). */
  support: string;
  /** Connecting the client's own domain is included (E25). */
  ownDomainConnection: boolean;
  /** A copy of the site to download (.zip), after the guarantee days (E50 4/4). */
  downloadIncluded: boolean;
  /** Optional yearly renewal after the included hosting, in BRL. */
  renewalPerYear: number;
  /** The highlighted plan ("Mais popular"): only one. */
  popular: boolean;
}

export const pricing = {
  plans: {
    essencial: {
      name: "Essencial",
      tagline: "Para colocar o negócio na internet sem complicação.",
      price: 197,
      launchPrice: null,
      testPrice: 1, // TEMPORÁRIO (E58): preço de teste. Reverter para null.
      hostingMonths: 12,
      adjustments: { days: 7 },
      support: "Central de ajuda",
      ownDomainConnection: false,
      downloadIncluded: false,
      renewalPerYear: 79,
      popular: false,
    },
    completo: {
      name: "Completo",
      tagline: "Seu endereço próprio e um mês para deixar tudo do seu jeito.",
      price: 297,
      launchPrice: null,
      testPrice: 1, // TEMPORÁRIO (E58): preço de teste. Reverter para null.
      hostingMonths: 12,
      adjustments: { days: 30 },
      support: "Central de ajuda e e-mail",
      ownDomainConnection: true,
      downloadIncluded: true,
      renewalPerYear: 149,
      popular: true,
    },
    premium: {
      name: "Premium",
      tagline: "Para quem quer o site sempre atualizado, o ano todo.",
      price: 497,
      launchPrice: null,
      testPrice: 1, // TEMPORÁRIO (E58): preço de teste. Reverter para null.
      hostingMonths: 12,
      adjustments: { months: 12, perMonth: 2 },
      support: "Resposta prioritária",
      ownDomainConnection: true,
      downloadIncluded: true,
      renewalPerYear: 249,
      popular: false,
    },
  } satisfies Record<PlanId, Plan> as Record<PlanId, Plan>,
  /** The plan picked when the client did not choose one. */
  defaultPlan: "completo" as PlanId,
  /**
   * Whether the per-month limit on changes (`adjustments.perMonth`) is enforced by the server.
   * Until it is, the pages never promise "até N alterações por mês".
   */
  adjustmentsPerMonthEnforced: false,
  /** Days to withdraw with a full refund; the site belongs to the client after them (E50). */
  guaranteeDays: 7,
  /**
   * False until the guarantee and refund texts are reviewed by a lawyer. While false, those
   * texts carry a visible "pendente de revisão jurídica" mark. Do not publish to
   * production without the owner's confirmation.
   */
  legalReviewed: false,
  /**
   * How Stripe charges (E53). Hosted Checkout in reais, with the payment methods turned on in
   * Stripe's Dashboard (card and Pix). Checked in Stripe's API reference on 2026-12-04.
   */
  payments: {
    currency: "brl" as const,
    /** How long a Pix code can be paid. Stripe accepts 10 s to 14 days (default 24 h). */
    pixExpiresAfterSeconds: 3600,
    /** How long the Checkout page stays open. Stripe accepts 30 min to 24 h. */
    checkoutExpiresAfterSeconds: 3600,
    /**
     * Boleto stays off at launch: it confirms only on the next business day and is due in days.
     * Turn it on here and in Stripe's Dashboard to offer it.
     */
    boletoEnabled: false,
  },
};

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && (planIds as readonly string[]).includes(value);
}

/** The plan's terms. */
export function planOf(id: PlanId): Plan {
  return pricing.plans[id];
}

/**
 * What the client pays for a plan today, in BRL: the test price while one is set (E58), else the
 * launch price when there is one, else the price.
 */
export function planPrice(id: PlanId): number {
  const plan = planOf(id);
  return plan.testPrice ?? plan.launchPrice ?? plan.price;
}

/** True while any plan has a test price (E58): the team panel and `check:launch` say so. */
export function testPriceActive(): boolean {
  return planIds.some((id) => planOf(id).testPrice !== null);
}

/** What the server charges for a plan, in cents. */
export function planAmountCents(id: PlanId): number {
  return Math.round(planPrice(id) * 100);
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

/** "R$ 297" (whole reais; non-breaking space as Intl writes it). */
export function formatBRL(value: number): string {
  return brl.format(value);
}

/**
 * "Essencial R$ 197, Completo R$ 297 ou Premium R$ 497", with "(preço de lançamento; o normal
 * é …)" after a plan that has a launch price. For help answers and terms.
 */
export function planPriceList(): string {
  const items = planIds.map((id) => {
    const plan = planOf(id);
    return plan.launchPrice === null
      ? `${plan.name} ${formatBRL(plan.price)}`
      : `${plan.name} ${formatBRL(plan.launchPrice)} (preço de lançamento; o normal é ${formatBRL(plan.price)})`;
  });
  return `${items.slice(0, -1).join(", ")} ou ${items.at(-1)}`;
}

/** "Essencial R$ 79, Completo R$ 149 ou Premium R$ 249": the yearly renewals. */
export function renewalList(): string {
  const items = planIds.map((id) => `${planOf(id).name} ${formatBRL(planOf(id).renewalPerYear)}`);
  return `${items.slice(0, -1).join(", ")} ou ${items.at(-1)}`;
}

/** "Essencial 7 dias, Completo 30 dias e Premium 12 meses": how long changes are included. */
export function adjustmentsList(): string {
  const items = planIds.map((id) => `${planOf(id).name} ${adjustmentsPeriod(id)}`);
  return `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`;
}

export const LEGAL_REVIEW_PENDING = "pendente de revisão jurídica";

/** "30 dias", "12 meses": how long changes are included. */
export function adjustmentsPeriod(id: PlanId): string {
  const { days, months } = planOf(id).adjustments;
  if (months) return `${months} ${months === 1 ? "mês" : "meses"}`;
  return `${days ?? 0} ${days === 1 ? "dia" : "dias"}`;
}

/** Days of changes included, for the dashboard countdown (a month counted as 30 days). */
export function adjustmentsDaysOf(id: PlanId): number {
  const { days, months } = planOf(id).adjustments;
  return months ? months * 30 : (days ?? 0);
}

export interface PlanFeature {
  /** The same keys, in the same order, for every plan, so the cards compare line by line. */
  key: "address" | "hosting" | "adjustments" | "support" | "download" | "guarantee";
  text: string;
  /** False for what the plan does not include: shown as a neutral line, never as an error. */
  included: boolean;
}

/**
 * The address line of a plan; `sitesDomain` comes from the environment (lib/site-url).
 * `domainAutomated`: whether BrotaSites registers the domain itself now (E51; computed at
 * runtime by lib/domains/automated.ts). Until then, the plans with a domain offer connecting the
 * domain the client already has (E25).
 */
function addressLine(id: PlanId, sitesDomain: string, domainAutomated: boolean): PlanFeature {
  const plan = planOf(id);
  if (!plan.ownDomainConnection) {
    return { key: "address", text: `Endereço seunegocio.${sitesDomain}`, included: true };
  }
  return {
    key: "address",
    text: domainAutomated
      ? `Domínio próprio incluído (${offeredEndingsText()})`
      : "Use o seu próprio domínio (conexão incluída)",
    included: true,
  };
}

/** Everything a plan includes, as the cards, the checkout and the comparison table list it. */
export function featuresOf(
  id: PlanId,
  sitesDomain: string,
  domainAutomated = false,
): PlanFeature[] {
  const plan = planOf(id);
  const perMonth =
    pricing.adjustmentsPerMonthEnforced && plan.adjustments.perMonth
      ? `, até ${plan.adjustments.perMonth} alterações por mês`
      : "";
  return [
    addressLine(id, sitesDomain, domainAutomated),
    { key: "hosting", text: `${plan.hostingMonths} meses de hospedagem`, included: true },
    {
      key: "adjustments",
      text: `Ajustes pelo painel por ${adjustmentsPeriod(id)}${perMonth}`,
      included: true,
    },
    { key: "support", text: plan.support, included: true },
    plan.downloadIncluded
      ? {
          key: "download",
          text: `Cópia do site para baixar, depois dos ${pricing.guaranteeDays} dias de garantia`,
          included: true,
        }
      : { key: "download", text: "Sem cópia para baixar", included: false },
    {
      key: "guarantee",
      text: `${pricing.guaranteeDays} dias para desistir com devolução`,
      included: true,
    },
  ];
}
