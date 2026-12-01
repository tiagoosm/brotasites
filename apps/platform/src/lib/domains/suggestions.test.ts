import { describe, expect, it } from "vitest";
import { SimulatedRegistrar } from "./registrar";
import { availableDomains, domainCandidates, MAX_SUGGESTIONS } from "./suggestions";

// E51 part 3: the names offered come from the business name, the city and what was typed, and
// only names a registrar says can be registered now are offered.

describe("domainCandidates", () => {
  it("builds names from the business name, best first, in the endings offered", () => {
    expect(domainCandidates({ name: "Padaria do Zé", city: "São Paulo" })).toEqual([
      "padariadoze.com.br",
      "padariadoze.com",
      "padariaze.com.br",
      "padariaze.com",
      "padaria-do-ze.com.br",
      "padaria-do-ze.com",
      "padariazesaopaulo.com.br",
      "padariazesaopaulo.com",
    ]);
  });

  it("puts what the client typed first, whole when it has an ending offered", () => {
    expect(
      domainCandidates({ name: "Padaria do Zé", typed: "https://www.PaoDoZe.com.br/" })[0],
    ).toBe("paodoze.com.br");
    expect(domainCandidates({ typed: "pão quente" }).slice(0, 2)).toEqual([
      "paoquente.com.br",
      "paoquente.com",
    ]);
  });

  it("never builds an invalid name", () => {
    expect(domainCandidates({ name: "&" })).toEqual([]);
    for (const name of domainCandidates({ name: `${"a".repeat(70)} b`, typed: "-x-" })) {
      expect(name).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(com\.br|com)$/);
    }
  });
});

describe("availableDomains", () => {
  it("offers only what can be registered now, at most 6, in order", async () => {
    const registrar = new SimulatedRegistrar("opensrs");
    const names = [
      "ocupado.com.br",
      "premiumpao.com.br",
      ...Array.from({ length: 8 }, (_, i) => `padaria${i}.com.br`),
    ];
    const offered = await availableDomains(names, () => registrar);
    expect(offered).toHaveLength(MAX_SUGGESTIONS);
    expect(offered[0]).toEqual({ domain: "padaria0.com.br" });
    // One call for all the names of a registrar.
    expect(new Set(registrar.calls.map((call) => call.action))).toEqual(new Set(["check"]));
  });

  it("leaves out names whose registrar fails or is missing", async () => {
    const broken = new SimulatedRegistrar("cloudflare");
    broken.check = async () => {
      throw new Error("down");
    };
    const ok = new SimulatedRegistrar("opensrs");
    const offered = await availableDomains(["a1.com", "a1.com.br", "a1.net"], (domain) =>
      domain.endsWith(".com.br") ? ok : domain.endsWith(".com") ? broken : null,
    );
    expect(offered).toEqual([{ domain: "a1.com.br" }]);
  });
});
