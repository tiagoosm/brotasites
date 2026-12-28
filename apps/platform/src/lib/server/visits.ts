import { createHash } from "node:crypto";
import { campaignOf, deviceOf, isBot, pageOf, sourceOf } from "@/lib/visits";

// Counting a visit to the platform (panel step 4). The IP address and the browser enter this file
// and stop here: they only make the visitor's code of the day, with a random secret the database
// deletes when the day ends. They are never sent to the database nor logged.

export interface VisitStore {
  rpc(
    name: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

const code = (...parts: string[]) => createHash("sha256").update(parts.join("\n")).digest("hex");

export function visitorCode(salt: string, ip: string, userAgent: string): string {
  return code(salt, ip, userAgent);
}

/** Only today's secret is kept in memory. */
let known: { day: string; salt: string } | null = null;

async function saltOf(db: VisitStore, today: string) {
  if (known?.day === today) return known;
  const { data, error } = await db.rpc("server_visit_salt");
  const answer = data as { day?: string; salt?: string } | null;
  if (error || !answer?.day || !answer.salt) throw new Error("visit_salt");
  known = { day: answer.day, salt: answer.salt };
  return known;
}

export async function recordVisit(
  db: VisitStore,
  visit: {
    path: string;
    /** The address of the site before this one (its origin only). */
    referrer: string;
    source: string | null;
    campaign: string | null;
    ip: string;
    userAgent: string;
    ownHosts: string[];
    today: string;
  },
): Promise<void> {
  const page = pageOf(visit.path);
  if (!page || isBot(visit.userAgent)) return;
  const { day, salt } = await saltOf(db, visit.today);
  const { error } = await db.rpc("server_count_visit", {
    p_day: day,
    p_visitor: visitorCode(salt, visit.ip, visit.userAgent),
    p_address: code(salt, visit.ip),
    p_page: page,
    p_source: sourceOf(visit.source, visit.referrer, visit.ownHosts),
    p_campaign: campaignOf(visit.campaign),
    p_device: deviceOf(visit.userAgent),
  });
  if (error) throw new Error("count_visit");
}
