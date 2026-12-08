import type { SupabaseClient } from "@supabase/supabase-js";
import { limits } from "@/config/limits";
import { type SiteTerms, siteTermsOf } from "@/lib/server/domain-orders";
import { type SiteState, setHostingState } from "@/lib/server/hosting";

// The renewal's daily routine (E54 PR 2), run by the keep-alive cron. For each published site it
// works out the end of the paid hosting (the publishing plus the paid renewals) and asks the
// database for one step under the site's lock (server_renewal_tick): the dashboard notices 60,
// 30 and 7 days before; at the end, grace (still online, with the download); after the grace
// days, offline by the system (nothing deleted); back online when a renewal is paid. Then the
// Worker's state follows. A Worker write that fails is retried on the next run.

export interface RenewalCandidate {
  siteId: string;
  subdomain: string | null;
  status?: "live" | "grace" | "offline";
  terms: SiteTerms;
}

interface TickAnswer {
  action: string;
  status?: string | null;
}

export interface RenewalRoutineDeps {
  candidates: () => Promise<RenewalCandidate[]>;
  tick: (
    siteId: string,
    coveredUntil: string,
    graceDays: number,
    noticeDays: number[],
    now: Date,
  ) => Promise<TickAnswer>;
  setState: (subdomain: string, state: SiteState) => Promise<unknown>;
  log?: (message: string) => void;
}

export interface RenewalRoutineResult {
  checked: number;
  notices: number;
  grace: number;
  offline: number;
  restored: number;
  skipped: number;
  failed: number;
  unsynced: number;
}

const SITES_PAGE = 500;
/** About 37 bytes per id in the request's address: 100 stay far below any limit. */
const IDS_CHUNK = 100;

const WORKER_STATE: Record<string, SiteState> = {
  grace: "grace",
  offline: "offline",
  live: "active",
};

export async function runRenewalRoutine(
  deps: RenewalRoutineDeps,
  now: Date = new Date(),
): Promise<RenewalRoutineResult> {
  const result: RenewalRoutineResult = {
    checked: 0,
    notices: 0,
    grace: 0,
    offline: 0,
    restored: 0,
    skipped: 0,
    failed: 0,
    unsynced: 0,
  };
  const { graceDays, noticeDays } = limits.renewal;
  for (const site of await deps.candidates()) {
    // Not paid, or a withdrawal under way: the payment and withdrawal flows own those sites.
    if (!site.terms.coveredUntil || site.terms.withdrawn) {
      result.skipped += 1;
      continue;
    }
    result.checked += 1;
    let answer: TickAnswer;
    try {
      answer = await deps.tick(
        site.siteId,
        site.terms.coveredUntil,
        graceDays,
        [...noticeDays],
        now,
      );
    } catch {
      result.failed += 1;
      deps.log?.(`renewal: step failed for ${site.siteId}`);
      continue;
    }
    if (answer.action === "notice") result.notices += 1;
    if (answer.action === "grace") result.grace += 1;
    if (answer.action === "offline") result.offline += 1;
    if (answer.action === "live") result.restored += 1;
    // The Worker holds the site's status after the step, for every site: a write that failed or
    // lost a race with the webhook is put right (setHostingState writes nothing when it holds).
    const moved =
      answer.action === "grace" || answer.action === "offline" || answer.action === "live";
    const status = moved
      ? answer.action
      : answer.action === "notice"
        ? "live"
        : (answer.status ?? site.status);
    const sync = WORKER_STATE[status ?? ""];
    if (!sync || !site.subdomain) continue;
    try {
      await deps.setState(site.subdomain, sync);
    } catch {
      result.unsynced += 1;
      deps.log?.(`renewal: worker state not synced for ${site.siteId}`);
    }
  }
  return result;
}

/** The routine's dependencies on Supabase and the Worker's KV. */
export function renewalRoutineDeps(
  db: SupabaseClient,
  log?: (message: string) => void,
): RenewalRoutineDeps {
  return {
    log,
    async candidates() {
      // Every published site, a page at a time (the API caps a read), then their payments and
      // withdrawals in small chunks (the ids go in the request's address).
      const rows: { id: string; subdomain: string | null; status: "live" | "grace" | "offline" }[] =
        [];
      for (let from = 0; ; from += SITES_PAGE) {
        const page = await db
          .from("sites")
          .select("id, subdomain, status")
          .or("status.in.(live,grace),and(status.eq.offline,offline_by.eq.system)")
          .order("id")
          .range(from, from + SITES_PAGE - 1);
        if (page.error) throw new Error("database");
        rows.push(...((page.data ?? []) as typeof rows));
        if ((page.data ?? []).length < SITES_PAGE) break;
      }
      const paid: {
        site_id: string;
        purpose: string;
        plan: unknown;
        paid_at: string | null;
        covers_until: string | null;
      }[] = [];
      const withdrawn = new Set<string>();
      for (let index = 0; index < rows.length; index += IDS_CHUNK) {
        const ids = rows.slice(index, index + IDS_CHUNK).map((row) => row.id);
        const [payments, refunds] = await Promise.all([
          db
            .from("payments")
            .select("site_id, purpose, plan, paid_at, covers_until")
            .in("site_id", ids)
            .eq("status", "paid")
            .in("purpose", ["publish", "renewal"]),
          db
            .from("refund_requests")
            .select("site_id, payments!inner(purpose)")
            .in("site_id", ids)
            .eq("payments.purpose", "publish"),
        ]);
        if (payments.error || refunds.error) throw new Error("database");
        paid.push(...((payments.data ?? []) as typeof paid));
        for (const row of (refunds.data ?? []) as { site_id: string }[]) withdrawn.add(row.site_id);
      }
      const bySite = new Map<string, typeof paid>();
      for (const payment of paid) {
        bySite.set(payment.site_id, [...(bySite.get(payment.site_id) ?? []), payment]);
      }
      return rows.map((row) => ({
        siteId: row.id,
        subdomain: row.subdomain,
        status: row.status,
        terms: siteTermsOf(bySite.get(row.id) ?? [], withdrawn.has(row.id)),
      }));
    },
    async tick(siteId, coveredUntil, graceDays, noticeDays, now) {
      const { data, error } = await db.rpc("server_renewal_tick", {
        p_site_id: siteId,
        p_covered_until: coveredUntil,
        p_grace_days: graceDays,
        p_notice_days: noticeDays,
        p_now: now.toISOString(),
      });
      if (error) throw new Error("database");
      return data as TickAnswer;
    },
    setState: (subdomain, state) => setHostingState(subdomain, state),
  };
}
