import { describe, expect, it } from "vitest";
import { moneyLocks } from "@/lib/server/domain-orders";
import { domainsConfig, offeredEndings } from "./domains";

// E54 PR 4: the launch settings of the managed domains, decided by the owner on 2026-12-08.
describe("managed domains at launch", () => {
  it("offers .com only, at the Cloudflare Registrar", () => {
    expect(offeredEndings()).toEqual([".com"]);
    expect(domainsConfig.registrarByTld[".com"]).toBe("cloudflare");
  });

  it("registers only after the 7-day guarantee, so a withdrawal costs nothing", () => {
    expect(domainsConfig.lifecycle.registerWhen).toBe("afterGuarantee");
  });

  it("registers at most 2 domains a day unless the environment says otherwise", () => {
    expect(domainsConfig.defaultMaxPerDay).toBe(2);
    expect(moneyLocks({}).maxPerDay).toBe(2);
    expect(moneyLocks({ DOMAINS_MAX_PER_DAY: "2" }).maxPerDay).toBe(2);
  });

  it("stays off unless live is set exactly", () => {
    expect(moneyLocks({}).mode).not.toBe("live");
    expect(moneyLocks({ DOMAINS_REGISTRAR_MODE: "LIVE" }).mode).not.toBe("live");
  });
});
