import { z } from "zod";
import { saoPauloDay } from "@/lib/admin/services";
import { readHosts } from "@/lib/domains/hosts";
import { clientIp, NO_STORE, readBody } from "@/lib/server/guard";
import { recordVisit } from "@/lib/server/visits";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";

// One page opened on the platform (components/visit-counter.tsx). It always answers 204: the
// person has nothing to do about a count that failed. The team's own visits are left out.

const body = z.object({
  pagina: z.string().max(300),
  de: z.string().max(300),
  origem: z.string().max(100).nullable(),
  campanha: z.string().max(100).nullable(),
});

async function fromTheTeam(request: Request): Promise<boolean> {
  if (!/(^|;\s*)sb-[^=]*auth-token/.test(request.headers.get("cookie") ?? "")) return false;
  const supabase = await getServerSupabase();
  return (await supabase?.rpc("is_admin_member"))?.data === true;
}

export async function POST(request: Request) {
  const parsed = await readBody(request, body);
  if ("error" in parsed) return parsed.error;
  const db = getAdminSupabase();
  try {
    if (db && !(await fromTheTeam(request))) {
      const hosts = readHosts(process.env);
      await recordVisit(db, {
        path: parsed.data.pagina,
        referrer: parsed.data.de,
        source: parsed.data.origem,
        campaign: parsed.data.campanha,
        ip: clientIp(request),
        userAgent: request.headers.get("user-agent") ?? "",
        ownHosts: [new URL(hosts.platformUrl).hostname, hosts.sitesDomain],
        today: saoPauloDay(),
      });
    }
  } catch {
    console.warn("api/visita: count_failed");
  }
  return new Response(null, { status: 204, headers: NO_STORE });
}
