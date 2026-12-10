import { variants } from "@brotasites/catalog";
import { choiceOf, drawDirections, MemoryRegistry } from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import { engineInputOf } from "../src/evals/businesses.js";
import {
  AiDirector,
  compositionOf,
  defaultLimits,
  engineBrief,
  MemoryCache,
  MemoryUsageStore,
  ScriptedModelClient,
  SpendingGuard,
} from "../src/index.js";
import { config, padaria } from "./helpers.js";

// E56: each call goes to its task's model and is metered under that task.

const input = engineInputOf(padaria);
const caller = { siteId: "s1", accountId: "a1" };
const composition = () =>
  JSON.stringify(
    compositionOf(drawDirections({ ...input, name: "outro" }, variants).directions.map(choiceOf)),
  );

function director(models: Record<string, ScriptedModelClient>, cache = new MemoryCache()) {
  const store = new MemoryUsageStore();
  const ai = new AiDirector({
    model: new ScriptedModelClient([], "default"),
    models,
    registry: new MemoryRegistry(),
    guard: new SpendingGuard(store),
    cache,
  });
  return { ai, store };
}

describe("model per task", () => {
  it("asks the directions model for the directions", async () => {
    const directions = new ScriptedModelClient([composition()], "claude-opus-5-5");
    const copy = new ScriptedModelClient([], "claude-sonnet-5-5");
    const { ai, store } = director({ directions, copy });
    await ai.generateDirections({ siteId: "s1", accountId: "a1", input });
    expect(directions.requests).toHaveLength(1);
    expect(copy.requests).toHaveLength(0);
    expect(store.calls[0]).toMatchObject({ task: "directions", model: "claude-opus-5-5" });
  });

  it("sends the catalog as cached reference, not in the client's turn (E56)", async () => {
    const directions = new ScriptedModelClient([composition()], "claude-opus-5-5");
    const { ai } = director({ directions });
    await ai.generateDirections({ siteId: "s1", accountId: "a1", input });
    const [request] = directions.requests;
    expect(request?.reference).toContain("<catalog>");
    expect(request?.prompt).not.toContain("<catalog>");
    expect(request?.prompt).toContain(input.name);
  });

  it("asks the copy model for copy and the repair model for copy with notes", async () => {
    const copy = new ScriptedModelClient(["{}", "{}"], "claude-sonnet-5-5");
    const repair = new ScriptedModelClient(["{}", "{}"], "claude-haiku-5-5");
    const { ai, store } = director({ copy, repair });
    await ai.writeCopy(config(), caller);
    expect(copy.requests.length).toBeGreaterThan(0);
    expect(repair.requests).toHaveLength(0);
    await ai.writeCopy(config(), caller, { notes: ["Encurtar o título."] });
    expect(repair.requests.length).toBeGreaterThan(0);
    const byTask = store.calls.map((call) => [call.task, call.model]);
    expect(byTask).toContainEqual(["copy", "claude-sonnet-5-5"]);
    expect(byTask).toContainEqual(["repair", "claude-haiku-5-5"]);
  });

  it("falls back to the default model for a task without its own", async () => {
    const store = new MemoryUsageStore();
    const model = new ScriptedModelClient(
      [JSON.stringify(engineBrief(input)), composition()],
      "claude-opus-5-5",
    );
    const ai = new AiDirector({
      model,
      models: { copy: new ScriptedModelClient([], "claude-sonnet-5-5") },
      registry: new MemoryRegistry(),
      guard: new SpendingGuard(store),
    });
    await ai.generateDirections({ siteId: "s1", accountId: "a1", input });
    // The brief and the directions have no model of their own here: both use the default.
    expect(model.requests.map((request) => request.task)).toEqual(["brief", "art-director"]);
  });

  it("never serves one model's cached directions to another", async () => {
    const cache = new MemoryCache();
    const first = new ScriptedModelClient([composition()], "claude-opus-5-5");
    await director({ directions: first }, cache).ai.generateDirections({
      siteId: "s1",
      input,
    });
    const second = new ScriptedModelClient([composition()], "claude-sonnet-5-5");
    await director({ directions: second }, cache).ai.generateDirections({
      siteId: "s2",
      input,
    });
    expect(second.requests).toHaveLength(1);
  });
});

describe("per-site ceiling in the director (E56)", () => {
  it("gives the engine's directions, with the reason, once the site reached the ceiling", async () => {
    const store = new MemoryUsageStore();
    const model = new ScriptedModelClient([composition()], "claude-opus-5-5");
    const events: { type: string; reason?: string }[] = [];
    const ai = new AiDirector({
      model,
      registry: new MemoryRegistry(),
      guard: new SpendingGuard(store, { ...defaultLimits, maxCostPerSiteUsd: 2 }),
      onEvent: (event) => events.push(event),
    });
    await ai.logCall({
      task: "copy",
      model: "claude-opus-5-5",
      usage: { inputTokens: 0, outputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0 },
      costUsd: 2.1,
      ...caller,
    });
    const result = await ai.generateDirections({ siteId: "s1", accountId: "a1", input });
    expect(result.source).toBe("engine");
    expect(result.directions).toHaveLength(3);
    expect(model.requests).toHaveLength(0);
    expect(events.find((event) => event.type === "fallback")?.reason).toMatch(/teto de custo/);
  });
});
