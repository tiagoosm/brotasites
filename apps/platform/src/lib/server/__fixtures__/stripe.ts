// Stripe-shaped objects for the webhook tests (E53 PR 2): trimmed copies of what the API returns
// for a Checkout Session (expanded payment_intent.latest_charge.balance_transaction), a charge
// and a dispute, in the sandbox. No real ids, no keys.

export const paymentId = "11111111-1111-4111-8111-111111111111";
export const siteId = "22222222-2222-4222-8222-222222222222";

export function rawSession(overrides: Record<string, unknown> = {}) {
  return {
    id: "cs_test_paid",
    object: "checkout.session",
    client_reference_id: paymentId,
    metadata: { payment_id: paymentId, site_id: siteId, plan: "completo" },
    status: "complete",
    payment_status: "paid",
    amount_total: 29700,
    currency: "brl",
    livemode: false,
    payment_intent: {
      id: "pi_test_paid",
      object: "payment_intent",
      next_action: null,
      latest_charge: {
        id: "ch_test_paid",
        object: "charge",
        payment_method_details: { type: "card" },
        balance_transaction: {
          id: "txn_test",
          object: "balance_transaction",
          fee: 1188,
          net: 28512,
          currency: "brl",
        },
      },
    },
    ...overrides,
  };
}

export function rawPixWaiting() {
  return rawSession({
    id: "cs_test_pix",
    payment_status: "unpaid",
    payment_intent: {
      id: "pi_test_pix",
      object: "payment_intent",
      latest_charge: null,
      payment_method_types: ["pix"],
      next_action: {
        type: "pix_display_qr_code",
        pix_display_qr_code: { expires_at: 1796400000, data: "000201..." },
      },
    },
  });
}

export function event(type: string, objectId: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `evt_test_${type.replaceAll(".", "_")}`,
    object: "event",
    type,
    livemode: false,
    data: { object: { id: objectId } },
    ...overrides,
  };
}

export const rawCharge = {
  id: "ch_test_paid",
  object: "charge",
  payment_intent: "pi_test_paid",
  amount: 29700,
  amount_refunded: 29700,
  refunded: true,
  livemode: false,
};

export const rawDispute = {
  id: "dp_test_1",
  object: "dispute",
  payment_intent: "pi_test_paid",
  charge: "ch_test_paid",
  livemode: false,
};
