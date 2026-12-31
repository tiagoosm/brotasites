import { after, NextResponse } from "next/server";
import { isPlanId } from "@/config/pricing";
import { stripeEnv } from "@/lib/payments/stripe-env";
import { recordAdminAction } from "@/lib/server/audit";
import { triggerJob } from "@/lib/server/jobs";
import { paymentProvider, publishAmountCents } from "@/lib/server/payments";
import { accountErrors, errors, fail, ownSite } from "@/lib/server/session";
import { checkoutDeps, expireOtherCheckouts, stripeClient } from "@/lib/server/stripe";
import { isTeamAccount } from "@/lib/server/team";
import { getAdminSupabase } from "@/lib/supabase/admin";

const planError = "Escolha um plano: Essencial, Completo ou Premium.";

const approveErrors: Record<string, [number, string]> = {
  wrong_status: [409, "O site não está pronto para aprovar. Atualize a página."],
  no_subdomain: [409, "Escolha e guarde o endereço do site antes de aprovar."],
  site_not_found: [404, errors.notFound],
  email_not_confirmed: [403, accountErrors.emailNotConfirmed],
  invalid_plan: [400, planError],
  not_team: [403, "Só a equipe publica por cortesia."],
};

/** No payment to keep: every open Checkout of the site is closed. */
const NO_PAYMENT = "00000000-0000-0000-0000-000000000000";

function refusal(reason: string | undefined) {
  const code = Object.keys(approveErrors).find((key) => reason?.includes(key));
  const [status, message] = code
    ? (approveErrors[code] as [number, string])
    : [500, errors.unavailable];
  return fail(status, message);
}

// The client approves the finished site with a plan (E50): a payment to make, or (already
// paid) publishing. The amount comes from the plan, computed here, never from the browser.
// E67: the team publishes its own sites by courtesy, with no plan and no payment.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owned = await ownSite(id);
  if ("error" in owned) return owned.error;
  // Paying needs a confirmed email (checked again by server_approve).
  if (!owned.user.email_confirmed_at) return fail(403, accountErrors.emailNotConfirmed);
  const body = (await request.json().catch(() => null)) as {
    plan?: unknown;
    newLook?: unknown;
  } | null;
  const admin = getAdminSupabase();
  const team = await isTeamAccount(admin, owned.user.id);
  const plan = body?.plan;
  if (!team && !isPlanId(plan)) return fail(400, planError);
  const provider = paymentProvider();
  if (!admin || (!team && !provider))
    return fail(503, "Os pagamentos ainda não estão ligados. Tente de novo mais tarde.");

  // E64: a look that is not the one they chose is only paid for after a yes.
  if (body?.newLook !== true) {
    const { data: built, error: unread } = await admin
      .from("site_configs")
      .select("dropped:config->drawingDropped, sites!inner(published_at)")
      .eq("site_id", id)
      .maybeSingle();
    if (unread) return fail(503, errors.unavailable);
    const row = built as { dropped?: unknown; sites?: { published_at?: string | null } } | null;
    if (row?.dropped === true && !row.sites?.published_at) {
      return fail(409, "O visual do seu site mudou. Confira o site e confirme antes de publicar.");
    }
  }

  if (team) {
    // A password-reset session, or one without the second factor when it is on, is not enough.
    const { data: strong } = await owned.supabase.rpc("is_admin");
    if (strong !== true)
      return fail(
        403,
        "Entre de novo com a sua senha. Se a equipe usa a verificação em duas etapas, ative a sua em Conta.",
      );
    const { data, error } = await admin.rpc("server_publish_courtesy", {
      p_site_id: id,
      p_user_id: owned.user.id,
    });
    if (error) return refusal(error.message);
    const result = data as { jobId: string; courtesy?: boolean };
    // Only the first time: a new version, or a site already paid for, gives nothing.
    if (result.courtesy) {
      await recordAdminAction(admin, owned.user.id, {
        action: "site_courtesy",
        targetKind: "site",
        targetId: id,
      });
    }
    await triggerJob(result.jobId);
    // A Checkout left open from before must not take money for a site already released.
    if (provider?.id === "stripe") after(() => expireOldPlan(id, NO_PAYMENT));
    return NextResponse.json({ published: true });
  }
  if (!provider || !isPlanId(plan)) return fail(400, planError);

  const { data, error } = await admin.rpc("server_approve", {
    p_site_id: id,
    p_plan: plan,
    p_amount_cents: publishAmountCents(plan),
    p_provider: provider.id,
  });
  if (error) return refusal(error.message);
  const result = data as { paymentId?: string; jobId?: string };
  if (result.jobId) {
    await triggerJob(result.jobId);
    return NextResponse.json({ published: true });
  }
  // After answering: a slow Stripe never holds the client's plan switch.
  const paymentId = result.paymentId;
  if (provider.id === "stripe" && paymentId) after(() => expireOldPlan(id, paymentId));
  return NextResponse.json({ paymentId: result.paymentId });
}

/**
 * A plan switch (E53): the old plan's open Checkout must stop taking money now, not only when the
 * new plan's opens. Best effort: if Stripe does not answer, the checkout route still refuses to
 * open the new plan until the old session is expired (it fails closed). Runs after the answer.
 */
async function expireOldPlan(siteId: string, paymentId: string): Promise<void> {
  const env = stripeEnv();
  const stripe = stripeClient();
  const deps = stripe && checkoutDeps(stripe);
  if (!env.ok || !deps) return;
  await expireOtherCheckouts(deps, siteId, paymentId, env.livemode).catch(() => undefined);
}
