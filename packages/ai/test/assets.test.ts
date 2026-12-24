import { variants } from "@brotasites/catalog";
import { choiceOf, drawDirections, MemoryRegistry } from "@brotasites/engine";
import { describe, expect, it } from "vitest";
import { engineInputOf } from "../src/evals/businesses.js";
import {
  AiDirector,
  type AiEvent,
  compositionOf,
  MemoryAssetBank,
  MemoryUsageStore,
  pieceFromAnswer,
  ScriptedModelClient,
  SimulatedModelClient,
  SpendingGuard,
} from "../src/index.js";
import { padaria } from "./helpers.js";

const input = engineInputOf(padaria);
const choices = () =>
  drawDirections({ ...input, name: "outro" }, variants).directions.map(choiceOf);
const composition = (motifs: Parameters<typeof compositionOf>[1]) =>
  JSON.stringify(compositionOf(choices(), motifs));

function setup(
  directions: ScriptedModelClient,
  assets: ScriptedModelClient,
  bank = new MemoryAssetBank(),
) {
  const events: AiEvent[] = [];
  const store = new MemoryUsageStore();
  const ai = new AiDirector({
    model: directions,
    registry: new MemoryRegistry(),
    guard: new SpendingGuard(store),
    onEvent: (event) => events.push(event),
    models: { brief: new SimulatedModelClient(), assets },
    assets: bank,
  });
  return { ai, events, bank, store };
}

describe("generated pieces (E56 PR 6b)", () => {
  it("draws and pays for no piece while new directions have no ornaments (E62)", async () => {
    const assets = new ScriptedModelClient([]);
    const asked = composition({ evolucao: "espiral" });
    const { ai } = setup(new ScriptedModelClient([asked, composition({})]), assets);
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.directions.every((d) => d.identity.ornamentPiece === undefined)).toBe(true);
    expect(result.directions.every((d) => d.identity.ornamentSet === "none")).toBe(true);
    expect(assets.requests).toHaveLength(0);
  });
});

describe("piece fingerprints (E56 PR 6b review)", () => {
  it("gives a respelled drawing the same fingerprint", () => {
    const spaced = pieceFromAnswer(
      { parts: [{ kind: "fill", d: "M10,10 L 90,10 L50.0 90 Z", strokeWidth: null, dash: null }] },
      "losango",
    );
    const tight = pieceFromAnswer(
      { parts: [{ kind: "fill", d: "M10 10L90 10L50 90Z", strokeWidth: null, dash: null }] },
      "losango",
    );
    expect(spaced.piece?.fingerprint).toBe(tight.piece?.fingerprint);
  });
});

describe("layouts from the art director (E56 PR 6b)", () => {
  it("are accepted by the engine and land in the identity", async () => {
    const { facts } = await import("../src/evals/businesses.js");
    let arranged = 0;
    for (const business of facts.slice(0, 12)) {
      const ai = new AiDirector({
        model: new SimulatedModelClient(),
        registry: new MemoryRegistry(),
        assets: new MemoryAssetBank(),
      });
      const result = await ai.generateDirections({
        siteId: business.name,
        input: engineInputOf(business),
      });
      if (result.source !== "ai") continue;
      arranged += result.directions.filter((d) => d.identity.layouts).length;
    }
    expect(arranged).toBeGreaterThan(0);
  });

  it("refuses an arrangement the section does not have", () => {
    const answer = JSON.parse(composition({})) as Record<string, Record<string, unknown>>;
    (answer.contraste as Record<string, unknown>).layouts = {
      sobre: { arrangement: "tabela", columns: 1, look: "plain" },
    };
    return (async () => {
      const directions = new ScriptedModelClient([JSON.stringify(answer), JSON.stringify(answer)]);
      const { ai, events } = setup(directions, new ScriptedModelClient([]));
      const result = await ai.generateDirections({ siteId: "s1", input });
      expect(result.source).toBe("engine");
      const rejected = events.find((event) => event.type === "rejected");
      expect(rejected && "problems" in rejected ? rejected.problems.join() : "").toMatch(/sobre/);
    })();
  });
});
