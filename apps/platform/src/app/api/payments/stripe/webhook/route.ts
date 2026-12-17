import { NextResponse } from "next/server";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { describeSignatureFailure, verifyStripeEvent } from "@/lib/payments/stripe-signature";
import { paymentProvider } from "@/lib/server/payments";
import { stripeClient } from "@/lib/server/stripe";
import { processStripeEvent, webhookDeps } from "@/lib/server/stripe-webhook";

// Stripe's webhook (E53 PR 2): the only way a Stripe payment is confirmed. The signature is
// checked on the raw body; the event then names objects that are fetched again from Stripe's API
// (lib/server/stripe-webhook.ts). Answers carry no details: Stripe needs only the status.
export const dynamic = "force-dynamic";

const answer = (status: number) =>
  new NextResponse(null, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  if (paymentProvider()?.id !== "stripe") return answer(404);
  const env = stripeEnv();
  const stripe = stripeClient();
  const deps = stripe && webhookDeps(stripe);
  if (!env.ok || !stripe || !deps) return answer(503);

  const rawBody = await request.text();
  const event = verifyStripeEvent(
    stripe,
    rawBody,
    request.headers.get("stripe-signature"),
    env.webhookSecret,
  );
  if (!event) {
    // Safe facts only (no secret, signature or body): why Stripe's delivery was refused.
    const facts = describeSignatureFailure(
      rawBody,
      request.headers.get("stripe-signature"),
      env.webhookSecret,
    );
    console.warn(
      `[stripe/webhook] signature refused: ${JSON.stringify({ ...facts, keyLivemode: env.livemode })}`,
    );
    return answer(400);
  }

  const result = await processStripeEvent(deps, event, env.livemode);
  if (result.status === 500) console.error(`[stripe/webhook] ${event.type} failed; Stripe retries`);
  return answer(result.status);
}
