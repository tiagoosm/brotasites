import { MemoryRegistry } from "@brotasites/engine";
import {
  heroTextIssues,
  type SiteConfig13,
  siteConfig13Schema,
  withNameHero,
} from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { copyFromConfig, copyInputFrom, copySchema } from "../src/copy.js";
import { draftCopy } from "../src/draft.js";
import { AiDirector, ScriptedModelClient, SimulatedModelClient } from "../src/index.js";
import { playbookFor } from "../src/playbooks.js";
import { checkStyle, copiedExamples } from "../src/style.js";
import { config } from "./helpers.js";

// E57 PR 3: a compact 1.3 site gets hero copy within the limits (7 words, 48 characters; one
// sentence of 100). Sites without the marker keep the old limits.

const caller = { siteId: "s1", accountId: "a1" };

function compact(heroTitle?: string): SiteConfig13 {
  const twelve = config();
  const sections = twelve.sections.map((section) =>
    section.id === "hero" && heroTitle
      ? { ...section, content: { ...section.content, title: heroTitle } }
      : section,
  );
  return siteConfig13Schema.parse({
    ...twelve,
    schemaVersion: "1.3",
    design: { ...twelve.design, heroText: "compact" },
    sections,
    pages: [],
  });
}

const director = (model: ScriptedModelClient | SimulatedModelClient) =>
  new AiDirector({
    model,
    registry: new MemoryRegistry(),
    copyEditor: false,
    models: { brief: new SimulatedModelClient() },
  });

describe("an answer copied from a playbook example", () => {
  // The first quoted final call of food.md (config() is a bakery).
  const example = playbookFor("food").examples.find((text) => /^Diga /.test(text)) as string;
  const written = (title: string) => {
    const draft = draftCopy(copyInputFrom(compact()));
    return { ...draft, "cta-final": { ...draft["cta-final"], title } };
  };
  const finalTitle = (result: { config: unknown }) =>
    copyFromConfig(result.config as SiteConfig13)["cta-final"]?.title;

  it("is asked for again", async () => {
    const model = new ScriptedModelClient([
      JSON.stringify(written(example)),
      JSON.stringify(written("Encomende o bolo do seu jeito")),
    ]);
    const result = await director(model).writeCopy(compact(), caller);
    expect(finalTitle(result)).toBe("Encomende o bolo do seu jeito");
    expect(model.requests[1]?.prompt).toContain("example");
  });

  it("stays when the second answer is no good", async () => {
    const model = new ScriptedModelClient([JSON.stringify(written(example)), "not json"]);
    const result = await director(model).writeCopy(compact(), caller);
    expect(result.source).toBe("ai");
    expect(finalTitle(result)).toBe(example);
  });

  it("stays when the second answer still copies: better than no AI text", async () => {
    const model = new ScriptedModelClient([
      JSON.stringify(written(example)),
      JSON.stringify(written(example)),
    ]);
    const result = await director(model).writeCopy(compact(), caller);
    expect(result.source).toBe("ai");
    expect(finalTitle(result)).toBe(example);
  });
});

describe("copiedExamples", () => {
  const examples = ["das 8h às 18h", "Diga o sabor e o dia"];
  const title = "sections.cta-final.content.title";

  it("finds an example, whole or its start, in a title, a description or the final call", () => {
    expect(copiedExamples({ [title]: "Diga o sabor e" }, examples, [])).toHaveLength(1);
    expect(copiedExamples({ [title]: "Diga o sabor e o dia." }, examples, [])).toHaveLength(1);
    expect(copiedExamples({ [title]: "Diga o tamanho e o dia" }, examples, [])).toEqual([]);
  });

  it("leaves facts, search texts and the client's own words alone", () => {
    const faq = "sections.faq.content.items.0.answer";
    expect(copiedExamples({ [faq]: "Das 8h às 18h." }, examples, [])).toEqual([]);
    expect(copiedExamples({ "seo.title": "Diga o sabor e o dia" }, examples, [])).toEqual([]);
    const own = ["Peça já! Diga o sabor e o dia pelo WhatsApp."];
    expect(copiedExamples({ [title]: "Diga o sabor e o dia" }, examples, own)).toEqual([]);
  });
});

describe("compact hero copy", () => {
  const answer = (hero: { title: string; subtitle: string }) => ({
    ...draftCopy(copyInputFrom(compact())),
    hero: { ...hero, ctaLabel: "Pedir pelo WhatsApp" },
  });

  it("limits the answer schema for a compact site only", () => {
    const schema = copySchema(compact());
    expect(schema.safeParse(answer({ title: "x".repeat(49), subtitle: "" })).success).toBe(false);
    expect(
      schema.safeParse(answer({ title: "um dois três quatro cinco seis sete oito", subtitle: "" }))
        .success,
    ).toBe(false);
    expect(
      schema.safeParse(answer({ title: "Pão quentinho", subtitle: "a".repeat(101) })).success,
    ).toBe(false);
    expect(
      schema.safeParse(answer({ title: "Pão quentinho", subtitle: "No Centro." })).success,
    ).toBe(true);
    const old = copySchema(config());
    expect(
      old.safeParse(answer({ title: "x".repeat(80), subtitle: "a".repeat(200) })).success,
    ).toBe(true);
  });

  it("flags a hero with two sentences as a style problem", () => {
    const fields = {
      "sections.hero.content.title": "Pão quentinho",
      "sections.hero.content.subtitle": "Pães todo dia. Café também.",
    };
    const heroFields = Object.keys(fields);
    expect(
      checkStyle(fields, [], [], heroFields, { compactHero: true }).map((issue) => issue.kind),
    ).toContain("long-hero");
    expect(checkStyle(fields, [], [], heroFields).map((issue) => issue.kind)).not.toContain(
      "long-hero",
    );
  });

  it("keeps the engine's fallback text within the limits", () => {
    const input = copyInputFrom(compact());
    const long = {
      ...input,
      sections: { ...input.sections, hero: { ...input.sections.hero, title: undefined } },
      business: {
        ...input.business,
        tagline: "A padaria mais querida de todo o bairro do Centro antigo",
      },
    };
    expect(heroTextIssues(draftCopy(long).hero)).toEqual([]);
  });

  it("writes simulated copy that passes the limits", async () => {
    const result = await director(new SimulatedModelClient()).writeCopy(compact(), caller);
    expect(heroTextIssues(copyFromConfig(result.config).hero)).toEqual([]);
  });

  it("retries an answer over the limits with the reason", async () => {
    const site = compact();
    const over = answer({
      title: "Pão",
      subtitle: "Pães de fermentação natural no Centro. Café também.",
    });
    const fine = answer({
      title: "Pão quentinho no Centro",
      subtitle: "Fermentação natural todo dia.",
    });
    const model = new ScriptedModelClient([JSON.stringify(over), JSON.stringify(fine)]);
    const result = await director(model).writeCopy(site, caller);
    expect(copyFromConfig(result.config).hero.title).toBe("Pão quentinho no Centro");
    expect(model.requests[1]?.prompt).toMatch(/hero passes its limits/);
  });
});

// E58 PR 2: a name hero's text is the business name and a line of the client's facts, built by
// code. The copy step never writes it, and its hero is never judged as copy.
describe("name hero copy", () => {
  const named = () => withNameHero(compact());
  const heroText = (site: SiteConfig13) => {
    const hero = site.sections.find((section) => section.id === "hero");
    if (hero?.id !== "hero") throw new Error("no hero");
    return { title: hero.content.title, subtitle: hero.content.subtitle };
  };

  it("keeps the name and the line whatever the answer says", async () => {
    const site = named();
    const before = heroText(site);
    const answer = {
      ...draftCopy(copyInputFrom(site)),
      hero: { title: "O melhor pão", subtitle: "Feito com amor.", ctaLabel: "Pedir pelo WhatsApp" },
    };
    const model = new ScriptedModelClient([JSON.stringify(answer)]);
    const result = await director(model).writeCopy(site, caller);
    expect(heroText(result.config as SiteConfig13)).toEqual(before);
    expect(model.requests).toHaveLength(1);
  });

  it("does not refuse an answer over the compact limits, the hero being thrown away", () => {
    const site = named();
    const answer = {
      ...draftCopy(copyInputFrom(site)),
      hero: { title: "x".repeat(80), subtitle: "a".repeat(200), ctaLabel: "Pedir pelo WhatsApp" },
    };
    expect(copySchema(site).safeParse(answer).success).toBe(true);
  });

  it("does not judge the hero as generic copy", () => {
    const fields = { "seo.title": "Padaria" };
    expect(checkStyle(fields, [], ["fermentação"], [])).toEqual([]);
  });
});
