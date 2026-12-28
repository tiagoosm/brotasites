import {
  type AiCache,
  type Caller,
  cacheKey,
  type DrawingOptions,
  DrawingSession,
  type DrawingTurn,
  type Effort,
  type ModelCall,
  ModelError,
  type ModelImage,
  noUsage,
} from "@brotasites/ai";
import { type Answer, CONTRACT_VERSION, parseAnswer } from "@brotasites/freeform";
import { type Browser, chromium } from "@playwright/test";
import type { Env } from "../env.js";
import { CHROMIUM_ARGS } from "../screenshots.js";
import { fixPrompt, systemFor } from "./prompts.js";

// The model's side of a drawn site (E64, docs/freeform.md): which model does what, every request
// in the day's budget and in the cost log, and an answer already paid for never paid again.

/** What the pipeline needs to draw. Without it (SITE_ENGINE=catalog), new rounds are the catalog's. */
export interface DrawingDeps {
  /** Samples and home page. */
  draw: { modelId: string; effort: Effort };
  /** Inner pages, fixes and new sentences. */
  help: { modelId: string; effort: Effort };
  open(options: Omit<DrawingOptions, "apiKey">): StudioSession;
  browser(): Promise<Browser>;
}

export interface StudioSession {
  readonly spentUsd: number;
  send(prompt: string, images?: ModelImage[]): Promise<DrawingTurn>;
  close(): Promise<string[]>;
}

const MAX_TOKENS = { draw: 48_000, help: 32_000 };

/**
 * SITE_ENGINE: "drawn" (the AI writes the page; the default) or "catalog" (the engine before it,
 * the way back without a release). Without the live AI it is always the catalog. Sites already
 * drawn need the model whatever it says, so this only decides new rounds of directions.
 */
export function siteEngine(env: Env): "drawn" | "catalog" {
  const engine = env.SITE_ENGINE?.trim() || "drawn";
  if (engine !== "drawn" && engine !== "catalog") {
    throw new Error('SITE_ENGINE must be "drawn" or "catalog"');
  }
  return env.AI_MODE === "live" ? engine : "catalog";
}

const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

/**
 * The models of the drawings. With the simulated AI every request fails as a model that does not
 * answer, so a site already drawn can still be rebuilt from what is stored.
 */
export function drawingFromEnv(env: Env): DrawingDeps {
  const live = env.AI_MODE === "live" && Boolean(env.ANTHROPIC_API_KEY);
  const effort = (name: string): Effort => {
    const value = (env[name]?.trim() || "medium") as Effort;
    if (!EFFORTS.includes(value)) throw new Error(`${name} must be one of ${EFFORTS.join(", ")}`);
    return value;
  };
  return {
    draw: {
      modelId: env.AI_MODEL_DRAW?.trim() || "claude-opus-5-6",
      effort: effort("AI_EFFORT_DRAW"),
    },
    help: {
      modelId: env.AI_MODEL_HELP?.trim() || "claude-sonnet-5-6",
      effort: effort("AI_EFFORT_HELP"),
    },
    open: (options) =>
      live ? new DrawingSession({ ...options, apiKey: env.ANTHROPIC_API_KEY }) : noSession,
    browser: () => chromium.launch({ args: CHROMIUM_ARGS }),
  };
}

const noSession: StudioSession = {
  spentUsd: 0,
  send: async () => {
    throw new ModelError("The AI is off (AI_MODE)", false);
  },
  close: async () => [],
};

export type StageName = "samples" | "home" | "inner" | "fixes" | "texts";
export interface StageCost {
  costUsd: number;
  seconds: number;
  requests: number;
}

/** One site's drawings in one job. */
export class Studio {
  readonly stages: Partial<Record<StageName, StageCost>> = {};

  constructor(
    private readonly deps: DrawingDeps,
    private readonly caller: Caller,
    private readonly record: (usd: number, call: ModelCall) => Promise<void>,
    private readonly cache?: AiCache,
  ) {}

  get costUsd(): number {
    return Object.values(this.stages).reduce((sum, stage) => sum + stage.costUsd, 0);
  }

  /**
   * One question, one answer. Kept by everything that shaped it, so a job that runs again does
   * not pay twice.
   */
  async ask(
    stage: Exclude<StageName, "fixes">,
    prompt: string,
    images: ModelImage[] = [],
  ): Promise<Answer> {
    const who = stage === "samples" || stage === "home" ? "draw" : "help";
    const key = cacheKey({
      task: `drawing-${stage}`,
      contract: CONTRACT_VERSION,
      ...this.deps[who],
      system: systemFor("skills-texto"),
      prompt,
      images: images.map((image) => cacheKey({ data: image.data })),
    });
    const kept = await this.cache?.get(key).catch(() => undefined);
    if (typeof kept === "string") return parseAnswer(kept);
    const session = this.session(who, "skills-texto");
    try {
      const text = await this.send(session, stage, who, prompt, images);
      await this.cache?.set(key, text).catch(() => undefined);
      return parseAnswer(text);
    } finally {
      await session.close();
    }
  }

  /** A conversation that fixes one page: each round sees what the one before did. */
  fixer(subject: Parameters<typeof fixPrompt>[0], pageId?: string) {
    let session: StudioSession | undefined;
    let first = true;
    return {
      fix: async (page: Parameters<typeof fixPrompt>[1], problems: readonly string[]) => {
        session ??= this.session("help", "sem-skills");
        const prompt = fixPrompt(subject, page, problems, {
          first,
          ...(pageId ? { page: pageId } : {}),
        });
        first = false;
        const text = await this.send(session, "fixes", "help", prompt);
        return parseAnswer(text).get("pagina");
      },
      close: async () => {
        await session?.close();
      },
    };
  }

  private session(who: "draw" | "help", arm: "skills-texto" | "sem-skills") {
    return this.deps.open({
      ...this.deps[who],
      system: systemFor(arm),
      maxTokens: MAX_TOKENS[who],
    });
  }

  private async send(
    session: StudioSession,
    stage: StageName,
    who: "draw" | "help",
    prompt: string,
    images: ModelImage[] = [],
  ): Promise<string> {
    const start = Date.now();
    const before = session.spentUsd;
    let turn: DrawingTurn | undefined;
    try {
      turn = await session.send(prompt, images);
      return turn.text;
    } finally {
      const costUsd = session.spentUsd - before;
      const now = this.stages[stage] ?? { costUsd: 0, seconds: 0, requests: 0 };
      this.stages[stage] = {
        costUsd: now.costUsd + costUsd,
        seconds: now.seconds + Math.round((Date.now() - start) / 1000),
        requests: now.requests + 1,
      };
      // The cost log takes only the tasks it knows (ai_calls); the stages above say the rest.
      await this.record(costUsd, {
        task: stage === "fixes" ? "repair" : who === "draw" ? "directions" : "copy",
        model: turn?.model ?? this.deps[who].modelId,
        usage: turn?.usage ?? noUsage,
        costUsd,
        ...this.caller,
      });
    }
  }
}

/** The model did not answer, and may answer later. */
export const isModelDown = (error: unknown) => error instanceof ModelError;
