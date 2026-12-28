// Visits to the client sites, counted here on the server (owner's request of 2026-12-28): nothing
// is added to the page, no cookie, no script. One point per page opened, holding only the site's
// address, the day and two numbers. The IP address and the browser are never written; the browser's
// name is only read to leave robots out. The panel copies the daily totals (docs/hosting.md).

export interface VisitsEnv {
  /** Workers Analytics Engine. Without it, nothing is counted. */
  VISITS?: AnalyticsEngineDataset;
  PLATFORM_URL?: string;
}

/** Robots, link previews and scripts. "CUBOT" is a phone's brand. */
const ROBOT =
  /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|externalagent|whatsapp\/|telegram|preview|monitor|uptime|scan/i;

function hostOf(address: string | null | undefined): string | null {
  try {
    return address ? new URL(address).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** What this answer adds: a view, and a visit when the person came from outside the site. */
export function visitOf(
  request: Request,
  response: Response,
  platformUrl: string | undefined,
): { visits: number; views: number } | null {
  if (request.method !== "GET" || (response.status !== 200 && response.status !== 304)) return null;
  if (!response.headers.get("content-type")?.startsWith("text/html")) return null;
  const agent = request.headers.get("user-agent") ?? "";
  if (!agent.startsWith("Mozilla/") || ROBOT.test(agent)) return null;
  if (request.headers.get("sec-purpose")?.includes("prefetch")) return null;
  const dest = request.headers.get("sec-fetch-dest");
  if (dest && dest !== "document") return null;
  const from = hostOf(request.headers.get("referer"));
  const platform = hostOf(platformUrl);
  // The team's panel and the owner's own dashboard open the site from there.
  if (from && platform && (from === platform || from.endsWith(`.${platform}`))) return null;
  return { visits: from === new URL(request.url).hostname.toLowerCase() ? 0 : 1, views: 1 };
}

/** The day in São Paulo (always UTC-3 since 2019). */
const dayOf = (at: Date) => new Date(at.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

/** Counting never delays the answer nor breaks it. */
export function countVisit(
  request: Request,
  response: Response,
  env: VisitsEnv,
  subdomain: string,
  at = new Date(),
): void {
  try {
    const visit = env.VISITS && visitOf(request, response, env.PLATFORM_URL);
    if (!visit) return;
    env.VISITS?.writeDataPoint({
      indexes: [subdomain],
      blobs: [dayOf(at)],
      doubles: [visit.visits, visit.views],
    });
  } catch {
    console.warn("visits: write_failed");
  }
}
