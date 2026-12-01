import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REGISTRANT_ENV } from "@/lib/domains/fixtures/registrant";
import { registrantFromEnv } from "@/lib/domains/registrant";
import { type DomainRegistrar, SimulatedRegistrar } from "@/lib/domains/registrar";
import { SimulatedZoneHosting } from "@/lib/domains/zone-hosting";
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
} from "./domain-orders";

// E51 part 2: a managed domain's order, from "requested" to the site on the air, with every
// money lock, the read-back of a lost answer, backoff and the team's alerts. Simulated
// registrar and hosting only; a real network call fails the test.

beforeEach(() => {
  vi.stubGlobal("fetch", () => {
    throw new Error("real network call in a test");
  });
});
afterEach(() => vi.unstubAllGlobals());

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
        (WORKING.includes(order.state) ||
          (order.state === "active" && order.verification === "pending")) &&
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
      registrar: "opensrs",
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
  it("default to simulated, 5 a day and USD 20", () => {
    expect(moneyLocks({})).toEqual({ mode: "simulated", maxPerDay: 5, maxPriceUsd: 20 });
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
    expect(moneyLocks({ DOMAINS_MAX_PER_DAY: "muitos" }).maxPerDay).toBe(5);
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
        : { data: { id: "o1", domain: "padariadoze.com.br", state: "requested" }, error: null },
    );
    return { rpc } as unknown as Parameters<typeof createDomainOrder>[0] & { rpc: typeof rpc };
  };
  const base = {
    siteId: "s1",
    userId: "u1",
    domain: "padariadoze.com.br",
    confirmedName: "padariadoze.com.br",
    confirm: true,
  };
  const deps = {
    registrarFor: () => new SimulatedRegistrar("opensrs"),
    registrant: () => registrantFromEnv(REGISTRANT_ENV),
    env: {},
  };

  it("needs the explicit confirmation of the exact name", async () => {
    await expect(createDomainOrder(db(), { ...base, confirm: false }, deps)).rejects.toMatchObject({
      code: "not_confirmed",
    });
    await expect(
      createDomainOrder(db(), { ...base, confirmedName: "padariadoze.com" }, deps),
    ).rejects.toMatchObject({ code: "name_mismatch" });
  });

  it("offers only the endings served, never a subdomain or a taken, premium or pricey name", async () => {
    for (const [domain, code] of [
      ["padariadoze.net", "unsupported"],
      ["loja.padariadoze.com.br", "unsupported"],
      ["ocupado.com.br", "unavailable"],
      ["premium.com.br", "premium"],
      ["caro.com.br", "price_limit"],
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
    expect(order).toEqual({ id: "o1", domain: "padariadoze.com.br", state: "requested" });
    expect(client.rpc).toHaveBeenCalledWith("server_create_domain_order", {
      p_site_id: "s1",
      p_user_id: "u1",
      p_domain: "padariadoze.com.br",
      p_confirmed_name: "padariadoze.com.br",
      p_tld: ".com.br",
      p_registrar: "opensrs",
      p_price_usd: 8,
      p_renewal_usd: 8,
      p_plans_with_domain: ["completo", "premium"],
      p_max_per_day: 5,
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
