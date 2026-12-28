import Anthropic from "@anthropic-ai/sdk";
import type { Effort } from "./anthropic.js";
import { ModelError, type ModelImage } from "./model.js";
import { costOf, noUsage, type Usage } from "./prices.js";

// E64: a drawing conversation, for the engine where the model writes the page's HTML and CSS.
// Off in the product: only the prototype uses it. What it does that anthropic.ts does not:
// - Agent Skills with code execution, the one tool it can ever have (Anthropic's container has
//   no internet and no secrets). Every skill is pinned to a version, never "latest".
// - More than one turn: the checks run in our Chromium and their findings go back as the next
//   message. The history only grows, as the current models require.
// - Streaming, because a whole page takes minutes to write.
// The answer is plain text (parseDrawing in the caller): nothing is trusted before the filter.

export interface PinnedSkill {
  skillId: string;
  version: string;
}

export interface DrawingOptions {
  modelId: string;
  effort: Effort;
  /** Stable instructions, cached. */
  system: string;
  skills?: PinnedSkill[];
  apiKey?: string;
  maxTokens?: number;
  /** Per request, in ms. */
  timeoutMs?: number;
  /** Injected for tests; the SDK's own fetch otherwise. */
  fetch?: typeof fetch;
  maxRetries?: number;
}

export interface DrawingTurn {
  text: string;
  /** The model that answered (a fallback may have). */
  model: string;
  usage: Usage;
  costUsd: number;
  /** Skill files read or code run, in calls. */
  toolCalls: number;
}

const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** Long turns come back as "pause_turn", to be sent again; past this it is a runaway. */
const MAX_PAUSES = 6;
const VERSION = /^skver_[A-Za-z0-9]+$/;
/** The API's limit. */
export const MAX_SKILLS = 20;

type Message = Anthropic.Beta.BetaMessage;

export class DrawingSession {
  private readonly client: Anthropic;
  private readonly messages: Anthropic.Beta.BetaMessageParam[] = [];
  private container: string | undefined;
  /** Files the container left in the Files API, deleted by close(). */
  private readonly files = new Set<string>();
  /** Everything billed so far, failed turns included. */
  spentUsd = 0;

  constructor(private readonly options: DrawingOptions) {
    const skills = options.skills ?? [];
    if (skills.length > MAX_SKILLS) throw new Error(`At most ${MAX_SKILLS} skills`);
    const loose = skills.find((skill) => !VERSION.test(skill.version));
    if (loose) throw new Error(`Skill ${loose.skillId} must be pinned to a version id`);
    this.client = new Anthropic({
      apiKey: options.apiKey,
      maxRetries: options.maxRetries ?? 2,
      timeout: options.timeoutMs ?? 15 * 60_000,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
  }

  async send(prompt: string, images: ModelImage[] = []): Promise<DrawingTurn> {
    this.messages.push({
      role: "user",
      content: [
        ...images.map((image) => ({
          type: "image" as const,
          source: { type: "base64" as const, media_type: image.mediaType, data: image.data },
        })),
        { type: "text" as const, text: prompt },
      ],
    });
    const usage = { ...noUsage };
    let costUsd = 0;
    let toolCalls = 0;
    let text = "";
    for (let pauses = 0; ; pauses++) {
      const message = await this.request();
      const billed = usageOf(message);
      for (const key of Object.keys(usage) as (keyof Usage)[]) usage[key] += billed[key];
      const cost = costOf(message.model, billed);
      costUsd += cost;
      this.spentUsd += cost;
      this.container = message.container?.id ?? this.container;
      for (const block of message.content) {
        if (block.type === "server_tool_use") toolCalls++;
        if (block.type === "text") text += block.text;
        this.keepFiles(block);
      }
      const bill = { model: message.model, usage };
      // Read as text: the API may add reasons the SDK's types do not know yet.
      const reason: string | null = message.stop_reason;
      if (reason === "refusal") {
        throw new ModelError(
          `Claude declined (${message.stop_details?.category ?? "no category"})`,
          false,
          bill,
        );
      }
      if (reason === "max_tokens" || reason === "model_context_window_exceeded") {
        throw new ModelError(`Claude's answer was cut off (${reason})`, true, bill);
      }
      this.messages.push({ role: "assistant", content: message.content });
      if (reason !== "pause_turn") return { text, ...bill, costUsd, toolCalls };
      if (pauses >= MAX_PAUSES) throw new ModelError("Claude kept pausing", false, bill);
    }
  }

  /**
   * Deletes what the conversation left in the Files API. The container itself cannot be deleted:
   * Anthropic keeps it for up to 30 days (docs/ai-and-reviewer.md). Never throws: returns the ids
   * it could not delete, for the log.
   */
  async close(): Promise<string[]> {
    const left: string[] = [];
    for (const id of this.files) {
      try {
        await this.client.files.delete(id);
      } catch (error) {
        if (!(error instanceof Anthropic.NotFoundError)) left.push(id);
      }
    }
    this.files.clear();
    return left;
  }

  private keepFiles(block: Message["content"][number]): void {
    if (
      block.type !== "bash_code_execution_tool_result" &&
      block.type !== "code_execution_tool_result"
    )
      return;
    const result = block.content;
    if (!("content" in result) || !Array.isArray(result.content)) return;
    for (const output of result.content) this.files.add(output.file_id);
  }

  private async request(): Promise<Message> {
    const { skills = [], modelId, effort, system, maxTokens = 64_000 } = this.options;
    try {
      return await this.client.beta.messages
        .stream({
          model: modelId,
          max_tokens: maxTokens,
          betas: [FALLBACK_BETA],
          fallbacks: "default",
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          // The whole conversation so far, so a fix round pays little for what was sent before.
          cache_control: { type: "ephemeral" },
          messages: [...this.messages],
          output_config: { effort },
          ...(skills.length > 0
            ? {
                container: {
                  ...(this.container ? { id: this.container } : {}),
                  skills: skills.map((skill) => ({
                    type: "custom" as const,
                    skill_id: skill.skillId,
                    version: skill.version,
                  })),
                },
                tools: [
                  { type: "code_execution_20260521" as const, name: "code_execution" as const },
                ],
              }
            : {}),
        })
        .finalMessage();
    } catch (error) {
      if (
        error instanceof Anthropic.RateLimitError ||
        error instanceof Anthropic.InternalServerError ||
        error instanceof Anthropic.APIConnectionError
      ) {
        throw new ModelError(`Claude unavailable: ${error.message}`, true);
      }
      if (error instanceof Anthropic.APIError) {
        throw new ModelError(`Claude request failed (${error.status}): ${error.message}`, false);
      }
      throw error;
    }
  }
}

function usageOf(message: Message): Usage {
  return {
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
  };
}
