// E53 PR 4: the Trigger.dev schedule's side of the daily reconciliation with Stripe. The
// comparison runs in the platform (it holds Stripe's key and the database); this only calls
// /api/cron/stripe-reconcile with the cron secret. Without PLATFORM_CRON_URL and CRON_SECRET in
// Trigger.dev it skips. Findings reach the team through "Hoje" and the daily alert email.

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type ReconcileAnswer =
  | { skipped: "not_configured" }
  | { checked: number; failed: number; found: number };

export async function pingStripeReconcile(
  env: Record<string, string | undefined>,
  fetcher: Fetch = fetch,
): Promise<ReconcileAnswer> {
  const base = env.PLATFORM_CRON_URL?.replace(/\/+$/, "");
  const secret = env.CRON_SECRET;
  if (!base || !secret) return { skipped: "not_configured" };
  const response = await fetcher(`${base}/api/cron/stripe-reconcile`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  if (!response.ok) throw new Error(`stripe-reconcile: http_${response.status}`);
  const body = (await response.json()) as {
    skipped?: string;
    checked?: number;
    failed?: number;
    found?: number;
  };
  if (body.skipped === "not_configured") return { skipped: "not_configured" };
  return { checked: body.checked ?? 0, failed: body.failed ?? 0, found: body.found ?? 0 };
}
