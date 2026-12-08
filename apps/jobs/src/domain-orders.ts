// E54 PR 3: the Trigger.dev schedule's side of the managed domains' routine. The routine runs in
// the platform (it holds the registrar's keys and the database); this only calls
// /api/cron/domain-orders with the cron secret, every 15 minutes. Without PLATFORM_CRON_URL and
// CRON_SECRET in Trigger.dev it skips. The platform keeps one run at a time (routine_runs) and
// "Hoje" warns the team when no good run happened for an hour while orders wait.

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type DomainOrdersAnswer = { skipped: "not_configured" | "locked" } | { ran: true };

export async function pingDomainOrders(
  env: Record<string, string | undefined>,
  fetcher: Fetch = fetch,
): Promise<DomainOrdersAnswer> {
  const base = env.PLATFORM_CRON_URL?.replace(/\/+$/, "");
  const secret = env.CRON_SECRET;
  if (!base || !secret) return { skipped: "not_configured" };
  const response = await fetcher(`${base}/api/cron/domain-orders`, {
    headers: { authorization: `Bearer ${secret}` },
    // The platform's route stops at 60 s (maxDuration); never wait past that much longer.
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new Error(`domain-orders: http_${response.status}`);
  const body = (await response.json()) as { skipped?: string };
  if (body.skipped === "locked") return { skipped: "locked" };
  // Counts only reach the run's log; the orders' details stay in the platform.
  return { ran: true };
}
