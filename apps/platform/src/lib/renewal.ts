import { limits } from "@/config/limits";
import type { SiteTerms } from "@/lib/server/domain-orders";

// When a site's yearly renewal can be paid (E54), from its terms (lib/server/domain-orders.ts,
// siteTermsOf). Each renewal covers `limits.renewal.months` from the end of the hosting already
// paid, never from the payment's date: renewing early never loses days, and a paid renewal moves
// the end a year on, which closes the window until the next year (one renewal ahead at most).

export type RenewalWindow =
  | {
      state: "open";
      /** The period this renewal would cover: from the current end, for 12 months. */
      coversFrom: string;
      coversUntil: string;
      /** The last moment it can be paid (the end of the grace period). */
      graceEndsAt: string;
    }
  | { state: "too_early"; opensAt: string }
  | { state: "not_paid" | "withdrawn" | "too_late" };

/** Withdrawing from the last renewal (E55), as the site's page shows it. */
export type RenewalWithdrawal =
  | {
      state: "available";
      until: string;
      amountCents: number;
      /** Where the hosting ended before this renewal (its `covers_from`) and that end's grace. */
      previousEnd: string | null;
      graceEndsAt: string | null;
      /** Where the site stands once the renewal is refunded, as of now. */
      afterRefund: "online" | "grace" | "offline";
    }
  | { state: "requested"; requestedAt: string; amountCents: number };

const DAY = 24 * 3600_000;

/**
 * `months` calendar months later in UTC, kept on the month's last day when the day does not exist
 * (29 February → 28 February), as Postgres' `interval` does (private.renewal_period_end).
 */
export function addMonthsUtc(from: Date, months: number): Date {
  const target = new Date(from);
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(from.getUTCDate(), lastDay));
  return target;
}

export function renewalWindow(terms: SiteTerms, now: Date): RenewalWindow {
  if (terms.withdrawn) return { state: "withdrawn" };
  if (!terms.paidAt || !terms.coveredUntil) return { state: "not_paid" };
  const { months, opensDaysBefore, graceDays } = limits.renewal;
  const end = new Date(terms.coveredUntil);
  const opensAt = new Date(end.getTime() - opensDaysBefore * DAY);
  const graceEndsAt = new Date(end.getTime() + graceDays * DAY);
  if (now < opensAt) return { state: "too_early", opensAt: opensAt.toISOString() };
  if (now > graceEndsAt) return { state: "too_late" };
  return {
    state: "open",
    coversFrom: end.toISOString(),
    coversUntil: addMonthsUtc(end, months).toISOString(),
    graceEndsAt: graceEndsAt.toISOString(),
  };
}
