// Every rule about the domains BrotaSites registers and manages for the plans that include one
// (E51). The owner edits these; the server reads them. Facts behind each value, with the date
// and the source, are in docs/hosting.md ("Managed domains").

export const domainsConfig = {
  /**
   * The extensions offered and who registers each (E51 part 2): "opensrs" (a reseller, .com.br
   * and .com), "cloudflare" (Cloudflare Registrar API, beta, a subset of extensions) or
   * "simulated". Order is the order of the suggestions.
   */
  registrarByTld: { ".com.br": "opensrs", ".com": "cloudflare" } as Record<string, string>,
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
};
