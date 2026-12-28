import { describe, expect, it } from "vitest";
import { feesBetween, loadSpending, type SpendingReaders } from "./spending";

const db = {
  today: "2026-12-20",
  ai: { monthUsd: 6, previousUsd: 4, last7Usd: 7, firstDay: "2026-10-01" },
  fixedCosts: [
    { service: "vercel", fromMonth: "2026-11-01", amount: 20, currency: "usd" as const },
  ],
};
const readers = (extra: Partial<SpendingReaders> = {}): SpendingReaders => ({
  usage: async () => [],
  payments: async () => [],
  refunds: async () => [],
  fees: async () => null,
  ...extra,
});

describe("loadSpending", () => {
  it("counts revenue from São Paulo's month, refunds taken away", async () => {
    const answer = await loadSpending(
      db,
      readers({
        payments: async () => [
          // 23:30 of 30 November in São Paulo: the month before, after the same day.
          { at: "2026-12-01T02:30:00Z", cents: 19700 },
          { at: "2026-11-10T12:00:00Z", cents: 29700 },
          { at: "2026-12-05T12:00:00Z", cents: 49700 },
        ],
        refunds: async () => [{ at: "2026-12-06T12:00:00Z", cents: 9700 }],
      }),
      { rate: 5, live: true },
    );
    expect(answer.revenueBrl).toBe(400);
    expect(answer.previousRevenueBrl).toBe(297);
    expect(answer.unreadable).toEqual([]);
  });

  it("no real payments: no revenue and no result, never zero", async () => {
    const answer = await loadSpending(db, readers(), { rate: 5, live: false });
    expect(answer.revenueBrl).toBeNull();
    expect(answer.resultBrl).toBeNull();
    expect(answer.totalUsd).toBe(26);
  });

  it("names what could not be read and leaves it empty", async () => {
    const fail = async () => {
      throw new Error("down");
    };
    const answer = await loadSpending(db, readers({ usage: fail, fees: fail, refunds: fail }), {
      rate: 5,
      live: true,
    });
    expect(answer.unreadable).toEqual(["custo dos serviços", "receita", "taxas da Stripe"]);
    expect(answer.revenueBrl).toBeNull();
    expect(answer.lines.find((line) => line.id === "domains")?.usd).toBeNull();
  });
});

describe("feesBetween", () => {
  it("adds the fees in reais of the days asked for", () => {
    const rows = [
      { at: "2026-12-05T12:00:00Z", fee: 1200, currency: "brl" },
      { at: "2026-11-05T12:00:00Z", fee: 300, currency: "brl" },
      { at: "2026-12-06T12:00:00Z", fee: 999, currency: "usd" },
    ];
    expect(feesBetween(rows, "2026-12-01", "2026-12-20")).toBe(12);
  });
});
