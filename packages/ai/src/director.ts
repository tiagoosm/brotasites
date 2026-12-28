import {
  variants as catalogVariants,
  type Personality,
  personalities,
  setHasMotif,
  type Variant,
} from "@brotasites/catalog";
import {
  activeVariants,
  type CatalogWeights,
  CompositionRejected,
  composeDirections,
  DeterministicEngine,
  type Direction,
  type DirectionChoice,
  type DirectionsRequest,
  type DirectionsResponse,
  directionIds,
  type EngineInput,
  type EngineProvider,
  type FontMatch,
  featuresOf,
  modeFromReasons,
  NO_WEIGHTS,
  preferredPaletteMode,
  startingTrios,
  type UniquenessRegistry,
  usableClimates,
} from "@brotasites/engine";
import type { Motif, Piece } from "@brotasites/schema/v1.2";
import {
  type AnySiteConfig,
  blockedTopic,
  type Family,
  familyInfo,
  isCompactHero,
  isNameHero,
  safeParseAnySiteConfig,
} from "@brotasites/schema/v1.3";
import type { z } from "zod";
import { outputSchema } from "./anthropic.js";
import {
  type AssetBank,
  assetsAnswerSchema,
  type BankPiece,
  MemoryAssetBank,
  pieceFromAnswer,
} from "./assets.js";
import { type Brief, briefPrompt, briefSchema, briefSystem, engineBrief } from "./brief.js";
import { type AiCache, cacheKey, MemoryCache } from "./cache.js";
import {
  CATEGORY_REFERENCE,
  type Classification,
  type ClassifyAnswer,
  classifyAnswerSchema,
  classifyPrompt,
  classifySystem,
  resolveClassification,
} from "./classify.js";
import { catalogMenu, choicesOf, compositionSchema, motifsOf } from "./composition.js";
import {
  applyCopy,
  type Copy,
  copyFields,
  copyFieldsFor,
  copyInputFrom,
  copySchema,
  isThin,
  sourceTexts,
  specificsOf,
} from "./copy.js";
import { delimit } from "./data.js";
import { draftCopy } from "./draft.js";
import { checkFacts } from "./facts.js";
import {
  type Caller,
  LimitReached,
  MemoryUsageStore,
  type ModelCall,
  SpendingGuard,
} from "./limits.js";
import {
  LOGO_FONT_REFERENCE,
  LOGO_STYLE_PROMPT_VERSION,
  type LogoStyleAnswer,
  logoStyleAnswerSchema,
  logoStylePrompt,
  logoStyleSystem,
  resolveLogoStyle,
} from "./logo-style.js";
import {
  type AiTask,
  type ModelClient,
  ModelError,
  type ModelImage,
  type ModelTask,
} from "./model.js";
import { playbookFor } from "./playbooks.js";
import { costOf } from "./prices.js";
import {
  ART_DIRECTOR_PROMPT_VERSION,
  ASSETS_PROMPT_VERSION,
  artDirectorSystem,
  assetsPrompt,
  assetsSystem,
  BRIEF_PROMPT_VERSION,
  COPY_EDITOR_PROMPT_VERSION,
  COPY_PROMPT_VERSION,
  copyEditorSystem,
  copySystem,
  retryNote,
} from "./prompts.js";
import { checkStyle, copiedExamples } from "./style.js";

// The AI provider (docs/ai-and-reviewer.md). It speaks the engine's interface, so the platform
// calls it the same way, and it never leaves a client without a result:
//   AI answer -> validated -> checked by the engine (or the fact and style checks);
//   failed -> one retry, told why -> failed again -> the engine alone;
//   the engine fails too -> NeedsAttention: the site goes to "needs attention" and the admin
//   is alerted (the caller does both, E10/E11).
// Limits, the daily budget and the cache sit in front of every model call.

/** Neither the AI nor the engine produced a usable result. The message is for the admin. */
export class NeedsAttention extends Error {}

export type AiEvent =
  | { type: "model-call"; task: AiTask; siteId: string; model: string; costUsd: number }
  | { type: "rejected"; task: AiTask; siteId: string; attempt: number; problems: string[] }
  | { type: "fallback"; task: AiTask; siteId: string; reason: string }
  | { type: "cache-hit"; task: AiTask; siteId: string };

export interface AiDirectorOptions {
  model: ModelClient;
  registry: UniquenessRegistry;
  variants?: readonly Variant[];
  cache?: AiCache;
  guard?: SpendingGuard;
  onEvent?: (event: AiEvent) => void;
  /** E41: the editor's second pass on the copy (AI_COPY_EDITOR; on unless "false"). */
  copyEditor?: boolean;
  /** E56: a model per task; a task without one uses `model`. */
  models?: Partial<Record<ModelTask, ModelClient>>;
  /** E56 PR 6b: the bank of generated pieces (in memory when omitted). */
  assets?: AssetBank;
}

/** E56 PR 6b: at most this many new pieces are drawn in one round of directions. */
export const MAX_NEW_PIECES_PER_ROUND = 1;

/** One round's generated pieces: drawn so far, and those waiting for the round to be accepted. */
interface PieceRound {
  drawn: Map<string, BankPiece | null>;
  costUsd: number;
}

export interface AiDirectionsRequest extends DirectionsRequest {
  /** The client's account, for the per-account limit; the site's id when omitted. */
  accountId?: string;
}

export interface AiDirectionsResponse extends DirectionsResponse {
  source: "ai" | "engine";
  costUsd: number;
}

export interface CopyResult {
  config: AnySiteConfig;
  source: "ai" | "engine";
  costUsd: number;
  warnings: string[];
  /**
   * E41, the editor's second pass: "applied" (its text is the site's), "discarded" (it broke a
   * check, the writer's text stays), "failed" (no usable answer), "off" (simulated, disabled,
   * or no AI text to edit).
   */
  editor: "applied" | "discarded" | "failed" | "off";
  /** E41: the client gave little to write from; the text is lean on purpose. */
  thin: boolean;
  /** E41: when the editor's text was used, how much it changed. */
  editStats?: { changedFields: number; lengthBefore: number; lengthAfter: number };
}

/** The editor may tighten the text, never stretch it: at most this much longer overall. */
const EDITOR_GROWTH = 1.1;

function editStats(before: Copy, after: Copy): NonNullable<CopyResult["editStats"]> {
  const a = copyFields(before);
  const b = copyFields(after);
  const length = (fields: Record<string, string>) =>
    Object.values(fields).reduce((sum, value) => sum + value.length, 0);
  return {
    changedFields: Object.keys(b).filter((field) => a[field] !== b[field]).length,
    lengthBefore: length(a),
    lengthAfter: length(b),
  };
}

/** True when the edited text is not longer than the draft (10% and 20 characters of slack). */
export function editorGrowthOk(
  before: Record<string, string>,
  after: Record<string, string>,
): boolean {
  const length = (fields: Record<string, string>) =>
    Object.values(fields).reduce((sum, value) => sum + value.length, 0);
  return length(after) <= length(before) * EDITOR_GROWTH + 20;
}

const ATTEMPTS = 2;

export class AiDirector implements EngineProvider {
  private readonly engine: DeterministicEngine;
  private readonly variants: readonly Variant[];
  private readonly cache: AiCache;
  private readonly guard: SpendingGuard;
  private readonly emit: (event: AiEvent) => void;
  private readonly assets: AssetBank;

  constructor(private readonly options: AiDirectorOptions) {
    this.variants = options.variants ?? catalogVariants;
    this.engine = new DeterministicEngine(options.registry, this.variants);
    this.cache = options.cache ?? new MemoryCache();
    this.guard = options.guard ?? new SpendingGuard(new MemoryUsageStore());
    this.emit = options.onEvent ?? (() => {});
    this.assets = options.assets ?? new MemoryAssetBank();
  }

  get modelId(): string {
    return this.options.model.modelId;
  }

  /** E56: the model of a task, or the default one. */
  modelFor(task: ModelTask): ModelClient {
    return this.options.models?.[task] ?? this.options.model;
  }

  /**
   * A model call made outside the director (the reviewer agent), for the cost log only: it does
   * not count in the daily budget, as before (E24 keeps the AI's limits as they were).
   */
  async logCall(call: ModelCall): Promise<void> {
    await this.guard.logCall(call);
  }

  /** E64: a call of a drawing, in the cost log and in the day's budget. */
  async recordCall(usd: number, call: ModelCall): Promise<void> {
    await this.guard.record(usd, call);
  }

  /** E64: whether the day's budget still has room. */
  async hasBudget(): Promise<boolean> {
    return this.guard.hasBudget();
  }

  /** E56 PR 7: whether the site may still spend on a model (daily budget and cost ceiling). */
  async canSpend(caller: Caller): Promise<boolean> {
    return this.guard.allows(caller);
  }

  /** One model call, its cost recorded; the parsed answer or the problems with it. */
  private async ask<T>(
    task: AiTask,
    meter: { task: ModelTask; caller: Caller },
    schema: z.ZodType<T>,
    system: string,
    prompt: string,
    payload: unknown,
    maxTokens: number,
    reference?: string,
    images?: ModelImage[],
  ): Promise<{ value?: T; problems: string[]; costUsd: number }> {
    let response: Awaited<ReturnType<ModelClient["complete"]>>;
    try {
      // Inside the try: a schema the SDK cannot convert is a failed call (retry, then engine).
      const jsonSchema = outputSchema(schema);
      response = await this.modelFor(meter.task).complete({
        task,
        system,
        ...(reference ? { reference } : {}),
        ...(images && images.length > 0 ? { images } : {}),
        prompt,
        schema: jsonSchema,
        maxTokens,
        payload,
      });
    } catch (error) {
      if (error instanceof ModelError) return { problems: [error.message], costUsd: 0 };
      if (error instanceof Error && /JSON schema/i.test(error.message)) {
        return { problems: [error.message], costUsd: 0 };
      }
      throw error;
    }
    const costUsd = costOf(response.model, response.usage);
    await this.guard.record(costUsd, {
      task: meter.task,
      model: response.model,
      usage: response.usage,
      costUsd,
      siteId: meter.caller.siteId,
      accountId: meter.caller.accountId,
    });
    this.emit({
      type: "model-call",
      task,
      siteId: meter.caller.siteId,
      model: response.model,
      costUsd,
    });
    let json: unknown;
    try {
      json = JSON.parse(response.text);
    } catch {
      return { problems: ["the answer is not valid JSON"], costUsd };
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return {
        problems: parsed.error.issues
          .slice(0, 20)
          .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
        costUsd,
      };
    }
    return { value: parsed.data, problems: [], costUsd };
  }

  private async admitted(task: AiTask, caller: Caller): Promise<string | undefined> {
    try {
      await this.guard.admit(task, caller);
      return undefined;
    } catch (error) {
      if (error instanceof LimitReached) return error.message;
      throw error;
    }
  }

  /**
   * E56, "Não achei o meu": the client's words as a category, family and risk. Never throws and
   * never blocks the form: blocked text stops before the model, and a refused, failed or invented
   * answer falls back to the search (classify.ts holds the rules).
   */
  async classifyCategory(request: { text: string } & Caller): Promise<Classification> {
    const { text } = request;
    const caller = { siteId: request.siteId, accountId: request.accountId };
    if (blockedTopic(text)) return resolveClassification(text, undefined);
    let answer: ClassifyAnswer | undefined;
    try {
      if ((await this.admitted("classify", caller)) === undefined) {
        for (let attempt = 1; attempt <= ATTEMPTS && !answer; attempt++) {
          const result = await this.ask(
            "classify",
            { task: "classify", caller },
            classifyAnswerSchema,
            classifySystem,
            classifyPrompt(delimit({ description: text })),
            { task: "classify", text },
            300,
            CATEGORY_REFERENCE,
          );
          answer = result.value;
          if (!answer) {
            this.emit({
              type: "rejected",
              task: "classify",
              siteId: caller.siteId,
              attempt,
              problems: result.problems,
            });
          }
        }
      }
    } catch (error) {
      this.emit({
        type: "fallback",
        task: "classify",
        siteId: caller.siteId,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
    return resolveClassification(text, answer);
  }

  /**
   * E57 PR 2: the logo's letters as the closest library heading font (logo-style.ts holds the
   * rules). Once per logo (cached by its hash and the prompt version); never throws: any refusal
   * or failure is no match, and the directions are drawn as before.
   */
  async logoStyle(request: { png: string; hash: string } & Caller): Promise<FontMatch | null> {
    const caller = { siteId: request.siteId, accountId: request.accountId };
    const key = cacheKey({
      task: "logo-style",
      model: this.modelFor("logo_style").modelId,
      prompt: LOGO_STYLE_PROMPT_VERSION,
      hash: request.hash,
    });
    const cached = (await this.cache.get(key)) as LogoStyleAnswer | undefined;
    if (cached) {
      this.emit({ type: "cache-hit", task: "logo-style", siteId: caller.siteId });
      return resolveLogoStyle(cached);
    }
    try {
      const skipped = await this.admitted("logo-style", caller);
      if (skipped) {
        this.emit({ type: "fallback", task: "logo-style", siteId: caller.siteId, reason: skipped });
        return null;
      }
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const result = await this.ask(
          "logo-style",
          { task: "logo_style", caller },
          logoStyleAnswerSchema,
          logoStyleSystem,
          logoStylePrompt(),
          { task: "logo-style" },
          400,
          LOGO_FONT_REFERENCE,
          [{ mediaType: "image/png", data: request.png }],
        );
        if (result.value) {
          await this.cache.set(key, result.value);
          return resolveLogoStyle(result.value);
        }
        this.emit({
          type: "rejected",
          task: "logo-style",
          siteId: caller.siteId,
          attempt,
          problems: result.problems,
        });
      }
    } catch (error) {
      this.emit({
        type: "fallback",
        task: "logo-style",
        siteId: caller.siteId,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
    return null;
  }

  async generateDirections(request: AiDirectionsRequest): Promise<AiDirectionsResponse> {
    const { siteId, input } = request;
    // The admin's catalog decisions: retired variants are not offered at all.
    const weights = request.weights ?? NO_WEIGHTS;
    const variants = activeVariants(this.variants, weights);
    const weighted =
      Object.keys(weights.compositions).length + Object.keys(weights.variants).length > 0;
    const caller = { siteId, accountId: request.accountId ?? siteId };
    const neighbors = (await this.options.registry.near(input.family, input.city, siteId)).map(
      (item) => item.features,
    );
    let costUsd = 0;
    const key = cacheKey({
      task: "art-director",
      model: this.modelFor("directions").modelId,
      prompt: `${ART_DIRECTOR_PROMPT_VERSION}+${BRIEF_PROMPT_VERSION}`,
      // The brief feeds the directions' prompt, so its model is part of the key too.
      briefModel: this.modelFor("brief").modelId,
      input,
      ...(weighted ? { weights } : {}),
    });
    let schema: ReturnType<typeof compositionSchema> | undefined;
    try {
      schema = compositionSchema(input, variants);
    } catch {
      // The catalog has nothing this site can use: only the engine can say why.
      schema = undefined;
    }

    type Answer = z.infer<ReturnType<typeof compositionSchema>>;
    const pieces: PieceRound = { drawn: new Map(), costUsd: 0 };
    const tryCompose = async (value: Answer) => {
      const plain = choicesOf(value);
      // The engine checks the composition first: a refused answer never pays for a piece.
      const checked = composeDirections(input, this.variants, plain, neighbors, weights);
      const choices = await this.withPieces(plain, motifsOf(value), caller, pieces);
      if (choices.every((choice) => !choice.ornamentPiece)) return checked;
      try {
        const result = composeDirections(input, this.variants, choices, neighbors, weights);
        await this.keepPieces(result.directions, pieces, siteId);
        return result;
      } catch (error) {
        if (!(error instanceof CompositionRejected)) throw error;
        // The piece itself was refused: the directions keep their sets' ornaments.
        return checked;
      }
    };

    const cached = schema ? ((await this.cache.get(key)) as Answer | undefined) : undefined;
    if (cached) {
      try {
        const result = await tryCompose(cached);
        this.emit({ type: "cache-hit", task: "art-director", siteId });
        return { ...result, source: "ai", costUsd: pieces.costUsd };
      } catch (error) {
        if (!(error instanceof CompositionRejected)) throw error;
        // A neighbor appeared since: ask again.
      }
    }

    const skipped = schema
      ? await this.admitted("art-director", caller)
      : "O catálogo não tem variantes para este site.";
    if (schema && !skipped) {
      const brief = await this.brief(input, caller);
      costUsd += brief.costUsd;
      const { prompt: basePrompt, reference } = this.directionsPrompt(
        input,
        variants,
        weights,
        brief.brief,
      );
      let problems: string[] = [];
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const answer = await this.ask(
          "art-director",
          { task: "directions", caller },
          schema,
          artDirectorSystem,
          problems.length > 0 ? basePrompt + retryNote(problems) : basePrompt,
          { task: "art-director", input },
          8000,
          reference,
        );
        costUsd += answer.costUsd;
        problems = answer.problems;
        if (answer.value) {
          try {
            const result = await tryCompose(answer.value);
            await this.cache.set(key, answer.value);
            return { ...result, source: "ai", costUsd: costUsd + pieces.costUsd };
          } catch (error) {
            if (!(error instanceof CompositionRejected)) throw error;
            problems = error.reasons;
          }
        }
        this.emit({ type: "rejected", task: "art-director", siteId, attempt, problems });
      }
      this.emit({
        type: "fallback",
        task: "art-director",
        siteId,
        reason: `rejected twice: ${problems.slice(0, 3).join("; ")}`,
      });
    } else {
      this.emit({ type: "fallback", task: "art-director", siteId, reason: skipped ?? "" });
    }

    try {
      const result = await this.engine.generateDirections({ siteId, input, weights });
      return {
        ...result,
        warnings: [...result.warnings, "Direções feitas só pelo motor (a IA não foi usada)."],
        source: "engine",
        costUsd: costUsd + pieces.costUsd,
      };
    } catch (error) {
      throw new NeedsAttention(
        `Nem a IA nem o motor conseguiram gerar as direções: ${(error as Error).message}`,
      );
    }
  }

  /**
   * E56 PR 6b: a piece for each direction that asked for a motif its set does not have. The bank
   * first (no cost); then, at most MAX_NEW_PIECES_PER_ROUND per round, a new drawing. Any failure
   * (a bad drawing twice, a retired fingerprint, the bank unreachable, a limit) leaves the
   * direction with its set's ornaments: a piece is never worth losing the directions.
   */
  // E62: dormant. The schema offers no motif while new directions draw no ornament.
  private async withPieces(
    choices: DirectionChoice[],
    motifs: Partial<Record<DirectionChoice["id"], Motif>>,
    caller: Caller,
    round: PieceRound,
  ): Promise<DirectionChoice[]> {
    const result: DirectionChoice[] = [];
    for (const choice of choices) {
      const motif = motifs[choice.id];
      if (!motif || setHasMotif(choice.ornamentSet, motif)) {
        result.push(choice);
        continue;
      }
      let piece: Piece | undefined;
      try {
        piece = await this.pieceFor(motif, choice.personality, caller, round);
      } catch (error) {
        this.emit({
          type: "fallback",
          task: "assets",
          siteId: caller.siteId,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
      result.push(piece ? { ...choice, ornamentPiece: piece } : choice);
    }
    return result;
  }

  private async pieceFor(
    motif: Motif,
    personality: Personality,
    caller: Caller,
    round: PieceRound,
  ): Promise<Piece | undefined> {
    const key = `${motif}|${personality}`;
    if (round.drawn.has(key)) return round.drawn.get(key)?.piece;
    const banked = await this.assets.find(motif, personality);
    if (banked && !(await this.assets.isRetired(banked.piece.fingerprint))) return banked.piece;
    const fresh = [...round.drawn.values()].length;
    if (fresh >= MAX_NEW_PIECES_PER_ROUND) return undefined;
    round.drawn.set(key, null);
    const skipped = await this.admitted("assets", caller);
    if (skipped) {
      this.emit({ type: "fallback", task: "assets", siteId: caller.siteId, reason: skipped });
      return undefined;
    }
    const prompt = assetsPrompt(motif, personality);
    let problems: string[] = [];
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const answer = await this.ask(
        "assets",
        { task: "assets", caller },
        assetsAnswerSchema,
        assetsSystem,
        problems.length > 0 ? prompt + retryNote(problems) : prompt,
        { task: "assets", motif, personality },
        2000,
      );
      round.costUsd += answer.costUsd;
      problems = answer.problems;
      if (answer.value) {
        const drawn = pieceFromAnswer(answer.value, motif);
        problems = drawn.problems;
        if (drawn.piece && (await this.assets.isRetired(drawn.piece.fingerprint))) {
          problems = ["this drawing was retired by the team; draw a different one"];
        } else if (drawn.piece) {
          round.drawn.set(key, {
            piece: drawn.piece,
            personality,
            model: this.modelFor("assets").modelId,
            promptVersion: ASSETS_PROMPT_VERSION,
            siteId: caller.siteId,
          });
          return drawn.piece;
        }
      }
      this.emit({ type: "rejected", task: "assets", siteId: caller.siteId, attempt, problems });
    }
    this.emit({
      type: "fallback",
      task: "assets",
      siteId: caller.siteId,
      reason: `rejected twice: ${problems.slice(0, 3).join("; ")}`,
    });
    return undefined;
  }

  /** The round was accepted: the new pieces its directions use go into the bank. */
  private async keepPieces(directions: readonly Direction[], round: PieceRound, siteId: string) {
    const used = new Set(
      directions.map((direction) => direction.identity.ornamentPiece?.fingerprint),
    );
    for (const item of round.drawn.values()) {
      if (!item || !used.has(item.piece.fingerprint)) continue;
      try {
        await this.assets.add(item);
      } catch (error) {
        // The site keeps its piece; only the reuse is lost.
        this.emit({
          type: "fallback",
          task: "assets",
          siteId,
          reason: `the bank did not store the piece: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }
  }

  /**
   * E56 PR 6a: the creative brief the art director reads first (brief.ts). Never throws for a
   * bad answer: twice rejected, it is the engine's brief.
   */
  async brief(
    input: EngineInput,
    caller: Caller,
  ): Promise<{ brief: Brief; source: "ai" | "engine"; costUsd: number }> {
    const { name, city, category, family, feelings, photos } = input;
    const sections = input.sections ?? familyInfo[family].defaultSections;
    const prompt = briefPrompt(
      delimit({ name, city, category, family, feelings, photos, sections }),
    );
    let costUsd = 0;
    let problems: string[] = [];
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const answer = await this.ask(
        "brief",
        { task: "brief", caller },
        briefSchema,
        briefSystem,
        problems.length > 0 ? prompt + retryNote(problems) : prompt,
        { task: "brief", input },
        600,
      );
      costUsd += answer.costUsd;
      if (answer.value) return { brief: answer.value, source: "ai", costUsd };
      problems = answer.problems;
      this.emit({ type: "rejected", task: "brief", siteId: caller.siteId, attempt, problems });
    }
    this.emit({
      type: "fallback",
      task: "brief",
      siteId: caller.siteId,
      reason: `rejected twice: ${problems.slice(0, 3).join("; ")}`,
    });
    return { brief: engineBrief(input), source: "engine", costUsd };
  }

  private directionsPrompt(
    input: EngineInput,
    variants: readonly Variant[],
    weights: CatalogWeights,
    brief?: Brief,
  ): { prompt: string; reference: string } {
    const {
      name,
      city,
      category,
      family,
      feelings,
      brandColors,
      extractedBrandColors,
      photoEvidence,
      logoEvidence,
      hasLogo,
      photos,
      round,
    } = input;
    // E41: what the client already saw, as engine facts (our own data, not the client's).
    const earlier = (input.previous ?? []).map(({ round: seen, identity }) => ({
      round: seen,
      personality: identity.personality,
      heroVariant: identity.heroVariant,
      fontPair: identity.fontPair,
      mode: featuresOf(identity).mode,
      hue: featuresOf(identity).hue,
    }));
    const history =
      earlier.length > 0
        ? `
<earlier-rounds>
${JSON.stringify(earlier)}
</earlier-rounds>
<client-feedback>
${JSON.stringify({ reasons: input.feedback?.reasons ?? [] })}
</client-feedback>
`
        : "";
    const recommended = weights.recommended.filter((choices) => choices.heroVariant);
    const advice =
      recommended.length > 0
        ? `
<recommended>
${JSON.stringify(recommended.map(({ ornamentSet: _set, ...choices }) => choices))}
</recommended>
Compositions that clients approved often. The first two directions ("fiel-a-marca", "evolucao") may reuse one when it suits this business; "contraste" always explores something else.
`
        : "";
    // E62: options to start from. A redo rotates away from the round before, so it gets none.
    const starts =
      earlier.length === 0
        ? `
<starting-points>
${JSON.stringify(startingTrios(input))}
</starting-points>
`
        : "";
    // E62 PR 2: the climates the engine will accept, when something narrows them.
    const asked = modeFromReasons(input.feedback?.reasons ?? []);
    const photoMode = preferredPaletteMode(input);
    const mode = asked ?? photoMode;
    const logoClimates =
      extractedBrandColors?.length && brandColors.length === 0
        ? `
<logo-climates>
${JSON.stringify(
  Object.fromEntries(
    personalities.map((personality) => [
      personality,
      usableClimates(input, "fiel-a-marca", personality, "light").map((climate) => climate.id),
    ]),
  ),
)}
</logo-climates>
`
        : "";
    const colorMode =
      mode && brandColors.length === 0
        ? `
<color-mode>
${JSON.stringify({
  mode,
  directions: asked ? directionIds : directionIds.filter((id) => id !== "contraste"),
  ...(asked ? {} : { contraste: "either mode" }),
})}
</color-mode>
`
        : "";
    // E56: the catalog is the same for every site of a family and photo state, so it goes in
    // the cached reference block; only this site's data stays in the turn.
    const reference = `<catalog>
${JSON.stringify(catalogMenu(input, variants))}
</catalog>`;
    const prompt = `Propose the 3 art directions for this site (round ${round}), from the catalog in the reference above.
${advice}${starts}${history}${colorMode}${logoClimates}
${delimit({
  name,
  city,
  category,
  family,
  feelings,
  brandColors,
  extractedBrandColors,
  photoEvidence,
  logoEvidence,
  hasLogo,
  photos,
  // The client's own words about the last round: data, delimited with the rest.
  ...(input.feedback?.note ? { feedbackNote: input.feedback.note } : {}),
  // The brief is written from the client's data, so it travels as data too.
  ...(brief ? { brief } : {}),
})}`;
    return { prompt, reference };
  }

  recordApproved(
    siteId: string,
    family: Family,
    city: string,
    direction: Direction,
  ): Promise<void> {
    return this.engine.recordApproved(siteId, family, city, direction);
  }

  /**
   * Rewrites the site's text; the client's own text when the AI cannot be used. `notes` are
   * the reviewer's findings to address (our own text, never the client's).
   */
  async writeCopy(
    config: AnySiteConfig,
    caller: Caller,
    options: { notes?: string[] } = {},
  ): Promise<CopyResult> {
    const notes = (options.notes ?? []).slice(0, 20);
    // E56: copy redone with notes (the reviewer's or the team's) is a repair, on its own model.
    const copyTask: ModelTask = notes.length > 0 ? "repair" : "copy";
    const copyModel = this.modelFor(copyTask);
    const input = copyInputFrom(config);
    const playbook = playbookFor(config.business.family);
    const schema = copySchema(config) as unknown as z.ZodType<Copy>;
    const sources = { texts: sourceTexts(input) };
    const specifics = specificsOf(input);
    // E58 PR 2: a name hero's text comes from the answers; it is not judged as copy.
    const heroFields = isNameHero(config)
      ? []
      : ["sections.hero.content.title", "sections.hero.content.subtitle"];
    let costUsd = 0;

    const thin = isThin(input);
    const review = (
      copy: Copy,
      promptVersion = COPY_PROMPT_VERSION,
    ): { config?: AnySiteConfig; problems: string[] } => {
      const fields = copyFieldsFor(config, copy);
      const problems = [
        ...checkFacts(fields, sources).map(
          (issue) => `${issue.field}: "${issue.value}" is not in the data (${issue.kind})`,
        ),
        ...checkStyle(fields, playbook.banned, specifics, heroFields, {
          compactHero: isCompactHero(config),
          name: config.business.name,
        }).map((issue) =>
          issue.kind === "generic"
            ? "the hero names no concrete fact of this business"
            : issue.kind === "long-hero"
              ? `the hero passes its limits (${issue.value}): at most 7 words and 48 characters in the title, one sentence of at most 100 characters in the subtitle`
              : `${issue.field}: ${issue.kind} "${issue.value}"`,
        ),
      ];
      if (problems.length > 0) return { problems };
      const next = applyCopy(config, copy, {
        promptVersion,
        playbookVersion: playbook.version,
        modelId: copyModel.modelId,
      });
      const valid = safeParseAnySiteConfig(next);
      if (!valid.success) {
        return {
          problems: valid.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
        };
      }
      return { config: valid.data, problems: [] };
    };

    // E41: the editor's pass over an accepted text. Its answer goes through the same checks,
    // plus a length check; on any problem the writer's text stays. Never blocks the site.
    const edited = async (
      writer: Copy,
      writerConfig: AnySiteConfig,
      spent: number,
    ): Promise<CopyResult> => {
      const kept = (editor: CopyResult["editor"], cost = spent): CopyResult => ({
        config: writerConfig,
        source: "ai",
        costUsd: cost,
        warnings,
        editor,
        thin,
      });
      if (this.options.copyEditor === false || copyModel.modelId === "simulated")
        return kept("off");
      const version = `${COPY_PROMPT_VERSION}+${COPY_EDITOR_PROMPT_VERSION}`;
      const accept = (copy: Copy): AnySiteConfig | undefined => {
        const result = review(copy, version);
        if (!result.config) return undefined;
        return editorGrowthOk(copyFields(writer), copyFields(copy)) ? result.config : undefined;
      };
      const editKey = cacheKey({
        task: "copy-editor",
        model: copyModel.modelId,
        prompt: COPY_EDITOR_PROMPT_VERSION,
        playbook: playbook.version,
        input,
        draft: writer,
      });
      const cachedEdit = (await this.cache.get(editKey)) as Copy | undefined;
      if (cachedEdit) {
        const config = accept(cachedEdit);
        if (config) return { ...kept("applied"), config, editStats: editStats(writer, cachedEdit) };
      }
      if (await this.admitted("copy", caller)) return kept("off");
      const answer = await this.ask(
        "copy",
        // Metered with the copy it belongs to (ai_calls has no separate task for it).
        { task: copyTask, caller },
        schema,
        copyEditorSystem(playbook.text),
        `Edit this draft. Sections in page order: ${input.pageOrder.join(", ")}.${thin ? " The data is thin: keep the text short." : ""}\n\n<draft>\n${JSON.stringify(writer)}\n</draft>\n\n${delimit(input)}`,
        { task: "copy-editor", copy: writer },
        16000,
      );
      const cost = spent + answer.costUsd;
      if (!answer.value) {
        this.emit({
          type: "rejected",
          task: "copy",
          siteId: caller.siteId,
          attempt: 0,
          problems: ["editor", ...answer.problems],
        });
        return kept("failed", cost);
      }
      const config = accept(answer.value);
      if (!config) {
        const problems = review(answer.value, version).problems;
        this.emit({
          type: "rejected",
          task: "copy",
          siteId: caller.siteId,
          attempt: 0,
          problems: ["editor", ...(problems.length > 0 ? problems : ["longer than the draft"])],
        });
        return kept("discarded", cost);
      }
      await this.cache.set(editKey, answer.value);
      return { ...kept("applied", cost), config, editStats: editStats(writer, answer.value) };
    };

    const key = cacheKey({
      task: "copy",
      notes,
      model: copyModel.modelId,
      prompt: COPY_PROMPT_VERSION,
      playbook: playbook.version,
      input,
    });
    const warnings: string[] = [];
    const cached = (await this.cache.get(key)) as Copy | undefined;
    if (cached) {
      const result = review(cached);
      if (result.config) {
        this.emit({ type: "cache-hit", task: "copy", siteId: caller.siteId });
        return edited(cached, result.config, 0);
      }
    }

    const skipped = await this.admitted("copy", caller);
    if (!skipped) {
      const system = copySystem(playbook.text);
      const reviewerNotes =
        notes.length > 0
          ? `\n\nA reviewer read the current version. Address these points:\n${notes.map((note) => `- ${note}`).join("\n")}`
          : "";
      const thinNote = thin
        ? "\n\nThe data is thin: the client wrote little. Write less, in short sentences; never fill the space with generic claims."
        : "";
      let usable: { copy: Copy; config: AnySiteConfig } | undefined;
      const basePrompt = `Rewrite the text of this site. Sections in page order: ${input.pageOrder.join(", ")}.${reviewerNotes}${thinNote}\n\n${delimit(input)}`;
      let problems: string[] = [];
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const answer = await this.ask(
          "copy",
          { task: copyTask, caller },
          schema,
          system,
          problems.length > 0 ? basePrompt + retryNote(problems) : basePrompt,
          { task: "copy", input },
          16000,
        );
        costUsd += answer.costUsd;
        problems = answer.problems;
        if (answer.value) {
          const result = review(answer.value);
          const copied = result.config
            ? copiedExamples(
                copyFieldsFor(config, answer.value),
                playbook.examples,
                sources.texts,
              ).map(
                (issue) =>
                  `${issue.field}: "${issue.value}" is a playbook example; write it from this client's own services`,
              )
            : [];
          if (result.config && copied.length === 0) {
            await this.cache.set(key, answer.value);
            return edited(answer.value, result.config, costUsd);
          }
          // Good but for a copied sentence: kept, in case the other answer is no better.
          if (result.config) usable = { copy: answer.value, config: result.config };
          problems = [...result.problems, ...copied];
        }
        this.emit({ type: "rejected", task: "copy", siteId: caller.siteId, attempt, problems });
      }
      if (usable) {
        await this.cache.set(key, usable.copy);
        return edited(usable.copy, usable.config, costUsd);
      }
      this.emit({
        type: "fallback",
        task: "copy",
        siteId: caller.siteId,
        reason: `rejected twice: ${problems.slice(0, 3).join("; ")}`,
      });
    } else {
      this.emit({ type: "fallback", task: "copy", siteId: caller.siteId, reason: skipped });
    }

    // The engine alone: the client's own text, checked like any answer.
    const draft = draftCopy(input);
    const next = applyCopy(config, draft, {
      promptVersion: COPY_PROMPT_VERSION,
      playbookVersion: playbook.version,
      modelId: "engine",
    });
    const valid = safeParseAnySiteConfig(next);
    if (!valid.success) {
      throw new NeedsAttention(
        `Nem a IA nem o motor conseguiram montar os textos: ${valid.error.issues[0]?.path.join(".")} ${valid.error.issues[0]?.message ?? ""}`,
      );
    }
    warnings.push("Textos do próprio cliente (a IA não foi usada).");
    return { config: valid.data, source: "engine", costUsd, warnings, editor: "off", thin };
  }
}
