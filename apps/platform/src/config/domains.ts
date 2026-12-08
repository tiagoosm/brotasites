// Every rule about the domains BrotaSites registers and manages for the plans that include one
// (E51). The owner edits these; the server reads them. Facts behind each value, with the date
// and the source, are in docs/hosting.md ("Managed domains"). The money locks that change per
// environment (live mode, daily cap, top price) are environment variables, read in
// lib/server/domain-orders.ts.

/**
 * "cloudflare_sandbox": the Cloudflare Registrar's test mirror (DOMAINS_REGISTRAR_MODE=sandbox).
 * An order keeps the registrar it was made with, so a test order is never sent to the real one.
 */
export type RegistrarName = "simulated" | "opensrs" | "cloudflare" | "cloudflare_sandbox";

export const domainsConfig = {
  /**
   * The extensions offered and who registers each. Order is the order of the suggestions.
   * Owner's decision of 2026-12-02: only `.com`, at the Cloudflare Registrar. `.com.br` would go
   * through OpenSRS ("opensrs", code kept in lib/domains/registrar.ts), whose API only answers
   * whitelisted IPs, which the platform's functions on Vercel do not have; to offer it, add
   * `".com.br": "opensrs"` here first and solve that (docs/hosting.md). A client with a `.com.br`
   * of their own still connects it ("Já tenho um domínio", E25).
   */
  registrarByTld: { ".com": "cloudflare" } as Record<string, RegistrarName>,
  /**
   * Zones the BrotaSites Cloudflare account may hold for client domains. Cloudflare's limit of
   * zones per account was NOT found in its documentation (2026-12-01): to verify on the account
   * before going live. The Registrar API caps one account at 500 registered domains in all
   * (official API schema, "Create Registration", read on 2026-12-02). New domains stop at this
   * number (the site keeps its BrotaSites address).
   */
  maxZones: 100,
  /**
   * The main address of a managed domain: the bare domain (padariadoze.com.br), with the www
   * redirecting to it (owner's default, E51), or the www.
   */
  primary: "apex" as "apex" | "www",
  /** Checks of a managed domain before it counts as stuck and the team is told. */
  maxChecksBeforeAlert: 48,
  /** Years registered at a time (renewal is yearly too, E51 part 4). */
  years: 1,
  /**
   * Defaults of the money locks when the environment does not set them. Launch (owner's
   * decision of 2026-12-08, E54): at most 2 domains a day.
   */
  defaultMaxPerDay: 2,
  defaultMaxPriceUsd: 20,
  /** ICANN registrant verification (.com) still pending after these days: the team is told. */
  verificationAlertDays: 3,
  /** A registration the registry has not answered after these days: the team is told. */
  registryPendingAlertDays: 3,
  /** Orders the routine moves per run, and its backoff between attempts (minutes). */
  routineBatch: 20,
  /**
   * E54 PR 3: Trigger.dev runs the routine every `routineEveryMinutes` (apps/jobs, domain-orders).
   * A run holds the lock for at most `routineLockMinutes`; with no good run for
   * `routineStaleMinutes` while orders wait, "Hoje" warns the team.
   */
  routineEveryMinutes: 15,
  routineLockMinutes: 10,
  routineStaleMinutes: 60,
  backoffMinutes: { first: 5, max: 12 * 60 },
  /** Attempts with an error before an order counts as stuck and the team is told. */
  maxAttemptsBeforeAlert: 6,
  /** A domain's life after the order (E51 part 4). */
  lifecycle: {
    /**
     * When the domain is registered: at the payment (the site gets its address at once; a
     * withdrawal within the guarantee loses the domain's cost) or after the guarantee days
     * (nothing spent on a withdrawal; the address waits 7 days). Launch: "afterGuarantee"
     * (owner's decision of 2026-12-08, E54).
     */
    registerWhen: "afterGuarantee" as "payment" | "afterGuarantee",
    /** Renewed this many days before it lapses, when the site's hosting is paid past that date. */
    renewDaysBefore: 45,
    /** Notices to the client when the hosting is not paid past the domain's expiry (days before). */
    unpaidNoticeDays: [60, 30, 7],
    /** Days after the expiry the domain still waits for the payment before it is let go. */
    unpaidGraceDays: 30,
    /**
     * Taking the domain to another registrar: on request, handled by the team in the
     * registrar's panel (neither API gives the transfer code; docs/hosting.md).
     */
    transferOut: "on_request" as const,
  },
};

/** The endings offered, in order (".com"). */
export const offeredEndings = (): string[] => Object.keys(domainsConfig.registrarByTld);

/** "`.com`", "`.com.br` ou `.com`": the endings in the client's words. */
export function offeredEndingsText(): string {
  const endings = offeredEndings();
  return endings.length <= 1
    ? (endings[0] ?? "")
    : `${endings.slice(0, -1).join(", ")} ou ${endings.at(-1)}`;
}
