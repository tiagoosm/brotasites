import { compatibleFontPairs, personalities, setHasMotif, variants } from "@brotasites/catalog";
import { choiceOf, drawDirections, MemoryRegistry } from "@brotasites/engine";
import { motifs } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { engineInputOf } from "../src/evals/businesses.js";
import {
  AiDirector,
  type AiEvent,
  type AssetsAnswer,
  compositionOf,
  MemoryAssetBank,
  MemoryUsageStore,
  pieceFingerprint,
  pieceFromAnswer,
  ScriptedModelClient,
  SimulatedModelClient,
  SpendingGuard,
  simulatedPieceAnswer,
} from "../src/index.js";
import { padaria } from "./helpers.js";

const input = engineInputOf(padaria);
const choices = () =>
  drawDirections({ ...input, name: "outro" }, variants).directions.map(choiceOf);
const composition = (motifs: Parameters<typeof compositionOf>[1]) =>
  JSON.stringify(compositionOf(choices(), motifs));
const drawing = (answer: AssetsAnswer = simulatedPieceAnswer("espiral", "moderno")) =>
  JSON.stringify(answer);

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
  it("draws nothing for a motif the direction's set already has", async () => {
    const proposal = choices();
    const evolucao = proposal.find((choice) => choice.id === "evolucao");
    const covered = motifs.find((motif) => setHasMotif(evolucao?.ornamentSet ?? "", motif));
    expect(covered).toBeDefined();
    const assets = new ScriptedModelClient([]);
    const { ai } = setup(new ScriptedModelClient([composition({ evolucao: covered })]), assets);
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("ai");
    expect(evolucao).toBeDefined();
    expect(result.directions.every((d) => d.identity.ornamentPiece === undefined)).toBe(true);
    expect(assets.requests).toHaveLength(0);
  });

  it("draws a new piece once, meters it as assets, banks it and copies it into the identity", async () => {
    const assets = new ScriptedModelClient([drawing()]);
    const { ai, events, bank } = setup(
      new ScriptedModelClient([composition({ evolucao: "espiral" })]),
      assets,
    );
    const result = await ai.generateDirections({ siteId: "s1", input });
    const piece = result.directions.find((d) => d.id === "evolucao")?.identity.ornamentPiece;
    expect(piece?.motif).toBe("espiral");
    expect(piece?.fingerprint).toBe(pieceFingerprint(piece?.parts ?? []));
    expect(assets.requests).toHaveLength(1);
    expect(assets.requests[0]?.prompt).not.toContain(input.name);
    expect(events.some((event) => event.type === "model-call" && event.task === "assets")).toBe(
      true,
    );
    expect(bank.pieces.get(piece?.fingerprint ?? "")?.promptVersion).toBe("assets-2026-12-10.1");
  });

  it("reuses a banked piece at no cost", async () => {
    const bank = new MemoryAssetBank();
    const first = setup(
      new ScriptedModelClient([composition({ evolucao: "espiral" })]),
      new ScriptedModelClient([drawing()]),
      bank,
    );
    const drawn = await first.ai.generateDirections({ siteId: "s1", input });
    const assets = new ScriptedModelClient([]);
    const second = setup(
      new ScriptedModelClient([composition({ evolucao: "espiral" })]),
      assets,
      bank,
    );
    const reused = await second.ai.generateDirections({ siteId: "s2", input });
    expect(assets.requests).toHaveLength(0);
    expect(reused.directions[1]?.identity.ornamentPiece).toEqual(
      drawn.directions[1]?.identity.ornamentPiece,
    );
  });

  it("keeps the set's ornaments after two invalid drawings", async () => {
    const hostile: AssetsAnswer = {
      parts: [{ kind: "fill", d: "m10 10 l5 5 url(javascript:x)", strokeWidth: null, dash: null }],
    };
    const outside: AssetsAnswer = {
      parts: [{ kind: "fill", d: "M-50 10L500 10L50 90Z", strokeWidth: null, dash: null }],
    };
    const assets = new ScriptedModelClient([drawing(hostile), drawing(outside)]);
    const { ai, events, bank } = setup(
      new ScriptedModelClient([composition({ evolucao: "espiral" })]),
      assets,
    );
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("ai");
    expect(result.directions.every((d) => d.identity.ornamentPiece === undefined)).toBe(true);
    expect(assets.requests).toHaveLength(2);
    expect(bank.pieces.size).toBe(0);
    expect(events.some((event) => event.type === "fallback" && event.task === "assets")).toBe(true);
  });

  it("refuses a retired fingerprint, banked or drawn again", async () => {
    const bank = new MemoryAssetBank();
    const answer = simulatedPieceAnswer("espiral", "moderno");
    const piece = pieceFromAnswer(answer, "espiral").piece;
    expect(piece).toBeDefined();
    const personality = choices().find((choice) => choice.id === "evolucao")?.personality;
    await bank.add({
      piece: piece as NonNullable<typeof piece>,
      personality: personality as NonNullable<typeof personality>,
      model: "m",
      promptVersion: "v",
      siteId: "s0",
    });
    bank.retire(piece?.fingerprint ?? "");
    const assets = new ScriptedModelClient([drawing(answer), drawing(answer)]);
    const { ai } = setup(
      new ScriptedModelClient([composition({ evolucao: "espiral" })]),
      assets,
      bank,
    );
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.directions[1]?.identity.ornamentPiece).toBeUndefined();
    expect(assets.requests).toHaveLength(2);
    expect(assets.requests[1]?.prompt).toMatch(/retired/);
  });

  it("draws at most one new piece per round", async () => {
    const assets = new ScriptedModelClient([
      drawing(),
      drawing(simulatedPieceAnswer("raio", "ousado")),
    ]);
    const { ai } = setup(
      new ScriptedModelClient([
        composition({ "fiel-a-marca": "espiral", evolucao: "raio", contraste: "trama" }),
      ]),
      assets,
    );
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(assets.requests).toHaveLength(1);
    expect(result.directions.filter((d) => d.identity.ornamentPiece).length).toBeLessThanOrEqual(1);
  });
});

describe("pieces and the engine's check (E56 PR 6b review)", () => {
  it("draws no piece for a composition the engine refuses", async () => {
    const answer = JSON.parse(composition({ evolucao: "espiral" })) as Record<
      string,
      Record<string, unknown>
    >;
    // A font pair in the catalog that this personality may not use: valid JSON, refused by the engine.
    const evolucao = answer.evolucao as Record<string, unknown>;
    const allowed = new Set(
      compatibleFontPairs(evolucao.personality as never).map((pair) => pair.id),
    );
    const other = personalities
      .flatMap((p) => compatibleFontPairs(p).map((pair) => pair.id))
      .find((id) => !allowed.has(id));
    expect(other).toBeDefined();
    evolucao.fontPair = other;
    const assets = new ScriptedModelClient([drawing(), drawing()]);
    const { ai } = setup(
      new ScriptedModelClient([JSON.stringify(answer), JSON.stringify(answer)]),
      assets,
    );
    const result = await ai.generateDirections({ siteId: "s1", input });
    expect(result.source).toBe("engine");
    expect(assets.requests).toHaveLength(0);
  });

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
