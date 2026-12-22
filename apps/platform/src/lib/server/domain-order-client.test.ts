import { describe, expect, it } from "vitest";
import {
  clientStep,
  confirmedWait,
  managedDomainView,
  orderManagedDomain,
  orderRefusal,
  orderRefusals,
  suggestionsFor,
} from "./domain-order-client";
import { OrderRefused } from "./domain-orders";

// E51 part 3: the client follows four steps in plain words, and every refusal has its own.

describe("clientStep", () => {
  it("folds the order's states into four steps and a failure", () => {
    expect(clientStep("requested")).toBe("confirmed");
    expect(clientStep("registering")).toBe("registering");
    expect(clientStep("registry_pending")).toBe("registering");
    expect(clientStep("registered")).toBe("preparing");
    expect(clientStep("dns_pending")).toBe("preparing");
    expect(clientStep("activating")).toBe("preparing");
    expect(clientStep("active")).toBe("active");
    expect(clientStep("failed")).toBe("failed");
    expect(clientStep("cancelled")).toBe("failed");
  });
});

describe("refusals", () => {
  it("every one is in Portuguese, without a registrar's words", () => {
    for (const [status, text] of Object.values(orderRefusals)) {
      expect(status).toBeGreaterThanOrEqual(400);
      expect(text).not.toMatch(/opensrs|cloudflare|\berror\b|http/i);
      // E59: nobody connects a domain of their own any more.
      expect(text).not.toMatch(/conect/i);
    }
    expect(orderRefusal(new OrderRefused("name_mismatch"))?.[1]).toContain("letra por letra");
    expect(orderRefusal(new Error("x"))).toBeNull();
  });

  it("no order while BrotaSites does not register domains", async () => {
    const db = {} as Parameters<typeof orderManagedDomain>[0];
    await expect(
      orderManagedDomain(
        db,
        { siteId: "s", userId: "u", domain: "a.com.br", confirmedName: "a.com.br", confirm: true },
        {},
      ),
    ).rejects.toMatchObject({ code: "registrar_unavailable" });
  });
});

// E54 PR 4: at launch the domain is registered only after the 7-day guarantee; the client is told
// so, with the date once the routine has set it.
describe("confirmedWait", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const terms = (paidAt: string | null, withdrawn = false) => ({
    paidAt,
    coveredUntil: null,
    withdrawn,
  });

  it("says nothing when the domain is registered at the payment", () => {
    expect(confirmedWait("requested", "payment", terms("2026-12-01T12:00:00Z"), now)).toBeNull();
  });

  it("gives the end of the publishing's guarantee, the day the routine registers", () => {
    expect(confirmedWait("requested", "afterGuarantee", terms("2026-12-01T12:00:00Z"), now)).toBe(
      "2026-12-08T12:00:00.000Z",
    );
  });

  it("says nothing once the guarantee is over, the registration started, or after a withdrawal", () => {
    expect(
      confirmedWait("requested", "afterGuarantee", terms("2026-11-20T12:00:00Z"), now),
    ).toBeNull();
    expect(
      confirmedWait("registering", "afterGuarantee", terms("2026-12-01T12:00:00Z"), now),
    ).toBeNull();
    expect(
      confirmedWait("requested", "afterGuarantee", terms("2026-12-01T12:00:00Z", true), now),
    ).toBeNull();
    expect(confirmedWait("requested", "afterGuarantee", terms(null), now)).toBeNull();
    expect(confirmedWait("requested", "afterGuarantee", null, now)).toBeNull();
  });
});

// E59 PR 6: the client types a name, sees whether it is free, and gets others that are.
type Db = Parameters<typeof suggestionsFor>[0];

/** The draft's row, read with PostgREST's JSON paths as the real query writes them. */
function draftDb(draft: Record<string, unknown>): Db {
  const read = (select: string) =>
    Object.fromEntries(
      select.split(",").map((part) => {
        const [alias, path] = part.trim().split(":") as [string, string];
        const value = path
          .split(/->>?/)
          .slice(1)
          .reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], draft);
        return [alias, value ?? null];
      }),
    );
  return {
    from: () => ({
      select: (columns: string) => ({
        eq: () => ({ maybeSingle: async () => ({ data: read(columns), error: null }) }),
      }),
    }),
  } as unknown as Db;
}
const simulated = { DOMAINS_REGISTRAR_MODE: "simulated" };
const zeDb = draftDb({ business: { name: "Padaria do Zé", city: "São Paulo", state: "SP" } });

describe("suggestionsFor", () => {
  it("offers names from the business and its city, as the form stores them", async () => {
    const { typed, suggestions } = await suggestionsFor(zeDb, "s1", undefined, simulated);
    expect(typed).toBeNull();
    expect(suggestions.map((item) => item.domain)).toContain("padariazesaopaulo.com");
  });

  it("answers the name typed first, and keeps it out of the others", async () => {
    const free = await suggestionsFor(zeDb, "s1", "Pão Quente", simulated);
    expect(free.typed).toEqual({ domain: "paoquente.com", status: "available" });
    expect(free.suggestions.map((item) => item.domain)).not.toContain("paoquente.com");
    const taken = await suggestionsFor(zeDb, "s1", "ocupado.com.br", simulated);
    expect(taken.typed).toEqual({ domain: "ocupado.com", status: "taken" });
    expect(taken.suggestions.length).toBeGreaterThan(0);
  });

  it("says why a name is refused, without asking the registrar about it", async () => {
    expect((await suggestionsFor(zeDb, "s1", "brotasites", simulated)).typed).toEqual({
      domain: "brotasites.com",
      status: "platform",
    });
    expect((await suggestionsFor(zeDb, "s1", "nubank-ze", simulated)).typed?.status).toBe(
      "protected",
    );
    expect((await suggestionsFor(zeDb, "s1", "!!!", simulated)).typed).toEqual({
      domain: null,
      status: "invalid",
    });
  });

  it("a premium name or one above the plan's price is unavailable, not 'taken'", async () => {
    for (const name of ["caro", "premium"]) {
      const { typed } = await suggestionsFor(zeDb, "s1", name, simulated);
      expect(typed?.status, name).toBe("unavailable");
    }
  });

  it("with no registrar answering, refuses instead of saying there are no names", async () => {
    await expect(
      suggestionsFor(zeDb, "s1", "paoquente", { DOMAINS_REGISTRAR_MODE: "live" }),
    ).rejects.toMatchObject({ code: "registrar_unavailable" });
  });
});

/** The rows a site's domain is read from: the site, a connected domain, the orders. */
function siteDb(connected: Record<string, unknown> | null, orders: unknown[] = []) {
  const rpcs: [string, Record<string, unknown>][] = [];
  const chain = (data: unknown) => {
    const self: Record<string, unknown> = {
      // biome-ignore lint/suspicious/noThenProperty: a query is awaited as it is, like PostgREST's
      then: (resolve: (value: unknown) => void) => resolve({ data, error: null }),
      maybeSingle: async () => ({ data, error: null }),
    };
    for (const name of ["select", "eq", "neq", "not", "order", "limit"]) self[name] = () => self;
    return self;
  };
  let row = connected;
  const db = {
    from: (table: string) => {
      if (table === "sites")
        return chain({
          id: "s1",
          owner_id: "u1",
          subdomain: "padaria-do-ze",
          status: "live",
          payments: [{ purpose: "publish", status: "paid", plan: "completo" }],
        });
      if (table === "site_domains") return chain(row);
      return chain(orders);
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpcs.push([name, args]);
      if (name === "server_domain_remove") {
        const old = row;
        row = null;
        return { data: { ...old, status: "removed", providerId: null }, error: null };
      }
      return { data: { id: "o1", domain: args.p_domain, state: "requested" }, error: null };
    },
  } as unknown as Db;
  return { db, rpcs };
}
const connected = (status: string) => ({
  id: "d1",
  site_id: "s1",
  host: "www.antigo.com.br",
  alias_host: "antigo.com.br",
  status,
  is_primary: true,
});
const order = {
  siteId: "s1",
  userId: "u1",
  domain: "padariadoze.com",
  confirmedName: "padariadoze.com",
  confirm: true,
};

describe("a domain already registered whose setup failed", () => {
  const failed = [
    {
      domain: "padariadoze.com",
      state: "failed",
      tld: ".com",
      registered_at: "2026-12-10T12:00:00Z",
      created_at: "2026-12-01T12:00:00Z",
    },
  ];
  it("shows as being set up, and no second domain can be ordered", async () => {
    const view = await managedDomainView(siteDb(null, failed).db, "s1", "u1", simulated);
    expect(view.order?.step).toBe("preparing");
    const { db, rpcs } = siteDb(null, failed);
    await expect(
      orderManagedDomain(
        db,
        { ...order, domain: "outro.com", confirmedName: "outro.com" },
        simulated,
      ),
    ).rejects.toMatchObject({ code: "order_exists" });
    expect(rpcs).toEqual([]);
  });
  it("one that failed before being registered lets the client pick another", async () => {
    const before = [{ ...failed[0], registered_at: null }];
    const view = await managedDomainView(siteDb(null, before).db, "s1", "u1", simulated);
    expect(view.order?.step).toBe("failed");
  });
});

describe("a domain connected before E59", () => {
  it("shows only while it works", async () => {
    const env = { ...simulated };
    expect(
      (await managedDomainView(siteDb(connected("active")).db, "s1", "u1", env)).connected,
    ).toBe("www.antigo.com.br");
    expect(
      (await managedDomainView(siteDb(connected("verifying")).db, "s1", "u1", env)).connected,
    ).toBeNull();
  });

  it("one that never worked is let go when the client orders the plan's domain", async () => {
    const { db, rpcs } = siteDb(connected("verifying"));
    await expect(orderManagedDomain(db, order, simulated)).resolves.toMatchObject({
      domain: "padariadoze.com",
      step: "confirmed",
    });
    expect(rpcs.map(([name]) => name)).toEqual([
      "server_domain_remove",
      "server_create_domain_order",
    ]);
  });

  it("one in use is never touched", async () => {
    const { db, rpcs } = siteDb(connected("active"));
    await expect(orderManagedDomain(db, order, simulated)).rejects.toMatchObject({
      code: "order_exists",
    });
    expect(rpcs).toEqual([]);
  });

  it("is not let go for a name that is refused", async () => {
    const { db, rpcs } = siteDb(connected("verifying"));
    await expect(
      orderManagedDomain(
        db,
        { ...order, domain: "ocupado.com", confirmedName: "ocupado.com" },
        simulated,
      ),
    ).rejects.toMatchObject({ code: "unavailable" });
    expect(rpcs).toEqual([]);
  });
});
