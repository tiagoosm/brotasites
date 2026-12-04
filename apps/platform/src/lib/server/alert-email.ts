import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saoPauloDay } from "@/lib/admin/services";
import type { TodayAnswer, TodayItem } from "@/lib/admin/today";
import { adminUrl } from "@/lib/domains/hosts";
import { collectToday } from "@/lib/server/today";

// E52 PR 4: the team's alert email. The daily crons build "Hoje" and send one email with every
// urgent or attention item not emailed yet that São Paulo day; each item is claimed in
// `admin_alert_emails` first, so a second run the same day sends nothing again. A failed send
// gives its claims back, so the next run tries again. The email has titles and plain-words
// contexts only; logs carry codes only. Without the three settings nothing is sent or claimed.

const RESEND_URL = "https://api.resend.com/emails";
/** The ids the claims table accepts (its check constraint). */
const ALERT_ID = /^[a-z0-9_-]{1,120}$/;

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface AlertClaims {
  /**
   * Claims these alert ids for the day; returns the ones not claimed before. A claim whose send
   * was never confirmed (the function died mid-send) can be claimed again after a while.
   */
  claim(ids: string[], day: string): Promise<string[]>;
  /** The send went out: these claims stay for the day. */
  confirm(ids: string[], day: string): Promise<void>;
  release(ids: string[], day: string): Promise<void>;
}

/** After this, a claim never confirmed is taken as a send that died, and is claimed again. */
export const UNCONFIRMED_CLAIM_MS = 15 * 60_000;

export interface AlertResult {
  sent: number;
  skipped: "not_configured" | "nothing_new" | null;
  failed: boolean;
}

export function alertDigest(items: TodayItem[]): { subject: string; text: string } {
  const count = items.length;
  const subject = `BrotaSites: ${count} ${count === 1 ? "alerta" : "alertas"} no painel`;
  const lines = items.map((item) => `• ${item.title}: ${item.context}`);
  const text = [
    "O painel da equipe tem o que precisa de vocês hoje:",
    "",
    ...lines,
    "",
    `Abrir o painel: ${adminUrl("/admin")}`,
    "",
    "Este aviso sai uma vez por dia para cada alerta.",
  ].join("\n");
  return { subject, text };
}

export async function sendAlertDigest(deps: {
  items: TodayItem[];
  day: string;
  claims: AlertClaims;
  env: Record<string, string | undefined>;
  fetch: Fetcher;
  log: (line: string) => void;
}): Promise<AlertResult> {
  const { env } = deps;
  const to = (env.ALERT_EMAIL_TO ?? "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
  if (!env.RESEND_API_KEY || !env.ALERT_EMAIL_FROM || to.length === 0) {
    return { sent: 0, skipped: "not_configured", failed: false };
  }
  const due = deps.items.filter(
    (item) =>
      (item.severity === "urgent" || item.severity === "attention") && ALERT_ID.test(item.id),
  );
  if (due.length === 0) return { sent: 0, skipped: "nothing_new", failed: false };
  const claimed = new Set(
    await deps.claims.claim(
      due.map((item) => item.id),
      deps.day,
    ),
  );
  const fresh = due.filter((item) => claimed.has(item.id));
  if (fresh.length === 0) return { sent: 0, skipped: "nothing_new", failed: false };
  const ids = fresh.map((item) => item.id);
  const digest = alertDigest(fresh);
  // The key follows the email itself: a retry of the same email is deduplicated by Resend, a
  // different one (new numbers) is a new email.
  const hash = createHash("sha256")
    .update(`${digest.subject}\n${digest.text}\n${to.join(",")}`)
    .digest("hex")
    .slice(0, 32);
  let code: string | null = null;
  try {
    const response = await deps.fetch(RESEND_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
        "idempotency-key": `alerts-${deps.day}-${hash}`,
      },
      body: JSON.stringify({
        from: env.ALERT_EMAIL_FROM,
        to,
        subject: digest.subject,
        text: digest.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) code = `http_${response.status}`;
  } catch {
    code = "send_failed";
  }
  if (code) {
    deps.log(`alerts/email: ${code}`);
    await deps.claims.release(ids, deps.day);
    return { sent: 0, skipped: null, failed: true };
  }
  await deps.claims.confirm(ids, deps.day);
  return { sent: fresh.length, skipped: null, failed: false };
}

/** The claims over `admin_alert_emails` (service role). */
export function supabaseAlertClaims(db: SupabaseClient): AlertClaims {
  return {
    async claim(ids, day) {
      const stale = new Date(Date.now() - UNCONFIRMED_CLAIM_MS).toISOString();
      const cleared = await db
        .from("admin_alert_emails")
        .delete()
        .eq("day", day)
        .eq("sent", false)
        .lt("sent_at", stale);
      if (cleared.error) throw new Error("admin_alert_emails");
      const { data, error } = await db
        .from("admin_alert_emails")
        .upsert(
          ids.map((alert_id) => ({ alert_id, day })),
          { onConflict: "alert_id,day", ignoreDuplicates: true },
        )
        .select("alert_id");
      if (error) throw new Error("admin_alert_emails");
      return (data ?? []).map((row) => String(row.alert_id));
    },
    async confirm(ids, day) {
      const { error } = await db
        .from("admin_alert_emails")
        .update({ sent: true })
        .eq("day", day)
        .in("alert_id", ids);
      if (error) throw new Error("admin_alert_emails");
    },
    async release(ids, day) {
      const { error } = await db
        .from("admin_alert_emails")
        .delete()
        .eq("day", day)
        .in("alert_id", ids);
      if (error) throw new Error("admin_alert_emails");
    },
  };
}

/**
 * The daily crons' step: build "Hoje" and email what is new today. A source of "Hoje" that
 * cannot be read does not stop the others from being emailed (collectToday reads each alone).
 */
export async function emailTeamAlerts(
  db: SupabaseClient,
  deps: {
    collect?: (db: SupabaseClient) => Promise<TodayAnswer>;
    claims?: AlertClaims;
    env?: Record<string, string | undefined>;
    fetch?: Fetcher;
    day?: string;
  } = {},
): Promise<AlertResult & { unreadable: number }> {
  const today = await (deps.collect ?? collectToday)(db);
  const result = await sendAlertDigest({
    items: today.items,
    day: deps.day ?? saoPauloDay(),
    claims: deps.claims ?? supabaseAlertClaims(db),
    env: deps.env ?? process.env,
    fetch: deps.fetch ?? fetch,
    log: (line) => console.warn(line),
  });
  return { ...result, unreadable: today.unreadable.length };
}
