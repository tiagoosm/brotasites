import { clientIp, guardErrors, json, limitKey, refuse } from "@/lib/server/guard";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { ownSite } from "@/lib/server/session";
import { getAdminSupabase } from "@/lib/supabase/admin";

// What every route of the site's domain needs (E25, E51): the site is the person's, the limits
// (per IP, per account and per site, a day), the service key on the server only.

/** Tries per site a day (searching, ordering): plenty for a person, little for a script. */
const SITE_TRIES_PER_DAY = 30;

export async function domainContext(request: Request, siteId: string, countTry = true) {
  const owned = await ownSite(siteId);
  if ("error" in owned) return { error: owned.error } as const;
  if (countTry) {
    const rules = [
      ...rulesFor("domains", clientIp(request), owned.user.id, limitKey),
      { key: limitKey("domains-site", siteId), max: SITE_TRIES_PER_DAY, windowSeconds: 86_400 },
    ];
    if (!(await withinLimits(rules)))
      return { error: refuse(429, guardErrors.rateLimited) } as const;
  }
  const db = getAdminSupabase();
  if (!db) return { error: refuse(503, guardErrors.unavailable) } as const;
  return { owned, db } as const;
}

export { json };
