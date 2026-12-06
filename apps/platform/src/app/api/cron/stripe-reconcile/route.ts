import { NextResponse } from "next/server";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { cronAuthorized } from "@/lib/server/cron-auth";
import { paymentProvider } from "@/lib/server/payments";
import { stripeClient } from "@/lib/server/stripe";
import { reconcileDeps, reconcileStripe } from "@/lib/server/stripe-reconcile";

// E53 PR 4: the daily reconciliation with Stripe, for the Trigger.dev schedule
// (stripe-reconcile). Bearer CRON_SECRET only. It compares and records findings for "Hoje"; it
// never changes a payment. Answers counts only: no ids, no amounts, no Stripe message.
export async function GET(request: Request) {
  const noStore = { "cache-control": "no-store" };
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const env = stripeEnv();
  const stripe = paymentProvider()?.id === "stripe" && env.ok ? stripeClient() : null;
  const deps = stripe && reconcileDeps(stripe);
  if (!env.ok || !deps) {
    return NextResponse.json({ skipped: "not_configured" }, { headers: noStore });
  }
  try {
    const result = await reconcileStripe(deps, { now: new Date(), livemode: env.livemode });
    return NextResponse.json(
      {
        checked: result.checked,
        failed: result.failed,
        found: result.found.length,
        opened: result.opened,
        resolved: result.resolved,
      },
      { headers: noStore },
    );
  } catch {
    console.warn("api/cron/stripe-reconcile: failed");
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
}
