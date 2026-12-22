// Who proves a domain a client connected before E59 and keeps its certificate (E25). Nobody
// connects new ones: this only checks and drops the ones that exist. The hosting is, Cloudflare for
// SaaS on the BASE_DOMAIN zone. Like the payment stub and the PreviewHost, an interface with:
// - a simulated provider for development and tests (DOMAINS_MODE=simulated), never in
//   production: no network, deterministic results;
// - the real one, against Cloudflare's official API (custom hostnames).
// Without DOMAINS_MODE nothing is checked nor dropped at the hosting.
//
// Cloudflare, as checked in its official documentation on 2026-11-05 (cloudflare-docs repository,
// cloudflare-for-platforms/cloudflare-for-saas): GET/PATCH/DELETE
// /zones/{zone_id}/custom_hostnames[/{id}]; a hostname serves traffic once `status` is "active"
// (ownership: the customer's CNAME to our target, or the TXT `ownership_verification` record)
// and `ssl.status` is "active". A no-change PATCH asks Cloudflare to validate again sooner.
//
// E51, checked on 2026-12-01 (cloudflare-for-saas/security/certificate-management/
// issue-and-validate/validate-certificates/http): `ssl.method` "http" (automatic HTTP
// validation): "all your customers have to do is add a CNAME to your $CNAME_TARGET and Cloudflare
// will take care of the rest"; the hostname's ownership validates in real time through the same
// CNAME (domain-support/hostname-validation). So the client adds one record, the CNAME; the TXT
// records are no longer shown. The custom hostname is the www only: an apex needs Enterprise's
// "apex proxying" (cloudflare-for-saas/plans). Traffic reaches the Worker through its "*/*" route
// on the SaaS zone (apps/sites-worker/wrangler.jsonc).

export type DnsRecord = { type: "CNAME" | "TXT"; name: string; value: string; purpose: string };

export type ProviderState =
  | { state: "pending"; records: DnsRecord[] }
  | { state: "active"; records: DnsRecord[] }
  | { state: "failed"; reason: "refused" | "conflict"; records: DnsRecord[] };

export interface DomainProvider {
  readonly name: "simulated" | "cloudflare";
  /** Asks the hosting where the hostname stands (and to try again soon). */
  check(providerId: string, host: string): Promise<ProviderState>;
  /** Drops the hostname from the hosting; a hostname already gone is not an error. */
  remove(providerId: string): Promise<void>;
}

/** The CNAME every client creates: their host to our target (a name on the BASE_DOMAIN zone). */
export function cnameRecord(host: string, target: string): DnsRecord {
  return { type: "CNAME", name: host, value: target, purpose: "route" };
}

// Simulated ---------------------------------------------------------------------------------

/**
 * Deterministic, for development and tests: a host whose first label starts with "pendente"
 * never validates, one starting with "recusado" is refused at once, any other one becomes
 * active on its first check.
 */
export class SimulatedDomainProvider implements DomainProvider {
  readonly name = "simulated" as const;
  constructor(private readonly target: string) {}

  private records(host: string): DnsRecord[] {
    // Automatic HTTP validation (E51): the CNAME is the only record the client adds.
    return [cnameRecord(host, this.target)];
  }

  async check(_providerId: string, host: string): Promise<ProviderState> {
    if (host.startsWith("recusado")) return { state: "failed", reason: "refused", records: [] };
    if (host.startsWith("pendente")) return { state: "pending", records: this.records(host) };
    return { state: "active", records: this.records(host) };
  }

  async remove(_providerId: string): Promise<void> {}
}

// Cloudflare for SaaS ------------------------------------------------------------------------

interface CloudflareHostname {
  id: string;
  hostname: string;
  status?: string;
  verification_errors?: string[];
  ownership_verification?: { type?: string; name?: string; value?: string };
  ssl?: {
    status?: string;
    validation_records?: { txt_name?: string; txt_value?: string }[];
    validation_errors?: { message?: string }[];
  };
}

export interface CloudflareOptions {
  zoneId: string;
  apiToken: string;
  /** The CNAME target clients point to (for example clientes.<BASE_DOMAIN>). */
  target: string;
  fetch?: typeof fetch;
}

/** Statuses after which the hostname will not become active without a new request. */
const CLOUDFLARE_DEAD = new Set(["blocked", "moved", "deleted"]);

export class CloudflareDomainProvider implements DomainProvider {
  readonly name = "cloudflare" as const;
  constructor(private readonly options: CloudflareOptions) {}

  private async call(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<CloudflareHostname | null> {
    const response = await (this.options.fetch ?? fetch)(
      `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(this.options.zoneId)}/custom_hostnames${path}`,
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
      result?: CloudflareHostname;
      errors?: { code?: number }[];
    } | null;
    if (!response.ok || !payload?.success) {
      // A hostname another zone already holds (code 1406 in Cloudflare's list) is the client's
      // to solve; anything else is ours, and the message never reaches the client as is.
      const codes = (payload?.errors ?? []).map((error) => error.code);
      throw new CloudflareError(response.status, codes);
    }
    return payload.result ?? null;
  }

  private stateOf(result: CloudflareHostname): ProviderState {
    // Automatic HTTP validation (E51): ownership and the certificate validate through the CNAME.
    const records: DnsRecord[] = [cnameRecord(result.hostname, this.options.target)];
    for (const record of result.ssl?.validation_records ?? []) {
      if (record.txt_name && record.txt_value) {
        records.push({
          type: "TXT",
          name: record.txt_name,
          value: record.txt_value,
          purpose: "certificate",
        });
      }
    }
    if (CLOUDFLARE_DEAD.has(result.status ?? ""))
      return { state: "failed", reason: "refused", records };
    if (result.status === "active" && result.ssl?.status === "active")
      return { state: "active", records };
    return { state: "pending", records };
  }

  async check(providerId: string): Promise<ProviderState> {
    // A no-change PATCH resets Cloudflare's validation backoff; then read the current state.
    await this.call("PATCH", `/${encodeURIComponent(providerId)}`, {}).catch(() => null);
    const result = await this.call("GET", `/${encodeURIComponent(providerId)}`);
    if (!result) return { state: "failed", reason: "refused", records: [] };
    return this.stateOf(result);
  }

  async remove(providerId: string): Promise<void> {
    if (providerId.startsWith("refused-")) return;
    await this.call("DELETE", `/${encodeURIComponent(providerId)}`);
  }
}

export class CloudflareError extends Error {
  constructor(
    readonly status: number,
    readonly codes: (number | undefined)[],
  ) {
    super(`Cloudflare answered ${status}`);
  }
}

/** The provider the environment asks for, or null when the flow is off. */
export function domainProvider(
  env: Record<string, string | undefined> = process.env,
): DomainProvider | null {
  const target = env.CUSTOM_DOMAIN_TARGET || (env.BASE_DOMAIN ? `clientes.${env.BASE_DOMAIN}` : "");
  if (env.DOMAINS_MODE === "simulated")
    return new SimulatedDomainProvider(target || "clientes.sites.localhost");
  if (env.DOMAINS_MODE === "cloudflare") {
    if (!env.CLOUDFLARE_SAAS_ZONE_ID || !env.CLOUDFLARE_SAAS_API_TOKEN || !target) return null;
    return new CloudflareDomainProvider({
      zoneId: env.CLOUDFLARE_SAAS_ZONE_ID,
      apiToken: env.CLOUDFLARE_SAAS_API_TOKEN,
      target,
    });
  }
  return null;
}
