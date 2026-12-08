import { describe, expect, it } from "vitest";
import { pricing } from "@/config/pricing";
import { checkoutSessionParams } from "./checkout-params";

const now = new Date("2026-12-04T12:00:00Z");
const input = {
  paymentId: "11111111-1111-4111-8111-111111111111",
  siteId: "22222222-2222-4222-8222-222222222222",
  plan: "completo" as const,
  amountCents: 29700,
  email: "cliente@exemplo.com.br",
  platformUrl: "https://brotasites.com.br",
  now,
};

describe("checkoutSessionParams", () => {
  const params = checkoutSessionParams(input);

  it("charges the amount the server recorded, in reais, for the plan", () => {
    expect(params.mode).toBe("payment");
    expect(params.line_items).toEqual([
      {
        quantity: 1,
        price_data: {
          currency: "brl",
          unit_amount: 29700,
          product_data: { name: "Site BrotaSites — Plano Completo" },
        },
      },
    ]);
  });

  it("charges in reais only: no conversion to another currency (Adaptive Pricing off)", () => {
    // The webhook compares Stripe's amount and currency with the row; a converted total would
    // never match. Stripe turns Adaptive Pricing on by default (seen in the sandbox, 2026-12-04).
    expect(params.adaptive_pricing).toEqual({ enabled: false });
  });

  it("ties the session to the payment, the site and the plan", () => {
    const metadata = { payment_id: input.paymentId, site_id: input.siteId, plan: "completo" };
    expect(params.client_reference_id).toBe(input.paymentId);
    expect(params.metadata).toEqual(metadata);
    expect(params.payment_intent_data?.metadata).toEqual(metadata);
  });

  it("keeps the payment methods dynamic, with boleto off at launch", () => {
    expect(pricing.payments.boletoEnabled).toBe(false);
    // Neither a fixed list nor an allow-list: Stripe's Dashboard decides (card and Pix).
    expect(Object.keys(params)).not.toContain("payment_method_types");
    expect(Object.keys(params)).not.toContain("allowed_payment_method_types");
    expect(params.excluded_payment_method_types).toEqual(["boleto"]);
  });

  it("lets boleto in when it is turned on", () => {
    const withBoleto = checkoutSessionParams({ ...input, boletoEnabled: true });
    expect(withBoleto.excluded_payment_method_types).toBeUndefined();
  });

  it("expires the Pix code and the session after an hour", () => {
    expect(params.payment_method_options?.pix?.expires_after_seconds).toBe(3600);
    expect(params.expires_at).toBe(Math.floor(now.getTime() / 1000) + 3600);
  });

  it("asks for the CPF or CNPJ and sends Stripe's receipt to the account's email", () => {
    expect(params.tax_id_collection).toEqual({ enabled: true, required: "if_supported" });
    expect(params.customer_email).toBe(input.email);
    expect(params.payment_intent_data?.receipt_email).toBe(input.email);
    expect(params.locale).toBe("pt-BR");
  });

  it("returns to the payment page, saying how the client came back", () => {
    const page = `https://brotasites.com.br/meus-sites/${input.siteId}/pagamento?p=${input.paymentId}`;
    expect(params.success_url).toBe(`${page}&volta=ok`);
    expect(params.cancel_url).toBe(`${page}&volta=cancelado`);
  });

  it("names a renewal for what it buys and returns to the site's page (E54)", () => {
    const renewal = checkoutSessionParams({ ...input, amountCents: 14900, purpose: "renewal" });
    expect(renewal.line_items?.[0]?.price_data?.product_data?.name).toBe(
      "Renovação BrotaSites — Plano Completo — 12 meses",
    );
    expect(renewal.line_items?.[0]?.price_data?.unit_amount).toBe(14900);
    const metadata = {
      payment_id: input.paymentId,
      site_id: input.siteId,
      plan: "completo",
      purpose: "renewal",
    };
    expect(renewal.metadata).toEqual(metadata);
    expect(renewal.payment_intent_data?.metadata).toEqual(metadata);
    const page = `https://brotasites.com.br/meus-sites/${input.siteId}?p=${input.paymentId}`;
    expect(renewal.success_url).toBe(`${page}&volta=ok`);
    expect(renewal.cancel_url).toBe(`${page}&volta=cancelado`);
  });

  it("never lets a session live less than Stripe's 30 minutes", () => {
    const short = checkoutSessionParams({ ...input, checkoutExpiresAfterSeconds: 60 });
    expect(short.expires_at).toBe(Math.floor(now.getTime() / 1000) + 1800);
  });
});
