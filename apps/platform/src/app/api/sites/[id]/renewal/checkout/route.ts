import { NextResponse } from "next/server";
import { hosts } from "@/lib/domains/hosts";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { clientIp, guardErrors, limitKey, refuse } from "@/lib/server/guard";
import { paymentProvider } from "@/lib/server/payments";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { openRenewal, renewalStore } from "@/lib/server/renewal";
import { currentUser, errors, fail } from "@/lib/server/session";
import { checkoutDeps, createOrReuseCheckout, stripeClient } from "@/lib/server/stripe";
import { getAdminSupabase } from "@/lib/supabase/admin";

// Opens the yearly renewal of the person's own site (E54) and answers with Stripe's Checkout
// address. The body is ignored: the plan, the price and the period come from the server
// (lib/server/renewal.ts). Confirmation comes only from Stripe's webhook.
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
  const admin = getAdminSupabase();
  if (!env.ok || !deps || !admin)
    return fail(503, "Os pagamentos ainda não estão ligados. Tente de novo mais tarde.");

  const email = user.email;
  const result = await openRenewal(
    {
      ...renewalStore(admin),
      checkout: (paymentId) =>
        createOrReuseCheckout(deps, {
          paymentId,
          userId: user.id,
          email,
          platformUrl: hosts.platformUrl,
          now: new Date(),
          livemode: env.livemode,
          purpose: "renewal",
        }),
    },
    { siteId: id, userId: user.id, now: new Date() },
  );
  if (!result.ok) return fail(result.status, result.error);
  return NextResponse.json({ url: result.url });
}
