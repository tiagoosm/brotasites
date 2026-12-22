import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { domainRegistrationAutomated } from "./automated";
import { REGISTRANT_ENV } from "./fixtures/registrant";

// E51: the plans include a registered domain only when everything for it is set, computed from
// the environment at runtime; a pretend (simulated) domain is never offered in production.

const live = {
  ...REGISTRANT_ENV,
  DOMAINS_REGISTRAR_MODE: "live",
  DOMAINS_HOSTING: "cloudflare",
  CLOUDFLARE_ACCOUNT_ID: "acc",
  CLOUDFLARE_REGISTRAR_API_TOKEN: "t",
  CLOUDFLARE_ZONES_API_TOKEN: "z",
  OPENSRS_USERNAME: "u",
  OPENSRS_API_KEY: "k",
  OPENSRS_HOST: "horizon.opensrs.net",
};

describe("domainRegistrationAutomated", () => {
  it("is off by default", () => {
    expect(domainRegistrationAutomated({})).toBe(false);
  });

  it("is on live only with the hosting, the registrar of each ending offered and a valid holder", () => {
    expect(domainRegistrationAutomated(live)).toBe(true);
    expect(domainRegistrationAutomated({ ...live, DOMAINS_HOSTING: undefined })).toBe(false);
    // Without the zones' token the hosting would be the simulated one: a real domain, no site.
    expect(domainRegistrationAutomated({ ...live, CLOUDFLARE_ZONES_API_TOKEN: "" })).toBe(false);
    // Only .com is offered (2026-12-02): OpenSRS's credentials are not needed.
    expect(domainRegistrationAutomated({ ...live, OPENSRS_API_KEY: undefined })).toBe(true);
    expect(domainRegistrationAutomated({ ...live, CLOUDFLARE_REGISTRAR_API_TOKEN: "" })).toBe(
      false,
    );
    expect(
      domainRegistrationAutomated({ ...live, DOMAIN_REGISTRANT_CNPJ: "11.222.333/0001-82" }),
    ).toBe(false);
  });

  it("is on in sandbox with the registrar and a valid holder, on any deployment", () => {
    const sandbox = {
      ...REGISTRANT_ENV,
      DOMAINS_REGISTRAR_MODE: "sandbox",
      CLOUDFLARE_ACCOUNT_ID: "acc",
      CLOUDFLARE_REGISTRAR_API_TOKEN: "t",
      VERCEL_ENV: "production",
    };
    expect(domainRegistrationAutomated(sandbox)).toBe(true);
    expect(domainRegistrationAutomated({ ...sandbox, CLOUDFLARE_REGISTRAR_API_TOKEN: "" })).toBe(
      false,
    );
    expect(
      domainRegistrationAutomated({ ...sandbox, DOMAIN_REGISTRANT_CNPJ: "11.222.333/0001-82" }),
    ).toBe(false);
  });

  it("is on simulated for development, never on the production deployment", () => {
    expect(domainRegistrationAutomated({ DOMAINS_REGISTRAR_MODE: "simulated" })).toBe(true);
    expect(
      domainRegistrationAutomated({ DOMAINS_REGISTRAR_MODE: "simulated", VERCEL_ENV: "preview" }),
    ).toBe(true);
    expect(
      domainRegistrationAutomated({
        DOMAINS_REGISTRAR_MODE: "simulated",
        VERCEL_ENV: "production",
      }),
    ).toBe(false);
  });

  // Turborepo drops every variable turbo.json does not declare from the build, where the home,
  // help and terms pages are rendered: they said "off" with everything set (2026-12-22).
  it("reads only variables that turbo.json lets into the build", () => {
    const read = new Set<string>();
    const spy = new Proxy<Record<string, string | undefined>>(live, {
      get: (target, key) => {
        read.add(String(key));
        return target[String(key)];
      },
    });
    expect(domainRegistrationAutomated(spy)).toBe(true);
    const turbo = JSON.parse(
      readFileSync(new URL("../../../../../turbo.json", import.meta.url), "utf8"),
    );
    const declared: string[] = turbo.tasks.build.env ?? [];
    const missing = [...read].filter(
      (name) =>
        !declared.some((item) =>
          item.endsWith("*") ? name.startsWith(item.slice(0, -1)) : name === item,
        ),
    );
    expect(missing).toEqual([]);
  });
});
