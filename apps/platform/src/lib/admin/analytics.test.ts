import { describe, expect, it } from "vitest";
import { type AnalyticsRow, analyticsOf } from "./analytics";

const today = "2027-01-10";
const row = (over: Partial<AnalyticsRow> = {}): AnalyticsRow => ({
  visitsSince: "2027-01-08",
  visits: [
    { day: "2027-01-08", views: 9, visitors: 4 },
    { day: "2027-01-10", views: 3, visitors: 2 },
  ],
  labels: [
    { kind: "page", label: "/", views: 8, visitors: 5 },
    { kind: "page", label: "/criar/marca", views: 2, visitors: 1 },
    { kind: "source", label: "Google", views: 4, visitors: 4 },
    { kind: "device", label: "Celular", views: 5, visitors: 5 },
  ],
  signUpVisitors: 2,
  accounts: [{ day: "2027-01-09", count: 1 }],
  sites: [{ day: "2027-01-09", count: 2 }],
  funnel: {
    started: 2,
    negocio: 2,
    marca: 1,
    secoes: 1,
    conteudo: 1,
    contato: 1,
    directions: 1,
    chosen: 1,
    built: 1,
    paid: 0,
    live: 0,
  },
  categories: [],
  cities: [],
  plans: [
    { plan: "completo", purpose: "publish", count: 2, cents: 59400 },
    { plan: "completo", purpose: "renewal", count: 1, cents: 14900 },
  ],
  siteVisitsSince: null,
  siteVisits: [],
  topSites: [],
  ...over,
});

describe("analyticsOf", () => {
  it("a day before the counting is unknown, and a quiet day after it is a real zero", () => {
    const { visitors, views } = analyticsOf(row(), "dia", today);
    expect(visitors.slice(-4)).toEqual([null, 4, 0, 2]);
    expect(views.slice(-4)).toEqual([null, 9, 0, 3]);
  });

  it("adds up the days of a week, and keeps the history of what the database already had", () => {
    const week = analyticsOf(row(), "semana", today);
    expect(week.visitors.at(-1)).toBe(6);
    expect(week.accounts).toHaveLength(12);
    expect(week.accounts[0]).toBe(0);
  });

  it("leaves the visits out of a funnel that starts before they were counted", () => {
    const short = analyticsOf(row(), "dia", today);
    expect(short.visitsInFunnel).toBe(false);
    expect(short.funnel[0]).toMatchObject({ key: "accounts", value: 1 });
    const whole = analyticsOf(row({ visitsSince: "2026-12-01" }), "dia", today);
    expect(whole.visitsInFunnel).toBe(true);
    expect(whole.funnel.slice(0, 3).map((step) => [step.key, step.value])).toEqual([
      ["visitors", 6],
      ["signup", 2],
      ["accounts", 1],
    ]);
    expect(whole.funnel.at(-1)).toMatchObject({ key: "live", value: 0 });
  });

  it("names the pages in words and splits the money by plan and renewals", () => {
    const view = analyticsOf(row(), "dia", today);
    expect(view.pages.map((item) => item.label)).toEqual([
      "Início",
      "Formulário: Marca e sensação",
    ]);
    expect(view.plans).toEqual([{ plan: "Completo", count: 2, cents: 59400 }]);
    expect(view.renewals).toEqual({ count: 1, cents: 14900 });
    expect(view.siteVisits.every((value) => value === null)).toBe(true);
  });
});
