import {
  AiDirector,
  type ModelClient,
  ScriptedModelClient,
  SimulatedModelClient,
} from "@brotasites/ai";
import { MemoryRegistry } from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import { MemoryCategoryRequests, runCategoryClassify } from "../src/category-classify.js";

function setup(model: ModelClient = new SimulatedModelClient()) {
  const requests = new MemoryCategoryRequests();
  const ai = new AiDirector({ model, registry: new MemoryRegistry() });
  return { requests, ai };
}

describe("category-classify (E56)", () => {
  it("writes the classification of a pending request", async () => {
    const deps = setup();
    const id = deps.requests.add({ text: "Aulas de muay thai", siteId: "s1", accountId: "a1" });
    const result = await runCategoryClassify(deps, id);
    expect(result).toMatchObject({ status: "found", categoryId: "muay-thai", family: "education" });
    expect(deps.requests.get(id)).toMatchObject({ status: "done", result });
  });

  it("blocks without calling the model", async () => {
    const model = new ScriptedModelClient([]);
    const deps = setup(model);
    const id = deps.requests.add({ text: "Venda de vapes", siteId: "s1", accountId: "a1" });
    expect(await runCategoryClassify(deps, id)).toMatchObject({ status: "blocked" });
    expect(model.requests).toHaveLength(0);
  });

  it("answers with the search, without the model, when the site is gone", async () => {
    const model = new ScriptedModelClient([]);
    const deps = setup(model);
    const id = deps.requests.add({ text: "Escolinha de futebol", siteId: null, accountId: "a1" });
    expect(await runCategoryClassify(deps, id)).toMatchObject({
      status: "found",
      categoryId: "escolinha-futebol",
      source: "search",
    });
    expect(model.requests).toHaveLength(0);
  });

  it("does nothing for a request that is gone or already answered", async () => {
    const deps = setup();
    expect(await runCategoryClassify(deps, "missing")).toBeNull();
    const id = deps.requests.add({ text: "Padaria", siteId: "s1", accountId: "a1" });
    await deps.requests.finish(id, { status: "unknown" });
    expect(await runCategoryClassify(deps, id)).toBeNull();
    expect(deps.requests.get(id)?.result).toEqual({ status: "unknown" });
  });
});
