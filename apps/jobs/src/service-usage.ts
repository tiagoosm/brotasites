// E52 PR 3: the Trigger.dev schedule's side of the daily service-usage collection. The
// collectors run in the platform (they read its database and the Cloudflare token there); this
// only calls /api/cron/services with the cron secret. Optional: without PLATFORM_CRON_URL and
// CRON_SECRET in Trigger.dev it skips, and the Vercel cron (keep-alive) still collects daily.

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export async function pingServiceUsage(
  env: Record<string, string | undefined>,
  fetcher: Fetch = fetch,
): Promise<{ skipped: "not_configured" } | { saved: number; failed: string[] }> {
  const base = env.PLATFORM_CRON_URL?.replace(/\/+$/, "");
  const secret = env.CRON_SECRET;
  if (!base || !secret) return { skipped: "not_configured" };
  const response = await fetcher(`${base}/api/cron/services`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  if (!response.ok) throw new Error(`service-usage: http_${response.status}`);
  const body = (await response.json()) as { saved?: number; failed?: string[] };
  return { saved: body.saved ?? 0, failed: body.failed ?? [] };
}
