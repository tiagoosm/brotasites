import { describe, expect, it } from "vitest";
import { formatBRL } from "@/config/pricing";
import type { ServiceMetricView, ServiceView } from "./services";
import {
  disputeItem,
  reconcileItem,
  refundContext,
  refundTitle,
  routineStaleItem,
  serviceAlerts,
  sortToday,
  stripeEventItem,
  type TodayItem,
  unpaidFailures,
  waitingFor,
} from "./today";

const now = new Date("2026-12-03T12:00:00Z");

const item = (over: Partial<TodayItem>): TodayItem => ({
  kind: "review",
  id: "x",
  title: "t",
  context: "c",
  since: null,
  severity: "routine",
  href: "/admin",
  ...over,
});

describe("today's queue", () => {
  it("puts the urgent first, then the oldest, then those without a date", () => {
    const sorted = sortToday([
      item({ id: "routine-old", severity: "routine", since: "2026-11-01T00:00:00Z" }),
      item({ id: "attention-new", severity: "attention", since: "2026-12-03T10:00:00Z" }),
      item({ id: "urgent-undated", severity: "urgent", since: null }),
      item({ id: "urgent-old", severity: "urgent", since: "2026-12-01T00:00:00Z" }),
      item({ id: "attention-old", severity: "attention", since: "2026-12-02T00:00:00Z" }),
    ]);
    expect(sorted.map((row) => row.id)).toEqual([
      "urgent-old",
      "urgent-undated",
      "attention-old",
      "attention-new",
      "routine-old",
    ]);
  });

  it("keeps one line per site, dropping the ones paid later", () => {
    expect(
      unpaidFailures(
        [
          { id: "p1", site_id: "s1", created_at: "2026-12-01T10:00:00Z" },
          { id: "p2", site_id: "s1", created_at: "2026-12-02T10:00:00Z" },
          { id: "p3", site_id: "s2", created_at: "2026-12-02T10:00:00Z" },
          { id: "p4", site_id: null, created_at: "2026-12-02T10:00:00Z" },
        ],
        new Set(["s2"]),
      ),
    ).toEqual([{ id: "p2", site_id: "s1", created_at: "2026-12-02T10:00:00Z" }]);
  });

  it("says how long something has waited in plain words", () => {
    expect(waitingFor("2026-12-03T11:55:00Z", now)).toBe("há 5 min");
    expect(waitingFor("2026-12-03T11:59:50Z", now)).toBe("agora");
    expect(waitingFor("2026-12-03T09:00:00Z", now)).toBe("há 3 h");
    expect(waitingFor("2026-12-02T11:00:00Z", now)).toBe("há 1 dia");
    expect(waitingFor("2026-12-01T11:00:00Z", now)).toBe("há 2 dias");
  });

  it("titles a renewal's withdrawal apart from the purchase's (E55)", () => {
    expect(refundTitle("renewal", "padaria-do-ze")).toBe(
      "Desistência da renovação · padaria-do-ze",
    );
    expect(refundTitle("withdrawal", "padaria-do-ze")).toBe("Desistência · padaria-do-ze");
    expect(refundTitle(undefined, null)).toBe("Desistência");
  });

  it("describes a withdrawal by its amount; the age shows once, beside the kind", () => {
    expect(refundContext(29700)).toBe(
      `${formatBRL(297)} a devolver no provedor de pagamento. Depois, registre na página do site.`,
    );
  });
});

describe("service alerts (E52 PR 4)", () => {
  const metric = (over: Partial<ServiceMetricView>): ServiceMetricView => ({
    key: "db_bytes",
    label: "Banco de dados",
    unit: "count",
    period: "now",
    value: 85,
    asOf: "2026-12-04",
    stale: false,
    limit: 100,
    level: "alert",
    costUsd: null,
    quality: "real",
    toVerify: false,
    missingReason: null,
    series: [],
    ...over,
  });
  const service = (id: ServiceView["id"], metrics: ServiceMetricView[]): ServiceView => ({
    id,
    name: id === "ai" ? "IA (Claude)" : "Supabase",
    plan: "Free",
    checkedOn: "2026-12-03",
    metrics,
  });

  it("lists a metric near the limit for attention and one at the limit as urgent", () => {
    const items = serviceAlerts([
      service("supabase", [
        metric({}),
        metric({ key: "mau", label: "Usuários", value: 100, level: "over" }),
      ]),
    ]);
    expect(items).toEqual([
      expect.objectContaining({
        kind: "service",
        id: "service-supabase-db_bytes",
        title: "Supabase: Banco de dados perto do limite",
        context: "85 de 100 (85%)",
        severity: "attention",
        href: "/admin/servicos",
        since: null,
      }),
      expect.objectContaining({
        id: "service-supabase-mau",
        title: "Supabase: Usuários no limite",
        severity: "urgent",
      }),
    ]);
  });

  it("never alerts on a stale value or a metric without a level", () => {
    expect(
      serviceAlerts([
        service("supabase", [
          metric({ value: 95, stale: true, level: "none" }),
          metric({ key: "x", value: null, level: "none" }),
          metric({ key: "y", value: 10, level: "ok" }),
        ]),
      ]),
    ).toEqual([]);
  });

  it("leaves the AI budget to its own line", () => {
    expect(serviceAlerts([service("ai", [metric({ level: "over" })])])).toEqual([]);
  });
});

describe("Stripe lines (E53 PR 2)", () => {
  it("shows a dispute as urgent, by site, with the amount at stake", () => {
    const item = disputeItem({
      id: "p1",
      site_id: "s1",
      amount_cents: 29700,
      disputed_at: "2026-12-04T10:00:00Z",
      subdomain: "padaria-do-ze",
    });
    expect(item).toMatchObject({
      kind: "dispute",
      severity: "urgent",
      href: "/admin/sites/s1",
      since: "2026-12-04T10:00:00Z",
    });
    expect(item.title).toContain("padaria-do-ze");
    expect(item.context).toContain(formatBRL(297));
  });

  it("a lost dispute stays, no longer as something to answer", () => {
    const item = disputeItem({
      id: "p1",
      site_id: "s1",
      amount_cents: 29700,
      disputed_at: "2026-12-04T10:00:00Z",
      subdomain: "padaria-do-ze",
      dispute_status: "lost",
    });
    expect(item).toMatchObject({ kind: "dispute", severity: "attention" });
    expect(item.title).toMatch(/perdida/);
    expect(item.context).not.toMatch(/Responda/);
  });

  it("says each reconciliation finding in plain words, urgent, by site (E53 PR 4)", () => {
    for (const [problem, words] of [
      ["paid_not_recorded", /pago na Stripe/],
      ["refund_not_recorded", /reembolsado na Stripe/],
      ["refund_missing", /não mostra o reembolso inteiro/],
      ["partial_refund", /reembolso parcial/],
      ["amount_mismatch", /valor/],
    ] as const) {
      const item = reconcileItem({
        id: "r1",
        problem,
        found_at: "2026-12-04T10:00:00Z",
        site_id: "s1",
        subdomain: "padaria-do-ze",
        amount_cents: 29700,
      });
      expect(item).toMatchObject({
        kind: "reconcile",
        id: "reconcile-r1",
        severity: "urgent",
        href: "/admin/sites/s1",
        since: "2026-12-04T10:00:00Z",
      });
      expect(item.title).toContain("padaria-do-ze");
      expect(item.context).toMatch(words);
      // Never tells the team to refund outright: a second refund could pay the client twice.
      expect(item.context).not.toMatch(/devolva/i);
    }
  });

  it("says in plain words why a Stripe event was not applied, never the raw code alone", () => {
    const item = stripeEventItem({
      event_id: "evt_test_1",
      type: "checkout.session.completed",
      error: "amount_mismatch",
      received_at: "2026-12-04T10:00:00Z",
    });
    expect(item).toMatchObject({ kind: "stripe_event", severity: "attention" });
    expect(item.context).toMatch(/valor/i);
    expect(item.context).toContain("evt_test_1");
    const unknown = stripeEventItem({
      event_id: "evt_test_2",
      type: "charge.refunded",
      error: "something_new",
      received_at: "2026-12-04T10:00:00Z",
    });
    expect(unknown.context).toContain("something_new");
    const twice = stripeEventItem({
      event_id: "evt_test_3",
      type: "checkout.session.completed",
      error: "duplicate_payment",
      received_at: "2026-12-04T10:00:00Z",
    });
    expect(twice).toMatchObject({ severity: "urgent" });
    expect(twice.context).toMatch(/dobro/);
    expect(
      stripeEventItem({
        event_id: "evt_test_4",
        type: "checkout.session.completed",
        error: "paid_not_publishing",
        received_at: "2026-12-04T10:00:00Z",
      }).severity,
    ).toBe("urgent");
  });

  it("tells the team, urgently, of a renewal paid for a site the team took offline (E54)", () => {
    const item = stripeEventItem({
      event_id: "evt_test_6",
      type: "checkout.session.completed",
      error: "renewal_site_unavailable",
      received_at: "2026-12-04T10:00:00Z",
    });
    expect(item.severity).toBe("urgent");
    expect(item.context).toMatch(/renovação/);
  });

  it("tells the team to resend an event Stripe stopped retrying", () => {
    const row = {
      event_id: "evt_test_5",
      type: "checkout.session.completed",
      error: "processing_failed",
      received_at: "2026-12-01T10:00:00Z",
    };
    expect(stripeEventItem(row, new Date("2026-12-01T12:00:00Z")).context).toMatch(
      /tentar de novo/,
    );
    const stale = stripeEventItem(row, new Date("2026-12-05T12:00:00Z"));
    expect(stale.context).toMatch(/parou de tentar/);
    expect(stale.severity).toBe("urgent");
  });
});

describe("routine stopped (E54 PR 3)", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  it("is urgent when domain orders wait and the routine's last good run is over an hour old", () => {
    expect(routineStaleItem({ lastOkAt: "2026-12-08T10:30:00Z", openOrders: 2 }, now)).toEqual({
      kind: "routine",
      id: "routine-domain_orders",
      title: "Rotina de domínios parada",
      context:
        "2 pedidos de domínio esperando. A rotina não roda há mais de 60 minutos: confira a tarefa domain-orders no Trigger.dev.",
      since: "2026-12-08T10:30:00Z",
      severity: "urgent",
      href: "/admin/dominios",
    });
  });

  it("says nothing when it ran recently, or when no order waits", () => {
    expect(routineStaleItem({ lastOkAt: "2026-12-08T11:30:00Z", openOrders: 2 }, now)).toBeNull();
    expect(routineStaleItem({ lastOkAt: null, openOrders: 0 }, now)).toBeNull();
  });

  it("counts a routine that never ran as stopped while orders wait", () => {
    expect(routineStaleItem({ lastOkAt: null, openOrders: 1 }, now)?.context).toBe(
      "1 pedido de domínio esperando. A rotina não roda há mais de 60 minutos: confira a tarefa domain-orders no Trigger.dev.",
    );
  });
});
