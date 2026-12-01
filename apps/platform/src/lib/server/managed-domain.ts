import { domainsConfig } from "@/config/domains";
import type { DomainHosting } from "@/lib/domains/zone-hosting";
import type { Kv } from "./domains";

// A managed domain's way to the air (E51): one step per call, so the daily routine (or a button)
// can move many domains a little at a time and an error stops only that domain. The order:
//   create_zone      the domain's zone in the BrotaSites Cloudflare account;
//   set_nameservers  the registrar points the registry at the zone's nameservers (E51 part 2;
//                    the registrar does it, this module only waits for it);
//   await_zone       Cloudflare sees the nameservers and activates the zone;
//   attach           the sites Worker on the apex and the www (Workers Custom Domains);
//   await_certificate the certificate covers both;
//   serve            KV maps both hosts to the site, the main one is the canonical address, and
//                    the live site is built again for it (canonical, Open Graph);
//   active.
// Nothing here ever touches the site at its BrotaSites address, except to name the canonical
// host once the domain serves: a failure anywhere leaves <subdomain>.<BASE_DOMAIN> as it was.

export type ManagedStep =
  | "create_zone"
  | "set_nameservers"
  | "await_zone"
  | "attach"
  | "await_certificate"
  | "serve"
  | "active"
  | "failed";

export interface ManagedDomain {
  /** The bare registered domain ("padariadoze.com.br"). */
  domain: string;
  subdomain: string;
  step: ManagedStep;
  zoneId: string | null;
  nameServers: string[];
  /** Checks made while waiting (zone or certificate), to tell the team when it is stuck. */
  checks: number;
  failure?: "zone_moved" | "hosting_error" | "zone_limit";
}

export interface ManagedDeps {
  hosting: DomainHosting;
  kv: Pick<Kv, "put" | "remove" | "canonical">;
  /** Builds the live site again for its new main address (a "publish" job with republish). */
  republish: (subdomain: string) => Promise<void>;
  /** Zones the account already holds for client domains (domainsConfig.maxZones). */
  zonesInUse?: () => Promise<number>;
}

/** The apex and the www of a managed domain, the main one first. */
export function managedHosts(domain: string): { primary: string; other: string } {
  const www = `www.${domain}`;
  return domainsConfig.primary === "www"
    ? { primary: www, other: domain }
    : { primary: domain, other: www };
}

export function newManagedDomain(domain: string, subdomain: string): ManagedDomain {
  return { domain, subdomain, step: "create_zone", zoneId: null, nameServers: [], checks: 0 };
}

/** Whether the domain waited long enough to tell the team (never an endless loop). */
export function isStuck(domain: ManagedDomain): boolean {
  return domain.checks >= domainsConfig.maxChecksBeforeAlert;
}

/**
 * Moves a managed domain one step. `nameServersSet` says whether the registrar already points
 * the registry at the zone (E51 part 2 records it). Errors from the hosting are thrown: the
 * caller keeps the domain where it was and tries again later.
 */
export async function advanceManaged(
  current: ManagedDomain,
  deps: ManagedDeps,
  nameServersSet = false,
): Promise<ManagedDomain> {
  const domain = { ...current };
  switch (domain.step) {
    case "create_zone": {
      if (deps.zonesInUse && (await deps.zonesInUse()) >= domainsConfig.maxZones) {
        return { ...domain, step: "failed", failure: "zone_limit" };
      }
      const zone = await deps.hosting.createZone(domain.domain);
      return {
        ...domain,
        zoneId: zone.zoneId,
        nameServers: zone.nameServers,
        step: "set_nameservers",
      };
    }
    case "set_nameservers":
      return nameServersSet ? { ...domain, step: "await_zone", checks: 0 } : domain;
    case "await_zone": {
      const zone = await deps.hosting.zone(domain.zoneId as string);
      if (zone.status === "failed") return { ...domain, step: "failed", failure: "zone_moved" };
      if (zone.status === "active") return { ...domain, step: "attach", checks: 0 };
      return { ...domain, checks: domain.checks + 1 };
    }
    case "attach": {
      const { primary, other } = managedHosts(domain.domain);
      await deps.hosting.attachWorker(domain.zoneId as string, [primary, other]);
      return { ...domain, step: "await_certificate", checks: 0 };
    }
    case "await_certificate": {
      const status = await deps.hosting.certificate(domain.zoneId as string);
      if (status === "active") return { ...domain, step: "serve", checks: 0 };
      // A certificate that failed is asked again by attaching the hosts again.
      if (status === "failed") return { ...domain, step: "attach", checks: domain.checks + 1 };
      return { ...domain, checks: domain.checks + 1 };
    }
    case "serve": {
      const { primary, other } = managedHosts(domain.domain);
      // The same records the Worker reads for a client domain (apps/sites-worker, domain:<host>).
      await deps.kv.put(`domain:${primary}`, domain.subdomain);
      await deps.kv.put(
        `domain:${other}`,
        JSON.stringify({ subdomain: domain.subdomain, redirectTo: primary }),
      );
      await deps.kv.canonical(domain.subdomain, primary);
      await deps.republish(domain.subdomain);
      return { ...domain, step: "active" };
    }
    default:
      return domain;
  }
}

/**
 * Takes a managed domain off the air (site deleted, withdrawal, domain released): KV first, so
 * the site stops answering there at once, the canonical back to the BrotaSites address, then
 * the zone. The BrotaSites address keeps working throughout.
 */
export async function retireManaged(
  domain: Pick<ManagedDomain, "domain" | "subdomain" | "zoneId">,
  deps: Omit<ManagedDeps, "zonesInUse">,
  republishAfter = true,
): Promise<void> {
  const { primary, other } = managedHosts(domain.domain);
  await deps.kv.remove(`domain:${primary}`);
  await deps.kv.remove(`domain:${other}`);
  await deps.kv.canonical(domain.subdomain, null);
  if (republishAfter) await deps.republish(domain.subdomain);
  if (domain.zoneId) await deps.hosting.removeZone(domain.zoneId);
}
