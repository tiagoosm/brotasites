import type Stripe from "stripe";

// Stripe signs the exact bytes it sends (E53 PR 2). The route passes the raw body, read with
// request.text() before any parsing: a body parsed and serialized again no longer matches. Any
// failure (no header, another secret, a changed body, an old timestamp) is null, never a message.
export function verifyStripeEvent(
  stripe: Stripe,
  rawBody: string,
  signature: string | null,
  secret: string,
): Stripe.Event | null {
  if (!signature) return null;
  try {
    return stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    return null;
  }
}
