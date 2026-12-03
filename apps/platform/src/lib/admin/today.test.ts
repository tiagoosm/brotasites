import { describe, expect, it } from "vitest";
import { formatBRL } from "@/config/pricing";
import { refundContext, sortToday, type TodayItem, waitingFor } from "./today";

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

  it("says how long something has waited in plain words", () => {
    expect(waitingFor("2026-12-03T11:55:00Z", now)).toBe("há 5 min");
    expect(waitingFor("2026-12-03T11:59:50Z", now)).toBe("agora");
    expect(waitingFor("2026-12-03T09:00:00Z", now)).toBe("há 3 h");
    expect(waitingFor("2026-12-02T11:00:00Z", now)).toBe("há 1 dia");
    expect(waitingFor("2026-12-01T11:00:00Z", now)).toBe("há 2 dias");
  });

  it("describes a withdrawal with its amount and age", () => {
    expect(refundContext(29700, "2026-12-01T11:00:00Z", now)).toBe(
      `${formatBRL(297)} · pedido há 2 dias`,
    );
  });
});
