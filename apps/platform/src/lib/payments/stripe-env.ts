// Stripe's keys (E53), read only on the server. Hosted Checkout needs no publishable key, so no
// NEXT_PUBLIC_ variable exists. Errors name the variables, never their values, and whether the
// payments are real comes from the key itself: a live key charges real money, a test key never.
// A live key is refused unless it runs in production AND the owner turned STRIPE_LIVE=on, so a
// live key pasted into a preview or a local file never charges anyone.

export type StripeEnvResult =
  | { ok: true; secretKey: string; webhookSecret: string; livemode: boolean }
  | { ok: false; invalid: string[] };

const SECRET_KEY = /^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/;
const WEBHOOK_SECRET = /^whsec_[A-Za-z0-9+/=]{10,}$/;

export function stripeEnv(env: Record<string, string | undefined> = process.env): StripeEnvResult {
  const secretKey = env.STRIPE_SECRET_KEY?.trim() ?? "";
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  const invalid: string[] = [];
  if (!SECRET_KEY.test(secretKey)) invalid.push("STRIPE_SECRET_KEY");
  if (!WEBHOOK_SECRET.test(webhookSecret)) invalid.push("STRIPE_WEBHOOK_SECRET");
  const livemode = /^(sk|rk)_live_/.test(secretKey);
  if (livemode && (env.VERCEL_ENV !== "production" || env.STRIPE_LIVE?.trim() !== "on")) {
    invalid.push("STRIPE_LIVE");
  }
  if (invalid.length > 0) return { ok: false, invalid };
  return { ok: true, secretKey, webhookSecret, livemode };
}

/** Whether payments are real: Stripe is the provider and its live key is accepted (E53 PR 4). */
export function stripeLive(env: Record<string, string | undefined> = process.env): boolean {
  if (env.PAYMENTS_MODE !== "stripe") return false;
  const stripe = stripeEnv(env);
  return stripe.ok && stripe.livemode;
}
