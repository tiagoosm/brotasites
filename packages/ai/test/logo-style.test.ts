import { MemoryRegistry } from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import {
  AiDirector,
  LOGO_HEADING_FONTS,
  logoStyleAnswerSchema,
  MemoryUsageStore,
  type ModelCall,
  ModelError,
  resolveLogoStyle,
  ScriptedModelClient,
  SimulatedModelClient,
  SpendingGuard,
} from "../src/index.js";

// E57 PR 2: logo_style reads the logo's letters and picks the closest library heading font.

const caller = { siteId: "site-1", accountId: "account-1" };
const logo = { png: Buffer.from("not really a png").toString("base64"), hash: "a".repeat(64) };

function director(model: ScriptedModelClient | SimulatedModelClient) {
  const calls: ModelCall[] = [];
  const guard = new SpendingGuard(new MemoryUsageStore());
  const original = guard.logCall.bind(guard);
  guard.logCall = async (call) => {
    calls.push(call);
    await original(call);
  };
  return { ai: new AiDirector({ model, registry: new MemoryRegistry(), guard }), calls };
}

const answer = (overrides: object = {}) =>
  JSON.stringify({
    hasText: true,
    letters: { class: "sans", weight: "bold", uppercase: true },
    fontId: "archivo",
    confidence: 0.86,
    reason: "Letras sem serifa, pesadas e em caixa alta.",
    ...overrides,
  });

describe("resolveLogoStyle", () => {
  it("keeps an answer whose font fits the letters", () => {
    const parsed = logoStyleAnswerSchema.parse(JSON.parse(answer()));
    expect(resolveLogoStyle(parsed)).toEqual({
      fontId: "archivo",
      confidence: 0.86,
      reason: "Letras sem serifa, pesadas e em caixa alta.",
      hasText: true,
    });
  });

  it("drops the confidence to 0 when the font does not fit the letters", () => {
    const parsed = logoStyleAnswerSchema.parse(
      JSON.parse(answer({ letters: { class: "script", weight: "regular", uppercase: false } })),
    );
    expect(resolveLogoStyle(parsed)?.confidence).toBe(0);
  });

  it("refuses a font outside the library", () => {
    expect(
      logoStyleAnswerSchema.safeParse(JSON.parse(answer({ fontId: "helvetica" }))).success,
    ).toBe(false);
    expect(LOGO_HEADING_FONTS).toContain("archivo");
  });
});

describe("AiDirector.logoStyle", () => {
  it("sends the logo as an image and logs one logo_style call", async () => {
    const model = new ScriptedModelClient([answer()], "claude-haiku-5-5");
    const { ai, calls } = director(model);
    const match = await ai.logoStyle({ ...logo, ...caller });
    expect(match?.fontId).toBe("archivo");
    expect(model.requests[0]?.images).toEqual([{ mediaType: "image/png", data: logo.png }]);
    expect(calls.map((call) => call.task)).toEqual(["logo_style"]);
  });

  it("the simulated model answers with a low confidence", async () => {
    const { ai } = director(new SimulatedModelClient());
    const match = await ai.logoStyle({ ...logo, ...caller });
    expect(match?.confidence).toBe(0.3);
  });

  it("asks once per logo: the same hash is a cache hit", async () => {
    const model = new ScriptedModelClient([answer()], "claude-haiku-5-5");
    const { ai } = director(model);
    await ai.logoStyle({ ...logo, ...caller });
    const again = await ai.logoStyle({ ...logo, ...caller });
    expect(again?.fontId).toBe("archivo");
    expect(model.requests).toHaveLength(1);
  });

  it("never throws: a failing model gives no match", async () => {
    const model = new ScriptedModelClient(
      [new ModelError("down", false), new ModelError("down", false)],
      "claude-haiku-5-5",
    );
    const { ai } = director(model);
    expect(await ai.logoStyle({ ...logo, ...caller })).toBeNull();
  });

  it("retries an invented font once, then gives up", async () => {
    const model = new ScriptedModelClient(
      [answer({ fontId: "helvetica" }), answer({ fontId: "comic" })],
      "claude-haiku-5-5",
    );
    const { ai } = director(model);
    expect(await ai.logoStyle({ ...logo, ...caller })).toBeNull();
    expect(model.requests).toHaveLength(2);
  });
});
