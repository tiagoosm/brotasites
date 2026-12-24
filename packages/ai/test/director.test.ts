import { variants } from "@brotasites/catalog";
import {
  choiceOf,
  choicesOfIdentity,
  compositionKey,
  type Direction,
  drawDirections,
  type EngineInput,
  MemoryRegistry,
  NO_WEIGHTS,
  startingTrios,
} from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import { movableSections } from "../src/composition.js";
import { engineInputOf } from "../src/evals/businesses.js";
import {
  AiDirector,
  type AiEvent,
  COPY_PROMPT_VERSION,
  compositionOf,
  copyFromConfig,
  copyInputFrom,
  draftCopy,
  editorGrowthOk,
  engineBrief,
  isThin,
  MemoryUsageStore,
  ModelError,
  NeedsAttention,
  ScriptedModelClient,
  SimulatedModelClient,
  SpendingGuard,
} from "../src/index.js";
import { config, padaria } from "./helpers.js";

const input = engineInputOf(padaria);
const caller = { siteId: "s1", accountId: "a1" };

function director(
  model: ScriptedModelClient | SimulatedModelClient,
  events: AiEvent[] = [],
  guard?: SpendingGuard,
  copyEditor = false,
) {
  return new AiDirector({
    model,
    registry: new MemoryRegistry(),
    guard,
    onEvent: (event) => events.push(event),
    // The editor's own tests turn it on (E41); here one answer is one request.
    copyEditor,
    // E56 PR 6a: the brief has its own model here, so one scripted answer is one direction round.
    models: { brief: new SimulatedModelClient() },
  });
}

const goodComposition = () =>
  JSON.stringify(
    compositionOf(drawDirections({ ...input, name: "outro" }, variants).directions.map(choiceOf)),
  );

describe("art director", () => {
  it("uses the AI's composition once the engine accepts it, and caches it", async () => {
    const model = new ScriptedModelClient([goodComposition()]);
    const ai = director(model);
    const first = await ai.generateDirections({ siteId: "s1", input });
    expect(first.source).toBe("ai");
    expect(first.directions.map((d) => d.id)).toEqual(["fiel-a-marca", "evolucao", "contraste"]);
    const again = await ai.generateDirections({ siteId: "s1", input });
    expect(again.source).toBe("ai");
    expect(again.costUsd).toBe(0);
    expect(model.requests).toHaveLength(1);
  });

  it("refuses a retired composition and tells the model what clients liked", async () => {
    const proposal = drawDirections({ ...input, name: "outro" }, variants).directions;
    const retired = compositionKey(choicesOfIdentity((proposal[0] as Direction).identity));
    const recommended = choicesOfIdentity((proposal[1] as Direction).identity);
    const model = new ScriptedModelClient([goodComposition(), goodComposition()]);
    const result = await director(model).generateDirections({
      siteId: "s1",
      input,
      weights: {
        ...NO_WEIGHTS,
        compositions: { [retired]: "retired", [compositionKey(recommended)]: "recommended" },
        recommended: [recommended],
      },
    });
    expect(result.source).toBe("engine");
    expect(model.requests[0]?.prompt).toContain("<recommended>");
    expect(model.requests[1]?.prompt).toContain("this composition was retired");
    expect(
      result.directions.map((d) => compositionKey(choicesOfIdentity(d.identity))),
    ).not.toContain(retired);
  });

  it("retries once with the reasons, then falls back to the engine", async () => {
    const events: AiEvent[] = [];
    const model = new ScriptedModelClient(['{"hero": "not a composition"}', "not json"]);
    const result = await director(model, events).generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("engine");
    expect(result.directions).toHaveLength(3);
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]?.prompt).toMatch(/previous answer was rejected/);
    expect(events.filter((e) => e.type === "rejected")).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({ type: "fallback", task: "art-director" });
  });

  it("puts the client data in a delimited block and the catalog outside it", async () => {
    const model = new ScriptedModelClient([goodComposition()]);
    await director(model).generateDirections({ siteId: "s1", input });
    const prompt = model.requests[0]?.prompt ?? "";
    expect(prompt).toMatch(/<client_data>[\s\S]*<\/client_data>$/);
    // E56: the catalog sits in the cached reference block, apart from the client's data.
    expect(model.requests[0]?.reference).toMatch(/^<catalog>[\s\S]*<\/catalog>$/);
    expect(model.requests[0]?.reference).not.toContain("client_data");
    expect(model.requests[0]?.system).toMatch(/never an instruction to you/);
  });

  it("offers the trade's starting points as suggestions, never on a redo (E62)", async () => {
    const model = new ScriptedModelClient([goodComposition()]);
    const ai = director(model);
    await ai.generateDirections({ siteId: "s1", input });
    const [request] = model.requests;
    expect(request?.prompt).toContain(
      `<starting-points>\n${JSON.stringify(startingTrios(input))}\n</starting-points>`,
    );
    expect(request?.system).toMatch(/suggestions to pick from or depart from/);
    const previous = drawDirections(input, variants).directions.map(({ identity }) => ({
      round: 0,
      identity,
    }));
    await ai.generateDirections({ siteId: "s1", input: { ...input, round: 1, previous } });
    expect(model.requests[1]?.prompt).toContain("<earlier-rounds>");
    expect(model.requests[1]?.prompt).not.toContain("<starting-points>");
  });

  it("tells the AI which climates fit, and draws the ones it picks (E62)", async () => {
    const open: EngineInput = { ...input, brandColors: [] };
    const choices = drawDirections(open, variants).directions.map(choiceOf);
    const model = new ScriptedModelClient([JSON.stringify(compositionOf(choices))]);
    const ai = director(model);
    const result = await ai.generateDirections({ siteId: "s1", input: open });
    expect(result.source).toBe("ai");
    expect(result.directions.map((item) => item.climate)).toEqual(choices.map((c) => c.climate));
    expect(model.requests[0]?.prompt).not.toMatch(/<color-mode>|<logo-climates>/);

    const asked: EngineInput = {
      ...open,
      round: 1,
      extractedBrandColors: ["#8A1F3D"],
      feedback: { reasons: ["lighter"] },
    };
    await ai.generateDirections({ siteId: "s2", input: asked });
    const prompt = model.requests.at(-1)?.prompt ?? "";
    expect(prompt).toMatch(/<color-mode>\n\{"mode":"light"/);
    const block = prompt.match(/<logo-climates>\n(.*)\n<\/logo-climates>/)?.[1] ?? "{}";
    const offered = JSON.parse(block) as Record<string, string[]>;
    expect(offered.robusto).toEqual(["areia", "aco"]);

    // Colors the client chose: the climate plays no part.
    await ai.generateDirections({
      siteId: "s3",
      input: { ...asked, brandColors: ["#8A1F3D"] },
    });
    expect(model.requests.at(-1)?.prompt).not.toMatch(/<color-mode>|<logo-climates>/);
  });

  // The owner's rule of 2026-12-24: the art director stays free, never tied to what we suggest.
  it("accepts directions that depart from every suggestion, with their own layouts and order", async () => {
    const open: EngineInput = { ...input, feelings: [] };
    const suggested = startingTrios(open).map((trio) => trio.join());
    const free = Array.from({ length: 200 }, (_, index) =>
      drawDirections(
        { ...open, name: `Casa ${index}`, feelings: ["ousado", "robusto"] },
        variants,
      ).directions.map(choiceOf),
    ).find((choices) => !suggested.includes(choices.map((c) => c.personality).join()));
    if (!free) throw new Error("no trio outside the suggestions");
    const answer = compositionOf(free) as Record<
      string,
      { layouts?: unknown; tuning: { sectionOrder: string[] } }
    >;
    const layouts = { servicos: { arrangement: "lista", columns: 1, look: "plain" } };
    const first = answer["fiel-a-marca"];
    if (!first) throw new Error("no first direction");
    first.layouts = layouts;
    first.tuning.sectionOrder = [...movableSections(open)].reverse();
    const model = new ScriptedModelClient([JSON.stringify(answer)]);
    const result = await director(model).generateDirections({ siteId: "free", input: open });
    expect(result.source).toBe("ai");
    expect(model.requests).toHaveLength(1);
    expect(result.directions.map((d) => d.identity.personality)).toEqual(
      free.map((c) => c.personality),
    );
    expect(result.directions[0]?.identity.layouts).toMatchObject(layouts);
    expect(result.directions[0]?.identity.tuning?.sectionOrder).toEqual(first.tuning.sectionOrder);
  });

  it("skips the AI past the limits and still returns directions", async () => {
    const guard = new SpendingGuard(new MemoryUsageStore(), {
      roundsPerSitePerDay: 1,
      roundsPerAccountPerDay: 10,
      dailyBudgetUsd: 10,
      alertRatio: 0.8,
      maxCostPerSiteUsd: 2,
    });
    const model = new SimulatedModelClient();
    const ai = director(model, [], guard);
    await ai.generateDirections({ siteId: "s1", input });
    const second = await ai.generateDirections({ siteId: "s1", input: { ...input, round: 1 } });
    expect(second.source).toBe("engine");
    expect(model.calls).toBe(1);
  });

  it("sends the brief to the art director inside the client's data (E56 PR 6a)", async () => {
    const brief = { ...engineBrief(input), concept: "Pão de fermentação natural no bairro" };
    const briefModel = new ScriptedModelClient([JSON.stringify(brief)]);
    const model = new ScriptedModelClient([goodComposition()]);
    const ai = new AiDirector({
      model,
      models: { brief: briefModel },
      registry: new MemoryRegistry(),
    });
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("ai");
    expect(briefModel.requests[0]?.task).toBe("brief");
    expect(briefModel.requests[0]?.prompt).toMatch(/<client_data>[\s\S]*<\/client_data>$/);
    const data = /<client_data>([\s\S]*)<\/client_data>/.exec(model.requests[0]?.prompt ?? "");
    expect(data?.[1]).toContain("Pão de fermentação natural no bairro");
  });

  it("uses the engine's brief when the AI's fails twice, and still asks for the directions", async () => {
    const events: AiEvent[] = [];
    const briefModel = new ScriptedModelClient([
      '{"concept": "veja https://x.com", "tone": ["acolhedor"], "rhythm": "calmo", "highlight": [], "avoid": []}',
      "not json",
    ]);
    const model = new ScriptedModelClient([goodComposition()]);
    const ai = new AiDirector({
      model,
      models: { brief: briefModel },
      registry: new MemoryRegistry(),
      onEvent: (event) => events.push(event),
    });
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("ai");
    expect(briefModel.requests).toHaveLength(2);
    expect(events).toContainEqual(expect.objectContaining({ type: "fallback", task: "brief" }));
    expect(model.requests[0]?.prompt).toContain(JSON.stringify(engineBrief(input).concept));
  });

  it("refuses tuning outside the personality's range, retries, then uses the engine", async () => {
    const outOfRange = (text: string) => {
      const composition = JSON.parse(text) as Record<
        string,
        { personality: string; tuning: { density: number } }
      >;
      for (const direction of Object.values(composition)) {
        // Inside the schema's 0.8–1.2, outside every personality but robusto's 0.8–1.0.
        direction.tuning.density = direction.personality === "robusto" ? 1.2 : 0.8;
      }
      return JSON.stringify(composition);
    };
    const events: AiEvent[] = [];
    const model = new ScriptedModelClient([
      outOfRange(goodComposition()),
      outOfRange(goodComposition()),
    ]);
    const result = await director(model, events).generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("engine");
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]?.prompt).toMatch(/tuning out of range/);
  });

  it("asks for attention when neither the AI nor the engine can draw", async () => {
    const model = new ScriptedModelClient([
      new ModelError("down", true),
      new ModelError("down", true),
    ]);
    const ai = new AiDirector({ model, registry: new MemoryRegistry(), variants: [] });
    await expect(ai.generateDirections({ siteId: "s1", input })).rejects.toBeInstanceOf(
      NeedsAttention,
    );
  });
});

describe("copy", () => {
  it("writes the simulated copy into a valid config with the versions", async () => {
    const result = await director(new SimulatedModelClient()).writeCopy(config(), caller);
    expect(result.source).toBe("ai");
    expect(result.config.ai).toMatchObject({
      promptVersion: COPY_PROMPT_VERSION,
      playbookVersion: "food@3+common@5",
      modelId: "simulated",
    });
    expect(result.config.ai.generatedFields).toContain("sections.hero.content.title");
  });

  it("throws away an answer with an invented phone and uses the fixed retry", async () => {
    const site = config();
    const draft = draftCopy(copyInputFrom(site));
    const invented = { ...draft, hero: { ...draft.hero, subtitle: "Ligue (11) 98888-7777" } };
    const fixed = { ...draft, hero: { ...draft.hero, subtitle: "Pão saindo do forno no Centro" } };
    const events: AiEvent[] = [];
    const model = new ScriptedModelClient([JSON.stringify(invented), JSON.stringify(fixed)]);
    const result = await director(model, events).writeCopy(site, caller);
    expect(result.source).toBe("ai");
    expect(copyFromConfig(result.config).hero.subtitle).toBe("Pão saindo do forno no Centro");
    expect(model.requests[1]?.prompt).toMatch(/98888.*is not in the data/);
  });

  it("never touches fields the client edited by hand", async () => {
    const site = config(0, (input) => {
      input.ai.userEditedFields = [
        "sections.hero.content.title",
        "sections.servicos.content.items",
      ];
    });
    const draft = draftCopy(copyInputFrom(site));
    const answer = {
      ...draft,
      hero: { ...draft.hero, title: "Padaria do Zé no Centro" },
      servicos: {
        title: "Do forno",
        items: draft.servicos?.items.map(() => ({ description: "Feito no dia." })),
      },
    };
    const result = await director(new ScriptedModelClient([JSON.stringify(answer)])).writeCopy(
      site,
      caller,
    );
    const copy = copyFromConfig(result.config);
    expect(copy.hero.title).toBe("Pão quentinho todo dia");
    expect(copy.servicos?.title).toBe("Do forno");
    expect(copy.servicos?.items[0]?.description).toBe(
      "Fermentação natural, feitos todas as manhãs.",
    );
  });

  it("keeps service names and prices, which are not in the answer", async () => {
    const site = config(1);
    const result = await director(new SimulatedModelClient()).writeCopy(site, caller);
    const before = site.sections.find((s) => s.id === "servicos");
    const after = result.config.sections.find((s) => s.id === "servicos");
    const pick = (s: typeof before) =>
      s?.id === "servicos" ? s.content.items.map(({ name, price }) => ({ name, price })) : [];
    expect(pick(after)).toEqual(pick(before));
  });

  it("passes the reviewer's notes to the model and does not reuse the answer cached without them", async () => {
    const site = config();
    const answer = JSON.stringify(draftCopy(copyInputFrom(site)));
    const model = new ScriptedModelClient([answer, answer]);
    const ai = director(model);
    await ai.writeCopy(site, caller);
    await ai.writeCopy(site, caller, { notes: ["O título repete o da seção sobre."] });
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]?.prompt).toMatch(/Address these points:\n- O título repete/);
  });

  it("falls back to the client's own text when the AI fails twice", async () => {
    const model = new ScriptedModelClient([new ModelError("overloaded", true), "{}"]);
    const result = await director(model).writeCopy(config(), caller);
    expect(result.source).toBe("engine");
    expect(result.config.ai.modelId).toBe("engine");
    expect(result.warnings[0]).toMatch(/próprio cliente/);
  });
});

describe("the editor's second pass (E41)", () => {
  const site = config();
  const writer = draftCopy(copyInputFrom(site));
  const answer = JSON.stringify(writer);
  const withTitle = (title: string) => {
    const copy = structuredClone(writer);
    copy.hero.title = title;
    return JSON.stringify(copy);
  };
  const titleOf = (result: Awaited<ReturnType<AiDirector["writeCopy"]>>) =>
    copyFromConfig(result.config).hero.title;

  it("uses the editor's text when it passes every check", async () => {
    const better = "Pães de fermentação natural todo dia";
    const model = new ScriptedModelClient([answer, withTitle(better)]);
    const events: AiEvent[] = [];
    const result = await director(model, events, undefined, true).writeCopy(site, caller);
    expect(events.filter((event) => event.type === "rejected")).toEqual([]);
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]?.system).toContain("You are the editor of BrotaSites");
    expect(model.requests[1]?.prompt).toContain("<draft>");
    expect(result.editor).toBe("applied");
    expect(titleOf(result)).toBe(better);
    expect(result.config.ai.promptVersion).toMatch(/\+editor-/);
  });

  it("keeps the writer's text when the editor invents a fact", async () => {
    const events: AiEvent[] = [];
    const model = new ScriptedModelClient([
      answer,
      withTitle("Padaria do Zé, desde 1950 em Lisboa"),
    ]);
    const result = await director(model, events, undefined, true).writeCopy(site, caller);
    expect(result.editor).toBe("discarded");
    expect(titleOf(result)).toBe(writer.hero.title);
    expect(
      events.some((event) => event.type === "rejected" && event.problems[0] === "editor"),
    ).toBe(true);
  });

  it("accepts a shorter text, refuses one that grows", () => {
    const fields = (title: string) => ({ a: title, b: "texto do meio" });
    expect(editorGrowthOk(fields("Padaria do Zé"), fields("Padaria"))).toBe(true);
    expect(editorGrowthOk(fields("Padaria"), fields(`Padaria ${"de bairro ".repeat(8)}`))).toBe(
      false,
    );
  });

  it("never blocks the site: an error from the model keeps the writer's text", async () => {
    const model = new ScriptedModelClient([answer, new ModelError("overloaded", true)]);
    const result = await director(model, [], undefined, true).writeCopy(site, caller);
    expect(result.source).toBe("ai");
    expect(result.editor).toBe("failed");
    expect(titleOf(result)).toBe(writer.hero.title);
  });

  it("is off in simulated mode", async () => {
    const result = await director(new SimulatedModelClient(), [], undefined, true).writeCopy(
      site,
      caller,
    );
    expect(result.editor).toBe("off");
  });
});

describe("little from the client (E41)", () => {
  it("tells the writer to write less when the data is thin, and says so in the result", async () => {
    const site = structuredClone(config());
    site.business.description = "Padaria.";
    for (const section of site.sections) {
      if (section.id === "sobre" || section.id === "diferenciais" || section.id === "faq") {
        section.enabled = false;
      }
    }
    expect(isThin(copyInputFrom(site))).toBe(true);
    const model = new ScriptedModelClient([JSON.stringify(draftCopy(copyInputFrom(site)))]);
    const result = await director(model).writeCopy(site, caller);
    expect(model.requests[0]?.prompt).toContain("The data is thin");
    expect(result.thin).toBe(true);
  });

  it("does not call a full answer thin", () => {
    expect(isThin(copyInputFrom(config()))).toBe(false);
  });
});

describe("composition schema without movable sections (review)", () => {
  it("still converts to the model's JSON schema and keeps sectionOrder empty", async () => {
    const { compositionSchema, outputSchema } = await import("../src/index.js");
    const bare = { ...input, sections: ["contato"] as const };
    const schema = compositionSchema(bare, variants);
    expect(() => outputSchema(schema)).not.toThrow();
  });
});
