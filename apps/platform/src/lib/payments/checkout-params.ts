import type Stripe from "stripe";
import { type PlanId, planOf, pricing } from "@/config/pricing";

// The Checkout Session for one pending payment (E53), built only from what the server recorded:
// the payment row's amount and plan, the site and the account's email. Nothing here comes from
// the browser. Card and Pix are turned on in Stripe's Dashboard (dynamic payment methods), so no
// payment_method_types is fixed; boleto is excluded until pricing.payments.boletoEnabled.

export interface CheckoutParamsInput {
  paymentId: string;
  siteId: string;
  plan: PlanId;
  /** The payments row's amount_cents, computed by server_approve from the plan. */
  amountCents: number;
  /** The account's email: Stripe's receipt goes there. */
  email: string;
  /** The platform's address, without a trailing slash (lib/domains/hosts.ts). */
  platformUrl: string;
  now: Date;
  /** What the payment buys: the publishing (default) or a yearly renewal (E54). */
  purpose?: "publish" | "renewal";
  boletoEnabled?: boolean;
  checkoutExpiresAfterSeconds?: number;
}

/** Stripe's shortest Checkout Session. */
const MIN_SESSION_SECONDS = 30 * 60;
/** Stripe's longest Checkout Session. */
const MAX_SESSION_SECONDS = 24 * 60 * 60;

export function checkoutSessionParams(
  input: CheckoutParamsInput,
): Stripe.Checkout.SessionCreateParams {
  const { payments } = pricing;
  const boleto = input.boletoEnabled ?? payments.boletoEnabled;
  const lifetime = Math.min(
    MAX_SESSION_SECONDS,
    Math.max(
      MIN_SESSION_SECONDS,
      input.checkoutExpiresAfterSeconds ?? payments.checkoutExpiresAfterSeconds,
    ),
  );
  const renewal = input.purpose === "renewal";
  const metadata = {
    payment_id: input.paymentId,
    site_id: input.siteId,
    plan: input.plan,
    ...(renewal ? { purpose: "renewal" } : {}),
  };
  const planName = planOf(input.plan).name;
  // A renewal comes back to the site's page, where its block shows the outcome (E54).
  const page = renewal
    ? `${input.platformUrl}/meus-sites/${input.siteId}?p=${input.paymentId}`
    : `${input.platformUrl}/meus-sites/${input.siteId}/pagamento?p=${input.paymentId}`;
  return {
    mode: "payment",
    ui_mode: "hosted_page",
    locale: "pt-BR",
    // Reais only, so the webhook can compare the amount and currency with the row.
    adaptive_pricing: { enabled: false },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: payments.currency,
          unit_amount: input.amountCents,
          product_data: {
            name: renewal
              ? `Renovação BrotaSites — Plano ${planName} — 12 meses`
              : `Site BrotaSites — Plano ${planName}`,
          },
        },
      },
    ],
    client_reference_id: input.paymentId,
    metadata,
    customer_email: input.email,
    payment_intent_data: { metadata, receipt_email: input.email },
    tax_id_collection: { enabled: true, required: "if_supported" },
    payment_method_options: { pix: { expires_after_seconds: payments.pixExpiresAfterSeconds } },
    ...(boleto ? {} : { excluded_payment_method_types: ["boleto"] }),
    expires_at: Math.floor(input.now.getTime() / 1000) + lifetime,
    success_url: `${page}&volta=ok`,
    cancel_url: `${page}&volta=cancelado`,
  };
}
