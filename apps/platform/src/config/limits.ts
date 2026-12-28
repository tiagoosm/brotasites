import { PHOTO_LIMITS } from "@brotasites/schema/v1.2";

// Every cost limit of the platform, in one place (owner's decisions of 2026-11-03, PLAN.md E24).
// The database enforces them: the server routes send these values with each call, validated
// there (out of range is refused), and the client's own calls use the last values sent. The AI's
// own daily limits per site and per account and the global budget (packages/ai, SpendingGuard)
// stay as they are; these add to them.

export const limits = {
  /** Rounds of directions free per site: the first one and two redos. */
  freeDirectionRounds: 3,
  /** After the free rounds, one more round per this many minutes. The count never resets. */
  extraRoundWaitMinutes: 60,
  /** Unpaid sites in progress per account (a team exception can add more). */
  openSitesPerAccount: 1,
  /** Days without any action from the person before an unpaid site is deleted. */
  idleDaysBeforeDeletion: 30,
  /** Warnings on the dashboard this many days before the deletion (at day 23 and day 29). */
  deletionWarningDays: [7, 1],
  /** The daily cleanup removes at most this many sites per run. */
  cleanupBatch: 25,
  /** A day of AI spend is out of the ordinary from this value on, and this many usual days. */
  abnormalAiDay: { minUsd: 10, times: 3 },
  /**
   * USD to BRL, only for the estimates in the team panel. To verify: updated by hand, never
   * used for a price.
   */
  usdToBrl: { rate: 5.5, checkedOn: null as string | null, toVerify: true },
  /**
   * Client domains (E25): Cloudflare for SaaS includes 100 custom hostnames, then US$ 0.10 each
   * a month (official docs, 2026-11-05; to verify in the owner's account). The team panel warns
   * from `domainsAlertAt` on.
   */
  domainsIncluded: 100,
  domainsAlertAt: 80,
  /**
   * E42: a client's deletion waits this many days, the site offline meanwhile, cancellable. The
   * team may choose 0 to 30. Owner's decision pending confirmation (docs/launch-status.md).
   */
  deletionWaitDays: 7,
  /** E42: a deleted site's address rests this many days (set in the database migration). */
  subdomainHoldDays: 30,
  /** E42: scheduled deletions run by the daily routine, at most this many per run. */
  deletionBatch: 25,
  /**
   * E39: times the team may run a failed step of one site again ("Tentar de novo" in the admin)
   * in 24 hours. Each run can call the AI again, so it is capped; past it, look at the cause
   * first.
   */
  adminRetriesPerDay: 3,
  /**
   * E54: the yearly renewal. Each one covers `months` from the end of the hosting already paid
   * (renewing early never loses days). It can be paid from `opensDaysBefore` days before that end
   * and through the grace period (`graceDays` after the end; docs/abuse-and-content.md suggested
   * 30), after which the site goes offline. The price is the plan's `renewalPerYear`. The
   * dashboard warns `noticeDays` before the end (dashboard only: no email, owner's rule).
   */
  renewal: { months: 12, opensDaysBefore: 60, graceDays: 30, noticeDays: [60, 30, 7] },
  /**
   * E59: photos per site, general ones and ones on items, defined in the schema so the form and
   * the validation agree. Cost of 24 item photos: docs/ai-evals/item-photos-cost.md.
   */
  photos: PHOTO_LIMITS,
  /**
   * E56: the costs panel warns when the average AI cost per site passes this (USD). It is only
   * a warning: a site has no ceiling (E64), the day has its budget. E56 PR 8: the target the panel measures against, US$ 0.70 to 0.90 per site (the E56 brief).
   */
  ai: { alertAveragePerSiteUsd: 1.2, targetPerSiteUsd: { min: 0.7, max: 0.9 } },
  /**
   * E56, "Não achei o meu": classification requests per account a day, and how long the form
   * waits for the AI before the search answers instead.
   */
  categoryRequestsPerDay: 10,
  categoryClassifyWaitSeconds: 20,
} as const;

export const extraRoundWaitSeconds = limits.extraRoundWaitMinutes * 60;

const clock = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
const dayAndClock = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** "15h40" in Brasília; "05/11 às 15h40" when it is another day there. */
export function brasiliaTime(at: Date, now = new Date()): string {
  const day = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date);
  const time = clock.format(at).replace(":", "h");
  if (day(at) === day(now)) return time;
  const [date] = dayAndClock.format(at).split(/,?\s/);
  return `${date} às ${time}`;
}

/** The estimate in reais of a cost in dollars (team panel only). */
export function usdToBrlEstimate(usd: number): number {
  return usd * limits.usdToBrl.rate;
}
