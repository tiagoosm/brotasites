import { describe, expect, it } from "vitest";
import { limits } from "@/config/limits";
import { renewalWindow } from "@/lib/renewal";

const DAY = 24 * 3600_000;
const end = "2027-01-10T12:00:00.000Z";
const terms = { paidAt: "2026-01-10T12:00:00.000Z", coveredUntil: end, withdrawn: false };
const at = (days: number) => new Date(new Date(end).getTime() + days * DAY);

describe("renewalWindow", () => {
  it("reads its days from config/limits.ts", () => {
    expect(limits.renewal).toEqual({
      months: 12,
      opensDaysBefore: 60,
      graceDays: 30,
      noticeDays: [60, 30, 7],
    });
  });

  it("opens 60 days before the end and covers 12 months from the end, not from today", () => {
    expect(renewalWindow(terms, at(-60))).toEqual({
      state: "open",
      coversFrom: end,
      coversUntil: "2028-01-10T12:00:00.000Z",
      graceEndsAt: "2027-02-09T12:00:00.000Z",
    });
  });

  it("is too early the day before it opens, and says when it opens", () => {
    expect(renewalWindow(terms, at(-61))).toEqual({
      state: "too_early",
      opensAt: "2026-11-11T12:00:00.000Z",
    });
  });

  it("stays open through the grace period and closes after it", () => {
    expect(renewalWindow(terms, at(29)).state).toBe("open");
    expect(renewalWindow(terms, at(30)).state).toBe("open");
    expect(renewalWindow(terms, at(30.01)).state).toBe("too_late");
  });

  it("ends the period on 28 February for a period starting on 29 February, as the database", () => {
    const leap = { ...terms, coveredUntil: "2028-02-29T12:00:00.000Z" };
    const window = renewalWindow(leap, new Date("2028-02-01T00:00:00Z"));
    expect(window).toMatchObject({ coversUntil: "2029-02-28T12:00:00.000Z" });
  });

  it("is never open for a site not paid, or withdrawn within the guarantee", () => {
    expect(renewalWindow({ paidAt: null, coveredUntil: null, withdrawn: false }, at(0)).state).toBe(
      "not_paid",
    );
    expect(renewalWindow({ ...terms, withdrawn: true }, at(-10)).state).toBe("withdrawn");
  });
});
