import { describe, expect, it } from "vitest";
import { type FormDraft, families, formToSiteConfig, photoIdeas } from "../../src/v1.2/index.js";

const about = (business: Partial<NonNullable<FormDraft["business"]>>) => {
  const config = formToSiteConfig({
    business: { name: "Loja Lima", category: "outro", city: "Lavras", state: "MG", ...business },
    sections: ["sobre"],
    contact: { whatsapp: "5535999990000" },
  });
  const section = config.sections.find((item) => item.id === "sobre");
  return section?.id === "sobre" ? section.content.text : "";
};

describe("the story answers in the about text (E64)", () => {
  it("says what a short answer means, and keeps a whole sentence as written", () => {
    expect(
      about({
        story: {
          bestseller: "Pão de queijo",
          praise: "o atendimento",
          space: "Varanda com mesas",
          unique: "A gente usa a mesma receita da minha avó",
        },
      }),
    ).toBe(
      "A gente usa a mesma receita da minha avó. Os clientes elogiam: o atendimento. O lugar: Varanda com mesas. O mais pedido: Pão de queijo.",
    );
  });

  it("never becomes a testimonial", () => {
    const config = formToSiteConfig({
      business: { name: "Loja Lima", category: "outro", story: { praise: "o atendimento" } },
      sections: ["sobre", "depoimentos"],
    });
    const section = config.sections.find((item) => item.id === "depoimentos");
    expect(JSON.stringify(section?.content ?? {})).not.toContain("atendimento");
  });

  it("cuts a long text at a whole sentence", () => {
    const answer = "Frase com começo, meio e fim que conta um pedaço da história. "
      .repeat(3)
      .trim();
    const text = about({
      description: `${"Descrição ".repeat(40).trim()}.`,
      story: { origin: answer, unique: answer, praise: answer },
    });
    expect(text.length).toBeLessThanOrEqual(800);
    expect(text).toMatch(/história\.$/);
  });

  it("has photo ideas for every family", () => {
    for (const family of families) expect(photoIdeas[family].length).toBeGreaterThan(30);
  });
});
