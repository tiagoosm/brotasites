import { describe, expect, it } from "vitest";
import { MODEL_TASKS, modelIdFor, modelsFromEnv, SimulatedModelClient } from "../src/index.js";

const live = { AI_MODE: "live", ANTHROPIC_API_KEY: "k" };

describe("modelIdFor", () => {
  it("reads the task's own variable, else AI_MODEL_ID", () => {
    expect(modelIdFor("copy", { AI_MODEL_ID: "a", AI_MODEL_COPY: "b" })).toBe("b");
    expect(modelIdFor("critic_first", { AI_MODEL_ID: "a", AI_MODEL_CRITIC_FIRST: "c" })).toBe("c");
    expect(modelIdFor("repair", { AI_MODEL_ID: "a" })).toBe("a");
  });

  it("treats a blank task variable as unset", () => {
    expect(modelIdFor("copy", { AI_MODEL_ID: "a", AI_MODEL_COPY: "  " })).toBe("a");
    expect(modelIdFor("copy", { AI_MODEL_ID: " ", AI_MODEL_COPY: "" })).toBeUndefined();
  });
});

describe("modelsFromEnv", () => {
  it("has the ten tasks", () => {
    expect(MODEL_TASKS).toEqual([
      "brief",
      "directions",
      "copy",
      "assets",
      "classify",
      "critic_first",
      "critic_final",
      "compliance",
      "repair",
      "logo_style",
    ]);
  });

  it("is simulated by default", () => {
    const models = modelsFromEnv({});
    for (const task of MODEL_TASKS) expect(models[task]).toBeInstanceOf(SimulatedModelClient);
  });

  it("shares one client per model id", () => {
    const models = modelsFromEnv({ ...live, AI_MODEL_ID: "claude-opus-5-5" });
    for (const task of MODEL_TASKS) {
      expect(models[task].modelId).toBe("claude-opus-5-5");
      expect(models[task]).toBe(models.directions);
    }
  });

  it("gives a task its own model when its variable is set", () => {
    const models = modelsFromEnv({
      ...live,
      AI_MODEL_ID: "claude-opus-5-5",
      AI_MODEL_REPAIR: "claude-haiku-5-5",
      AI_MODEL_CRITIC_FIRST: "claude-haiku-5-5",
    });
    expect(models.repair.modelId).toBe("claude-haiku-5-5");
    expect(models.repair).toBe(models.critic_first);
    expect(models.copy.modelId).toBe("claude-opus-5-5");
  });

  it("needs a model for every task in live mode", () => {
    expect(() => modelsFromEnv({ ...live, AI_MODEL_COPY: "claude-sonnet-5-5" })).toThrow(
      /AI_MODEL_ID/,
    );
    const all = Object.fromEntries(
      MODEL_TASKS.map((task) => [`AI_MODEL_${task.toUpperCase()}`, "claude-sonnet-5-5"]),
    );
    expect(modelsFromEnv({ ...live, ...all }).brief.modelId).toBe("claude-sonnet-5-5");
  });
});
