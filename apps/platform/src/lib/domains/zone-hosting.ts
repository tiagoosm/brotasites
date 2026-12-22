// Where a managed domain lives (E51, "domínio gerenciado"): one Cloudflare zone per domain in the
// BrotaSites account, the registry's nameservers pointed at it, the sites Worker attached to the
// apex and the www as Workers Custom Domains (Cloudflare creates their DNS records and
// certificates), then KV maps both hosts to the site. Separate from the registrar (who owns the
// name, E51 part 2) and from Cloudflare for SaaS (provider.ts, domains connected before E59).
//
// Like provider.ts: an interface, a simulated one for development and tests (no network, ever),
// and the real one written against Cloudflare's official API schema (github.com/cloudflare/
// api-schemas, openapi.json, read on 2026-12-01):
// - POST /zones {name, account: {id}, type: "full"} -> result {id, name, status: "initializing" |
//   "pending" | "active" | "moved", name_servers: string[]}; GET /zones/{zone_id}; GET
//   /zones?name=&account.id= (to find a zone created by an earlier, interrupted attempt);
//   DELETE /zones/{zone_id}.
// - PUT /accounts/{account_id}/workers/domains {hostname, service, zone_id} -> result {id,
//   hostname, service, zone_id, ...}. Per the Workers docs (workers/configuration/routing/
//   custom-domains): "Cloudflare will create DNS records and issue necessary certificates on
//   your behalf"; it matches the exact hostname only, so the apex and the www are attached
//   separately (the Worker itself redirects one to the other); 100 custom domains per zone
//   (workers/platform/limits).
// - GET /zones/{zone_id}/ssl/verification -> result [{certificate_status: "initializing" |
//   "authorizing" | "active" | "expired" | "issuing" | "timing_out" | "pending_deployment",
//   hostname?, ...}].
// Zone status, per dns/zone-setups/reference/domain-status: a zone created by API starts
// "pending" until the registry's nameservers point at Cloudflare; on the Free plan it is
// deleted if not active within 28 days. Universal SSL is issued after the zone is active and
// covers the apex and first-level subdomains (ssl/edge-certificates/universal-ssl).

export type ZoneStatus = "pending" | "active" | "failed";

export interface ZoneState {
  zoneId: string;
  /** Where the registrar must point the domain (the registry's NS records). */
  nameServers: string[];
  status: ZoneStatus;
}

export type CertificateStatus = "pending" | "active" | "failed";

export interface DomainHosting {
  readonly name: "simulated" | "cloudflare-zone";
  /** Creates the domain's zone, or finds the one an earlier attempt created (idempotent). */
  createZone(domain: string): Promise<ZoneState>;
  zone(zoneId: string): Promise<ZoneState>;
  /** Attaches the sites Worker to each host (apex and www) of the zone. Idempotent. */
  attachWorker(zoneId: string, hosts: string[]): Promise<void>;
  /** Whether the zone's certificate is issued (both hosts can be served over HTTPS). */
  certificate(zoneId: string): Promise<CertificateStatus>;
  /** Deletes the zone (its DNS records and Custom Domains go with it); a zone gone is fine. */
  removeZone(zoneId: string): Promise<void>;
}

// Simulated ---------------------------------------------------------------------------------

/**
 * Deterministic, for development and tests. A domain starting with "lento" stays pending, one
 * starting with "semcert" never gets its certificate, one starting with "quebrado" fails;
 * everything else becomes active on its first check. Records what it was asked, for the tests.
 */
export class SimulatedZoneHosting implements DomainHosting {
  readonly name = "simulated" as const;
  readonly zones = new Map<string, { domain: string; hosts: string[]; removed: boolean }>();

  async createZone(domain: string): Promise<ZoneState> {
    if (domain.startsWith("quebrado")) throw new ZoneHostingError(500, []);
    const zoneId = `zone-${domain}`;
    if (!this.zones.has(zoneId)) this.zones.set(zoneId, { domain, hosts: [], removed: false });
    return { zoneId, nameServers: SIMULATED_NS, status: "pending" };
  }

  async zone(zoneId: string): Promise<ZoneState> {
    const zone = this.zones.get(zoneId);
    if (!zone || zone.removed) return { zoneId, nameServers: [], status: "failed" };
    const status = zone.domain.startsWith("lento") ? "pending" : "active";
    return { zoneId, nameServers: SIMULATED_NS, status };
  }

  async attachWorker(zoneId: string, hosts: string[]): Promise<void> {
    const zone = this.zones.get(zoneId);
    if (!zone) throw new ZoneHostingError(404, []);
    zone.hosts = [...new Set([...zone.hosts, ...hosts])];
  }

  async certificate(zoneId: string): Promise<CertificateStatus> {
    const zone = this.zones.get(zoneId);
    if (!zone || zone.hosts.length === 0) return "pending";
    return zone.domain.startsWith("semcert") ? "pending" : "active";
  }

  async removeZone(zoneId: string): Promise<void> {
    const zone = this.zones.get(zoneId);
    if (zone) zone.removed = true;
  }
}

export const SIMULATED_NS = ["ana.ns.cloudflare.com", "bob.ns.cloudflare.com"];

// Cloudflare (full setup) -------------------------------------------------------------------

export interface CloudflareZoneOptions {
  accountId: string;
  apiToken: string;
  /** The sites Worker's name (apps/sites-worker/wrangler.jsonc, "brotasites-sites"). */
  service: string;
  fetch?: typeof fetch;
}

interface CloudflareZone {
  id: string;
  name: string;
  status?: string;
  name_servers?: string[];
}

/** Cloudflare's "zone already exists" code (an earlier attempt created it); to verify on the first real run. */
const ZONE_EXISTS = new Set([1061]);

export class CloudflareZoneHosting implements DomainHosting {
  readonly name = "cloudflare-zone" as const;
  constructor(private readonly options: CloudflareZoneOptions) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T | null> {
    const response = await (this.options.fetch ?? fetch)(
      `https://api.cloudflare.com/client/v4${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${this.options.apiToken}`,
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
    );
    if (method === "DELETE" && response.status === 404) return null;
    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      result?: T;
      errors?: { code?: number }[];
    } | null;
    if (!response.ok || !payload?.success) {
      throw new ZoneHostingError(
        response.status,
        (payload?.errors ?? []).map((error) => error.code),
      );
    }
    return payload.result ?? null;
  }

  private stateOf(zone: CloudflareZone): ZoneState {
    const status: ZoneStatus =
      zone.status === "active" ? "active" : zone.status === "moved" ? "failed" : "pending";
    return { zoneId: zone.id, nameServers: zone.name_servers ?? [], status };
  }

  async createZone(domain: string): Promise<ZoneState> {
    try {
      const zone = await this.call<CloudflareZone>("POST", "/zones", {
        name: domain,
        account: { id: this.options.accountId },
        type: "full",
      });
      if (!zone) throw new ZoneHostingError(500, []);
      return this.stateOf(zone);
    } catch (error) {
      if (!(error instanceof ZoneHostingError) || !error.codes.some((c) => ZONE_EXISTS.has(c ?? 0)))
        throw error;
      // An earlier attempt created it: find it in this account.
      const found = await this.call<CloudflareZone[]>(
        "GET",
        `/zones?name=${encodeURIComponent(domain)}&account.id=${encodeURIComponent(this.options.accountId)}`,
      );
      const zone = found?.[0];
      if (!zone) throw error;
      return this.stateOf(zone);
    }
  }

  async zone(zoneId: string): Promise<ZoneState> {
    const zone = await this.call<CloudflareZone>("GET", `/zones/${encodeURIComponent(zoneId)}`);
    if (!zone) return { zoneId, nameServers: [], status: "failed" };
    return this.stateOf(zone);
  }

  async attachWorker(zoneId: string, hosts: string[]): Promise<void> {
    for (const hostname of hosts) {
      // PUT is an upsert: attaching again is harmless.
      await this.call(
        "PUT",
        `/accounts/${encodeURIComponent(this.options.accountId)}/workers/domains`,
        { hostname, service: this.options.service, zone_id: zoneId },
      );
    }
  }

  async certificate(zoneId: string): Promise<CertificateStatus> {
    const packs = await this.call<{ certificate_status?: string }[]>(
      "GET",
      `/zones/${encodeURIComponent(zoneId)}/ssl/verification`,
    );
    const statuses = (packs ?? []).map((pack) => pack.certificate_status);
    if (statuses.length === 0) return "pending";
    if (statuses.some((status) => status === "expired" || status === "timing_out")) return "failed";
    return statuses.every((status) => status === "active") ? "active" : "pending";
  }

  async removeZone(zoneId: string): Promise<void> {
    await this.call("DELETE", `/zones/${encodeURIComponent(zoneId)}`);
  }
}

export class ZoneHostingError extends Error {
  constructor(
    readonly status: number,
    readonly codes: (number | undefined)[],
  ) {
    super(`Cloudflare answered ${status}`);
  }
}

/**
 * The hosting the environment asks for: DOMAINS_HOSTING=cloudflare needs CLOUDFLARE_ACCOUNT_ID
 * and CLOUDFLARE_ZONES_API_TOKEN (Zone Edit, DNS Write, Workers Scripts Edit, to verify on the
 * account); anything else is the simulated one, so nothing real is ever called by default.
 */
export function zoneHosting(env: Record<string, string | undefined> = process.env): DomainHosting {
  if (
    env.DOMAINS_HOSTING === "cloudflare" &&
    env.CLOUDFLARE_ACCOUNT_ID &&
    env.CLOUDFLARE_ZONES_API_TOKEN
  ) {
    return new CloudflareZoneHosting({
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      apiToken: env.CLOUDFLARE_ZONES_API_TOKEN,
      service: env.SITES_WORKER_NAME || "brotasites-sites",
    });
  }
  return new SimulatedZoneHosting();
}
