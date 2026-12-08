import { NextResponse } from "next/server";
import { renewalStatus, renewalStore } from "@/lib/server/renewal";
import { currentUser, errors, fail } from "@/lib/server/session";
import { getAdminSupabase } from "@/lib/supabase/admin";

// The renewal block of the person's own site (E54): the window, the end of the hosting and the
// plan's price, worked out on the server (lib/server/renewal.ts) so the page never computes money.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(404, errors.notFound);
  const session = await currentUser();
  if ("error" in session) return session.error;
  const admin = getAdminSupabase();
  if (!admin) return fail(503, errors.unavailable);
  const result = await renewalStatus(renewalStore(admin), {
    siteId: id,
    userId: session.user.id,
    now: new Date(),
  });
  if (!result.ok) return fail(result.status, result.error);
  return NextResponse.json(result.status, { headers: { "cache-control": "no-store" } });
}
