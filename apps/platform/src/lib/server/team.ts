import type { SupabaseClient } from "@supabase/supabase-js";

// E67: the team's own sites have no limits and no payment (docs/product.md, "Team accounts").
// Always asked with the site's owner, never with who is looking: someone on the team working on a
// client's site does not free the client. The rule itself is private.is_team_account.

/** Whether the account is on the team. One that cannot be read has the normal limits. */
export async function isTeamAccount(
  db: Pick<SupabaseClient, "rpc"> | null,
  ownerId: string,
): Promise<boolean> {
  if (!db) return false;
  const { data, error } = await db.rpc("server_is_team_account", { p_user_id: ownerId });
  return !error && data === true;
}

/** Whether the site was published by the team's courtesy. In doubt, no. */
export async function hasCourtesy(
  db: Pick<SupabaseClient, "from">,
  siteId: string,
): Promise<boolean> {
  const { data, error } = await db.from("site_courtesies").select("site_id").eq("site_id", siteId);
  return !error && (data ?? []).length > 0;
}
