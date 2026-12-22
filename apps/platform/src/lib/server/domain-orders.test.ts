import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { domainsConfig } from "@/config/domains";
import * as cf from "@/lib/domains/fixtures/cloudflare-registrar";
import { REGISTRANT_ENV } from "@/lib/domains/fixtures/registrant";
import { registrantFromEnv } from "@/lib/domains/registrant";
import {
  CloudflareRegistrar,
  type DomainRegistrar,
  registrarFor,
  SimulatedRegistrar,
} from "@/lib/domains/registrar";
import { CloudflareZoneHosting, SimulatedZoneHosting } from "@/lib/domains/zone-hosting";
import {
  backoffMinutes,
  createDomainOrder,
  type DomainOrder,
  moneyLocks,
  type OrderDeps,
  type OrderEvent,
  type OrderPatch,
  OrderRefused,
  type OrderStore,
  runDomainOrderRoutine,
  type SiteTerms,
  siteTermsOf,
} from "./domain-orders";

// E51 part 2: a managed domain's order, from "requested" to the site on the air, with every
// money lock, the read-back of a lost answer, backoff and the team's alerts. Simulated
// registrar and hosting only; a real network call fails the test.

// The order's flow is tested registering at the payment; the launch's "afterGuarantee" has its own
// test below (and config/domains.test.ts pins the launch setting).
const launchRegisterWhen = domainsConfig.lifecycle.registerWhen;
beforeEach(() => {
  vi.stubGlobal("fetch", () => {
    throw new Error("real network call in a test");
  });
  domainsConfig.lifecycle.registerWhen = "payment";
});
afterEach(() => {
  vi.unstubAllGlobals();
  domainsConfig.lifecycle.registerWhen = launchRegisterWhen;
});

const WORKING = [
  "requested",
  "registering",
  "registry_pending",
  "registered",
  "dns_pending",
  "activating",
];

class MemoryStore implements OrderStore {
  orders = new Map<string, DomainOrder>();
  events: (OrderEvent & { id: string })[] = [];
  registrationsToday = 0;
  constructor(private clock: () => Date) {}
  async claim(limit: number) {
    const now = this.clock().getTime();
    const due = [...this.orders.values()].filter(
      (order) =>
        // As server_claim_domain_orders (E51 part 4): the domains on the air too.
        [...WORKING, "active", "expiring"].includes(order.state) &&
        new Date(order.nextAttemptAt).getTime() <= now,
    );
    return due.slice(0, limit).map((order) => {
      order.nextAttemptAt = new Date(now + 10 * 60_000).toISOString();
      return { ...order };
    });
  }
  async save(id: string, patch: OrderPatch) {
    const order = this.orders.get(id) as DomainOrder;
    Object.assign(order, patch);
    if (patch.registerCalledAt) this.registrationsToday += 1;
  }
  async event(id: string, event: OrderEvent) {
    this.events.push({ id, ...event });
  }
  async registrationsSince() {
    return this.registrationsToday;
  }
  async zonesInUse() {
    return 0;
  }
  terms: SiteTerms | null = {
    paidAt: "2026-11-30T12:00:00Z",
    coveredUntil: "2030-01-01T00:00:00Z",
    withdrawn: false,
  };
  notices: { siteId: string; kind: string; daysLeft: number; deadline: string }[] = [];
  async siteTerms() {
    return this.terms;
  }
  async notice(siteId: string, kind: string, daysLeft: number, deadline: string) {
    if (
      !this.notices.some(
        (n) => n.kind === kind && n.daysLeft === daysLeft && n.deadline === deadline,
      )
    ) {
      this.notices.push({ siteId, kind, daysLeft, deadline });
    }
  }
  outcomes: string[] = [];
  async outcome(_siteId: string, kind: string) {
    this.outcomes.push(kind);
  }
  async activeForReattach(limit: number) {
    return [...this.orders.values()].filter((order) => order.state === "active").slice(0, limit);
  }
}

function setup(
  options: { env?: Record<string, string | undefined>; registrar?: DomainRegistrar | null } = {},
) {
  let now = new Date("2026-12-01T12:00:00Z");
  const clock = () => now;
  const store = new MemoryStore(clock);
  const registrar =
    options.registrar === undefined ? new SimulatedRegistrar("opensrs") : options.registrar;
  const hosting = new SimulatedZoneHosting();
  const kv = new Map<string, string>();
  const republished: string[] = [];
  const env = options.env ?? {};
  const deps: OrderDeps = {
    store,
    registrarFor: () => registrar,
    registrant: () => registrantFromEnv({ ...REGISTRANT_ENV, ...env }),
    hosting,
    kv: {
      put: async (key: string, value: string) => void kv.set(key, value),
      remove: async (key: string) => void kv.delete(key),
      canonical: async () => {},
    } as unknown as OrderDeps["kv"],
    republish: async (siteId) => void republished.push(siteId),
    env,
    now: clock,
  };
  const add = (domain: string, patch: Partial<DomainOrder> = {}) => {
    const order: DomainOrder = {
      id: `order-${domain}`,
      siteId: "site-1",
      subdomain: "padaria-do-ze",
      domain,
      tld: domain.endsWith(".com.br") ? ".com.br" : ".com",
      registrar: registrar?.name ?? "opensrs",
      state: "requested",
      idempotencyKey: "0b7c3c1e-1111-4111-8111-111111111111",
      priceUsd: 8,
      registrarRef: null,
      registerCalledAt: null,
      registeredAt: null,
      expiresAt: null,
      verification: "not_required",
      managed: null,
      attempts: 0,
      nextAttemptAt: now.toISOString(),
      lastError: null,
      alert: null,
      activeAt: null,
      renewalRequestedAt: null,
      renewedAt: null,
      createdAt: now.toISOString(),
      ...patch,
    };
    store.orders.set(order.id, order);
    return () => store.orders.get(order.id) as DomainOrder;
  };
  const later = (minutes: number) => {
    now = new Date(now.getTime() + minutes * 60_000);
  };
  const run = () => runDomainOrderRoutine(deps);
  const calls = (action: string) =>
    registrar instanceof SimulatedRegistrar
      ? registrar.calls.filter((call) => call.action === action).length
      : 0;
  return { deps, store, registrar, hosting, kv, republished, add, later, run, calls };
}

describe("the order routine", () => {
  it("takes a .com.br from requested to the site on the air, registering once", async () => {
    const t = setup();
    const order = t.add("padariadoze.com.br");
    for (let i = 0; i < 6 && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order().state).toBe("active");
    expect(t.calls("register")).toBe(1);
    expect(order().registrarRef).toMatch(/^sim-/);
    expect(order().expiresAt).not.toBeNull();
    expect(order().verification).toBe("not_required");
    // Served on the apex, the www redirects, the site rebuilt for its new address.
    expect(t.kv.get("domain:padariadoze.com.br")).toBe("padaria-do-ze");
    expect(JSON.parse(t.kv.get("domain:www.padariadoze.com.br") ?? "{}")).toEqual({
      subdomain: "padaria-do-ze",
      redirectTo: "padariadoze.com.br",
    });
    expect(t.republished).toEqual(["site-1"]);
    // The zone was created before the registration, so its nameservers went with it.
    expect(t.hosting.zones.get("zone-padariadoze.com.br")?.hosts).toEqual([
      "padariadoze.com.br",
      "www.padariadoze.com.br",
    ]);
    // Every real call and every state change left a row.
    const actions = t.store.events.map((event) => `${event.kind}:${event.action}`);
    expect(actions).toEqual(
      expect.arrayContaining([
        "call:check",
        "call:create_zone",
        "call:register",
        "state:registering",
        "state:registered",
        "state:active",
      ]),
    );
  });

  it("after a lost answer, reads the registration back and never registers twice", async () => {
    const t = setup();
    const order = t.add("sumiu.com.br");
    await t.run();
    expect(order().state).toBe("registering");
    expect(order().registerCalledAt).not.toBeNull();
    expect(order().lastError).toBe("timeout");
    expect(t.store.events.find((event) => event.action === "register")?.outcome).toBe("unknown");
    t.later(16);
    await t.run();
    expect(t.calls("register")).toBe(1);
    expect(t.calls("status")).toBeGreaterThanOrEqual(1);
    expect(["registered", "dns_pending", "activating", "active"]).toContain(order().state);
  });

  it("waits for a slow registry and tells the team after 3 days", async () => {
    const t = setup();
    const order = t.add("lentoreg.com.br");
    await t.run();
    expect(order().state).toBe("registry_pending");
    expect(order().alert).toBeNull();
    t.later(3 * 24 * 60 + 1);
    // The simulated registry answers on the third read; the second is late enough to alert.
    await t.run();
    expect(order().alert).toBe("registry_slow");
    t.later(31);
    await t.run();
    expect(["registered", "dns_pending", "activating", "active"]).toContain(order().state);
  });

  it("a refusal fails the order and tells the team; nothing else is called", async () => {
    const t = setup();
    const order = t.add("recusado.com.br");
    await t.run();
    expect(order()).toMatchObject({ state: "failed", lastError: "refused", alert: "failed" });
    t.later(60);
    await t.run();
    expect(t.calls("register")).toBe(1);
  });

  it("refuses to register above the top price, checked again right before", async () => {
    const t = setup({ env: { DOMAINS_MAX_PRICE_USD: "20" } });
    const order = t.add("caro.com.br");
    await t.run();
    expect(order()).toMatchObject({
      state: "failed",
      lastError: "price_limit",
      alert: "price_limit",
    });
    expect(t.calls("register")).toBe(0);
  });

  it("stops at the daily cap of registrations", async () => {
    const t = setup({ env: { DOMAINS_MAX_PER_DAY: "2" } });
    t.store.registrationsToday = 2;
    const order = t.add("padariadoze.com.br");
    await t.run();
    expect(order()).toMatchObject({
      state: "registering",
      alert: "daily_limit",
      registerCalledAt: null,
    });
    expect(t.calls("register")).toBe(0);
  });

  it("in live mode, waits with an alert when the holder's data is wrong or the registrar missing", async () => {
    const wrong = setup({
      env: { DOMAINS_REGISTRAR_MODE: "live", DOMAIN_REGISTRANT_CNPJ: "11.222.333/0001-82" },
    });
    const order = wrong.add("padariadoze.com.br");
    await wrong.run();
    expect(order()).toMatchObject({ state: "requested", alert: "registrant_invalid" });
    expect(wrong.calls("check")).toBe(0);

    const missing = setup({ registrar: null });
    const other = missing.add("padariadoze.com.br");
    await missing.run();
    expect(other()).toMatchObject({ state: "requested", alert: "registrar_missing" });
  });

  it("a .com goes on the air and tells the team when the ICANN email is not confirmed in 3 days", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare") });
    const order = t.add("verificar.com", { tld: ".com", registrar: "cloudflare" });
    for (let i = 0; i < 6 && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order()).toMatchObject({ state: "active", verification: "pending", alert: null });
    t.later(3 * 24 * 60);
    await t.run();
    expect(order().alert).toBe("verification");
  });

  it("never sends an order to a registrar other than the one it was made with", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare") });
    const order = t.add("padariadoze.com", { tld: ".com", registrar: "cloudflare_sandbox" });
    await t.run();
    expect(order()).toMatchObject({ state: "requested", alert: "registrar_missing" });
    expect(t.calls("check")).toBe(0);
  });

  it("a test (sandbox) order stops once registered: no zone, address or site", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare_sandbox") });
    const order = t.add("padariadoze.com", { tld: ".com" });
    for (let i = 0; i < 6; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order()).toMatchObject({ state: "registered", lastError: "sandbox_registered" });
    expect(t.calls("register")).toBe(1);
    expect(t.kv.size).toBe(0);
    expect(t.republished).toEqual([]);
  });

  it("an error with the hosting waits longer each time, then tells the team", async () => {
    const t = setup();
    const order = t.add("quebrado.com.br");
    for (let i = 0; i < 6; i += 1) {
      await t.run();
      t.later(backoffMinutes(i + 1) + 1);
    }
    expect(order().state).toBe("requested");
    expect(order().attempts).toBe(6);
    expect(order().alert).toBe("stuck");
    expect(t.calls("register")).toBe(0);
  });

  it("re-attaches the Worker to the domains on the air", async () => {
    const t = setup();
    const order = t.add("padariadoze.com.br");
    for (let i = 0; i < 6 && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    const result = await t.run();
    expect(result.reattached).toBe(1);
  });
});

describe("money locks", () => {
  it("default to simulated, 2 a day and USD 20", () => {
    expect(moneyLocks({})).toEqual({ mode: "simulated", maxPerDay: 2, maxPriceUsd: 20 });
    expect(
      moneyLocks({
        DOMAINS_REGISTRAR_MODE: "live",
        DOMAINS_MAX_PER_DAY: "1",
        DOMAINS_MAX_PRICE_USD: "12.5",
      }),
    ).toEqual({
      mode: "live",
      maxPerDay: 1,
      maxPriceUsd: 12.5,
    });
    expect(moneyLocks({ DOMAINS_MAX_PER_DAY: "muitos" }).maxPerDay).toBe(2);
  });

  it("back off exponentially, capped at 12 hours", () => {
    expect([1, 2, 3, 4].map(backoffMinutes)).toEqual([5, 10, 20, 40]);
    expect(backoffMinutes(20)).toBe(720);
  });
});

describe("creating an order", () => {
  const db = (error: string | null = null) => {
    const rpc = vi.fn(async () =>
      error
        ? { data: null, error: { message: error } }
        : { data: { id: "o1", domain: "padariadoze.com", state: "requested" }, error: null },
    );
    return { rpc } as unknown as Parameters<typeof createDomainOrder>[0] & { rpc: typeof rpc };
  };
  const base = {
    siteId: "s1",
    userId: "u1",
    domain: "padariadoze.com",
    confirmedName: "padariadoze.com",
    confirm: true,
  };
  const deps = {
    registrarFor: () => new SimulatedRegistrar("cloudflare"),
    registrant: () => registrantFromEnv(REGISTRANT_ENV),
    env: {},
  };

  it("needs the explicit confirmation of the exact name", async () => {
    await expect(createDomainOrder(db(), { ...base, confirm: false }, deps)).rejects.toMatchObject({
      code: "not_confirmed",
    });
    await expect(
      createDomainOrder(db(), { ...base, confirmedName: "padariadoze.com.br" }, deps),
    ).rejects.toMatchObject({ code: "name_mismatch" });
  });

  it("offers only the endings served, never a subdomain or a taken, premium or pricey name", async () => {
    for (const [domain, code] of [
      ["padariadoze.net", "unsupported"],
      // Owner's decision of 2026-12-02: only .com is offered (a .com.br is connected instead).
      ["padariadoze.com.br", "unsupported"],
      ["loja.padariadoze.com", "unsupported"],
      ["brotasites-ze.com", "protected_name"],
      ["meunubank.com", "protected_name"],
      ["xn--nubnk-3ta.com", "unsupported"],
      ["ocupado.com", "unavailable"],
      ["premium.com", "premium"],
      ["caro.com", "price_limit"],
    ] as const) {
      const error = await createDomainOrder(
        db(),
        { ...base, domain, confirmedName: domain },
        deps,
      ).catch((e: unknown) => e);
      expect(error, domain).toBeInstanceOf(OrderRefused);
      expect(error, domain).toMatchObject({ code });
    }
  });

  it("hands the database every lock it holds, with the plans that include a domain", async () => {
    const client = db();
    const order = await createDomainOrder(client, base, deps);
    expect(order).toEqual({ id: "o1", domain: "padariadoze.com", state: "requested" });
    expect(client.rpc).toHaveBeenCalledWith("server_create_domain_order", {
      p_site_id: "s1",
      p_user_id: "u1",
      p_domain: "padariadoze.com",
      p_confirmed_name: "padariadoze.com",
      p_tld: ".com",
      p_registrar: "cloudflare",
      p_price_usd: 11,
      p_renewal_usd: 11,
      p_plans_with_domain: ["completo", "premium"],
      p_max_per_day: 2,
      p_max_price_usd: 20,
    });
  });

  it("translates the database's refusals", async () => {
    for (const code of [
      "not_paid",
      "plan_without_domain",
      "order_exists",
      "domain_taken",
      "daily_limit",
    ]) {
      await expect(createDomainOrder(db(code), base, deps)).rejects.toMatchObject({ code });
    }
  });

  it("refuses in live mode without a valid holder", async () => {
    await expect(
      createDomainOrder(db(), base, {
        ...deps,
        env: { DOMAINS_REGISTRAR_MODE: "live" },
        registrant: () => ({ ok: false as const, invalid: ["DOMAIN_REGISTRANT_CNPJ"] }),
      }),
    ).rejects.toMatchObject({ code: "registrar_unavailable" });
  });
});

describe("a domain's life (E51 part 4)", () => {
  const DAY = 24 * 60 * 60 * 1000;
  async function activeDomain(t: ReturnType<typeof setup>, name = "padariadoze.com") {
    const order = t.add(name);
    for (let i = 0; i < 6 && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order().state).toBe("active");
    return order;
  }
  const expiresIn = (t: ReturnType<typeof setup>, order: () => DomainOrder, days: number) => {
    const now = t.deps.now?.() ?? new Date();
    order().expiresAt = new Date(now.getTime() + days * DAY).toISOString();
    order().nextAttemptAt = now.toISOString();
  };

  it("renews 45 days before when the site's hosting is paid past the expiry", async () => {
    const t = setup();
    const order = await activeDomain(t);
    expiresIn(t, order, 50);
    await t.run();
    expect(t.calls("renew")).toBe(0);
    t.later(5 * 24 * 60 + 1);
    order().nextAttemptAt = new Date(0).toISOString();
    const before = order().expiresAt as string;
    await t.run();
    expect(t.calls("renew")).toBe(1);
    expect(new Date(order().expiresAt as string).getTime()).toBeGreaterThan(
      new Date(before).getTime(),
    );
    expect(order().renewedAt).not.toBeNull();
    expect(t.store.notices).toEqual([]);
  });

  it("unpaid: notices at 60, 30 and 7 days, grace for 30 days, then lets the domain go", async () => {
    const t = setup();
    const order = await activeDomain(t);
    t.store.terms = {
      paidAt: "2026-11-30T12:00:00Z",
      coveredUntil: "2026-12-02T00:00:00Z",
      withdrawn: false,
    };
    expiresIn(t, order, 59);
    for (const step of [0, 30, 23, 8, 31]) {
      t.later(step * 24 * 60);
      order().nextAttemptAt = new Date(0).toISOString();
      await t.run();
    }
    expect(t.calls("renew")).toBe(0);
    expect(t.store.notices.map((n) => `${n.kind}:${n.daysLeft}`)).toEqual([
      "domain_renewal_due:60",
      "domain_renewal_due:30",
      "domain_renewal_due:7",
      "domain_expired:0",
    ]);
    expect(order().state).toBe("expired");
    // Off the air on the domain; the BrotaSites address keeps working.
    expect(t.kv.has("domain:padariadoze.com")).toBe(false);
    expect(t.hosting.zones.get("zone-padariadoze.com")?.removed).toBe(true);
  });

  it("paid during the notices: back to normal, and renewed", async () => {
    const t = setup();
    const order = await activeDomain(t);
    t.store.terms = {
      paidAt: "2026-11-30T12:00:00Z",
      coveredUntil: "2026-12-02T00:00:00Z",
      withdrawn: false,
    };
    expiresIn(t, order, 40);
    await t.run();
    expect(order().state).toBe("expiring");
    t.store.terms = { ...t.store.terms, coveredUntil: "2030-01-01T00:00:00Z" };
    order().nextAttemptAt = new Date(0).toISOString();
    await t.run();
    expect(order().state).toBe("active");
    expect(t.calls("renew")).toBe(1);
  });

  it("a withdrawal cancels an order not registered yet, with no call", async () => {
    const t = setup();
    t.store.terms = { paidAt: "2026-11-30T12:00:00Z", coveredUntil: null, withdrawn: true };
    const order = t.add("padariadoze.com");
    await t.run();
    expect(order()).toMatchObject({ state: "cancelled", lastError: "withdrawn" });
    expect(t.calls("check") + t.calls("register")).toBe(0);
  });

  it("a withdrawal or a deleted site takes a registered domain off the air, never renewed", async () => {
    const withdrawn = setup();
    const a = await activeDomain(withdrawn);
    withdrawn.store.terms = {
      paidAt: "2026-11-30T12:00:00Z",
      coveredUntil: "2030-01-01T00:00:00Z",
      withdrawn: true,
    };
    a().nextAttemptAt = new Date(0).toISOString();
    await withdrawn.run();
    expect(a()).toMatchObject({ state: "cancelled", lastError: "withdrawn" });
    expect(withdrawn.kv.has("domain:padariadoze.com")).toBe(false);

    const deleted = setup();
    const b = await activeDomain(deleted);
    deleted.store.terms = null;
    b().nextAttemptAt = new Date(0).toISOString();
    const republished = deleted.republished.length;
    await deleted.run();
    expect(b()).toMatchObject({ state: "cancelled", lastError: "site_deleted" });
    // The site is gone: nothing to build again.
    expect(deleted.republished.length).toBe(republished);
    expect(deleted.calls("renew")).toBe(0);
  });

  it("with registerWhen afterGuarantee, waits the guarantee days before spending", async () => {
    const was = domainsConfig.lifecycle.registerWhen;
    domainsConfig.lifecycle.registerWhen = "afterGuarantee";
    try {
      const t = setup();
      t.store.terms = {
        paidAt: "2026-12-01T12:00:00Z",
        coveredUntil: "2027-12-01T12:00:00Z",
        withdrawn: false,
      };
      const order = t.add("padariadoze.com");
      await t.run();
      expect(order().state).toBe("requested");
      expect(t.calls("check")).toBe(0);
      expect(order().nextAttemptAt).toBe("2026-12-08T12:00:00.000Z");
    } finally {
      domainsConfig.lifecycle.registerWhen = was;
    }
  });

  it("a registrar that renews on its own is read back, then its renewal turned off", async () => {
    const registrar = new SimulatedRegistrar("cloudflare");
    let off = 0;
    const t = setup({ registrar });
    const order = await activeDomain(t, "padariadoze.com");
    registrar.renew = async () => ({ status: "pending", ref: "padariadoze.com", expiresAt: null });
    Object.assign(registrar, {
      afterRenewal: async () => {
        off += 1;
      },
    });
    expiresIn(t, order, 30);
    await t.run();
    expect(order().renewalRequestedAt).not.toBeNull();
    const entry = registrar.registered.get("padariadoze.com");
    if (entry) entry.expiresAt = "2028-01-01T00:00:00.000Z";
    order().nextAttemptAt = new Date(0).toISOString();
    await t.run();
    expect(order()).toMatchObject({
      expiresAt: "2028-01-01T00:00:00.000Z",
      renewalRequestedAt: null,
    });
    expect(off).toBe(1);
  });
});

describe("siteTermsOf", () => {
  it("counts from the newest paid publishing, like the withdrawal does (E54)", () => {
    const older = { purpose: "publish", plan: "completo", paid_at: "2026-12-01T12:00:00.000Z" };
    const newer = { purpose: "publish", plan: "completo", paid_at: "2026-12-03T12:00:00.000Z" };
    expect(siteTermsOf([older, newer], false).paidAt).toBe(newer.paid_at);
    expect(siteTermsOf([newer, older], false).paidAt).toBe(newer.paid_at);
  });

  it("counts the plan's hosting from the payment, plus a year per paid renewal", () => {
    const publish = { purpose: "publish", plan: "completo", paid_at: "2026-01-10T12:00:00.000Z" };
    expect(siteTermsOf([publish], false)).toEqual({
      paidAt: "2026-01-10T12:00:00.000Z",
      coveredUntil: "2027-01-10T12:00:00.000Z",
      withdrawn: false,
    });
    expect(
      siteTermsOf(
        [publish, { purpose: "renewal", plan: "completo", paid_at: "2027-01-01T00:00:00Z" }],
        true,
      ).coveredUntil,
    ).toBe("2028-01-10T12:00:00.000Z");
    expect(siteTermsOf([], false).coveredUntil).toBeNull();
  });

  it("takes the latest period of the paid renewals (a refunded one is not passed in)", () => {
    const publish = { purpose: "publish", plan: "completo", paid_at: "2026-01-10T12:00:00.000Z" };
    const renewal = {
      purpose: "renewal",
      plan: "completo",
      paid_at: "2026-12-01T00:00:00.000Z",
      covers_until: "2028-01-10T12:00:00.000Z",
    };
    expect(siteTermsOf([publish, renewal], false).coveredUntil).toBe("2028-01-10T12:00:00.000Z");
    // Early payment never loses days: the period, not the payment date, decides.
    expect(
      siteTermsOf([publish, { ...renewal, covers_until: "2027-06-01T00:00:00.000Z" }], false)
        .coveredUntil,
    ).toBe("2027-06-01T00:00:00.000Z");
  });

  it("drops a renewal the client withdrew from when asked to (E55: no domain renewal on it)", () => {
    const publish = { purpose: "publish", plan: "completo", paid_at: "2026-01-10T12:00:00.000Z" };
    const renewal = {
      purpose: "renewal",
      plan: "completo",
      paid_at: "2026-12-01T00:00:00.000Z",
      covers_until: "2028-01-10T12:00:00.000Z",
      withdrawing: true,
    };
    expect(siteTermsOf([publish, renewal], false).coveredUntil).toBe("2028-01-10T12:00:00.000Z");
    expect(siteTermsOf([publish, renewal], false, { countWithdrawing: false }).coveredUntil).toBe(
      "2027-01-10T12:00:00.000Z",
    );
  });
});

// E59 PR 6: the only way to have a domain, from the client's choice to the site on it, without
// network: the simulated registrar, then Cloudflare's own classes over its API's answers.
describe("end to end, from the choice to the address on the air", () => {
  const paidAt = "2026-12-01T12:00:00Z";
  const guaranteeEnds = "2026-12-08T12:00:00.000Z";
  beforeEach(() => {
    domainsConfig.lifecycle.registerWhen = "afterGuarantee";
  });

  it("simulated: waits the 7 days with no call, then registers, opens the site and tells the client", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare") });
    t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
    const order = t.add("padariadoze.com");
    await t.run();
    expect(order()).toMatchObject({ state: "requested", nextAttemptAt: guaranteeEnds });
    t.later(6 * 24 * 60);
    await t.run();
    expect(t.calls("check") + t.calls("register")).toBe(0);
    expect(t.hosting.zones.size).toBe(0);
    t.later(24 * 60);
    for (let i = 0; i < 8 && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order().state).toBe("active");
    expect(t.calls("register")).toBe(1);
    expect(t.kv.get("domain:padariadoze.com")).toBe("padaria-do-ze");
    expect(t.republished).toEqual(["site-1"]);
    expect(t.store.outcomes).toEqual(["domain_active"]);
  });

  it("a name someone else took during the wait: nothing is spent and the client is told to pick another", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare") });
    t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
    const order = t.add("ocupado.com");
    t.later(8 * 24 * 60);
    await t.run();
    expect(order()).toMatchObject({ state: "failed", lastError: "unavailable" });
    expect(t.calls("register")).toBe(0);
    expect(t.hosting.zones.size).toBe(0);
    expect(t.store.outcomes).toEqual(["domain_failed"]);
    await t.run();
    expect(t.store.outcomes).toHaveLength(1);
  });

  /** Cloudflare's API as its schema describes it: the registrar, the zone and the Worker's hosts. */
  function cloudflareApi(clock: () => string) {
    const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
    let registered = false;
    const ok = (result: unknown, status = 200) =>
      new Response(JSON.stringify({ success: true, errors: [], messages: [], result }), { status });
    const zone = {
      id: "z1",
      name: "padariadoze.com",
      status: "pending",
      name_servers: ["bob.ns.cloudflare.com", "lola.ns.cloudflare.com"],
    };
    const fetcher = (async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const path = String(url).replace("https://api.cloudflare.com/client/v4", "").split("?")[0];
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, path: path as string, body });
      if (/domain-check$/.test(path as string)) return ok(cf.domainCheck.result);
      if (method === "POST" && /registrations$/.test(path as string)) {
        registered = true;
        return ok(cf.workflowPending.result, 202);
      }
      if (/registrations\/padariadoze\.com$/.test(path as string)) {
        return registered
          ? ok({ ...cf.registrationActive.result, created_at: clock() })
          : new Response(JSON.stringify(cf.notFound), { status: 404 });
      }
      if (method === "POST" && path === "/zones") return ok(zone);
      if (path === "/zones/z1") return ok({ ...zone, status: registered ? "active" : "pending" });
      if (/workers\/domains/.test(path as string)) return ok({ id: "w1" });
      if (/ssl\/verification$/.test(path as string)) return ok([{ certificate_status: "active" }]);
      return new Response(JSON.stringify(cf.notFound), { status: 404 });
    }) as unknown as typeof fetch;
    return { calls, fetcher };
  }

  it("Cloudflare: check, zone, registration without auto-renewal, Worker, certificate and KV, in order", async () => {
    const api = cloudflareApi(() => "2026-12-08T12:00:00Z");
    const t = setup({
      registrar: new CloudflareRegistrar({ accountId: "acc", apiToken: "t", fetch: api.fetcher }),
      env: { DOMAINS_REGISTRAR_MODE: "live" },
    });
    t.deps.hosting = new CloudflareZoneHosting({
      accountId: "acc",
      apiToken: "z",
      service: "brotasites-sites",
      fetch: api.fetcher,
    });
    t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
    const order = t.add("padariadoze.com");
    await t.run();
    expect(api.calls).toEqual([]);
    t.later(7 * 24 * 60);
    for (let i = 0; i < 8 && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order()).toMatchObject({ state: "active", lastError: null });
    const writes = api.calls.filter((call) => call.method !== "GET").map((call) => call.path);
    // Attaching the Worker is a PUT, safe to repeat; the billable call happens once.
    expect([...new Set(writes)]).toEqual([
      "/accounts/acc/registrar/domain-check",
      "/zones",
      "/accounts/acc/registrar/registrations",
      "/accounts/acc/workers/domains",
    ]);
    expect(writes.filter((path) => path.endsWith("/registrations"))).toHaveLength(1);
    const registration = api.calls.find((call) => /registrations$/.test(call.path));
    expect(registration?.body).toMatchObject({ domain_name: "padariadoze.com", auto_renew: false });
    expect(t.kv.get("domain:padariadoze.com")).toBe("padaria-do-ze");
  });

  it("sandbox: only the test mirror is called, and the order stops once registered", async () => {
    const api = cloudflareApi(() => "2026-12-08T12:00:00Z");
    const t = setup({
      registrar: new CloudflareRegistrar({
        accountId: "acc",
        apiToken: "t",
        fetch: api.fetcher,
        sandbox: true,
      }),
      env: { DOMAINS_REGISTRAR_MODE: "sandbox" },
    });
    t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
    const order = t.add("padariadoze.com");
    t.later(7 * 24 * 60);
    for (let i = 0; i < 4; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order()).toMatchObject({ state: "registered", lastError: "sandbox_registered" });
    expect(api.calls.length).toBeGreaterThan(0);
    for (const call of api.calls) expect(call.path).toContain("/registrar-sandbox/");
    expect(t.kv.size).toBe(0);
    expect(t.store.outcomes).toEqual([]);
  });

  it("with registration turned off, a waiting order waits: never a pretend registration", async () => {
    for (const env of [
      { DOMAINS_REGISTRAR_MODE: "off" },
      { DOMAINS_REGISTRAR_MODE: "simulated", VERCEL_ENV: "production" },
      { VERCEL_ENV: "production" },
    ]) {
      const t = setup({ registrar: new SimulatedRegistrar("cloudflare"), env });
      t.deps.registrarFor = (domain) => registrarFor(domain, env);
      t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
      const order = t.add("padariadoze.com");
      t.later(8 * 24 * 60);
      await t.run();
      expect(order()).toMatchObject({ state: "requested", alert: "registrar_missing" });
      expect(t.hosting.zones.size).toBe(0);
    }
  });

  it("a name the rules refuse now is never registered, even if it was ordered before", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare") });
    t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
    const order = t.add("bancoitau.com");
    t.later(8 * 24 * 60);
    await t.run();
    expect(order()).toMatchObject({ state: "failed", lastError: "protected_name" });
    expect(t.calls("register")).toBe(0);
  });

  it("a failure after the domain was registered is the team's: the client is not told to pick another", async () => {
    const t = setup({ registrar: new SimulatedRegistrar("cloudflare") });
    t.store.terms = { paidAt, coveredUntil: "2027-12-01T12:00:00Z", withdrawn: false };
    const order = t.add("padariadoze.com");
    t.later(8 * 24 * 60);
    t.hosting.zone = async (zoneId) => ({ zoneId, nameServers: [], status: "failed" });
    for (let i = 0; i < 6 && order().state !== "failed" && order().state !== "active"; i += 1) {
      await t.run();
      t.later(31);
    }
    expect(order()).toMatchObject({ state: "failed" });
    expect(order().registeredAt).not.toBeNull();
    expect(t.store.outcomes).toEqual([]);
  });
});
