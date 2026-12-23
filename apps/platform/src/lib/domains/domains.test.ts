import { describe, expect, it } from "vitest";
import { CloudflareDomainProvider, domainProvider, SimulatedDomainProvider } from "./provider";
import { publicSuffix, registrableDomain } from "./validate";

// The hosting of the domains clients connected before E59 (E25): checked and dropped, never
// created. Against a stand-in of Cloudflare's API: no network.

describe("public suffixes", () => {
  it("finds the registrable domain by the Public Suffix List", () => {
    expect(publicSuffix("www.padariadoze.com.br")).toBe("com.br");
    expect(registrableDomain("www.padariadoze.com.br")).toBe("padariadoze.com.br");
    expect(registrableDomain("loja.minhaempresa.co.uk")).toBe("minhaempresa.co.uk");
    expect(registrableDomain("padariadoze.com")).toBe("padariadoze.com");
    expect(registrableDomain("com.br")).toBeNull();
  });
});

describe("simulated provider", () => {
  const provider = new SimulatedDomainProvider("clientes.brotasites.com.br");

  it("validates on the first check, showing only the CNAME (E51)", async () => {
    const checked = await provider.check("x", "www.padariadoze.com.br");
    expect(checked.state).toBe("active");
    expect(checked.records).toEqual([
      {
        type: "CNAME",
        name: "www.padariadoze.com.br",
        value: "clientes.brotasites.com.br",
        purpose: "route",
      },
    ]);
  });

  it("keeps a 'pendente' host waiting and refuses a 'recusado' host", async () => {
    expect((await provider.check("x", "pendente.padariadoze.com.br")).state).toBe("pending");
    expect(await provider.check("x", "recusado.padariadoze.com.br")).toMatchObject({
      state: "failed",
      reason: "refused",
    });
  });
});

describe("Cloudflare provider (against a stand-in of its API)", () => {
  function api(responses: Record<string, unknown>) {
    const calls: { method: string; url: string; body: unknown; auth: string }[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      const method = init?.method ?? "GET";
      const url = String(input);
      calls.push({
        method,
        url,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
        auth: (init?.headers as Record<string, string> | undefined)?.authorization ?? "",
      });
      const answer = responses[`${method} ${url.replace(/^.*custom_hostnames/, "")}`];
      if (answer === undefined) return new Response("{}", { status: 404 });
      const [status, payload] = answer as [number, unknown];
      return new Response(JSON.stringify(payload), { status });
    };
    return { calls, fetcher };
  }
  const hostname = {
    id: "ch-1",
    hostname: "www.padariadoze.com.br",
    status: "pending",
    ownership_verification: {
      type: "txt",
      name: "_cf-custom-hostname.www.padariadoze.com.br",
      value: "abc",
    },
    // E51: automatic HTTP validation, in the shape of Cloudflare's API schema (ssl.method http,
    // validation_records with http_url and http_body, served by Cloudflare once the CNAME exists).
    ssl: {
      method: "http",
      status: "pending_validation",
      validation_records: [
        {
          http_url: "http://www.padariadoze.com.br/.well-known/acme-challenge/abc",
          http_body: "def",
        },
      ],
    },
  };

  it("is active only when the hostname and its certificate are both active", async () => {
    const pending = api({
      "PATCH /ch-1": [202, { success: true, result: hostname }],
      "GET /ch-1": [200, { success: true, result: { ...hostname, status: "active" } }],
    });
    const provider = (fetcher: typeof fetch) =>
      new CloudflareDomainProvider({ zoneId: "zona", apiToken: "t", target: "c", fetch: fetcher });
    expect((await provider(pending.fetcher).check("ch-1")).state).toBe("pending");
    const active = api({
      "PATCH /ch-1": [202, { success: true, result: hostname }],
      "GET /ch-1": [
        200,
        { success: true, result: { ...hostname, status: "active", ssl: { status: "active" } } },
      ],
    });
    expect((await provider(active.fetcher).check("ch-1")).state).toBe("active");
    // The no-change PATCH comes first, to make Cloudflare validate again sooner.
    expect(active.calls.map((call) => call.method)).toEqual(["PATCH", "GET"]);
  });

  it("removing a hostname that is already gone is not an error", async () => {
    const gone = api({});
    const provider = new CloudflareDomainProvider({
      zoneId: "z",
      apiToken: "t",
      target: "c",
      fetch: gone.fetcher,
    });
    await expect(provider.remove("ch-1")).resolves.toBeUndefined();
  });
});

describe("which provider", () => {
  it("is off without DOMAINS_MODE, and the real one needs its variables", () => {
    expect(domainProvider({})).toBeNull();
    expect(domainProvider({ DOMAINS_MODE: "simulated" })?.name).toBe("simulated");
    expect(domainProvider({ DOMAINS_MODE: "cloudflare", BASE_DOMAIN: "b.com" })).toBeNull();
    expect(
      domainProvider({
        DOMAINS_MODE: "cloudflare",
        BASE_DOMAIN: "b.com",
        CLOUDFLARE_SAAS_ZONE_ID: "z",
        CLOUDFLARE_SAAS_API_TOKEN: "t",
      })?.name,
    ).toBe("cloudflare");
  });
});
