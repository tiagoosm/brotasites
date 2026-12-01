import type { SupabaseClient } from "@supabase/supabase-js";
import { triggerJob } from "./jobs";

// E51: the live site is built again when its main address changes (its own domain became
// active, the main address switched, the domain left), so the canonical, Open Graph and
// structured data name the right address. A "publish" job with {republish: true}: the jobs
// build the live site with the active main domain (apps/jobs, runPublish) without touching the
// site's status. Only for a site on the air; nothing to do otherwise. Never throws: the site
// keeps serving the previous build meanwhile.
export async function republishSite(db: SupabaseClient, siteId: string): Promise<boolean> {
  try {
    const { data: site } = await db.from("sites").select("status").eq("id", siteId).maybeSingle();
    if (!site || !["live", "grace"].includes(site.status as string)) return false;
    const { data: job, error } = await db
      .from("jobs")
      .insert({ site_id: siteId, kind: "publish", payload: { republish: true } })
      .select("id")
      .single();
    if (error || !job) return false;
    await triggerJob(job.id as string);
    return true;
  } catch {
    return false;
  }
}
