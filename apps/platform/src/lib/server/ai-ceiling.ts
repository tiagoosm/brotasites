import { aiCeilingMessage } from "@brotasites/schema/job-error";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aiBudget } from "@/lib/admin/budget";

// The AI ceiling per account (docs/product.md), asked before a round is counted, so the client
// reads why and when it opens and the site stays as it was. The jobs check it again.

/** What the client reads at the ceiling, or null when the account may go on. */
export async function aiCeilingNotice(
  db: Pick<SupabaseClient, "rpc">,
  accountId: string,
  siteId: string,
): Promise<string | null> {
  const { data, error } = await db.rpc("ai_account_balance", {
    p_account: accountId,
    p_site: siteId,
    p_limit: aiBudget().maxPerAccountUsd,
  });
  const balance = data as { open: boolean; opensAt: string | null } | null;
  // A balance that cannot be read never blocks a client.
  if (error || !balance || balance.open) return null;
  return aiCeilingMessage(balance.opensAt ? new Date(balance.opensAt) : null);
}
