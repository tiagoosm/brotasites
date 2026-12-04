import { NextResponse } from "next/server";
import { hosts } from "@/lib/domains/hosts";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { clientIp, guardErrors, limitKey, refuse } from "@/lib/server/guard";
import { paymentProvider } from "@/lib/server/payments";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { currentUser, errors, fail } from "@/lib/server/session";
import { checkoutDeps, createOrReuseCheckout, stripeClient } from "@/lib/server/stripe";

// Opens Stripe's Checkout for a pending payment of the person's own site (E53) and answers with
// the address to go to. The body is ignored: the amount and the plan come from the payment row,
// which the server wrote from the plan (server_approve). Confirmation comes only from Stripe's
// webhook, never from this route or from the page the client returns to.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(404, errors.notFound);
  if (paymentProvider()?.id !== "stripe") return fail(404, errors.notFound);
  const session = await currentUser();
  if ("error" in session) return session.error;
  const { user } = session;
  if (!user.email) return fail(403, errors.unavailable);
  if (!(await withinLimits(rulesFor("payments", clientIp(request), user.id, limitKey)))) {
    return refuse(429, guardErrors.rateLimited);
  }

  const env = stripeEnv();
  const stripe = stripeClient();
  const deps = stripe && checkoutDeps(stripe);
  if (!env.ok || !deps)
    return fail(503, "Os pagamentos ainda não estão ligados. Tente de novo mais tarde.");

  const result = await createOrReuseCheckout(deps, {
    paymentId: id,
    userId: user.id,
    email: user.email,
    platformUrl: hosts.platformUrl,
    now: new Date(),
    livemode: env.livemode,
  });
  if (!result.ok) return fail(result.status, result.error);
  return NextResponse.json({ url: result.url });
}
