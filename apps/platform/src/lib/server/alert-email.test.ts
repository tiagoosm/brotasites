import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { TodayItem } from "@/lib/admin/today";
import { type AlertClaims, alertDigest, emailTeamAlerts, sendAlertDigest } from "./alert-email";

const KEY = "re_segredo_de_teste_123";
const ENV = {
  RESEND_API_KEY: KEY,
  ALERT_EMAIL_TO: "equipe@brotasites.test, outra@brotasites.test",
  ALERT_EMAIL_FROM: "alertas@brotasites.test",
};
const DAY = "2026-12-04";

const item = (over: Partial<TodayItem>): TodayItem => ({
  kind: "service",
  id: "service-supabase-db_bytes",
  title: "Supabase: Banco de dados perto do limite",
  context: "425 MB de 500 MB (85%)",
  since: null,
  severity: "attention",
  href: "/admin/servicos",
  ...over,
});

/** Claims kept in memory, like the table: one per alert per day. */
function memoryClaims(): AlertClaims & { rows: Set<string>; confirmed: Set<string> } {
  const rows = new Set<string>();
  const confirmed = new Set<string>();
  return {
    rows,
    confirmed,
    async claim(ids, day) {
      const fresh = ids.filter((id) => !rows.has(`${id}|${day}`));
      for (const id of fresh) rows.add(`${id}|${day}`);
      return fresh;
    },
    async confirm(ids, day) {
      for (const id of ids) confirmed.add(`${id}|${day}`);
    },
    async release(ids, day) {
      for (const id of ids) rows.delete(`${id}|${day}`);
    },
  };
}

const ok = () => vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ id: "x" }));

describe("alertDigest", () => {
  it("lists every alert with its context and the panel's link", () => {
    const { subject, text } = alertDigest([
      item({}),
      item({ id: "budget", title: "Gasto de IA acima do normal hoje", context: "US$ 20,00" }),
    ]);
    expect(subject).toBe("BrotaSites: 2 alertas no painel");
    expect(text).toContain("• Supabase: Banco de dados perto do limite: 425 MB de 500 MB (85%)");
    expect(text).toContain("• Gasto de IA acima do normal hoje: US$ 20,00");
    expect(text).toMatch(/\/admin/);
  });

  it("says one alert in the singular", () => {
    expect(alertDigest([item({})]).subject).toBe("BrotaSites: 1 alerta no painel");
  });
});

describe("sendAlertDigest", () => {
  it("sends nothing and claims nothing without the email settings", async () => {
    const fetcher = ok();
    const claims = memoryClaims();
    const answer = await sendAlertDigest({
      items: [item({})],
      day: DAY,
      claims,
      env: { RESEND_API_KEY: KEY },
      fetch: fetcher,
      log: () => {},
    });
    expect(answer).toEqual({ sent: 0, skipped: "not_configured", failed: false });
    expect(fetcher).not.toHaveBeenCalled();
    expect(claims.rows.size).toBe(0);
  });

  it("emails only urgent and attention items, once per day", async () => {
    const fetcher = ok();
    const claims = memoryClaims();
    const items = [item({}), item({ id: "service-1", kind: "service", severity: "routine" })];
    const run = () =>
      sendAlertDigest({ items, day: DAY, claims, env: ENV, fetch: fetcher, log: () => {} });
    expect(await run()).toEqual({ sent: 1, skipped: null, failed: false });
    expect(await run()).toEqual({ sent: 0, skipped: "nothing_new", failed: false });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect([...claims.rows]).toEqual([`service-supabase-db_bytes|${DAY}`]);
    expect([...claims.confirmed]).toEqual([`service-supabase-db_bytes|${DAY}`]);
  });

  it("sends to Resend with the key, the team's addresses and an idempotency key", async () => {
    const fetcher = ok();
    await sendAlertDigest({
      items: [item({})],
      day: DAY,
      claims: memoryClaims(),
      env: ENV,
      fetch: fetcher,
      log: () => {},
    });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${KEY}`);
    expect(headers["idempotency-key"]).toMatch(/^alerts-2026-12-04-[0-9a-f]{32}$/);
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      from: "alertas@brotasites.test",
      to: ["equipe@brotasites.test", "outra@brotasites.test"],
      subject: "BrotaSites: 1 alerta no painel",
    });
    expect(String(init?.body)).not.toContain(KEY);
  });

  it("gives the claims back when the send fails, so the next run sends", async () => {
    const claims = memoryClaims();
    const log = vi.fn();
    const failing = vi.fn(async () => new Response("{}", { status: 500 }));
    const first = await sendAlertDigest({
      items: [item({})],
      day: DAY,
      claims,
      env: ENV,
      fetch: failing,
      log,
    });
    expect(first).toEqual({ sent: 0, skipped: null, failed: true });
    expect(claims.rows.size).toBe(0);
    expect(claims.confirmed.size).toBe(0);
    expect(log).toHaveBeenCalledWith("alerts/email: http_500");
    expect(JSON.stringify(log.mock.calls)).not.toContain(KEY);
    const fetcher = ok();
    const second = await sendAlertDigest({
      items: [item({})],
      day: DAY,
      claims,
      env: ENV,
      fetch: fetcher,
      log,
    });
    expect(second.sent).toBe(1);
  });

  it("gives the claims back when the network fails", async () => {
    const claims = memoryClaims();
    const answer = await sendAlertDigest({
      items: [item({})],
      day: DAY,
      claims,
      env: ENV,
      fetch: async () => {
        throw new Error(`boom ${KEY}`);
      },
      log: () => {},
    });
    expect(answer.failed).toBe(true);
    expect(claims.rows.size).toBe(0);
  });
});

describe("emailTeamAlerts", () => {
  it("still emails the rest when one source of Hoje cannot be read", async () => {
    const fetcher = ok();
    const answer = await emailTeamAlerts({} as SupabaseClient, {
      collect: async () => ({ items: [item({})], unreadable: ["fila de revisão"] }),
      claims: memoryClaims(),
      env: ENV,
      fetch: fetcher,
      day: DAY,
    });
    expect(answer).toEqual({ sent: 1, skipped: null, failed: false, unreadable: 1 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("skips an id the claims table would refuse", async () => {
    const fetcher = ok();
    const answer = await sendAlertDigest({
      items: [item({ id: "Não vale" })],
      day: DAY,
      claims: memoryClaims(),
      env: ENV,
      fetch: fetcher,
      log: () => {},
    });
    expect(answer.skipped).toBe("nothing_new");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("the idempotency key", () => {
  it("follows the email: the same email keeps it, new numbers change it", async () => {
    const keyFor = async (context: string) => {
      const fetcher = ok();
      await sendAlertDigest({
        items: [item({ context })],
        day: DAY,
        claims: memoryClaims(),
        env: ENV,
        fetch: fetcher,
        log: () => {},
      });
      return (fetcher.mock.calls[0]?.[1]?.headers as Record<string, string> | undefined)?.[
        "idempotency-key"
      ];
    };
    expect(await keyFor("85%")).toBe(await keyFor("85%"));
    expect(await keyFor("85%")).not.toBe(await keyFor("90%"));
  });
});
