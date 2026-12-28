import { describe, expect, it } from "vitest";
import { monthEdges, type SpendingInput, spendingOf, taskGroup } from "./spending";

const input = (extra: Partial<SpendingInput> = {}): SpendingInput => ({
  today: "2026-12-20",
  rate: 5,
  ai: { monthUsd: 6, previousUsd: 4, last7Usd: 7, firstDay: "2026-10-01" },
  usage: [],
  usageRead: true,
  fixed: [],
  stripe: null,
  revenue: null,
  ...extra,
});
const line = (answer: ReturnType<typeof spendingOf>, id: string) =>
  answer.lines.find((row) => row.id === id);

describe("monthEdges", () => {
  it("compares with the same day of the month before", () => {
    expect(monthEdges("2026-12-20")).toEqual({
      first: "2026-12-01",
      today: "2026-12-20",
      previousFirst: "2026-11-01",
      previousSameDay: "2026-11-20",
      daysLeft: 11,
    });
  });
  it("stops at the last day of a shorter month and crosses the year", () => {
    expect(monthEdges("2027-03-31").previousSameDay).toBe("2027-02-28");
    expect(monthEdges("2027-01-05").previousFirst).toBe("2026-12-01");
  });
});

describe("spendingOf", () => {
  it("a service nobody filled in has no value, never zero", () => {
    const answer = spendingOf(input());
    expect(line(answer, "vercel")).toMatchObject({ usd: null, source: null });
    expect(answer.unknown).toContain("Vercel (plataforma)");
    expect(answer.totalUsd).toBe(6);
  });

  it("adds the typed monthly cost, zero included, converting reais", () => {
    const answer = spendingOf(
      input({
        fixed: [
          { service: "vercel", fromMonth: "2026-11-01", amount: 20, currency: "usd" },
          { service: "supabase", fromMonth: "2026-12-01", amount: 0, currency: "usd" },
          { service: "resend", fromMonth: "2026-12-01", amount: 50, currency: "brl" },
        ],
      }),
    );
    expect(line(answer, "vercel")).toMatchObject({ usd: 20, previousUsd: 20, source: "fixo" });
    expect(line(answer, "supabase")).toMatchObject({ usd: 0, previousUsd: null, source: "fixo" });
    expect(line(answer, "resend")).toMatchObject({ usd: 10 });
    expect(answer.totalUsd).toBe(36);
  });

  it("the newest typed value wins, and an empty one means no data again", () => {
    const fixed = [
      { service: "vercel", fromMonth: "2026-10-01", amount: 20, currency: "usd" as const },
      { service: "vercel", fromMonth: "2026-12-01", amount: null, currency: "usd" as const },
    ];
    expect(line(spendingOf(input({ fixed })), "vercel")).toMatchObject({
      usd: null,
      previousUsd: 20,
    });
  });

  it("domains come from what was paid, up to the same day of last month", () => {
    const usage = [
      { service: "domains", metric: "registrations_month", day: "2026-11-10", costUsd: 10 },
      { service: "domains", metric: "registrations_month", day: "2026-11-28", costUsd: 30 },
      { service: "domains", metric: "registrations_month", day: "2026-12-18", costUsd: 12 },
    ];
    expect(line(spendingOf(input({ usage })), "domains")).toMatchObject({
      usd: 12,
      previousUsd: 10,
      source: "real",
    });
    expect(line(spendingOf(input({ usageRead: false })), "domains")).toMatchObject({ usd: null });
  });

  it("what passed a free plan is an estimate and says so", () => {
    const usage = [
      { service: "cloudflare", metric: "r2_class_a", day: "2026-12-18", costUsd: 1.5 },
    ];
    expect(line(spendingOf(input({ usage })), "cloudflare")).toMatchObject({
      usd: 1.5,
      source: "estimado",
    });
  });

  it("Stripe's fees come in reais", () => {
    const answer = spendingOf(input({ stripe: { feesBrl: 25, previousFeesBrl: 0 } }));
    expect(line(answer, "stripe")).toMatchObject({ usd: 5, previousUsd: 0, source: "real" });
  });

  it("compares only what is known in both months", () => {
    expect(spendingOf(input()).previousUsd).toBe(4);
    const fresh = input({
      ai: { monthUsd: 6, previousUsd: 0, last7Usd: 7, firstDay: "2026-12-03" },
    });
    expect(spendingOf(fresh).previousUsd).toBeNull();
    const added = input({
      fixed: [{ service: "vercel", fromMonth: "2026-12-01", amount: 20, currency: "usd" }],
    });
    expect(spendingOf(added).previousUsd).toBeNull();
  });

  it("projects the AI's last 7 days over the days left; the rest stays as it is", () => {
    const answer = spendingOf(
      input({
        fixed: [{ service: "vercel", fromMonth: "2026-12-01", amount: 20, currency: "usd" }],
      }),
    );
    expect(answer.projectionUsd).toBe(6 + 20 + 11);
  });

  it("the result is the revenue minus the known costs; none without real payments", () => {
    expect(spendingOf(input()).resultBrl).toBeNull();
    const answer = spendingOf(input({ revenue: { netBrl: 297, previousNetBrl: 100 } }));
    expect(answer.resultBrl).toBe(267);
    expect(answer.previousResultBrl).toBe(80);
  });

  it("an unread AI log leaves the total empty instead of low", () => {
    const answer = spendingOf(input({ ai: null }));
    expect(answer.totalUsd).toBeNull();
    expect(answer.projectionUsd).toBeNull();
  });
});

describe("taskGroup", () => {
  it("puts every task in one of the four groups of the chart", () => {
    expect(taskGroup("directions")).toBe("desenho");
    expect(taskGroup("repair")).toBe("texto");
    expect(taskGroup("critic_final")).toBe("critica");
    expect(taskGroup("classify")).toBe("conferencia");
  });
});
