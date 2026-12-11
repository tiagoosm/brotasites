import { describe, expect, it } from "vitest";
import { pageText, SimulatedReviewerAgent } from "../src/index.js";
import { cleanHtml, fixture } from "./helpers.js";

const input = (change?: (config: ReturnType<typeof fixture>) => void) => {
  const config = fixture();
  change?.(config);
  return {
    config,
    form: fixture(),
    html: cleanHtml,
    screenshots: [{ width: 360, path: "/", png: Buffer.from("png") }],
  };
};

describe("SimulatedReviewerAgent", () => {
  it("finds nothing in the fixture", async () => {
    expect((await new SimulatedReviewerAgent().review(input())).findings).toEqual([]);
  });

  it("leaves invented facts to the gates and scores the page (E56 PR 3)", async () => {
    const clean = await new SimulatedReviewerAgent().review(input());
    expect(clean.score).toBe(100);
    const result = await new SimulatedReviewerAgent().review(
      input((config) => {
        const hero = config.sections.find((s) => s.id === "hero");
        if (hero?.id === "hero") hero.content.subtitle = "Mais de 10 mil clientes desde 1985";
        const sobre = config.sections.find((s) => s.id === "sobre");
        const faq = config.sections.find((s) => s.id === "faq");
        if (sobre?.id === "sobre" && faq?.id === "faq") faq.content.title = sobre.content.title;
      }),
    );
    expect(result.findings.map((f) => f.check)).toEqual(["agent:repetition"]);
    expect(result.score).toBe(90);
  });
});

describe("pageText", () => {
  it("keeps the visible text with the section marks and drops scripts", () => {
    const text = pageText(cleanHtml);
    expect(text).toContain("[seção abertura]");
    expect(text).toContain("Pão quentinho");
    expect(text).not.toContain("Bakery");
  });
});
