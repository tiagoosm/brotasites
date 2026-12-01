// Every rule about the domains BrotaSites registers and manages for the plans that include one
// (E51). The owner edits these; the server reads them. Facts behind each value, with the date
// and the source, are in docs/hosting.md ("Managed domains"). The money locks that change per
// environment (live mode, daily cap, top price) are environment variables, read in
// lib/server/domain-orders.ts.

export type RegistrarName = "simulated" | "opensrs" | "cloudflare";

export const domainsConfig = {
  /**
   * The extensions offered and who registers each (E51 part 2): "opensrs" (a reseller; .com.br,
   * which the Cloudflare Registrar does not offer) or "cloudflare" (Cloudflare Registrar API).
   * Order is the order of the suggestions.
   */
  registrarByTld: { ".com.br": "opensrs", ".com": "cloudflare" } as const satisfies Record<
    string,
    RegistrarName
  >,
  /**
   * Zones the BrotaSites Cloudflare account may hold for client domains. Cloudflare's limit of
   * zones per account was NOT found in its documentation (2026-12-01): to verify on the account
   * before going live. New domains stop at this number (the site keeps its BrotaSites address).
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
  /** Defaults of the money locks when the environment does not set them. */
  defaultMaxPerDay: 5,
  defaultMaxPriceUsd: 20,
  /** ICANN registrant verification (.com) still pending after these days: the team is told. */
  verificationAlertDays: 3,
  /** A registration the registry has not answered after these days: the team is told. */
  registryPendingAlertDays: 3,
  /** Orders the routine moves per run, and its backoff between attempts (minutes). */
  routineBatch: 20,
  backoffMinutes: { first: 5, max: 12 * 60 },
  /** Attempts with an error before an order counts as stuck and the team is told. */
  maxAttemptsBeforeAlert: 6,
};
