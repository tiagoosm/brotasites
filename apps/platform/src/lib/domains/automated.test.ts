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
  OPENSRS_USERNAME: "u",
  OPENSRS_API_KEY: "k",
  OPENSRS_HOST: "horizon.opensrs.net",
};

describe("domainRegistrationAutomated", () => {
  it("is off by default", () => {
    expect(domainRegistrationAutomated({})).toBe(false);
  });

  it("is on live only with the hosting, both registrars and a valid holder", () => {
    expect(domainRegistrationAutomated(live)).toBe(true);
    expect(domainRegistrationAutomated({ ...live, DOMAINS_HOSTING: undefined })).toBe(false);
    expect(domainRegistrationAutomated({ ...live, OPENSRS_API_KEY: undefined })).toBe(false);
    expect(domainRegistrationAutomated({ ...live, CLOUDFLARE_REGISTRAR_API_TOKEN: "" })).toBe(
      false,
    );
    expect(
      domainRegistrationAutomated({ ...live, DOMAIN_REGISTRANT_CNPJ: "11.222.333/0001-82" }),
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
});
