import type { VisitStore } from "./visits";

// The client sites' visits: the Worker writes them to Workers Analytics Engine, which keeps three
// months; this copies the daily totals of the last days to our database (the daily routine, and
// whenever the team opens "Análises"). Same read-only token as the Cloudflare usage.

const DAYS = 7;
const TIMEOUT_MS = 5_000;

// The engine may sample a very busy site: each row stands for _sample_interval points.
const QUERY = `SELECT index1 AS subdomain, blob1 AS visit_day,
  SUM(_sample_interval * double1) AS visits, SUM(_sample_interval * double2) AS views
FROM brotasites_visits WHERE timestamp > NOW() - INTERVAL '${DAYS + 1}' DAY
GROUP BY subdomain, visit_day FORMAT JSON`;

export interface SiteVisitRow {
  subdomain: string;
  day: string;
  visits: number;
  views: number;
}

type Env = Record<string, string | undefined>;

export async function readSiteVisits(
  env: Env,
  today: string,
  fetcher: typeof fetch = fetch,
): Promise<SiteVisitRow[]> {
  const response = await fetcher(
    `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/analytics_engine/sql`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${env.CLOUDFLARE_ANALYTICS_API_TOKEN}` },
      body: QUERY,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (!response.ok) throw new Error(`http_${response.status}`);
  const { data } = (await response.json()) as { data?: Array<Record<string, unknown>> };
  if (!Array.isArray(data)) throw new Error("answer");
  const first = new Date(`${today}T12:00:00Z`);
  first.setUTCDate(first.getUTCDate() - (DAYS - 1));
  // The window cuts its oldest day short, so only whole days are saved.
  const from = first.toISOString().slice(0, 10);
  return data
    .map((row) => ({
      subdomain: String(row.subdomain),
      day: String(row.visit_day),
      visits: Math.round(Number(row.visits)),
      views: Math.round(Number(row.views)),
    }))
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.day) && row.day >= from && row.day <= today);
}

export type SiteVisitsState = "ok" | "not_configured" | "unreadable";

export async function syncSiteVisits(
  db: VisitStore,
  env: Env,
  today: string,
  fetcher: typeof fetch = fetch,
): Promise<SiteVisitsState> {
  if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_ANALYTICS_API_TOKEN) return "not_configured";
  try {
    const rows = await readSiteVisits(env, today, fetcher);
    if (rows.length === 0) return "ok";
    const { error } = await db.rpc("server_save_site_visits", { p_rows: rows });
    if (error) throw new Error("save");
    return "ok";
  } catch (error) {
    console.warn(`site visits: ${error instanceof Error ? error.message : "failed"}`);
    return "unreadable";
  }
}
