import type { SupabaseClient } from "@supabase/supabase-js";
import { domainsConfig, type RegistrarName } from "@/config/domains";
import { isPlanId, planIds, planOf, pricing } from "@/config/pricing";
import type { RegistrantResult } from "@/lib/domains/registrant";
import {
  type DomainRegistrar,
  RegistrarError,
  type Registration,
  registrarMode,
  tldOf,
} from "@/lib/domains/registrar";
import { nameProblem, PUNYCODE } from "@/lib/domains/suggestions";
import type { DomainHosting } from "@/lib/domains/zone-hosting";
import { addMonthsUtc } from "@/lib/renewal";
import {
  advanceManaged,
  isStuck,
  type ManagedDeps,
  type ManagedDomain,
  managedHosts,
  newManagedDomain,
  retireManaged,
} from "./managed-domain";

// A managed domain's order (E51 part 2), from the client's confirmation to the site on the air.
// The database holds the order and the locks it can hold at once
// (supabase/migrations/20261202000000_domain_orders.sql); this module holds the rest:
//
// Money locks, all of them before any billable call:
//   1. DOMAINS_REGISTRAR_MODE=live, written exactly so; anything else uses the simulated
//      registrar, which never calls anyone;
//   2. only paid sites, on a plan that includes a domain, one order per site (database);
//   3. the exact name confirmed by the client (database: confirmed_name = domain);
//   4. a fresh availability and price check, refused above DOMAINS_MAX_PRICE_USD (at the order
//      and again right before registering), premium names never;
//   5. at most DOMAINS_MAX_PER_DAY orders in 24 hours (database) and registrations started in
//      24 hours (here, right before the call);
//   6. the holder's data valid (registrant.ts) and the registrar's credentials present, or the
//      order waits and the team is told.
// Idempotency: `register_called_at` is written before the billable call. If the answer is lost
// (timeout, network, 5xx), the next attempt reads the registration back (registrar.status)
// before anything else, and registers again only when the registrar has nothing for it.
// Every real call and every state change leaves a row in domain_order_events.

export type OrderState =
  | "requested"
  | "registering"
  | "registry_pending"
  | "registered"
  | "dns_pending"
  | "activating"
  | "active"
  | "failed"
  | "cancelled"
  | "expiring"
  | "expired";

export interface DomainOrder {
  id: string;
  siteId: string | null;
  subdomain: string;
  domain: string;
  tld: string;
  registrar: RegistrarName;
  state: OrderState;
  idempotencyKey: string;
  priceUsd: number | null;
  registrarRef: string | null;
  registerCalledAt: string | null;
  registeredAt: string | null;
  expiresAt: string | null;
  verification: "not_required" | "pending" | "verified";
  managed: ManagedDomain | null;
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  alert: string | null;
  activeAt: string | null;
  /** E51 part 4: a renewal asked of a registrar that renews later (Cloudflare). */
  renewalRequestedAt: string | null;
  renewedAt: string | null;
  createdAt: string;
}

export type OrderPatch = Partial<
  Pick<
    DomainOrder,
    | "state"
    | "registrarRef"
    | "registerCalledAt"
    | "registeredAt"
    | "expiresAt"
    | "verification"
    | "managed"
    | "attempts"
    | "nextAttemptAt"
    | "lastError"
    | "alert"
    | "activeAt"
    | "renewalRequestedAt"
    | "renewedAt"
  >
>;

export interface OrderEvent {
  kind: "call" | "state" | "alert";
  action: string;
  outcome: "ok" | "error" | "unknown";
  /** Codes and references only: never the holder's data, never a registrar's raw text. */
  detail?: Record<string, string | number | boolean | null>;
}

export interface OrderStore {
  claim(limit: number): Promise<DomainOrder[]>;
  save(id: string, patch: OrderPatch): Promise<void>;
  event(id: string, event: OrderEvent): Promise<void>;
  /** Registrations started (billable call sent) in the last 24 hours. */
  registrationsSince(since: Date): Promise<number>;
  /** Zones held for managed domains (domainsConfig.maxZones). */
  zonesInUse(): Promise<number>;
  /** Active orders, the ones checked longest ago first (the Worker re-attached to them). */
  activeForReattach(limit: number): Promise<DomainOrder[]>;
  /** E51 part 4: the site behind an order; null when the site is gone. */
  siteTerms(siteId: string): Promise<SiteTerms | null>;
  /** The order opened the site or failed: a notice to the site's owner, once (E59). */
  outcome(siteId: string, kind: "domain_active" | "domain_failed"): Promise<void>;
  /** A notice to the site's owner, once per kind, days and deadline (deduplicated there). */
  notice(
    siteId: string,
    kind: "domain_renewal_due" | "domain_expired",
    daysLeft: number,
    deadline: string,
  ): Promise<void>;
}

export interface SiteTerms {
  /** When the publishing was paid (the guarantee days count from here). */
  paidAt: string | null;
  /** Until when the site's hosting is paid (publishing plus paid renewals). */
  coveredUntil: string | null;
  /** The client withdrew within the guarantee days (a refund was asked). */
  withdrawn: boolean;
}

export interface OrderDeps {
  store: OrderStore;
  registrarFor: (domain: string) => DomainRegistrar | null;
  registrant: () => RegistrantResult;
  hosting: DomainHosting;
  kv: ManagedDeps["kv"];
  /** Builds the live site again (lib/server/republish.ts), by the site's id. */
  republish: (siteId: string) => Promise<void>;
  env?: Record<string, string | undefined>;
  now?: () => Date;
}

/** The money locks that change per environment. */
export function moneyLocks(env: Record<string, string | undefined> = process.env) {
  const positive = (value: string | undefined, fallback: number) => {
    const number = Number(value);
    return value && Number.isFinite(number) && number >= 0 ? number : fallback;
  };
  return {
    mode: registrarMode(env),
    maxPerDay: Math.floor(positive(env.DOMAINS_MAX_PER_DAY, domainsConfig.defaultMaxPerDay)),
    maxPriceUsd: positive(env.DOMAINS_MAX_PRICE_USD, domainsConfig.defaultMaxPriceUsd),
  };
}

/** The plans whose sites get a managed domain (config/pricing.ts). */
export const plansWithDomain = () => planIds.filter((id) => planOf(id).domainIncluded);

// Creating an order ---------------------------------------------------------------------------

export type OrderRefusal =
  | "bad_request"
  | "not_confirmed"
  | "name_mismatch"
  | "unsupported"
  | "protected_name"
  | "unavailable"
  | "premium"
  | "price_limit"
  | "daily_limit"
  | "registrar_unavailable"
  | "site_not_found"
  | "not_paid"
  | "plan_without_domain"
  | "order_exists"
  | "domain_taken";

export class OrderRefused extends Error {
  constructor(readonly code: OrderRefusal) {
    super(code);
  }
}

const DB_CODES: OrderRefusal[] = [
  "site_not_found",
  "not_paid",
  "plan_without_domain",
  "order_exists",
  "domain_taken",
  "name_mismatch",
  "daily_limit",
  "price_limit",
  "bad_request",
];

export interface OrderInput {
  siteId: string;
  userId: string;
  domain: string;
  /** The name the client typed again to confirm; must be the domain, letter by letter. */
  confirmedName: string;
  /** The client pressed the confirmation (not a default). */
  confirm: boolean;
}

/**
 * The client confirms a domain: the locks, a fresh availability and price check, then the order
 * (state "requested"). Nothing billable happens here; the routine registers it.
 */
export async function createDomainOrder(
  db: SupabaseClient,
  input: OrderInput,
  deps: Pick<OrderDeps, "registrarFor" | "registrant" | "env"> & {
    /** Runs once every check passed, right before the order is recorded. */
    beforeCreate?: () => Promise<void>;
  },
): Promise<{ id: string; domain: string; state: OrderState }> {
  const domain = input.domain.trim().toLowerCase();
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]+)+$/.test(domain)) {
    throw new OrderRefused("bad_request");
  }
  if (input.confirm !== true) throw new OrderRefused("not_confirmed");
  if (input.confirmedName !== domain) throw new OrderRefused("name_mismatch");
  const tld = tldOf(domain);
  if (!tld || domain.slice(0, -tld.length).includes(".")) throw new OrderRefused("unsupported");
  if (PUNYCODE.test(domain)) throw new OrderRefused("unsupported");
  if (nameProblem(domain.slice(0, -tld.length))) throw new OrderRefused("protected_name");
  const locks = moneyLocks(deps.env);
  const registrar = deps.registrarFor(domain);
  if (!registrar) throw new OrderRefused("registrar_unavailable");
  if (locks.mode !== "simulated" && !deps.registrant().ok) {
    throw new OrderRefused("registrar_unavailable");
  }
  const [answer] = await registrar.check([domain]).catch(() => {
    throw new OrderRefused("registrar_unavailable");
  });
  if (!answer?.available) {
    throw new OrderRefused(answer?.reason === "premium" ? "premium" : "unavailable");
  }
  if (answer.priceUsd === null || answer.priceUsd > locks.maxPriceUsd) {
    throw new OrderRefused("price_limit");
  }
  await deps.beforeCreate?.();
  const { data, error } = await db.rpc("server_create_domain_order", {
    p_site_id: input.siteId,
    p_user_id: input.userId,
    p_domain: domain,
    p_confirmed_name: input.confirmedName,
    p_tld: tld,
    p_registrar: registrar.name,
    p_price_usd: answer.priceUsd,
    p_renewal_usd: answer.renewalUsd,
    p_plans_with_domain: plansWithDomain(),
    p_max_per_day: locks.maxPerDay,
    p_max_price_usd: locks.maxPriceUsd,
  });
  if (error) {
    const code = DB_CODES.find((item) => error.message.includes(item));
    throw new OrderRefused(code ?? "registrar_unavailable");
  }
  return data as { id: string; domain: string; state: OrderState };
}

// Moving an order -----------------------------------------------------------------------------

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Minutes to wait after `attempts` errors in a row (exponential, capped). */
export function backoffMinutes(attempts: number): number {
  const { first, max } = domainsConfig.backoffMinutes;
  return Math.min(max, first * 2 ** Math.max(0, attempts - 1));
}

/**
 * The registrar an order was made with, as the environment has it now; null when it is not
 * (the order waits and the team is told). A test order (cloudflare_sandbox) never reaches the
 * real registrar, and a real one never reaches the test mirror, whatever the mode is switched to.
 */
function registrarOf(order: DomainOrder, deps: Pick<OrderDeps, "registrarFor">) {
  const registrar = deps.registrarFor(order.domain);
  return registrar && registrar.name === order.registrar ? registrar : null;
}

/** gTLDs ask the holder to confirm the email (ICANN); .br does not. */
const needsVerification = (tld: string) => !tld.endsWith(".br");

interface Step {
  patch: OrderPatch;
  /** Moved on: the next step can run in this same run. */
  progressed: boolean;
}

/**
 * One step of an order. Throws only on errors the caller records with backoff (the order stays
 * where it was); every billable outcome is decided and saved here.
 */
export async function advanceOrder(order: DomainOrder, deps: OrderDeps): Promise<Step> {
  const now = deps.now?.() ?? new Date();
  const locks = moneyLocks(deps.env);
  const store = deps.store;
  const managedDeps: ManagedDeps = {
    hosting: deps.hosting,
    kv: deps.kv,
    republish: async () => {
      if (order.siteId) await deps.republish(order.siteId);
    },
    zonesInUse: () => store.zonesInUse(),
  };
  const call = (action: string, outcome: OrderEvent["outcome"], detail?: OrderEvent["detail"]) =>
    store.event(order.id, { kind: "call", action, outcome, detail });
  const fail = (code: string): Step => ({
    patch: { state: "failed", lastError: code, alert: "failed" },
    progressed: false,
  });
  const wait = (minutes: number, patch: OrderPatch = {}): Step => ({
    patch: { ...patch, nextAttemptAt: new Date(now.getTime() + minutes * 60_000).toISOString() },
    progressed: false,
  });
  const fromRegistration = (registration: Registration): Step => {
    if (registration.status === "registered") {
      return {
        patch: {
          state: "registered",
          registrarRef: registration.ref ?? order.registrarRef,
          registeredAt: now.toISOString(),
          expiresAt:
            registration.expiresAt ??
            new Date(now.getTime() + domainsConfig.years * 365 * DAY).toISOString(),
          attempts: 0,
          lastError: null,
        },
        progressed: true,
      };
    }
    if (registration.status === "pending") {
      return {
        patch: {
          state: "registry_pending",
          registrarRef: registration.ref ?? order.registrarRef,
          attempts: 0,
          lastError: registration.error ?? null,
          ...(registration.error === "action_required" ? { alert: "registrar_action" } : {}),
        },
        progressed: false,
      };
    }
    return fail(registration.error ?? "registrar_failed");
  };

  switch (order.state) {
    case "requested": {
      // The rules may be stricter than when it was ordered; BrotaSites becomes the holder.
      if (nameProblem(order.domain.slice(0, -order.tld.length))) return fail("protected_name");
      const registrar = registrarOf(order, deps);
      if (!registrar) return wait(60, { alert: "registrar_missing" });
      if (locks.mode !== "simulated" && !deps.registrant().ok) {
        return wait(60, { alert: "registrant_invalid" });
      }
      const [answer] = await registrar.check([order.domain]);
      await call("check", "ok", {
        available: answer?.available ?? false,
        price_usd: answer?.priceUsd ?? null,
      });
      if (!answer?.available) return fail(answer?.reason === "premium" ? "premium" : "unavailable");
      if (answer.priceUsd === null || answer.priceUsd > locks.maxPriceUsd) {
        return {
          patch: { state: "failed", lastError: "price_limit", alert: "price_limit" },
          progressed: false,
        };
      }
      // The zone first: its nameservers go with the registration.
      const managed = await advanceManaged(
        order.managed ?? newManagedDomain(order.domain, order.subdomain),
        managedDeps,
      );
      await call("create_zone", managed.step === "failed" ? "error" : "ok", {
        zone: managed.zoneId,
        failure: managed.failure ?? null,
      });
      if (managed.step === "failed") {
        return {
          patch: {
            state: "failed",
            managed,
            lastError: managed.failure ?? "hosting_error",
            alert: managed.failure ?? "failed",
          },
          progressed: false,
        };
      }
      return { patch: { state: "registering", managed }, progressed: true };
    }

    case "registering": {
      const registrar = registrarOf(order, deps);
      if (!registrar) return wait(60, { alert: "registrar_missing" });
      if (order.registerCalledAt) {
        // Reconciliation: the last answer was lost; read the registration back first.
        const found = await registrar.status(order.domain, order.registrarRef);
        await call("status", "ok", { status: found.status, ref: found.ref });
        if (found.status !== "not_found") return fromRegistration(found);
        // Nothing there: register again only once the registrar had time to show it.
        if (now.getTime() - new Date(order.registerCalledAt).getTime() < 15 * 60_000) {
          return wait(15);
        }
      }
      const registrant = deps.registrant();
      if (!registrant.ok) return wait(60, { alert: "registrant_invalid" });
      if ((await store.registrationsSince(new Date(now.getTime() - DAY))) >= locks.maxPerDay) {
        return wait(60, { alert: "daily_limit" });
      }
      // Written before the billable call: a crash or a lost answer leads to reconciliation.
      await store.save(order.id, {
        registerCalledAt: now.toISOString(),
        attempts: order.attempts + 1,
      });
      try {
        const registration = await registrar.register({
          domain: order.domain,
          years: domainsConfig.years,
          nameServers: order.managed?.nameServers ?? [],
          idempotencyKey: order.idempotencyKey,
          registrant: registrant.registrant,
        });
        await call("register", registration.status === "failed" ? "error" : "ok", {
          status: registration.status,
          ref: registration.ref,
          error: registration.error ?? null,
        });
        return fromRegistration(registration);
      } catch (error) {
        if (!(error instanceof RegistrarError)) throw error;
        await call("register", error.unknownOutcome ? "unknown" : "error", { error: error.code });
        if (!error.unknownOutcome) return fail(error.code);
        // Maybe registered: the next run reads it back (registerCalledAt stays set).
        return wait(backoffMinutes(order.attempts + 1), {
          attempts: order.attempts + 1,
          lastError: error.code,
        });
      }
    }

    case "registry_pending": {
      const registrar = registrarOf(order, deps);
      if (!registrar) return wait(60, { alert: "registrar_missing" });
      const found = await registrar.status(order.domain, order.registrarRef);
      await call("status", "ok", { status: found.status, ref: found.ref });
      if (found.status === "pending" || found.status === "not_found") {
        const since = new Date(order.registerCalledAt ?? order.createdAt).getTime();
        const slow = now.getTime() - since > domainsConfig.registryPendingAlertDays * DAY;
        return wait(30, slow && !order.alert ? { alert: "registry_slow" } : {});
      }
      return fromRegistration(found);
    }

    case "registered": {
      // A test registration (the sandbox's domains do not exist outside it): it stops here, so
      // no zone, address or site is ever set up for it. The team removes it (owner-steps.md).
      if (order.registrar === "cloudflare_sandbox") {
        return wait(24 * 60, { lastError: "sandbox_registered" });
      }
      let verification = order.verification;
      if (needsVerification(order.tld) && verification === "not_required") verification = "pending";
      // The nameservers went with the registration (OpenSRS) or are Cloudflare's own (the
      // Cloudflare Registrar serves its domains from the account's zone; to verify live).
      const managed = await advanceManaged(
        order.managed ?? newManagedDomain(order.domain, order.subdomain),
        managedDeps,
        true,
      );
      return { patch: { state: "dns_pending", managed, verification }, progressed: true };
    }

    case "dns_pending":
    case "activating": {
      const managed = await advanceManaged(order.managed as ManagedDomain, managedDeps);
      if (managed.step !== order.managed?.step) {
        await call(order.managed?.step ?? "hosting", managed.step === "failed" ? "error" : "ok", {
          step: managed.step,
        });
      }
      if (managed.step === "failed") {
        return {
          patch: {
            state: "failed",
            managed,
            lastError: managed.failure ?? "hosting_error",
            alert: "failed",
          },
          progressed: false,
        };
      }
      if (managed.step === "active") {
        return {
          patch: { state: "active", managed, activeAt: now.toISOString() },
          progressed: false,
        };
      }
      const state: OrderState =
        managed.step === "set_nameservers" || managed.step === "await_zone"
          ? "dns_pending"
          : "activating";
      const moved = managed.step !== order.managed?.step;
      if (moved) return { patch: { state, managed }, progressed: true };
      return wait(30, {
        state,
        managed,
        ...(isStuck(managed) && !order.alert ? { alert: "stuck" } : {}),
      });
    }

    default:
      return { patch: {}, progressed: false };
  }
}

/** The ICANN verification of an active order, checked until confirmed. */
async function checkVerification(order: DomainOrder, deps: OrderDeps): Promise<OrderPatch> {
  const registrar = registrarOf(order, deps);
  if (!registrar) return {};
  const now = deps.now?.() ?? new Date();
  const state = await registrar.verification(order.domain);
  await deps.store.event(order.id, {
    kind: "call",
    action: "verification",
    outcome: "ok",
    detail: { state },
  });
  if (state === "verified") return { verification: "verified" };
  const since = new Date(order.registeredAt ?? order.createdAt).getTime();
  const late = now.getTime() - since > domainsConfig.verificationAlertDays * DAY;
  return {
    nextAttemptAt: new Date(now.getTime() + 6 * HOUR).toISOString(),
    ...(late && order.alert !== "verification" ? { alert: "verification" } : {}),
  };
}

// A domain's life (E51 part 4) ---------------------------------------------------------------

const daysBetween = (from: Date, to: string) =>
  Math.ceil((new Date(to).getTime() - from.getTime()) / DAY);

/** States in which the domain is registered (it costs money until it lapses). */
const REGISTERED: OrderState[] = ["registered", "dns_pending", "activating", "active", "expiring"];

/**
 * What the site behind an order asks of it: the end (the site deleted, the client withdrew),
 * the wait for the guarantee days (registerWhen "afterGuarantee"), the renewal while the
 * hosting is paid, the notices when it is not, and letting the domain go after the grace
 * days. Returns the patch to save, or null when nothing changes here.
 */
export async function lifecycleStep(
  order: DomainOrder,
  deps: OrderDeps,
): Promise<OrderPatch | null> {
  const now = deps.now?.() ?? new Date();
  const life = domainsConfig.lifecycle;
  const terms = order.siteId ? await deps.store.siteTerms(order.siteId) : null;
  const event = (
    action: string,
    outcome: OrderEvent["outcome"] = "ok",
    detail?: OrderEvent["detail"],
  ) => deps.store.event(order.id, { kind: "call", action, outcome, detail });
  const retire = async (republishAfter: boolean) => {
    if (!order.managed) return;
    await retireManaged(
      { domain: order.domain, subdomain: order.subdomain, zoneId: order.managed.zoneId },
      {
        hosting: deps.hosting,
        kv: deps.kv,
        republish: async () => {
          if (order.siteId) await deps.republish(order.siteId);
        },
      },
      republishAfter,
    );
    await event("retire");
  };

  // The end: the site is gone or the client withdrew. Nothing more is spent: an order not yet
  // registered is cancelled; a registered domain goes off the air and is not renewed.
  if (!terms || terms.withdrawn) {
    const reason = terms ? "withdrawn" : "site_deleted";
    if (order.state === "requested" || (order.state === "registering" && !order.registerCalledAt)) {
      return { state: "cancelled", lastError: reason };
    }
    if (REGISTERED.includes(order.state)) {
      await retire(Boolean(terms));
      return { state: "cancelled", lastError: reason };
    }
    // A registration already asked for: let it settle, then this runs again.
    return null;
  }

  // Registering only after the guarantee days (owner's choice in config/domains.ts).
  if (order.state === "requested" && life.registerWhen === "afterGuarantee" && terms.paidAt) {
    const from = new Date(terms.paidAt).getTime() + pricing.guaranteeDays * DAY;
    if (from > now.getTime()) return { nextAttemptAt: new Date(from).toISOString() };
  }

  if ((order.state !== "active" && order.state !== "expiring") || !order.expiresAt) return null;
  const registrar = registrarOf(order, deps);
  const daysLeft = daysBetween(now, order.expiresAt);
  const covered =
    terms.coveredUntil !== null &&
    new Date(terms.coveredUntil).getTime() > new Date(order.expiresAt).getTime();
  const tomorrow = new Date(now.getTime() + DAY).toISOString();

  // A renewal asked of a registrar that renews on its own (Cloudflare): read it back.
  if (order.renewalRequestedAt && registrar) {
    const found = await registrar.status(order.domain, order.registrarRef);
    await event("status", "ok", { status: found.status });
    if (
      found.expiresAt &&
      new Date(found.expiresAt).getTime() > new Date(order.expiresAt).getTime()
    ) {
      await registrar.afterRenewal?.(order.domain);
      await event("auto_renew_off");
      return {
        state: "active",
        expiresAt: found.expiresAt,
        renewedAt: now.toISOString(),
        renewalRequestedAt: null,
        nextAttemptAt: tomorrow,
      };
    }
    return {
      nextAttemptAt: tomorrow,
      ...(daysLeft < 0 && order.alert !== "renewal_failed" ? { alert: "renewal_failed" } : {}),
    };
  }

  if (covered && daysLeft <= life.renewDaysBefore) {
    if (!registrar) return { alert: "registrar_missing", nextAttemptAt: tomorrow };
    try {
      const renewal = await registrar.renew(order.domain, order.registrarRef, order.expiresAt);
      await event("renew", renewal.status === "failed" ? "error" : "ok", {
        status: renewal.status,
        error: renewal.error ?? null,
      });
      if (renewal.status === "registered" && renewal.expiresAt) {
        return {
          state: "active",
          expiresAt: renewal.expiresAt,
          renewedAt: now.toISOString(),
          lastError: null,
          nextAttemptAt: tomorrow,
        };
      }
      if (renewal.status === "pending")
        return { renewalRequestedAt: now.toISOString(), nextAttemptAt: tomorrow };
      return {
        lastError: renewal.error ?? "renew_failed",
        alert: "renewal_failed",
        nextAttemptAt: tomorrow,
      };
    } catch (error) {
      if (!(error instanceof RegistrarError)) throw error;
      await event("renew", error.unknownOutcome ? "unknown" : "error", { error: error.code });
      // A lost answer: the next run reads the expiry back before renewing again.
      if (error.unknownOutcome)
        return {
          renewalRequestedAt: now.toISOString(),
          lastError: error.code,
          nextAttemptAt: tomorrow,
        };
      return { lastError: error.code, alert: "renewal_failed", nextAttemptAt: tomorrow };
    }
  }
  if (covered) {
    // Paid again after the notices: back to normal.
    return order.state === "expiring" ? { state: "active", nextAttemptAt: tomorrow } : null;
  }

  // Not paid past the expiry: the client has to act. Notices, then the grace days, then the end.
  if (daysLeft <= -life.unpaidGraceDays) {
    await retire(true);
    if (order.siteId) await deps.store.notice(order.siteId, "domain_expired", 0, order.expiresAt);
    return { state: "expired", lastError: "not_renewed" };
  }
  const due = [...life.unpaidNoticeDays].sort((a, b) => a - b).find((days) => daysLeft <= days);
  if (due !== undefined && order.siteId) {
    await deps.store.notice(order.siteId, "domain_renewal_due", due, order.expiresAt);
  }
  const noticeFrom = Math.max(...life.unpaidNoticeDays);
  return {
    ...(daysLeft <= noticeFrom && order.state !== "expiring" ? { state: "expiring" as const } : {}),
    nextAttemptAt: tomorrow,
  };
}

export interface OrderRoutineResult {
  moved: number;
  active: number;
  failed: number;
  errors: number;
  alerts: number;
  reattached: number;
}

/**
 * The periodic routine: takes the orders due (at most domainsConfig.routineBatch), moves each up
 * to 4 steps, waits with backoff on errors, tells the team once per reason, then re-attaches the
 * Worker to the active domains checked longest ago (a deploy of the sites Worker must never
 * leave a domain without it). An error on one order never stops the others.
 */
export async function runDomainOrderRoutine(
  deps: OrderDeps,
  batch = domainsConfig.routineBatch,
): Promise<OrderRoutineResult> {
  const result: OrderRoutineResult = {
    moved: 0,
    active: 0,
    failed: 0,
    errors: 0,
    alerts: 0,
    reattached: 0,
  };
  const now = () => deps.now?.() ?? new Date();
  const orders = await deps.store.claim(batch);
  for (const claimed of orders) {
    let order = claimed;
    try {
      // E51 part 4: the site behind the order (gone, withdrawn, paid until when) comes first.
      const life = await lifecycleStep(order, deps);
      if (life) {
        order = await save(order, life);
        if (life.state && life.state !== claimed.state) result.moved += 1;
        if (order.state === "cancelled" || order.state === "expired") continue;
      }
      if (order.state === "active" || order.state === "expiring") {
        const patch = order.verification === "pending" ? await checkVerification(order, deps) : {};
        if (!life && Object.keys(patch).length === 0) {
          await save(order, { nextAttemptAt: new Date(now().getTime() + DAY).toISOString() });
        } else if (Object.keys(patch).length > 0) {
          await save(order, patch);
        }
        continue;
      }
      if (life?.nextAttemptAt && order.state === "requested") continue;
      for (let steps = 0; steps < 4; steps += 1) {
        const step = await advanceOrder(order, deps);
        const patch: OrderPatch = step.progressed
          ? { nextAttemptAt: now().toISOString(), ...step.patch }
          : { nextAttemptAt: new Date(now().getTime() + 30 * 60_000).toISOString(), ...step.patch };
        order = await save(order, patch);
        if (step.patch.state && step.patch.state !== claimed.state) result.moved += 1;
        if (!step.progressed) break;
      }
      if (order.state === "active") result.active += 1;
      if (order.state === "failed") result.failed += 1;
    } catch (error) {
      result.errors += 1;
      const code =
        error instanceof RegistrarError
          ? error.code
          : error instanceof Error && /^[a-z0-9_ ]{1,60}$/i.test(error.message)
            ? error.message.toLowerCase().replace(/\s+/g, "_").slice(0, 60)
            : "error";
      const attempts = order.attempts + 1;
      await deps.store
        .event(order.id, {
          kind: "call",
          action: "routine",
          outcome: "error",
          detail: { error: code },
        })
        .catch(() => {});
      await save(order, {
        attempts,
        lastError: code.replace(/[^a-z0-9_]/g, "_"),
        nextAttemptAt: new Date(now().getTime() + backoffMinutes(attempts) * 60_000).toISOString(),
        ...(attempts >= domainsConfig.maxAttemptsBeforeAlert && !order.alert
          ? { alert: "stuck" }
          : {}),
      }).catch(() => {});
    }
  }

  async function save(order: DomainOrder, patch: OrderPatch): Promise<DomainOrder> {
    if (Object.keys(patch).length === 0) return order;
    const alerting = patch.alert && patch.alert !== order.alert;
    await deps.store.save(order.id, patch);
    if (patch.state && patch.state !== order.state) {
      await deps.store.event(order.id, {
        kind: "state",
        action: patch.state,
        outcome: patch.state === "failed" ? "error" : "ok",
        detail: { from: order.state, error: patch.lastError ?? null },
      });
      // The client waited days for this: said in the account's notices, never worth an error.
      // After the registration a failure is the team's to solve, not another name to pick.
      const failed = patch.state === "failed" && !order.registeredAt && !patch.registeredAt;
      if (order.siteId && (failed || patch.activeAt)) {
        await deps.store
          .outcome(order.siteId, patch.activeAt ? "domain_active" : "domain_failed")
          .catch(() => {});
      }
    }
    if (alerting) {
      result.alerts += 1;
      await deps.store.event(order.id, {
        kind: "alert",
        action: patch.alert as string,
        outcome: "error",
      });
    }
    return { ...order, ...patch } as DomainOrder;
  }

  for (const order of await deps.store.activeForReattach(batch)) {
    const zoneId = order.managed?.zoneId;
    if (!zoneId) continue;
    try {
      const { primary, other } = managedHosts(order.domain);
      await deps.hosting.attachWorker(zoneId, [primary, other]);
      await deps.store.event(order.id, { kind: "call", action: "reattach", outcome: "ok" });
      // An empty patch still moves updated_at: the next run takes the next domains.
      await deps.store.save(order.id, {});
      result.reattached += 1;
    } catch {
      result.errors += 1;
      await deps.store
        .event(order.id, { kind: "call", action: "reattach", outcome: "error" })
        .catch(() => {});
    }
  }
  return result;
}

// The database --------------------------------------------------------------------------------

const ACTIVE_STATES: OrderState[] = [
  "requested",
  "registering",
  "registry_pending",
  "registered",
  "dns_pending",
  "activating",
];

const COLUMNS: Record<keyof OrderPatch, string> = {
  state: "state",
  registrarRef: "registrar_ref",
  registerCalledAt: "register_called_at",
  registeredAt: "registered_at",
  expiresAt: "expires_at",
  verification: "verification",
  managed: "managed",
  attempts: "attempts",
  nextAttemptAt: "next_attempt_at",
  lastError: "last_error",
  alert: "alert",
  activeAt: "active_at",
  renewalRequestedAt: "renewal_requested_at",
  renewedAt: "renewed_at",
};

function orderFromRow(row: Record<string, unknown>): DomainOrder {
  const managed = row.managed as ManagedDomain | Record<string, never> | null;
  const number = (value: unknown) => (value === null || value === undefined ? null : Number(value));
  return {
    id: row.id as string,
    siteId: (row.site_id as string | null) ?? null,
    subdomain: row.subdomain as string,
    domain: row.domain as string,
    tld: row.tld as string,
    registrar: row.registrar as RegistrarName,
    state: row.state as OrderState,
    idempotencyKey: row.idempotency_key as string,
    priceUsd: number(row.price_usd),
    registrarRef: (row.registrar_ref as string | null) ?? null,
    registerCalledAt: (row.register_called_at as string | null) ?? null,
    registeredAt: (row.registered_at as string | null) ?? null,
    expiresAt: (row.expires_at as string | null) ?? null,
    verification: row.verification as DomainOrder["verification"],
    managed: managed && "step" in managed ? (managed as ManagedDomain) : null,
    attempts: Number(row.attempts ?? 0),
    nextAttemptAt: row.next_attempt_at as string,
    lastError: (row.last_error as string | null) ?? null,
    alert: (row.alert as string | null) ?? null,
    activeAt: (row.active_at as string | null) ?? null,
    renewalRequestedAt: (row.renewal_requested_at as string | null) ?? null,
    renewedAt: (row.renewed_at as string | null) ?? null,
    createdAt: row.created_at as string,
  };
}

/** The orders in Supabase, with the service role (server only). */
export function supabaseOrderStore(db: SupabaseClient): OrderStore {
  const check = <T>(answer: { data: T; error: { message: string } | null }) => {
    if (answer.error) throw new Error("database");
    return answer.data;
  };
  return {
    async claim(limit) {
      const rows = check(await db.rpc("server_claim_domain_orders", { p_limit: limit }));
      return ((rows as Record<string, unknown>[] | null) ?? []).map(orderFromRow);
    },
    async save(id, patch) {
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
      for (const [key, value] of Object.entries(patch)) {
        row[COLUMNS[key as keyof OrderPatch]] = value;
      }
      if (patch.alert) row.alerted_at = new Date().toISOString();
      check(await db.from("domain_orders").update(row).eq("id", id));
    },
    async event(id, event) {
      check(
        await db.from("domain_order_events").insert({
          order_id: id,
          kind: event.kind,
          action: event.action,
          outcome: event.outcome,
          detail: event.detail ?? {},
        }),
      );
    },
    async registrationsSince(since) {
      const { count, error } = await db
        .from("domain_orders")
        .select("id", { count: "exact", head: true })
        .gte("register_called_at", since.toISOString());
      if (error) throw new Error("database");
      return count ?? 0;
    },
    async zonesInUse() {
      const { count, error } = await db
        .from("domain_orders")
        .select("id", { count: "exact", head: true })
        .in("state", [...ACTIVE_STATES, "active", "expiring"])
        .not("managed->>zoneId", "is", null);
      if (error) throw new Error("database");
      return count ?? 0;
    },
    async activeForReattach(limit) {
      const rows = check(
        await db
          .from("domain_orders")
          .select("*")
          .eq("state", "active")
          .order("updated_at", { ascending: true })
          .limit(limit),
      );
      return ((rows as Record<string, unknown>[] | null) ?? []).map(orderFromRow);
    },
    siteTerms(siteId) {
      // A renewal the client withdrew from (E55) never pays for a domain renewal at the
      // registrar, even before the team refunds it: that charge could not be undone.
      return readSiteTerms(db, siteId, { countWithdrawing: false });
    },
    async outcome(siteId, kind) {
      const site = check(await db.from("sites").select("owner_id").eq("id", siteId).maybeSingle());
      if (!site) return;
      check(
        await db.from("notifications").insert({ user_id: site.owner_id, site_id: siteId, kind }),
      );
    },
    async notice(siteId, kind, daysLeft, deadline) {
      check(
        await db.rpc("server_domain_notice", {
          p_site_id: siteId,
          p_kind: kind,
          p_days_left: daysLeft,
          p_deadline: deadline.slice(0, 10),
        }),
      );
    },
  };
}

/**
 * A site's terms read from the database (null when the site is gone). "Withdrawn" means a refund
 * was asked or made for the publishing (E43); a refunded renewal only stops counting (E54).
 */
export async function readSiteTerms(
  db: SupabaseClient,
  siteId: string,
  options: { countWithdrawing?: boolean } = {},
): Promise<SiteTerms | null> {
  const site = await db.from("sites").select("id").eq("id", siteId).maybeSingle();
  if (site.error) throw new Error("database");
  if (!site.data) return null;
  const payments = await db
    .from("payments")
    .select("purpose, plan, paid_at, covers_until, refund_requests(id)")
    .eq("site_id", siteId)
    .eq("status", "paid")
    .in("purpose", ["publish", "renewal"]);
  if (payments.error) throw new Error("database");
  const rows = ((payments.data ?? []) as Record<string, unknown>[]).map((row) => {
    const requests = row.refund_requests;
    const withdrawing = Array.isArray(requests) ? requests.length > 0 : Boolean(requests);
    return {
      purpose: row.purpose as string,
      plan: row.plan,
      paid_at: row.paid_at as string | null,
      covers_until: row.covers_until as string | null,
      withdrawing,
    };
  });
  const refunds = await db
    .from("refund_requests")
    .select("id, payments!inner(purpose)", { count: "exact", head: true })
    .eq("site_id", siteId)
    .eq("payments.purpose", "publish");
  if (refunds.error) throw new Error("database");
  return siteTermsOf(rows, (refunds.count ?? 0) > 0, options);
}

/**
 * The terms of a site from its paid charges: the publishing (its plan's hosting months), extended
 * by the paid renewals. A renewal carries the period it covers (E54): the hosting ends at the
 * latest `covers_until`. A paid renewal without a period (none in production) counts a year from
 * the end, as before E54.
 */
export function siteTermsOf(
  payments: {
    purpose: string;
    plan: unknown;
    paid_at: string | null;
    covers_until?: string | null;
    /** A refund was asked for this renewal (E55), not made yet. */
    withdrawing?: boolean;
  }[],
  withdrawn: boolean,
  options: { countWithdrawing?: boolean } = {},
): SiteTerms {
  // The newest paid publishing: the same base as the withdrawal's 7 days (withdrawal.sql).
  const publish = payments
    .filter((payment) => payment.purpose === "publish" && payment.paid_at)
    .sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))[0];
  if (!publish?.paid_at) return { paidAt: null, coveredUntil: null, withdrawn };
  const renewals = payments.filter(
    (payment) =>
      payment.purpose === "renewal" &&
      payment.paid_at &&
      (options.countWithdrawing !== false || !payment.withdrawing),
  );
  const months =
    (isPlanId(publish.plan) ? planOf(publish.plan) : planOf(pricing.defaultPlan)).hostingMonths +
    12 * renewals.filter((payment) => !payment.covers_until).length;
  let end = addMonthsUtc(new Date(publish.paid_at), months).getTime();
  for (const renewal of renewals) {
    if (renewal.covers_until) end = Math.max(end, new Date(renewal.covers_until).getTime());
  }
  return { paidAt: publish.paid_at, coveredUntil: new Date(end).toISOString(), withdrawn };
}
