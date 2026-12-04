import { NextResponse } from "next/server";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { clientIp, guardErrors, limitKey, refuse } from "@/lib/server/guard";
import { paymentProvider } from "@/lib/server/payments";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { currentUser, errors, fail } from "@/lib/server/session";
import { pixDeps, pixInstructions, stripeClient } from "@/lib/server/stripe";

// The Pix code again (E53 PR 3): for the owner of a payment whose Pix waits, the address of
// Stripe's own page with the code (only https on stripe.com). Reads only; nothing changes.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(404, errors.notFound);
  if (paymentProvider()?.id !== "stripe") return fail(404, errors.notFound);
  const session = await currentUser();
  if ("error" in session) return session.error;
  if (!(await withinLimits(rulesFor("payments", clientIp(request), session.user.id, limitKey)))) {
    return refuse(429, guardErrors.rateLimited);
  }

  const env = stripeEnv();
  const stripe = stripeClient();
  const deps = stripe && pixDeps(stripe);
  if (!env.ok || !deps)
    return fail(503, "Os pagamentos ainda não estão ligados. Tente de novo mais tarde.");

  const result = await pixInstructions(deps, {
    paymentId: id,
    userId: session.user.id,
    livemode: env.livemode,
  });
  if (!result.ok) return fail(result.status, result.error);
  return NextResponse.json({ url: result.url });
}
