import { createHmac } from "node:crypto";
import { domainsConfig, type RegistrarName } from "@/config/domains";
import { eppPhone, formattedCep, type Registrant } from "./registrant";
import { decodeXcp, encodeXcp, signXcp, type XcpValue } from "./xcp";

// Who registers a managed domain (E51): BrotaSites is the holder, the registrar is picked by the
// domain's ending (config/domains.ts, registrarByTld). Like provider.ts and zone-hosting.ts: one
// interface, a simulated registrar for development and tests (no network, ever), and the real
// ones written against official sources:
// - Cloudflare Registrar: the official API schema (github.com/cloudflare/api-schemas,
//   openapi.json, read on 2026-12-01): POST /accounts/{id}/registrar/domain-check {domains}
//   (at most 20) -> {domains: [{name, registrable, tier, reason?, pricing?: {currency,
//   registration_cost, renewal_cost}}]}; POST .../registrations {domain_name, years,
//   auto_renew, privacy_mode, contacts: {registrant: {email, phone "+CC.NUMBER", postal_info:
//   {name, organization, address: {street, city, state, postal_code, country_code}}}}} (billable,
//   non-refundable; "Prefer: respond-async" answers 202 at once) -> a workflow {state: pending |
//   in_progress | action_required | blocked | succeeded | failed, completed, error?}; GET
//   .../registrations/{domain} -> {status: active | registration_pending | ..., expires_at}.
//   No idempotency key exists: a domain has at most one registration, and the order reads it
//   back (status) before any second attempt.
// - OpenSRS (.com.br): the official PHP toolkit (github.com/OpenSRS/osrs-toolkit-php, read on
//   2026-12-01): LOOKUP (status "available"), GET_PRICE, SW_REGISTER (domain, period, reg_type,
//   reg_username, reg_password, custom_nameservers with nameserver_list [{name, sortorder}],
//   custom_tech_contact, contact_set {owner, admin, billing, tech}, tld_data.br_register_number
//   for .br; "forced_pending" in the answer means the reseller balance was short),
//   GET_ORDER_INFO, GET_ORDERS_BY_DOMAIN, GET_REGISTRANT_VERIFICATION_STATUS. Fields the toolkit
//   passes through without describing (marked "to verify" below) are checked on the first real
//   run in the OpenSRS test environment, never in production first (docs/owner-steps.md).

export type { RegistrarName };

export interface Availability {
  domain: string;
  available: boolean;
  /** One year's registration and renewal, in USD; null when the registrar did not say. */
  priceUsd: number | null;
  renewalUsd: number | null;
  /** Why not: taken, premium (never registered automatically), unsupported, unknown. */
  reason?: "taken" | "premium" | "unsupported" | "unknown";
}

export type RegistrationStatus = "registered" | "pending" | "failed" | "not_found";

export interface Registration {
  status: RegistrationStatus;
  /** The registrar's reference (OpenSRS order id; the domain itself at Cloudflare). */
  ref: string | null;
  expiresAt: string | null;
  /** A stable code for the team when failed (never the registrar's raw text). */
  error?: string;
}

export interface RegisterRequest {
  domain: string;
  years: number;
  /** The zone's nameservers (OpenSRS sends them; Cloudflare uses its own). */
  nameServers: string[];
  /** The order's key: one order never registers twice (reconciliation reads it back first). */
  idempotencyKey: string;
  registrant: Registrant;
}

export type Verification = "verified" | "pending" | "unknown";

export interface DomainRegistrar {
  readonly name: RegistrarName;
  check(domains: string[]): Promise<Availability[]>;
  /** Billable. Throws RegistrarError; `unknownOutcome` means "read it back before trying again". */
  register(request: RegisterRequest): Promise<Registration>;
  /** Reads a registration back (reconciliation and the registry's slow answers). */
  status(domain: string, ref: string | null): Promise<Registration>;
  /** ICANN registrant email verification (gTLDs such as .com). */
  verification(domain: string): Promise<Verification>;
  /**
   * Billable: one more year (E51 part 4). "registered" with the new expiry, or "pending" when
   * the registrar renews later (Cloudflare: auto-renew turned on; read back with `status`).
   */
  renew(domain: string, ref: string | null, currentExpiry: string): Promise<Registration>;
  /** After a renewal the registrar did on its own: turn its own renewal off again. */
  afterRenewal?(domain: string): Promise<void>;
}

const YEAR = 365 * 24 * 60 * 60 * 1000;
/** One year after an expiry (when a registrar does not say the new one). */
export const oneYearAfter = (expiry: string) =>
  new Date(new Date(expiry).getTime() + YEAR).toISOString();

export class RegistrarError extends Error {
  constructor(
    /** A stable code for the team: network, timeout, http_<status>, refused, bad_answer... */
    readonly code: string,
    /** True when the request may have reached the registrar: never retry without reading back. */
    readonly unknownOutcome: boolean,
  ) {
    super(`registrar: ${code}`);
  }
}

/** The ending the registrar is chosen by (".com.br", ".com"); null when not served. */
export function tldOf(domain: string): string | null {
  const endings = Object.keys(domainsConfig.registrarByTld).sort((a, b) => b.length - a.length);
  return endings.find((ending) => domain.endsWith(ending)) ?? null;
}

// Simulated -----------------------------------------------------------------------------------

/**
 * Deterministic, for development and tests, and the only registrar while
 * DOMAINS_REGISTRAR_MODE is not "live". By the domain's first label:
 *   ocupado...  taken;           caro...      costs USD 900;    premium...  premium;
 *   lentoreg... the registry answers only after 2 reads (like .com.br);
 *   recusado... the registrar refuses the registration;
 *   sumiu...    the answer is lost once, but the domain was registered (reconciliation);
 *   verificar...ICANN verification still pending.
 * Records every call, for the tests.
 */
export class SimulatedRegistrar implements DomainRegistrar {
  readonly registered = new Map<
    string,
    { ref: string; reads: number; key: string; expiresAt?: string }
  >();
  readonly calls: { action: string; domain: string }[] = [];
  private lost = new Set<string>();

  constructor(readonly name: RegistrarName = "simulated") {}

  async check(domains: string[]): Promise<Availability[]> {
    return domains.map((domain) => {
      this.calls.push({ action: "check", domain });
      const price = domain.endsWith(".com.br") ? 8 : 11;
      if (domain.startsWith("ocupado") || this.registered.has(domain)) {
        return { domain, available: false, priceUsd: null, renewalUsd: null, reason: "taken" };
      }
      if (domain.startsWith("premium")) {
        return { domain, available: false, priceUsd: null, renewalUsd: null, reason: "premium" };
      }
      const cost = domain.startsWith("caro") ? 900 : price;
      return { domain, available: true, priceUsd: cost, renewalUsd: cost };
    });
  }

  async register(request: RegisterRequest): Promise<Registration> {
    const { domain } = request;
    this.calls.push({ action: "register", domain });
    const existing = this.registered.get(domain);
    if (existing) {
      // A second registration of the same domain is refused, as a registry would.
      throw new RegistrarError(
        existing.key === request.idempotencyKey ? "duplicate" : "taken",
        false,
      );
    }
    if (domain.startsWith("recusado")) throw new RegistrarError("refused", false);
    const ref = `sim-${request.idempotencyKey.slice(0, 8)}`;
    this.registered.set(domain, { ref, reads: 0, key: request.idempotencyKey });
    if (domain.startsWith("sumiu") && !this.lost.has(domain)) {
      this.lost.add(domain);
      throw new RegistrarError("timeout", true);
    }
    return this.read(domain);
  }

  private read(domain: string): Registration {
    const entry = this.registered.get(domain);
    if (!entry) return { status: "not_found", ref: null, expiresAt: null };
    entry.reads += 1;
    if (domain.startsWith("lentoreg") && entry.reads <= 2) {
      return { status: "pending", ref: entry.ref, expiresAt: null };
    }
    const expires = entry.expiresAt ?? new Date(Date.UTC(2027, 11, 1)).toISOString();
    return { status: "registered", ref: entry.ref, expiresAt: expires };
  }

  /** "renovafalha..." is refused; anything else gets one more year at once. */
  async renew(domain: string, _ref: string | null, currentExpiry: string): Promise<Registration> {
    this.calls.push({ action: "renew", domain });
    const entry = this.registered.get(domain);
    if (!entry || domain.startsWith("renovafalha")) {
      return { status: "failed", ref: entry?.ref ?? null, expiresAt: null, error: "renew_refused" };
    }
    entry.expiresAt = oneYearAfter(currentExpiry);
    return { status: "registered", ref: entry.ref, expiresAt: entry.expiresAt };
  }

  async status(domain: string): Promise<Registration> {
    this.calls.push({ action: "status", domain });
    return this.read(domain);
  }

  async verification(domain: string): Promise<Verification> {
    this.calls.push({ action: "verification", domain });
    return domain.startsWith("verificar") ? "pending" : "verified";
  }
}

// Shared HTTP --------------------------------------------------------------------------------

type Fetch = typeof globalThis.fetch;

async function send(
  fetcher: Fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetcher(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    // The request may have reached the registrar: the caller must read back before retrying.
    const timeout = error instanceof Error && error.name === "TimeoutError";
    throw new RegistrarError(timeout ? "timeout" : "network", true);
  }
}

// Cloudflare Registrar ------------------------------------------------------------------------

export interface CloudflareRegistrarOptions {
  accountId: string;
  apiToken: string;
  /** The test mirror (/registrar-sandbox/): same calls, nothing really registered. */
  sandbox?: boolean;
  fetch?: Fetch;
  timeoutMs?: number;
}

interface CfCheck {
  name: string;
  registrable: boolean;
  tier?: string;
  reason?: string;
  pricing?: {
    currency?: string;
    registration_cost?: string | number;
    renewal_cost?: string | number;
  };
}

interface CfWorkflow {
  state?: string;
  completed?: boolean;
  error?: { code?: string | number; message?: string } | null;
}

const usd = (pricing: CfCheck["pricing"], key: "registration_cost" | "renewal_cost") => {
  if (pricing?.currency !== "USD") return null;
  const value = Number(pricing[key]);
  return Number.isFinite(value) && value > 0 ? value : null;
};

export class CloudflareRegistrar implements DomainRegistrar {
  readonly name: "cloudflare" | "cloudflare_sandbox";
  constructor(private readonly options: CloudflareRegistrarOptions) {
    this.name = options.sandbox ? "cloudflare_sandbox" : "cloudflare";
  }

  private async call<T>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<{ status: number; result: T | null; codes: (number | string)[] }> {
    const response = await send(
      this.options.fetch ?? fetch,
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.options.accountId)}/${this.options.sandbox ? "registrar-sandbox" : "registrar"}${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${this.options.apiToken}`,
          "content-type": "application/json",
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      this.options.timeoutMs ?? 30_000,
    );
    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      result?: T;
      errors?: { code?: number | string }[];
    } | null;
    return {
      status: response.status,
      result: payload?.result ?? null,
      codes: (payload?.errors ?? []).map((error) => error.code ?? 0),
    };
  }

  async check(domains: string[]): Promise<Availability[]> {
    const answers: Availability[] = [];
    for (let i = 0; i < domains.length; i += 20) {
      const { status, result } = await this.call<{ domains?: CfCheck[] }>("POST", "/domain-check", {
        domains: domains.slice(i, i + 20),
      });
      if (status >= 400 || !result?.domains) throw new RegistrarError(`http_${status}`, false);
      for (const item of result.domains) {
        const premium = item.tier === "premium" || item.reason === "domain_premium";
        const reason: Availability["reason"] = item.registrable
          ? undefined
          : premium
            ? "premium"
            : item.reason === "domain_unavailable"
              ? "taken"
              : item.reason?.startsWith("extension_")
                ? "unsupported"
                : "unknown";
        answers.push({
          domain: item.name,
          available: item.registrable && !premium,
          priceUsd: usd(item.pricing, "registration_cost"),
          renewalUsd: usd(item.pricing, "renewal_cost"),
          ...(reason ? { reason } : {}),
        });
      }
    }
    return answers;
  }

  private fromWorkflow(domain: string, workflow: CfWorkflow | null): Registration {
    const state = workflow?.state;
    if (state === "succeeded") return { status: "registered", ref: domain, expiresAt: null };
    if (state === "failed") {
      return { status: "failed", ref: domain, expiresAt: null, error: "registrar_failed" };
    }
    // pending, in_progress, blocked (registry), action_required (the team has to look).
    return {
      status: "pending",
      ref: domain,
      expiresAt: null,
      ...(state === "action_required" ? { error: "action_required" } : {}),
    };
  }

  async register(request: RegisterRequest): Promise<Registration> {
    const r = request.registrant;
    const contact = {
      email: r.email,
      phone: eppPhone(r.phone),
      postal_info: {
        name: `${r.firstName} ${r.lastName}`,
        organization: r.organization,
        address: {
          street: r.address,
          city: r.city,
          state: r.state,
          postal_code: formattedCep(r.postalCode),
          country_code: r.country,
        },
      },
    };
    const { status, result } = await this.call<CfWorkflow>(
      "POST",
      "/registrations",
      {
        domain_name: request.domain,
        years: request.years,
        // Renewal is BrotaSites' decision, per site (E51 part 4), never Cloudflare's card charge.
        auto_renew: false,
        privacy_mode: "redaction",
        contacts: { registrant: contact },
      },
      { prefer: "respond-async" },
    );
    if (status >= 500) throw new RegistrarError(`http_${status}`, true);
    if (status >= 400) throw new RegistrarError(`http_${status}`, false);
    return this.fromWorkflow(request.domain, result);
  }

  async status(domain: string): Promise<Registration> {
    const found = await this.call<{ status?: string; expires_at?: string }>(
      "GET",
      `/registrations/${encodeURIComponent(domain)}`,
    );
    if (found.status === 404) {
      // No registration resource yet: the workflow may still be running.
      const flow = await this.call<CfWorkflow>(
        "GET",
        `/registrations/${encodeURIComponent(domain)}/registration-status`,
      );
      if (flow.status === 404) return { status: "not_found", ref: null, expiresAt: null };
      if (flow.status >= 400) throw new RegistrarError(`http_${flow.status}`, false);
      return this.fromWorkflow(domain, flow.result);
    }
    if (found.status >= 400) throw new RegistrarError(`http_${found.status}`, false);
    const state = found.result?.status;
    if (state === "active") {
      return { status: "registered", ref: domain, expiresAt: found.result?.expires_at ?? null };
    }
    if (state === "registration_pending")
      return { status: "pending", ref: domain, expiresAt: null };
    return {
      status: "failed",
      ref: domain,
      expiresAt: null,
      error: `status_${state ?? "unknown"}`,
    };
  }

  /**
   * The API has no renew call (schema, 2026-12-01): only PATCH {auto_renew}. Turning it on
   * authorizes Cloudflare to charge "up to 30 days before domain expiry"; the order reads the
   * registration back until `expires_at` moves, then turns it off again (afterRenewal).
   */
  async renew(domain: string): Promise<Registration> {
    const { status } = await this.call("PATCH", `/registrations/${encodeURIComponent(domain)}`, {
      auto_renew: true,
    });
    if (status >= 500) throw new RegistrarError(`http_${status}`, true);
    if (status >= 400) throw new RegistrarError(`http_${status}`, false);
    return { status: "pending", ref: domain, expiresAt: null };
  }

  async afterRenewal(domain: string): Promise<void> {
    const { status } = await this.call("PATCH", `/registrations/${encodeURIComponent(domain)}`, {
      auto_renew: false,
    });
    if (status >= 400) throw new RegistrarError(`http_${status}`, status >= 500);
  }

  async verification(): Promise<Verification> {
    // The schema has no registrant-verification read: the team checks the holder's inbox, and
    // the order alerts after domainsConfig.verificationAlertDays (to verify with Cloudflare).
    return "unknown";
  }
}

// OpenSRS ------------------------------------------------------------------------------------

export interface OpenSrsOptions {
  /** The reseller username (X-Username). */
  username: string;
  apiKey: string;
  /** rr-n1-tor.opensrs.net (live) or horizon.opensrs.net (test), per the toolkit's config. */
  host: string;
  fetch?: Fetch;
  timeoutMs?: number;
}

type XcpMap = { [key: string]: XcpValue };

const str = (value: XcpValue | undefined) => (typeof value === "string" ? value : "");
const map = (value: XcpValue | undefined): XcpMap =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

export class OpenSrsRegistrar implements DomainRegistrar {
  readonly name = "opensrs" as const;
  constructor(private readonly options: OpenSrsOptions) {}

  private async call(action: string, attributes: XcpMap, billable = false): Promise<XcpMap> {
    const xml = encodeXcp(action, "domain", attributes);
    const response = await send(
      this.options.fetch ?? fetch,
      `https://${this.options.host}:55443/`,
      {
        method: "POST",
        headers: {
          "content-type": "text/xml",
          "x-username": this.options.username,
          "x-signature": signXcp(xml, this.options.apiKey),
        },
        body: xml,
      },
      this.options.timeoutMs ?? 60_000,
    );
    if (!response.ok) throw new RegistrarError(`http_${response.status}`, billable);
    const text = await response.text();
    try {
      return decodeXcp(text);
    } catch {
      throw new RegistrarError("bad_answer", billable);
    }
  }

  async check(domains: string[]): Promise<Availability[]> {
    const answers: Availability[] = [];
    for (const domain of domains) {
      const lookup = await this.call("lookup", { domain });
      const status = str(map(lookup.attributes).status);
      if (status !== "available") {
        answers.push({
          domain,
          available: false,
          priceUsd: null,
          renewalUsd: null,
          reason: "taken",
        });
        continue;
      }
      // GET_PRICE's answer field ("price") and currency (the reseller account's, USD) to verify.
      const quote = await this.call("get_price", { domain, period: "1", reg_type: "new" });
      const price = Number(str(map(quote.attributes).price));
      const priceUsd = Number.isFinite(price) && price > 0 ? price : null;
      answers.push({ domain, available: true, priceUsd, renewalUsd: priceUsd });
    }
    return answers;
  }

  async register(request: RegisterRequest): Promise<Registration> {
    const r = request.registrant;
    const contact: XcpMap = {
      first_name: r.firstName,
      last_name: r.lastName,
      org_name: r.organization,
      address1: r.address,
      city: r.city,
      state: r.state,
      postal_code: formattedCep(r.postalCode),
      country: r.country,
      phone: eppPhone(r.phone),
      email: r.email,
    };
    // The storefront profile (reg_username/reg_password) is derived from the order's key, so a
    // second attempt of the same order uses the same profile; never logged.
    const secret = createHmac("sha256", this.options.apiKey)
      .update(request.idempotencyKey)
      .digest("hex");
    const attributes: XcpMap = {
      domain: request.domain,
      period: String(request.years),
      reg_type: "new",
      handle: "process",
      auto_renew: "0",
      reg_username: `bs${secret.slice(0, 14)}`,
      reg_password: secret.slice(14, 38),
      custom_nameservers: "1",
      nameserver_list: request.nameServers.map((name, index) => ({
        name,
        sortorder: String(index + 1),
      })),
      // The registrant's data for all four contacts (owner, admin, billing, tech).
      custom_tech_contact: "1",
      contact_set: { owner: contact, admin: contact, billing: contact, tech: contact },
    };
    if (request.domain.endsWith(".br")) {
      // Registro.br: the holder's CNPJ (opensrs/domains/provisioning/specialrequirements/BR.php).
      attributes.tld_data = { br_register_number: r.cnpj };
    }
    const answer = await this.call("sw_register", attributes, true);
    const fields = map(answer.attributes);
    if (str(answer.is_success) !== "1") {
      return {
        status: "failed",
        ref: null,
        expiresAt: null,
        error: `refused_${str(answer.response_code) || "x"}`,
      };
    }
    if (str(fields.forced_pending)) {
      // The toolkit: registration accepted but held, the reseller balance was short.
      return {
        status: "failed",
        ref: str(fields.id) || null,
        expiresAt: null,
        error: "insufficient_funds",
      };
    }
    // .br answers later (the registry checks the CNPJ): read it back with GET_ORDER_INFO.
    return { status: "pending", ref: str(fields.id) || null, expiresAt: null };
  }

  async status(domain: string, ref: string | null): Promise<Registration> {
    let orderId = ref;
    if (!orderId) {
      // The answer was lost: find the order by the domain (field names to verify).
      const found = await this.call("get_orders_by_domain", { domain });
      const orders = map(found.attributes).orders;
      const list = Array.isArray(orders) ? orders.map(map) : [];
      orderId = str(list.at(-1)?.id) || null;
      if (!orderId) return { status: "not_found", ref: null, expiresAt: null };
    }
    const info = await this.call("get_order_info", { order_id: orderId });
    const fields = map(map(info.attributes).field_hash);
    const state = str(fields.status).toLowerCase();
    if (state === "completed") {
      return { status: "registered", ref: orderId, expiresAt: str(fields.expiry_date) || null };
    }
    if (state === "declined" || state === "cancelled") {
      return { status: "failed", ref: orderId, expiresAt: null, error: `order_${state}` };
    }
    return { status: "pending", ref: orderId, expiresAt: null };
  }

  /** RENEW (toolkit ProvisioningRenew: auto_renew, currentexpirationyear, domain, handle, period). */
  async renew(domain: string, _ref: string | null, currentExpiry: string): Promise<Registration> {
    const answer = await this.call(
      "renew",
      {
        domain,
        period: "1",
        currentexpirationyear: String(new Date(currentExpiry).getUTCFullYear()),
        auto_renew: "0",
        handle: "process",
      },
      true,
    );
    if (str(answer.is_success) !== "1") {
      return {
        status: "failed",
        ref: null,
        expiresAt: null,
        error: `renew_refused_${str(answer.response_code) || "x"}`,
      };
    }
    // The answer's new expiry field is not described by the toolkit (to verify): one year more.
    return {
      status: "registered",
      ref: str(map(answer.attributes).order_id) || null,
      expiresAt: oneYearAfter(currentExpiry),
    };
  }

  async verification(domain: string): Promise<Verification> {
    const answer = await this.call("get_registrant_verification_status", { domain });
    const state = str(map(answer.attributes).registrant_verification_status).toLowerCase();
    if (state === "verified" || state === "admin_reviewing") return "verified";
    if (state === "not_applicable") return "verified";
    return state ? "pending" : "unknown";
  }
}

// Choice ---------------------------------------------------------------------------------------

export type RegistrarMode = "simulated" | "sandbox" | "live";

/**
 * DOMAINS_REGISTRAR_MODE: "live" or "sandbox" only when written exactly so; anything else is
 * simulated. "sandbox" calls the Cloudflare Registrar's test mirror (/registrar-sandbox/, the
 * same API, no domain is really registered: to confirm on the account's billing on the first
 * call, docs/owner-steps.md) with the real credentials and holder.
 */
export function registrarMode(
  env: Record<string, string | undefined> = process.env,
): RegistrarMode {
  const mode = env.DOMAINS_REGISTRAR_MODE;
  return mode === "live" || mode === "sandbox" ? mode : "simulated";
}

/**
 * The registrar for a domain. Simulated unless DOMAINS_REGISTRAR_MODE is live, sandbox or off, and
 * never on the production deployment: there, anything but live or sandbox is null, so a real order
 * waits instead of being "registered" by the stand-in. In live and sandbox,
 * null when the registrar's credentials are missing (the order waits and the team is alerted,
 * never a silent fallback to the simulated one). The sandbox has only Cloudflare's mirror: other
 * registrars are null there.
 */
export function registrarFor(
  domain: string,
  env: Record<string, string | undefined> = process.env,
): DomainRegistrar | null {
  const tld = tldOf(domain);
  if (!tld) return null;
  const name = domainsConfig.registrarByTld[tld];
  if (!name) return null;
  const mode = registrarMode(env);
  if (mode === "simulated") {
    const off = env.DOMAINS_REGISTRAR_MODE === "off" || env.VERCEL_ENV === "production";
    return off ? null : new SimulatedRegistrar(name);
  }
  if (name === "cloudflare") {
    if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_REGISTRAR_API_TOKEN) return null;
    return new CloudflareRegistrar({
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      apiToken: env.CLOUDFLARE_REGISTRAR_API_TOKEN,
      sandbox: mode === "sandbox",
    });
  }
  if (mode === "sandbox") return null;
  if (!env.OPENSRS_USERNAME || !env.OPENSRS_API_KEY || !env.OPENSRS_HOST) return null;
  return new OpenSrsRegistrar({
    username: env.OPENSRS_USERNAME,
    apiKey: env.OPENSRS_API_KEY,
    host: env.OPENSRS_HOST,
  });
}
