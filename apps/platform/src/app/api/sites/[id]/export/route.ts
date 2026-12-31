import { NextResponse } from "next/server";
import { isPlanId } from "@/config/pricing";
import { exportRefusal, ownership, withdrawnRefusal } from "@/lib/ownership";
import { exportLink } from "@/lib/server/hosting";
import { errors, fail, ownSite } from "@/lib/server/session";
import { hasCourtesy, isTeamAccount } from "@/lib/server/team";
import { getAdminSupabase } from "@/lib/supabase/admin";

// The client's copy of the published site: a short-lived link to the .zip of the live version,
// for the owner of a paid, published site. Also while the site is offline (E42): the client
// keeps their copy before a deletion. E50: only in the plans that include the copy, and only
// after the guarantee days from the confirmed payment, when the site becomes the client's
// (lib/ownership.ts); before that, 409 with the day it opens. E67: at once for the team's own
// sites and for a courtesy.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owned = await ownSite(id);
  if ("error" in owned) return owned.error;
  const { site, supabase } = owned;
  if (!["live", "grace", "offline"].includes(site.status as string) || !site.subdomain) {
    return fail(409, "O download fica disponível depois que o site entra no ar.");
  }
  const [{ data: paid }, { data: withdrawn }, courtesy, team] = await Promise.all([
    supabase
      .from("payments")
      .select("plan, paid_at")
      .eq("site_id", id)
      .eq("purpose", "publish")
      .eq("status", "paid")
      .order("paid_at", { ascending: false })
      .limit(1),
    // A withdrawal is a refund of the publishing; a refunded renewal is not (E54).
    supabase
      .from("refund_requests")
      .select("id, payments!inner(purpose)")
      .eq("site_id", id)
      .eq("payments.purpose", "publish")
      .limit(1),
    hasCourtesy(supabase, id),
    isTeamAccount(getAdminSupabase(), owned.user.id),
  ]);
  // A withdrawal undoes the purchase within the guarantee: the site never becomes the client's.
  if (withdrawn?.length) return fail(409, withdrawnRefusal);
  const payment = paid?.[0] as { plan?: unknown; paid_at?: string | null } | undefined;
  const refusal = exportRefusal(
    ownership(
      isPlanId(payment?.plan) ? payment.plan : null,
      payment?.paid_at ?? null,
      undefined,
      courtesy || team,
    ),
  );
  if (refusal) return fail(409, refusal);
  const url = exportLink(site.subdomain as string);
  if (!url) return fail(503, errors.unavailable);
  return NextResponse.json({ url }, { headers: { "cache-control": "private, no-store" } });
}
