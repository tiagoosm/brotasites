import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as cf from "./fixtures/cloudflare-registrar";
import * as srs from "./fixtures/opensrs";
import { REGISTRANT_ENV } from "./fixtures/registrant";
import { registrantFromEnv } from "./registrant";
import {
  CloudflareRegistrar,
  OpenSrsRegistrar,
  RegistrarError,
  registrarFor,
  registrarMode,
  SimulatedRegistrar,
  tldOf,
} from "./registrar";
import { decodeXcp } from "./xcp";

// E51 part 2: the registrars, against answers in their official formats. No real call ever:
// global fetch throws for the whole file.

const registrant = (() => {
  const result = registrantFromEnv(REGISTRANT_ENV);
  if (!result.ok) throw new Error("fixture");
  return result.registrant;
})();

beforeEach(() => {
  vi.stubGlobal("fetch", () => {
    throw new Error("real network call in a test");
  });
});
afterEach(() => vi.unstubAllGlobals());

type Call = { url: string; init: RequestInit };

function fake(answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const answer = answers.shift();
    if (!answer) throw new Error("no answer left");
    if (answer instanceof Error) throw answer;
    return answer;
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch: fakeFetch };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const xml = (body: string, status = 200) => new Response(body, { status });

describe("choosing the registrar", () => {
  it("goes by the ending, the longest first", () => {
    // Owner's decision of 2026-12-02: only .com is offered.
    expect(tldOf("padariadoze.com.br")).toBeNull();
    expect(tldOf("padariadoze.com")).toBe(".com");
    expect(tldOf("padariadoze.net")).toBeNull();
  });

  it("is simulated unless DOMAINS_REGISTRAR_MODE is exactly live, credentials or not", () => {
    const creds = {
      CLOUDFLARE_ACCOUNT_ID: "acc",
      CLOUDFLARE_REGISTRAR_API_TOKEN: "t",
      OPENSRS_USERNAME: "u",
      OPENSRS_API_KEY: "k",
      OPENSRS_HOST: "horizon.opensrs.net",
    };
    for (const mode of [undefined, "", "LIVE", "true", "simulated"]) {
      const registrar = registrarFor("padariadoze.com", { ...creds, DOMAINS_REGISTRAR_MODE: mode });
      expect(registrar).toBeInstanceOf(SimulatedRegistrar);
      expect(registrar?.name).toBe("cloudflare");
    }
    // .com.br is not offered: no registrar, whatever the credentials.
    expect(
      registrarFor("padariadoze.com.br", { ...creds, DOMAINS_REGISTRAR_MODE: "live" }),
    ).toBeNull();
    expect(
      registrarFor("padariadoze.com", { ...creds, DOMAINS_REGISTRAR_MODE: "live" }),
    ).toBeInstanceOf(CloudflareRegistrar);
  });

  it("sandbox calls Cloudflare's test mirror, and nothing else", () => {
    const creds = { CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_REGISTRAR_API_TOKEN: "t" };
    const registrar = registrarFor("padariadoze.com", {
      ...creds,
      DOMAINS_REGISTRAR_MODE: "sandbox",
    });
    expect(registrar).toBeInstanceOf(CloudflareRegistrar);
    expect(registrar?.name).toBe("cloudflare_sandbox");
    expect(registrarFor("padariadoze.com", { DOMAINS_REGISTRAR_MODE: "sandbox" })).toBeNull();
    expect(registrarMode({ DOMAINS_REGISTRAR_MODE: "SANDBOX" })).toBe("simulated");
  });

  it("never falls back to the simulated one in live mode without credentials", () => {
    expect(registrarFor("padariadoze.com", { DOMAINS_REGISTRAR_MODE: "live" })).toBeNull();
    expect(registrarFor("padariadoze.com.br", { DOMAINS_REGISTRAR_MODE: "live" })).toBeNull();
    expect(registrarFor("padariadoze.net", {})).toBeNull();
  });
});

describe("Cloudflare Registrar", () => {
  it("in sandbox, calls the same API under /registrar-sandbox/", async () => {
    const f = fake([json(cf.domainCheck)]);
    const registrar = new CloudflareRegistrar({
      accountId: "acc",
      apiToken: "tok",
      fetch: f.fetch,
      sandbox: true,
    });
    await registrar.check(["padariadoze.com"]);
    expect(f.calls[0]?.url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/acc/registrar-sandbox/domain-check",
    );
  });

  const make = (answers: (Response | Error)[]) => {
    const f = fake(answers);
    return {
      ...f,
      registrar: new CloudflareRegistrar({ accountId: "acc", apiToken: "tok", fetch: f.fetch }),
    };
  };

  it("reads availability and price, and never offers a premium name", async () => {
    const { registrar, calls } = make([json(cf.domainCheck)]);
    const answers = await registrar.check([
      "padariadoze.com",
      "google.com",
      "luxo.com",
      "padariadoze.cc",
    ]);
    expect(calls[0]?.url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/acc/registrar/domain-check",
    );
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      domains: ["padariadoze.com", "google.com", "luxo.com", "padariadoze.cc"],
    });
    expect(answers).toEqual([
      { domain: "padariadoze.com", available: true, priceUsd: 10.44, renewalUsd: 10.44 },
      { domain: "google.com", available: false, priceUsd: null, renewalUsd: null, reason: "taken" },
      { domain: "luxo.com", available: false, priceUsd: null, renewalUsd: null, reason: "premium" },
      {
        domain: "padariadoze.cc",
        available: false,
        priceUsd: null,
        renewalUsd: null,
        reason: "unsupported",
      },
    ]);
  });

  it("registers with BrotaSites as holder, no auto-renewal, and answers pending at once", async () => {
    const { registrar, calls } = make([json(cf.workflowPending, 202)]);
    const result = await registrar.register({
      domain: "padariadoze.com",
      years: 1,
      nameServers: [],
      idempotencyKey: "0b7c3c1e-1111-4111-8111-111111111111",
      registrant,
    });
    expect(result).toEqual({ status: "pending", ref: "padariadoze.com", expiresAt: null });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.prefer).toBe("respond-async");
    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body).toMatchObject({
      domain_name: "padariadoze.com",
      years: 1,
      auto_renew: false,
      privacy_mode: "redaction",
      contacts: {
        registrant: {
          email: "dominios@brotasites.test",
          phone: "+55.11999990000",
          postal_info: {
            name: "Equipe BrotaSites",
            organization: "BrotaSites Tecnologia Ltda",
            address: {
              city: "São Paulo",
              state: "SP",
              postal_code: "01310-100",
              country_code: "BR",
            },
          },
        },
      },
    });
  });

  it("treats a lost answer as unknown (read back first) and a refusal as final", async () => {
    const lost = make([new Error("socket hang up")]);
    const error = await lost.registrar
      .register({
        domain: "padariadoze.com",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RegistrarError);
    expect(error).toMatchObject({ code: "network", unknownOutcome: true });

    const server = make([json({ success: false, errors: [{ code: 1 }] }, 502)]);
    await expect(
      server.registrar.register({
        domain: "padariadoze.com",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      }),
    ).rejects.toMatchObject({ code: "http_502", unknownOutcome: true });

    const refused = make([json({ success: false, errors: [{ code: 1 }] }, 400)]);
    await expect(
      refused.registrar.register({
        domain: "padariadoze.com",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      }),
    ).rejects.toMatchObject({ code: "http_400", unknownOutcome: false });
  });

  it("reads a registration back, or its workflow when not ready", async () => {
    const active = make([json(cf.registrationActive)]);
    expect(await active.registrar.status("padariadoze.com")).toEqual({
      status: "registered",
      ref: "padariadoze.com",
      expiresAt: "2027-12-01T12:00:00Z",
    });
    const running = make([json(cf.notFound, 404), json(cf.workflowSucceeded)]);
    expect((await running.registrar.status("padariadoze.com")).status).toBe("registered");
    expect(running.calls[1]?.url).toMatch(/registrations\/padariadoze\.com\/registration-status$/);
    const none = make([json(cf.notFound, 404), json(cf.notFound, 404)]);
    expect((await none.registrar.status("padariadoze.com")).status).toBe("not_found");
  });
});

describe("OpenSRS", () => {
  const make = (answers: (Response | Error)[]) => {
    const f = fake(answers);
    return {
      ...f,
      registrar: new OpenSrsRegistrar({
        username: "brotasites",
        apiKey: "chave",
        host: "horizon.opensrs.net",
        fetch: f.fetch,
      }),
    };
  };
  const sent = (call: Call | undefined) => decodeXcp(String(call?.init.body));

  it("signs every request and checks availability, then price", async () => {
    const { registrar, calls } = make([
      xml(srs.lookupAvailable),
      xml(srs.price),
      xml(srs.lookupTaken),
    ]);
    const answers = await registrar.check(["padariadoze.com.br", "ocupado.com.br"]);
    expect(answers).toEqual([
      { domain: "padariadoze.com.br", available: true, priceUsd: 8.5, renewalUsd: 8.5 },
      {
        domain: "ocupado.com.br",
        available: false,
        priceUsd: null,
        renewalUsd: null,
        reason: "taken",
      },
    ]);
    expect(calls[0]?.url).toBe("https://horizon.opensrs.net:55443/");
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["x-username"]).toBe("brotasites");
    expect(headers["x-signature"]).toMatch(/^[0-9a-f]{32}$/);
    expect(sent(calls[0])).toMatchObject({
      action: "LOOKUP",
      attributes: { domain: "padariadoze.com.br" },
    });
    expect(sent(calls[1])).toMatchObject({ action: "GET_PRICE" });
  });

  it("registers .com.br with the CNPJ, the zone's nameservers and four contacts", async () => {
    const { registrar, calls } = make([xml(srs.registered)]);
    const result = await registrar.register({
      domain: "padariadoze.com.br",
      years: 1,
      nameServers: ["ana.ns.cloudflare.com", "bob.ns.cloudflare.com"],
      idempotencyKey: "0b7c3c1e-1111-4111-8111-111111111111",
      registrant,
    });
    // .br answers later: read back with GET_ORDER_INFO.
    expect(result).toEqual({ status: "pending", ref: "3735281", expiresAt: null });
    const request = sent(calls[0]);
    expect(request).toMatchObject({
      action: "SW_REGISTER",
      attributes: {
        domain: "padariadoze.com.br",
        period: "1",
        reg_type: "new",
        auto_renew: "0",
        custom_nameservers: "1",
        nameserver_list: [
          { name: "ana.ns.cloudflare.com", sortorder: "1" },
          { name: "bob.ns.cloudflare.com", sortorder: "2" },
        ],
        custom_tech_contact: "1",
        tld_data: { br_register_number: "11222333000181" },
      },
    });
    const contacts = (request.attributes as Record<string, Record<string, unknown>>).contact_set;
    expect(Object.keys(contacts ?? {})).toEqual(["owner", "admin", "billing", "tech"]);
    expect(contacts?.owner).toMatchObject({
      org_name: "BrotaSites Tecnologia Ltda",
      country: "BR",
      phone: "+55.11999990000",
    });
  });

  it("the same order always uses the same storefront profile", async () => {
    const first = make([xml(srs.registered)]);
    const second = make([xml(srs.registered)]);
    const request = {
      domain: "padariadoze.com.br",
      years: 1,
      nameServers: [],
      idempotencyKey: "same-key",
      registrant,
    };
    await first.registrar.register(request);
    await second.registrar.register(request);
    const user = (call: Call | undefined) =>
      (sent(call).attributes as Record<string, string>).reg_username;
    expect(user(first.calls[0])).toBe(user(second.calls[0]));
  });

  it("a short balance (forced_pending) and a refusal fail with stable codes", async () => {
    const short = make([xml(srs.forcedPending)]);
    expect(
      await short.registrar.register({
        domain: "a.com.br",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      }),
    ).toMatchObject({ status: "failed", error: "insufficient_funds" });
    const refused = make([xml(srs.refused)]);
    expect(
      await refused.registrar.register({
        domain: "a.com.br",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      }),
    ).toMatchObject({ status: "failed", error: "refused_465" });
  });

  it("a timeout on the registration is unknown; a broken answer too", async () => {
    const timeout = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    const lost = make([timeout]);
    await expect(
      lost.registrar.register({
        domain: "a.com.br",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      }),
    ).rejects.toMatchObject({ code: "timeout", unknownOutcome: true });
    const broken = make([xml("<html>502</html>")]);
    await expect(
      broken.registrar.register({
        domain: "a.com.br",
        years: 1,
        nameServers: [],
        idempotencyKey: "k",
        registrant,
      }),
    ).rejects.toMatchObject({ code: "bad_answer", unknownOutcome: true });
  });

  it("reads an order back by its id, or finds it by the domain", async () => {
    const byId = make([xml(srs.orderCompleted)]);
    expect((await byId.registrar.status("padariadoze.com.br", "3735281")).status).toBe(
      "registered",
    );
    expect(sent(byId.calls[0])).toMatchObject({
      action: "GET_ORDER_INFO",
      attributes: { order_id: "3735281" },
    });
    const byDomain = make([xml(srs.ordersByDomain), xml(srs.orderCompleted)]);
    expect(await byDomain.registrar.status("padariadoze.com.br", null)).toMatchObject({
      status: "registered",
      ref: "3735281",
    });
  });
});
