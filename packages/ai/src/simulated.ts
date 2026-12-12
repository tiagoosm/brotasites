import {
  variants as catalogVariants,
  createRandom,
  type Personality,
  type Variant,
} from "@brotasites/catalog";
import {
  choiceOf,
  type DirectionChoice,
  drawDirections,
  type EngineInput,
} from "@brotasites/engine";
import { layoutArrangements, type Motif, motifs } from "@brotasites/schema/v1.2";
import { simulatedPieceAnswer } from "./assets.js";
import { engineBrief } from "./brief.js";
import { simulatedClassify } from "./classify.js";
import { compositionOf, layoutSectionsOf } from "./composition.js";
import type { CopyInput } from "./copy.js";
import { draftCopy } from "./draft.js";
import { simulatedLogoStyle } from "./logo-style.js";
import { type ModelClient, ModelError, type ModelRequest, type ModelResponse } from "./model.js";

// The "simulated" mode (docs/ai-and-reviewer.md, Providers): answers in the shape of the real
// model without any API call, for tests, development and CI. The art director answers with
// the engine's own choices for a shifted seed; the copywriter with the client's own text.

export type SimulatedPayload =
  | { task: "art-director"; input: EngineInput }
  | { task: "brief"; input: EngineInput }
  | { task: "assets"; motif: Motif; personality: Personality }
  | { task: "copy"; input: CopyInput }
  | { task: "copy-editor"; copy: unknown }
  | { task: "classify"; text: string }
  | { task: "logo-style" };

export class SimulatedModelClient implements ModelClient {
  readonly modelId = "simulated";
  calls = 0;

  constructor(private readonly variants: readonly Variant[] = catalogVariants) {}

  async complete(request: ModelRequest): Promise<ModelResponse> {
    this.calls++;
    const payload = request.payload as SimulatedPayload;
    let answer: unknown;
    if (payload.task === "art-director") {
      const shifted = { ...payload.input, name: `${payload.input.name}|simulated` };
      const drawn = drawDirections(shifted, this.variants);
      answer = simulatedComposition(payload.input, drawn.directions.map(choiceOf));
    } else if (payload.task === "assets") {
      answer = simulatedPieceAnswer(payload.motif, payload.personality);
    } else if (payload.task === "brief") {
      answer = engineBrief(payload.input);
    } else if (payload.task === "copy") {
      answer = draftCopy(payload.input);
    } else if (payload.task === "copy-editor") {
      // The editor returns the draft as it came (E41).
      answer = payload.copy;
    } else if (payload.task === "classify") {
      answer = simulatedClassify(payload.text);
    } else if (payload.task === "logo-style") {
      answer = simulatedLogoStyle();
    } else {
      // The reviewer has its own simulated agent (packages/reviewer).
      throw new ModelError(`The simulated model does not answer ${request.task}`, false);
    }
    const text = JSON.stringify(answer);
    return {
      text,
      model: this.modelId,
      usage: {
        inputTokens: Math.ceil((request.system.length + request.prompt.length) / 4),
        outputTokens: Math.ceil(text.length / 4),
        cacheWriteTokens: 0,
        cacheReadTokens: 0,
      },
    };
  }
}

/**
 * E56 PR 6b: the simulated art director also arranges blocks and asks for motifs, seeded by the
 * site, so the variety report measures them: "contraste" lays out one section differently and
 * "evolucao" asks for a motif about half the time.
 */
function simulatedComposition(input: EngineInput, choices: DirectionChoice[]) {
  const random = createRandom(`${input.name}|${input.city}|${input.round}|simulated-layout`);
  const sections = layoutSectionsOf(input);
  const arranged = choices.map((choice) => {
    if (choice.id !== "contraste" || sections.length === 0) return choice;
    const section = random.pick(sections);
    return {
      ...choice,
      layouts: {
        [section]: {
          arrangement: random.pick(layoutArrangements[section]),
          columns: random.int(1, 3),
          look: random.pick(["card", "plain"] as const),
        },
      },
    };
  });
  const motif = random.next() < 0.5 ? random.pick(motifs) : undefined;
  return compositionOf(arranged, motif ? { evolucao: motif } : {});
}
