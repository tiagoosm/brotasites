import { describe, expect, it } from "vitest";
import { SimulatedZoneHosting } from "@/lib/domains/zone-hosting";
import {
  advanceManaged,
  isStuck,
  type ManagedDeps,
  type ManagedDomain,
  newManagedDomain,
  retireManaged,
} from "./managed-domain";

// E51: a managed domain goes create zone -> nameservers -> active -> Worker -> certificate ->
// served, one step at a time, and nothing on the way touches the BrotaSites address.

function deps(hosting = new SimulatedZoneHosting()) {
  const kv = new Map<string, string>();
  const canonical = new Map<string, string | null>();
  const republished: string[] = [];
  const value: ManagedDeps = {
    hosting,
    kv: {
      put: async (key: string, data: string) => void kv.set(key, data),
      remove: async (key: string) => void kv.delete(key),
      canonical: async (subdomain: string, host: string | null) =>
        void canonical.set(subdomain, host),
    } as unknown as ManagedDeps["kv"],
    republish: async (subdomain) => void republished.push(subdomain),
  };
  return { value, kv, canonical, republished, hosting };
}

async function walk(domain: ManagedDomain, d: ManagedDeps, nsSet = true, max = 20) {
  let current = domain;
  for (let i = 0; i < max && !["active", "failed"].includes(current.step); i++) {
    current = await advanceManaged(current, d, nsSet);
  }
  return current;
}

describe("a managed domain on its way to the air (E51)", () => {
  it("goes from the zone to the site served on both hosts, the bare domain as main", async () => {
    const d = deps();
    const steps: string[] = [];
    let current = newManagedDomain("padariadoze.com.br", "padaria-do-ze");
    while (!["active", "failed"].includes(current.step)) {
      steps.push(current.step);
      current = await advanceManaged(current, d.value, true);
    }
    expect(steps).toEqual([
      "create_zone",
      "set_nameservers",
      "await_zone",
      "attach",
      "await_certificate",
      "serve",
    ]);
    expect(current.step).toBe("active");
    expect(d.kv.get("domain:padariadoze.com.br")).toBe("padaria-do-ze");
    expect(JSON.parse(d.kv.get("domain:www.padariadoze.com.br") ?? "{}")).toEqual({
      subdomain: "padaria-do-ze",
      redirectTo: "padariadoze.com.br",
    });
    expect(d.canonical.get("padaria-do-ze")).toBe("padariadoze.com.br");
    expect(d.republished).toEqual(["padaria-do-ze"]);
    expect(d.hosting.zones.get("zone-padariadoze.com.br")?.hosts).toEqual([
      "padariadoze.com.br",
      "www.padariadoze.com.br",
    ]);
  });

  it("waits for the registrar to point the nameservers, then for the zone", async () => {
    const d = deps();
    let current = await advanceManaged(newManagedDomain("lento.com.br", "lento"), d.value);
    current = await advanceManaged(current, d.value, false);
    expect(current.step).toBe("set_nameservers");
    current = await walk(current, d.value, true, 5);
    expect(current.step).toBe("await_zone");
    expect(current.checks).toBeGreaterThan(0);
    // Never an endless loop: stuck after the configured number of checks.
    expect(isStuck({ ...current, checks: 48 })).toBe(true);
    expect(d.kv.size).toBe(0);
  });

  it("a hosting error leaves the domain where it was and the BrotaSites address untouched", async () => {
    const d = deps();
    const start = newManagedDomain("quebrado.com.br", "quebrado");
    await expect(advanceManaged(start, d.value)).rejects.toThrow();
    expect(d.kv.size).toBe(0);
    expect(d.canonical.size).toBe(0);
    expect(d.republished).toEqual([]);
  });

  it("stops at the account's zone limit instead of creating one more", async () => {
    const d = deps();
    const result = await advanceManaged(newManagedDomain("x.com.br", "x"), {
      ...d.value,
      zonesInUse: async () => 100,
    });
    expect(result).toMatchObject({ step: "failed", failure: "zone_limit" });
  });

  it("retiring takes KV and the canonical away first, then the zone", async () => {
    const d = deps();
    const active = await walk(newManagedDomain("padariadoze.com.br", "padaria-do-ze"), d.value);
    await retireManaged(active, d.value);
    expect(d.kv.size).toBe(0);
    expect(d.canonical.get("padaria-do-ze")).toBeNull();
    expect(d.hosting.zones.get("zone-padariadoze.com.br")?.removed).toBe(true);
    expect(d.republished).toEqual(["padaria-do-ze", "padaria-do-ze"]);
  });
});
