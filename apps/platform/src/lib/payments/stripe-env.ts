// Stripe's keys (E53), read only on the server. Hosted Checkout needs no publishable key, so no
// NEXT_PUBLIC_ variable exists. Errors name the variables, never their values, and whether the
// payments are real comes from the key itself: a live key charges real money, a test key never.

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
  if (invalid.length > 0) return { ok: false, invalid };
  return { ok: true, secretKey, webhookSecret, livemode: /^(sk|rk)_live_/.test(secretKey) };
}
