import { describe, expect, it } from "vitest";
import { SimulatedRegistrar } from "./registrar";
import {
  availableDomains,
  checkDomains,
  domainCandidates,
  MAX_SUGGESTIONS,
  nameProblem,
  typedLabel,
} from "./suggestions";

// E51 part 3: the names offered come from the business name, the city and what was typed, and
// only names a registrar says can be registered now are offered.

describe("domainCandidates", () => {
  it("builds names from the business name, best first, in the endings offered (.com)", () => {
    expect(domainCandidates({ name: "Padaria do Zé", city: "São Paulo" })).toEqual([
      "padariadoze.com",
      "padariaze.com",
      "padaria-do-ze.com",
      "padariazesaopaulo.com",
    ]);
  });

  it("puts what the client typed first, whole when it has an ending offered", () => {
    expect(domainCandidates({ name: "Padaria do Zé", typed: "https://www.PaoDoZe.com/" })[0]).toBe(
      "paodoze.com",
    );
    expect(domainCandidates({ typed: "pão quente" }).slice(0, 2)).toEqual([
      "paoquente.com",
      "pao-quente.com",
    ]);
  });

  it("never offers a refused name, whatever the business is called", () => {
    expect(domainCandidates({ name: "Nubank do Zé" })).toEqual([]);
    expect(domainCandidates({ name: "Padaria", typed: "brotasites" })).toEqual(["padaria.com"]);
  });

  it("reads a typed address with another ending as the name", () => {
    expect(domainCandidates({ typed: "padariadoze.com.br" })).toEqual(["padariadoze.com"]);
  });

  it("never builds an invalid name", () => {
    expect(domainCandidates({ name: "&" })).toEqual([]);
    for (const name of domainCandidates({ name: `${"a".repeat(70)} b`, typed: "-x-" })) {
      expect(name).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(com\.br|com)$/);
    }
  });
});

// E59 PR 6: what the client typed, as a name BrotaSites can register.
describe("typedLabel", () => {
  it("takes the name out of the common ways people write an address", () => {
    for (const [typed, label] of [
      ["padariadoze", "padariadoze"],
      ["Padaria do Zé", "padariadoze"],
      ["https://www.PadariaDoZe.com/", "padariadoze"],
      ["padariadoze.com.br", "padariadoze"],
      ["loja.padariadoze.net", "padariadoze"],
      ["padaria-do-ze.com", "padaria-do-ze"],
      ["www.pao.ind.br", "pao"],
      ["pão.com", "pao"],
      ["A & B", "aeb"],
      ["Dr.Ana", "drana"],
      ["padaria.do.ze", "padariadoze"],
      ["padariadoze.com:443", "padariadoze"],
      ["https://padariadoze.com?x=1", "padariadoze"],
      ["padariadoze.com.", "padariadoze"],
      ["padariadoze.store", "padariadoze"],
    ] as const) {
      expect(typedLabel(typed), typed).toBe(label);
    }
  });

  it("is null when nothing there can be a name", () => {
    for (const typed of ["", "  ", "!!!", "a", ".com", "-", "x".repeat(64), "xn--nubnk-3ta"]) {
      expect(typedLabel(typed), typed).toBeNull();
    }
  });
});

describe("nameProblem", () => {
  it("refuses BrotaSites's own name and imitations, whole words or long brands inside", () => {
    expect(nameProblem("brotasites")).toBe("platform");
    expect(nameProblem("minhabrotasites")).toBe("platform");
    expect(nameProblem("brota-sites")).toBe("platform");
    expect(nameProblem("banco-do-ze")).toBe("protected");
    expect(nameProblem("meunubank")).toBe("protected");
    // Split or joined, it is the same imitation.
    for (const name of ["receita-federal", "mercado-livre", "bancoitau", "itaubank", "nu-bank"]) {
      expect(nameProblem(name), name).toBe("protected");
    }
  });

  it("accepts ordinary names that only contain a short brand word", () => {
    for (const name of [
      "padariadoze",
      "bancodepraca",
      "pixelfoto",
      "brotinho",
      "saboresdoamazonas",
      "padariaitauna",
    ]) {
      expect(nameProblem(name), name).toBeNull();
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
    const offered = availableDomains(names, await checkDomains(names, () => registrar));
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
    const names = ["a1.com", "a1.com.br", "a1.net"];
    const answers = await checkDomains(names, (domain) =>
      domain.endsWith(".com.br") ? ok : domain.endsWith(".com") ? broken : null,
    );
    const offered = availableDomains(names, answers);
    expect(offered).toEqual([{ domain: "a1.com.br" }]);
  });
});
