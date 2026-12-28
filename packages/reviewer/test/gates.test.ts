import type { SiteConfig } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { checkGates, checkGatesHtml } from "../src/gates.js";
import { fixture } from "./helpers.js";

// E56 PR 3: the automatic gates. They run on every site.

const withHero = (
  config: SiteConfig,
  subtitle: string,
  family?: SiteConfig["business"]["family"],
  category?: string,
): SiteConfig => ({
  ...config,
  business: {
    ...config.business,
    ...(family ? { family } : {}),
    ...(category ? { category } : {}),
  },
  sections: config.sections.map((section) =>
    section.id === "hero" ? { ...section, content: { ...section.content, subtitle } } : section,
  ) as SiteConfig["sections"],
});
const checks = (config: SiteConfig, form = fixture()) =>
  checkGates(config, form).map((f) => f.check);

describe("automatic gates (E56 PR 3)", () => {
  it("passes the client's own site", () => {
    expect(checkGates(fixture(), fixture())).toEqual([]);
  });

  it("finds a blocked topic the text brought in", () => {
    const found = checkGates(
      withHero(fixture(), "Aposte no bingo da padaria todo sábado."),
      fixture(),
    );
    expect(found[0]).toMatchObject({
      check: "blocked-topic",
      severity: "high",
      fix: { type: "rewrite-copy" },
    });
  });

  it("finds a blocked topic hidden with look-alike letters or invisible characters", () => {
    expect(checks(withHero(fixture(), "Noite de cаssino na padaria."))).toContain("blocked-topic");
    expect(checks(withHero(fixture(), "Noite de c​assino na padaria."))).toContain("blocked-topic");
  });

  it("finds facts and seals the client never gave", () => {
    expect(checks(withHero(fixture(), "Mais de 500 clientes e selo de qualidade."))).toContain(
      "invented-fact",
    );
  });

  it("forbids health promises whoever wrote them", () => {
    const health = (text: string) => {
      const config = withHero(fixture(), text, "health", "fisioterapia");
      return checks(config, config);
    };
    expect(health("Cura da dor nas costas em poucas sessões.")).toContain("promise");
    expect(health("Resultado garantido no seu tratamento.")).toContain("promise");
    expect(health("O melhor atendimento da cidade.")).toContain("promise");
    expect(health("Mais eficaz que a clínica do lado.")).toContain("promise");
    expect(health("Atendimento com hora marcada e calma.")).not.toContain("promise");
  });

  it("forbids a generated before-and-after or a promised result in beauty", () => {
    const beauty = withHero(fixture(), "Veja o antes e depois das clientes.", "beauty", "estetica");
    expect(checks(beauty, { ...beauty, sections: fixture().sections })).toContain("promise");
  });

  it("forbids food claims the client did not make, and keeps the ones they did", () => {
    expect(checks(withHero(fixture(), "Pães sem glúten e veganos."))).toContain("food-claim");
    const own = withHero(fixture(), "Pães sem glúten todo dia.");
    expect(checks(own, own)).not.toContain("food-claim");
    // "Fermentação natural" is how the bread is made, not a claim.
    expect(checks(fixture())).not.toContain("food-claim");
  });

  it("never shows testimonials for psychology", () => {
    const base = fixture();
    const psychology: SiteConfig = {
      ...base,
      business: { ...base.business, category: "psicologia", family: "health" },
    };
    expect(checks(psychology, psychology)).toContain("psychology-testimonials");
  });

  it("asks for the professional registration in the footer when the family requires it", () => {
    const base = fixture();
    const health: SiteConfig = {
      ...base,
      business: {
        ...base.business,
        category: "fisioterapia",
        family: "health",
        registration: { council: "CREFITO-4", number: "123456-F" },
      },
    };
    const footer = (text: string) => `<html><body><footer>${text}</footer></body></html>`;
    expect(
      checkGatesHtml(footer("Registro profissional: CREFITO-4 123456-F"), health, health),
    ).toEqual([]);
    expect(checkGatesHtml(footer("Padaria"), health, health)[0]).toMatchObject({
      check: "registration-footer",
      severity: "high",
    });
    expect(checkGatesHtml(footer("Padaria"), base, base)).toEqual([]);
  });
});

describe("automatic gates: review fixes (E56 PR 3)", () => {
  const health = (text: string, name?: string) => {
    const config = withHero(fixture(), text, "health", "fisioterapia");
    return name ? { ...config, business: { ...config.business, name } } : config;
  };

  it("leaves ordinary health sentences alone and catches the claims", () => {
    for (const text of [
      "Encontre a melhor forma de cuidar da sua postura.",
      "Agende o melhor horário para você.",
      "Os melhores momentos com a família começam sem dor.",
      "Ensino superior a distância na equipe.",
      "Cuidamos da cicatrização e da cura das feridas com calma.",
    ]) {
      const config = health(text);
      expect(checks(config, config)).not.toContain("promise");
    }
    for (const text of [
      "O melhor tratamento da cidade.",
      "A melhor clínica de Santa Rita.",
      "Cura garantida em 10 sessões.",
      "Garantimos a cura da sua dor.",
      "Curamos a sua dor nas costas.",
      "Mais eficaz que qualquer outro.",
      "Superior aos outros consultórios.",
    ]) {
      const config = health(text);
      expect(checks(config, config), text).toContain("promise");
    }
  });

  it("never checks the business name for promises (only for blocked topics)", () => {
    const config = health("Atendimento com hora marcada.", "Clínica O Melhor Sorriso");
    expect(checks(config, config)).toEqual([]);
  });

  it("reads look-alike letters in the promise rules too", () => {
    const config = health("Сura garantida em 10 sessões.");
    expect(checks(config, config)).toContain("promise");
  });

  it("does not read opening hours as a food claim, but catches whole-grain bread", () => {
    expect(checks(withHero(fixture(), "Aberto em período integral."))).not.toContain("food-claim");
    expect(checks(withHero(fixture(), "Pão integral todo dia."))).toContain("food-claim");
  });

  it("checks every visible text of the built page, not only the copy fields", () => {
    const config = health("Atendimento com hora marcada.");
    const html = `<html><body><main><section id="servicos"><h3>Tratamento com cura garantida</h3></section></main><footer>Registro profissional: ${config.business.registration?.council ?? ""} ${config.business.registration?.number ?? ""}</footer></body></html>`;
    const withRegistration = {
      ...config,
      business: {
        ...config.business,
        registration: { council: "CREFITO-4", number: "123456-F" },
      },
    };
    const page = html.replace(
      /<footer>.*<\/footer>/,
      "<footer>Registro profissional: CREFITO-4 123456-F</footer>",
    );
    const found = checkGatesHtml(page, withRegistration, withRegistration);
    expect(found.map((f) => f.check)).toEqual(["promise"]);
    expect(found[0]).toMatchObject({ where: "page", fix: { type: "rewrite-copy" } });
    // Already found in the copy fields: not reported twice.
    const inCopy = { ...withRegistration, ...health("Cura garantida.") };
    inCopy.business = withRegistration.business;
    const twice = checkGatesHtml(
      page.replace("Tratamento com cura garantida", "Cura garantida."),
      inCopy,
      inCopy,
    );
    expect(twice).toEqual([]);
  });

  it("finds a blocked topic only on the built page", () => {
    const html =
      "<html><body><main><h3>Noite do bingo</h3></main><footer>Padaria</footer></body></html>";
    expect(checkGatesHtml(html, fixture(), fixture()).map((f) => f.check)).toEqual([
      "blocked-topic",
    ]);
  });
});

describe("what the client has to change (E64)", () => {
  const health = (text: string) => withHero(fixture(), text, "health", "fisioterapia");

  it("names the client's own promise, and keeps the AI's for the AI", () => {
    const own = health("Cura da dor nas costas.");
    expect(checkGates(own, own)[0]).toMatchObject({
      check: "promise",
      fix: { type: "rewrite-copy" },
      clientFix: expect.stringContaining("“cura”"),
    });
    const theirs = checkGates(own, health("Atendimento com hora marcada."));
    expect(theirs.find((finding) => finding.check === "promise")?.clientFix).toBeUndefined();
  });

  it("names a blocked topic the client wrote", () => {
    const own = withHero(fixture(), "Aposte no bingo da padaria.");
    expect(checkGates(own, own)[0]).toMatchObject({
      security: true,
      clientFix: expect.stringContaining("não aceitamos"),
    });
  });
});

describe("the sentences of a drawn page (E64)", () => {
  const drawn = (texts: Record<string, string>, userEditedFields: string[] = []) => {
    const config = fixture();
    return {
      ...config,
      schemaVersion: "1.3",
      pages: [],
      drawing: { texts, pages: {} },
      ai: { ...config.ai, userEditedFields },
    } as unknown as Parameters<typeof checkGates>[0];
  };

  it("are read like any other text", () => {
    const ours = drawn({ opening: "Aposte no bingo da padaria." });
    expect(checkGates(ours, drawn({}))[0]).toMatchObject({
      check: "blocked-topic",
      fix: { type: "rewrite-copy" },
    });
  });

  it("go back to the client when the client wrote them", () => {
    const theirs = drawn({ opening: "Aposte no bingo da padaria." }, ["drawing.texts.opening"]);
    expect(checkGates(theirs, theirs)[0]?.clientFix).toBeTruthy();
  });
});
