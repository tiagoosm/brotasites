import { type PlanId, planAmountCents } from "@/config/pricing";

// Payments behind one interface (E53: Stripe; the test payment outside production). Stripe
// charges on its hosted Checkout and confirms only through its signed webhook; the test payment
// is confirmed by hand on the platform's own screen, and never in production.

export interface PaymentProvider {
  readonly id: "stub" | "stripe";
  /** Where the client pays a pending payment. */
  checkoutPath(siteId: string, paymentId: string): string;
}

const paymentPage = (siteId: string, paymentId: string) =>
  `/meus-sites/${siteId}/pagamento?p=${paymentId}`;

export const stubPayments: PaymentProvider = { id: "stub", checkoutPath: paymentPage };

/** Stripe: the payment page sends the client to Stripe's Checkout from there. */
export const stripePayments: PaymentProvider = { id: "stripe", checkoutPath: paymentPage };

/** The configured provider, or null when payments are off. */
export function paymentProvider(
  env: Record<string, string | undefined> = process.env,
): PaymentProvider | null {
  if (env.PAYMENTS_MODE === "stripe") return stripePayments;
  if (env.PAYMENTS_MODE === "stub" && env.VERCEL_ENV !== "production") return stubPayments;
  return null;
}

/**
 * What publishing a site with this plan costs, in cents, from config/pricing.ts. The server
 * computes it from the plan: an amount sent by the browser is never charged (E50).
 */
export function publishAmountCents(plan: PlanId): number {
  return planAmountCents(plan);
}
