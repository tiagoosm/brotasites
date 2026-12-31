import { redirect } from "next/navigation";
import { paymentProvider } from "@/lib/server/payments";
import { isTeamAccount } from "@/lib/server/team";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import { PaymentScreen } from "./payment-screen";

// The server decides how this screen can pay (E53): Stripe's Checkout, the test payment (never in
// production, by paymentProvider), or nothing while payments are off. The browser never chooses.
export const dynamic = "force-dynamic";

// E67: the team never pays for its own sites, so an old payment address leads back to the site.
// The same check as the approve route: when it cannot be read, both follow the normal rule.
export default async function PaymentPage({ params }: { params: Promise<{ site: string }> }) {
  const supabase = await getServerSupabase();
  const user = (await supabase?.auth.getUser())?.data.user;
  if (user && (await isTeamAccount(getAdminSupabase(), user.id)))
    redirect(`/meus-sites/${encodeURIComponent((await params).site)}`);
  return <PaymentScreen mode={paymentProvider()?.id ?? null} />;
}
