import { offeredEndings } from "@/config/domains";
import { registrantFromEnv } from "./registrant";
import { registrarFor } from "./registrar";
import { zoneHosting } from "./zone-hosting";

/**
 * Whether BrotaSites registers the domain itself for the plans with one (E51), read from the
 * environment at runtime instead of a constant: on only when everything it needs is there.
 * - live: DOMAINS_REGISTRAR_MODE=live, the real hosting (DOMAINS_HOSTING=cloudflare with its
 *   token), the credentials of each registrar used and a valid holder (DOMAIN_REGISTRANT_*);
 * - sandbox: DOMAINS_REGISTRAR_MODE=sandbox, the Cloudflare Registrar's test mirror with the real
 *   credentials and holder, on any deployment (the tokens live in production only). Only while
 *   the platform takes no real payments: its orders stop once registered (no address is set up)
 *   and the team removes them after the test (docs/owner-steps.md);
 * - simulated: DOMAINS_REGISTRAR_MODE=simulated, for development and tests only, never on the
 *   production deployment (VERCEL_ENV=production), so a client never orders a pretend domain.
 * Off, no plan, page or term promises a domain (E59). Pages rendered at
 * build time (home, help) read it when built: a redeploy after a change updates them.
 */
export function domainRegistrationAutomated(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const mode = env.DOMAINS_REGISTRAR_MODE;
  if (mode === "live") {
    return (
      zoneHosting(env).name === "cloudflare-zone" &&
      offeredEndings().length > 0 &&
      offeredEndings().every((ending) => registrarFor(`exemplo${ending}`, env) !== null) &&
      registrantFromEnv(env).ok
    );
  }
  if (mode === "sandbox") {
    return (
      offeredEndings().length > 0 &&
      offeredEndings().every((ending) => registrarFor(`exemplo${ending}`, env) !== null) &&
      registrantFromEnv(env).ok
    );
  }
  return mode === "simulated" && env.VERCEL_ENV !== "production";
}
