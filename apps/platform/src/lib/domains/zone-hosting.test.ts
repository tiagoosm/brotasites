import { describe, expect, it } from "vitest";
import {
  sslVerification,
  workerDomain,
  zoneActive,
  zoneCreated,
  zoneExists,
  zoneList,
} from "./fixtures/cloudflare";
import { CloudflareZoneHosting, SimulatedZoneHosting, zoneHosting } from "./zone-hosting";

// E51: the zone of a managed domain, against answers in Cloudflare's official format.

function fakeCloudflare(answers: Record<string, unknown[]>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    const path = url.replace("https://api.cloudflare.com/client/v4", "");
    const method = init.method ?? "GET";
    calls.push({ method, path, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const key = `${method} ${path.split("?")[0]}`;
    const next = answers[key]?.shift() as { success?: boolean } | undefined;
    if (!next) return new Response(JSON.stringify({ success: false, errors: [] }), { status: 404 });
    return new Response(JSON.stringify(next), { status: next.success === false ? 400 : 200 });
  }) as unknown as typeof globalThis.fetch;
  return { fetch: fakeFetch, calls };
}

const options = { accountId: "acc1", apiToken: "token", service: "brotasites-sites" };

describe("Cloudflare zone hosting (E51)", () => {
  it("creates a full zone and gives the registry's nameservers", async () => {
    const { fetch, calls } = fakeCloudflare({ "POST /zones": [zoneCreated] });
    const hosting = new CloudflareZoneHosting({ ...options, fetch });
    const zone = await hosting.createZone("padariadoze.com.br");
    expect(zone).toEqual({
      zoneId: zoneCreated.result.id,
      nameServers: ["bob.ns.cloudflare.com", "lola.ns.cloudflare.com"],
      status: "pending",
    });
    expect(calls[0]?.body).toEqual({
      name: "padariadoze.com.br",
      account: { id: "acc1" },
      type: "full",
    });
  });

  it("finds the zone an interrupted attempt already created, never a second one", async () => {
    const { fetch, calls } = fakeCloudflare({
      "POST /zones": [zoneExists],
      "GET /zones": [zoneList],
    });
    const zone = await new CloudflareZoneHosting({ ...options, fetch }).createZone(
      "padariadoze.com.br",
    );
    expect(zone.zoneId).toBe(zoneCreated.result.id);
    expect(calls.map((call) => call.method)).toEqual(["POST", "GET"]);
    expect(calls[1]?.path).toContain("name=padariadoze.com.br");
  });

  it("reads the zone's status, attaches the Worker to both hosts and reads the certificate", async () => {
    const { fetch, calls } = fakeCloudflare({
      [`GET /zones/${zoneCreated.result.id}`]: [zoneCreated, zoneActive],
      "PUT /accounts/acc1/workers/domains": [
        workerDomain("padariadoze.com.br"),
        workerDomain("www.padariadoze.com.br"),
      ],
      [`GET /zones/${zoneCreated.result.id}/ssl/verification`]: [
        sslVerification(["pending_deployment"]),
        sslVerification(["active"]),
        sslVerification(["timing_out"]),
      ],
    });
    const hosting = new CloudflareZoneHosting({ ...options, fetch });
    const id = zoneCreated.result.id;
    expect((await hosting.zone(id)).status).toBe("pending");
    expect((await hosting.zone(id)).status).toBe("active");
    await hosting.attachWorker(id, ["padariadoze.com.br", "www.padariadoze.com.br"]);
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([
      { hostname: "padariadoze.com.br", service: "brotasites-sites", zone_id: id },
      { hostname: "www.padariadoze.com.br", service: "brotasites-sites", zone_id: id },
    ]);
    expect(await hosting.certificate(id)).toBe("pending");
    expect(await hosting.certificate(id)).toBe("active");
    expect(await hosting.certificate(id)).toBe("failed");
  });

  it("deletes a zone, and a zone already gone is not an error", async () => {
    const { fetch } = fakeCloudflare({});
    await expect(
      new CloudflareZoneHosting({ ...options, fetch }).removeZone("gone"),
    ).resolves.toBeUndefined();
  });

  it("is simulated unless the environment asks for Cloudflare with every value", () => {
    expect(zoneHosting({}).name).toBe("simulated");
    expect(zoneHosting({ DOMAINS_HOSTING: "cloudflare" }).name).toBe("simulated");
    expect(
      zoneHosting({
        DOMAINS_HOSTING: "cloudflare",
        CLOUDFLARE_ACCOUNT_ID: "a",
        CLOUDFLARE_ZONES_API_TOKEN: "t",
      }).name,
    ).toBe("cloudflare-zone");
  });

  it("the simulated hosting never calls the network and follows the name", async () => {
    const hosting = new SimulatedZoneHosting();
    const zone = await hosting.createZone("lento.com.br");
    expect((await hosting.zone(zone.zoneId)).status).toBe("pending");
    await expect(hosting.createZone("quebrado.com.br")).rejects.toThrow();
  });
});
