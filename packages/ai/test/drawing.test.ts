import { describe, expect, it } from "vitest";
import { DrawingSession, effortFor, ModelError, modelsFromEnv } from "../src/index.js";

// E64: the drawing conversation, against a fake API (no request leaves the machine).

type Body = Record<string, unknown> & { messages: { role: string; content: unknown }[] };

function fakeApi(replies: Record<string, unknown>[]) {
  const requests: Body[] = [];
  const deleted: string[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const headers = { "content-type": "application/json" };
    if (init?.method?.toUpperCase() === "DELETE") {
      const id = String(url).split("/").at(-1) ?? "";
      deleted.push(id.split("?")[0] ?? "");
      return id.startsWith("file_stuck")
        ? new Response(JSON.stringify({ type: "error", error: { type: "x", message: "no" } }), {
            status: 403,
            headers,
          })
        : new Response(JSON.stringify({ id, type: "file_deleted" }), { headers });
    }
    requests.push(JSON.parse(String(init?.body)) as Body);
    const reply = replies.shift();
    if (!reply) throw new Error("No reply left");
    return sse(reply);
  };
  return { fetch: fetch as typeof globalThis.fetch, requests, deleted };
}

/** A whole message as the stream the API sends. */
function sse(overrides: Record<string, unknown>): Response {
  const message = {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-6",
    content: [{ type: "text", text: "drawing" }],
    stop_reason: "end_turn",
    stop_sequence: null,
    stop_details: null,
    container: null,
    usage: {
      input_tokens: 1_000_000,
      output_tokens: 100_000,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
    ...overrides,
  };
  const content = message.content as Record<string, unknown>[];
  const events: Record<string, unknown>[] = [
    { type: "message_start", message: { ...message, content: [], stop_reason: null } },
    ...content.flatMap((block, index) => [
      { type: "content_block_start", index, content_block: block },
      { type: "content_block_stop", index },
    ]),
    {
      type: "message_delta",
      delta: {
        stop_reason: message.stop_reason,
        stop_sequence: null,
        stop_details: message.stop_details,
        container: message.container,
      },
      usage: message.usage,
    },
    { type: "message_stop" },
  ];
  return new Response(
    events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
}

const skill = { skillId: "skill_01A", version: "skver_01B" };
const session = (api: ReturnType<typeof fakeApi>, skills = [skill]) =>
  new DrawingSession({
    modelId: "claude-opus-5-6",
    effort: "medium",
    system: "instructions",
    apiKey: "test-key",
    skills,
    fetch: api.fetch,
    maxRetries: 0,
  });

const container = { id: "container_1", expires_at: "2026-12-28T00:00:00Z", skills: [] };
const ranCode = (fileId: string) => ({
  type: "bash_code_execution_tool_result",
  tool_use_id: "srvtoolu_1",
  content: {
    type: "bash_code_execution_result",
    stdout: "",
    stderr: "",
    return_code: 0,
    content: [{ type: "bash_code_execution_output", file_id: fileId }],
  },
});

describe("DrawingSession", () => {
  it("sends the pinned skills with code execution as the only tool", async () => {
    const api = fakeApi([{}]);
    const turn = await session(api).send("draw");
    expect(turn).toMatchObject({ text: "drawing", model: "claude-opus-5-6", toolCalls: 0 });
    expect(turn.costUsd).toBeCloseTo(6);
    expect(api.requests[0]).toMatchObject({
      stream: true,
      container: { skills: [{ type: "custom", skill_id: "skill_01A", version: "skver_01B" }] },
      tools: [{ type: "code_execution_20260521", name: "code_execution" }],
      output_config: { effort: "medium" },
    });
  });

  it("has no tool and no container without skills", async () => {
    const api = fakeApi([{}]);
    await session(api, []).send("draw");
    expect(api.requests[0]).not.toHaveProperty("tools");
    expect(api.requests[0]).not.toHaveProperty("container");
  });

  it("refuses a skill that is not pinned", () => {
    const api = fakeApi([]);
    expect(() => session(api, [{ skillId: "skill_01A", version: "latest" }])).toThrow(/pinned/);
  });

  it("goes on after a pause in the same container, and only adds to the history", async () => {
    const api = fakeApi([
      { stop_reason: "pause_turn", container, content: [{ type: "text", text: "a" }] },
      { container, content: [{ type: "text", text: "b" }] },
      { container, content: [{ type: "text", text: "fixed" }] },
    ]);
    const drawing = session(api);
    expect((await drawing.send("draw")).text).toBe("ab");
    expect((await drawing.send("fix this")).text).toBe("fixed");
    const [first, second, third] = api.requests;
    expect(second?.container).toMatchObject({ id: "container_1" });
    expect(second?.messages.slice(0, first?.messages.length)).toEqual(first?.messages);
    expect(third?.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
      "assistant",
      "user",
    ]);
    expect(drawing.spentUsd).toBeCloseTo(18);
  });

  it("deletes the files the container left, and says which it could not", async () => {
    const api = fakeApi([{ container, content: [ranCode("file_ok"), ranCode("file_stuck")] }]);
    const drawing = session(api);
    await drawing.send("draw");
    expect(await drawing.close()).toEqual(["file_stuck"]);
    expect(api.deleted).toEqual(["file_ok", "file_stuck"]);
    expect(await drawing.close()).toEqual([]);
  });

  it("counts what a cut or refused answer cost", async () => {
    for (const [stop_reason, retryable] of [
      ["max_tokens", true],
      ["refusal", false],
    ] as const) {
      const drawing = session(fakeApi([{ stop_reason }]));
      const error = await drawing.send("draw").catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ModelError);
      expect((error as ModelError).retryable).toBe(retryable);
      expect(drawing.spentUsd).toBeCloseTo(6);
    }
  });
});

describe("effort per task", () => {
  it("reads the task's own variable, then AI_EFFORT, then medium", () => {
    expect(effortFor("copy", {})).toBe("medium");
    expect(effortFor("copy", { AI_EFFORT: "high" })).toBe("high");
    expect(effortFor("copy", { AI_EFFORT: "high", AI_EFFORT_COPY: "low" })).toBe("low");
    expect(effortFor("brief", { AI_EFFORT: "high", AI_EFFORT_COPY: "low" })).toBe("high");
    expect(() => effortFor("copy", { AI_EFFORT_COPY: "huge" })).toThrow(/AI_EFFORT_COPY/);
  });

  it("shares a client only between tasks on the same model and effort", () => {
    const models = modelsFromEnv({
      AI_MODE: "live",
      ANTHROPIC_API_KEY: "test-key",
      AI_MODEL_ID: "claude-opus-5-6",
      AI_EFFORT_CLASSIFY: "low",
    });
    expect(models.copy).toBe(models.directions);
    expect(models.classify).not.toBe(models.copy);
  });
});
