import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { limits } from "@/config/limits";
import { pricing } from "@/config/pricing";
import { type LegalBlock, termsSections, termsSectionsFor } from "./legal";

function priceTexts(domainAutomated: boolean): string {
  const section = termsSectionsFor(domainAutomated).find((item) => item.id === "preco");
  if (!section) throw new Error("no preco section");
  return section.blocks
    .flatMap((block: LegalBlock) => (typeof block === "string" ? [block] : block.list))
    .join("\n");
}

describe("terms (E54)", () => {
  it("describes the renewal as a yearly one-time payment with its window and grace", () => {
    const text = priceTexts(false);
    expect(text).toContain("pagamento único por ano");
    expect(text).toContain("não é assinatura");
    expect(text).toContain(`${limits.renewal.opensDaysBefore} dias antes do fim`);
    expect(text).toContain(`carência de ${limits.renewal.graceDays} dias`);
    expect(text).not.toContain("Se não houver renovação, o site sai do ar;");
  });

  it("gives the guarantee on a renewal too, and says a renewed domain is not undone", () => {
    const text = priceTexts(true);
    expect(text).toContain(`em até ${pricing.guaranteeDays} dias depois de pagar uma renovação`);
    expect(text).toContain("o domínio já renovado no registrador não volta");
  });

  it("withdraws a renewal on the site's page, not only by email (E55)", () => {
    const text = priceTexts(false);
    expect(text).toContain("“Desistir da renovação”, na página do site");
  });

  it("with the managed domain on, says BrotaSites registers it in its name after the guarantee", () => {
    const text = priceTexts(true);
    expect(text).toContain("registrado em nome do BrotaSites");
    expect(text).toContain(`depois dos ${pricing.guaranteeDays} dias de garantia`);
    expect(text).not.toContain("não vende nem registra");
    // E59: nobody connects a domain of their own any more.
    expect(text).not.toMatch(/conectar um domínio/);
  });

  it("with the managed domain off, promises no domain (E59)", () => {
    const text = priceTexts(false);
    expect(text).toContain("O site fica no endereço seunegocio.");
    expect(text).not.toContain("registrado em nome do BrotaSites");
  });

  it("says the renewal closes when the grace ends", () => {
    expect(priceTexts(false)).toContain("Depois da carência, não é mais possível renovar");
  });

  it("with the managed domain on, says it is let go when the hosting is not renewed", () => {
    expect(priceTexts(true)).toContain("Sem renovação da hospedagem, o domínio não é renovado");
  });

  it("says the copy in grace only in the plans with a copy", () => {
    expect(priceTexts(false)).toContain("nos planos com cópia, você pode baixá-la");
  });

  it("ties the no-refund rule to the publishing's guarantee, not the renewal's", () => {
    expect(priceTexts(false)).toContain(
      `Depois dos ${pricing.guaranteeDays} dias da publicação, excluir o site`,
    );
  });

  it("keeps termsSections as the text with the managed domain off", () => {
    expect(termsSections).toEqual(termsSectionsFor(false));
  });
});

describe("FAQ (E54)", () => {
  it("says a site without renewal stays online through the grace before it goes offline", async () => {
    const { faqGroupsFor } = await import("./faq");
    const text = faqGroupsFor(false)
      .flatMap((group) => group.items.map((item) => item.answer))
      .join("\n");
    expect(text).toContain(`fica ${limits.renewal.graceDays} dias em carência, ainda no ar`);
  });

  it("says a renewal can be withdrawn on the site's page too (E55)", async () => {
    const { faqGroupsFor } = await import("./faq");
    const text = faqGroupsFor(false)
      .flatMap((group) => group.items.map((item) => item.answer))
      .join("\n");
    expect(text).toContain("O mesmo vale para uma renovação, na página do site");
  });

  it("with the managed domain on, says it is registered in BrotaSites's name after the guarantee", async () => {
    const { faqGroupsFor } = await import("./faq");
    const text = faqGroupsFor(true)
      .flatMap((group) => group.items.map((item) => item.answer))
      .join("\n");
    expect(text).toContain(`em nome dele, depois dos ${pricing.guaranteeDays} dias de garantia`);
  });
});

// E59: the lawyer's review is still pending, but it is tracked in docs/legal-compliance.md and
// docs/owner-steps.md, never shown to a client.
describe("the pending legal review stays out of the pages", () => {
  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
    });

  it("no source file carries the mark or the draft notice", () => {
    const marked = sourceFiles(join(import.meta.dirname, "..")).filter((path) =>
      /revisão\s+jurídica|pode\s+mudar\s+antes\s+do\s+lançamento|Versão\s+2026-11-draft/i.test(
        readFileSync(path, "utf8"),
      ),
    );
    expect(marked).toEqual([]);
  });
});
