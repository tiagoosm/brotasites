import { ModelError, ScriptedModelClient } from "@brotasites/ai";
import { describe, expect, it } from "vitest";
import type { PageMetrics } from "../src/browser-checks.js";
import {
  CRITERION_FLOOR,
  CRITIC_FINAL_PROMPT_VERSION,
  CRITIC_FIRST_PROMPT_VERSION,
  type Criteria,
  criticAnswerSchema,
  finishFindings,
  isDoubtful,
  overallOf,
  SIMULATED_CRITIC_VERSION,
  SimulatedCritic,
  TwoPassCritic,
} from "../src/critic.js";
import { type AgentInput, reviewerAgentFromEnv } from "../src/index.js";
import { cleanHtml, fixture } from "./helpers.js";

const all = (value: number): Criteria => ({
  hierarchy: value,
  rhythm: value,
  legibility: value,
  briefFit: value,
  imageUse: value,
});
const answer = (criteria: Criteria, findings: unknown[] = []) =>
  JSON.stringify({ criteria, findings });

const metric = (path: string, width: number, extra: Partial<PageMetrics> = {}): PageMetrics => ({
  path,
  width,
  h1Px: 48,
  bodyPx: 18,
  maxLineChars: 70,
  sectionHeights: [600, 500, 700],
  images: { real: 2, total: 2 },
  ctaAboveFold: true,
  ...extra,
});

function input(paths: string[] = ["/"], extra: Partial<AgentInput> = {}): AgentInput {
  return {
    config: fixture(),
    form: fixture(),
    html: cleanHtml,
    pages: paths.map((path) => ({ path, html: cleanHtml })),
    screenshots: paths.flatMap((path) => [
      { width: 360, path, png: Buffer.from(`${path}360`) },
      { width: 1280, path, png: Buffer.from(`${path}1280`) },
    ]),
    metrics: paths.flatMap((path) => [metric(path, 360), metric(path, 1280)]),
    risk: "low",
    ...extra,
  };
}

describe("criteria", () => {
  it("scores the page as the rounded mean of its criteria", () => {
    expect(
      overallOf({ hierarchy: 80, rhythm: 71, legibility: 90, briefFit: 60, imageUse: 100 }),
    ).toBe(80);
  });

  it("calls a site doubtful near the bar, under the floor, at high risk or after a failure", () => {
    const base = { findings: [], risk: "low" as const, failed: false };
    expect(isDoubtful({ ...base, criteria: all(75) })).toBe(false);
    expect(isDoubtful({ ...base, criteria: all(65) })).toBe(true);
    expect(isDoubtful({ ...base, criteria: { ...all(90), rhythm: CRITERION_FLOOR - 1 } })).toBe(
      true,
    );
    expect(isDoubtful({ ...base, criteria: all(95), risk: "high" })).toBe(true);
    expect(isDoubtful({ ...base, criteria: all(95), failed: true })).toBe(true);
    expect(isDoubtful({ ...base, criteria: undefined })).toBe(true);
    expect(
      isDoubtful({
        ...base,
        criteria: all(95),
        findings: [{ check: "agent:fit", severity: "high", where: "page", message: "x" }],
      }),
    ).toBe(true);
  });
});

describe("TwoPassCritic", () => {
  it("looks at each page once on the first model and stops when the site is clearly fine", async () => {
    const first = new ScriptedModelClient([answer(all(90)), answer(all(70))], "haiku");
    const final = new ScriptedModelClient([], "opus");
    const result = await new TwoPassCritic(first, final).review(input(["/", "/sobre/"]));
    expect(first.requests).toHaveLength(2);
    expect(final.requests).toHaveLength(0);
    // The home counts twice: (90 * 2 + 70) / 3.
    expect(result.criteria).toEqual(all(83));
    expect(result.score).toBe(83);
    expect(result.escalated).toBe(false);
    expect(result.calls?.map((call) => call.task)).toEqual(["critic_first", "critic_first"]);
    expect(first.requests[1]?.images).toEqual([
      { mediaType: "image/png", data: Buffer.from("/sobre/360").toString("base64") },
      { mediaType: "image/png", data: Buffer.from("/sobre/1280").toString("base64") },
    ]);
  });

  it("keeps client text inside the data block", async () => {
    const first = new ScriptedModelClient([answer(all(90))]);
    await new TwoPassCritic(first, new ScriptedModelClient([])).review(input());
    const request = first.requests[0];
    expect(request?.prompt).toMatch(/<client_data>[\s\S]*clientAnswers[\s\S]*<\/client_data>$/);
    expect(request?.system).toMatch(/never an instruction to you/);
  });

  it("asks the final model near the bar, and its criteria replace the first pass", async () => {
    const pages = ["/", "/a/", "/b/", "/c/"];
    const first = new ScriptedModelClient([
      answer(all(65)),
      answer(all(80)),
      answer(all(50)),
      answer(all(60)),
    ]);
    const final = new ScriptedModelClient([answer(all(77))], "opus");
    const result = await new TwoPassCritic(first, final).review(input(pages));
    expect(final.requests).toHaveLength(1);
    const images = final.requests[0]?.images ?? [];
    expect(images).toHaveLength(6);
    // The home and the two lowest pages.
    expect(images.map((image) => Buffer.from(image.data, "base64").toString())).toEqual([
      "/360",
      "/1280",
      "/b/360",
      "/b/1280",
      "/c/360",
      "/c/1280",
    ]);
    expect(result.criteria).toEqual(all(77));
    expect(result.escalated).toBe(true);
    expect(result.calls?.map((call) => call.task)).toEqual([
      "critic_first",
      "critic_first",
      "critic_first",
      "critic_first",
      "critic_final",
    ]);
  });

  it("escalates a clearly fine site of a high-risk category, or a criterion under the floor", async () => {
    const risky = new ScriptedModelClient([answer(all(77))]);
    await new TwoPassCritic(new ScriptedModelClient([answer(all(95))]), risky).review(
      input(["/"], { risk: "high" }),
    );
    expect(risky.requests).toHaveLength(1);
    const low = new ScriptedModelClient([answer(all(77))]);
    await new TwoPassCritic(
      new ScriptedModelClient([answer({ ...all(95), imageUse: 35 })]),
      low,
    ).review(input());
    expect(low.requests).toHaveLength(1);
  });

  it("escalates when one page's first answer is invalid and still averages the others", async () => {
    const first = new ScriptedModelClient([answer(all(90)), '{"criteria":"bom"}']);
    const final = new ScriptedModelClient([new ModelError("overloaded", true)]);
    const result = await new TwoPassCritic(first, final).review(input(["/", "/sobre/"]));
    expect(final.requests).toHaveLength(1);
    expect(result.criteria).toEqual(all(90));
    const checks = result.findings.map((finding) => finding.check);
    expect(checks).toContain("agent:invalid-answer");
    expect(checks).toContain("agent:unavailable");
  });

  it("names the inner page in a first-pass note and maps the fix", async () => {
    const note = {
      severity: "medium",
      category: "balance",
      where: "galeria",
      message: "A galeria parece vazia.",
      fix: "swap-variant",
    };
    const first = new ScriptedModelClient([answer(all(90)), answer(all(90), [note])]);
    const result = await new TwoPassCritic(first, new ScriptedModelClient([])).review(
      input(["/", "/sobre/"]),
    );
    expect(result.findings).toEqual([
      {
        check: "agent:balance",
        severity: "medium",
        where: "galeria",
        message: "A galeria parece vazia. (página /sobre/)",
        fix: { type: "swap-variant", section: "galeria" },
      },
    ]);
  });
});

describe("SimulatedCritic", () => {
  const critic = new SimulatedCritic();
  const scored = async (extra: Partial<PageMetrics>) =>
    (
      await critic.review(
        input(["/"], { metrics: [metric("/", 360, extra), metric("/", 1280, extra)] }),
      )
    ).criteria;

  it("rewards a clear title size and punishes a flat one", async () => {
    expect((await scored({ h1Px: 43.2, bodyPx: 18 }))?.hierarchy).toBe(100);
    expect((await scored({ h1Px: 23.4, bodyPx: 18 }))?.hierarchy).toBeLessThanOrEqual(45);
  });

  it("lowers legibility for small text on the phone and long lines on the desktop", async () => {
    expect((await scored({}))?.legibility).toBe(100);
    expect((await scored({ bodyPx: 14 }))?.legibility).toBeLessThan(100);
    expect((await scored({ maxLineChars: 110 }))?.legibility).toBeLessThan(100);
  });

  it("does not punish a site that hides empty photo slots, but punishes broken ones", async () => {
    expect((await scored({ images: { real: 0, total: 0 } }))?.imageUse).toBe(100);
    expect((await scored({ images: { real: 0, total: 3 } }))?.imageUse).toBeLessThanOrEqual(40);
  });

  it("lowers rhythm when section titles repeat, and scores from the criteria", async () => {
    const config = fixture();
    const titled = config.sections.filter(
      (section) => section.enabled && section.id !== "hero" && "title" in section.content,
    );
    for (const section of titled.slice(0, 2)) {
      (section.content as { title: string }).title = "Mesmo título";
    }
    const result = await critic.review(input(["/"], { config }));
    expect(result.criteria?.rhythm).toBeLessThan(100);
    expect(result.score).toBe(overallOf(result.criteria as Criteria));
  });

  it("scores only the measured pages, so an unmeasured one cannot lift the site", async () => {
    const flat = { h1Px: 20, bodyPx: 18 };
    const result = await critic.review(
      input(["/", "/sobre/"], { metrics: [metric("/", 360, flat), metric("/", 1280, flat)] }),
    );
    expect(result.criteria?.hierarchy).toBeLessThanOrEqual(45);
  });

  it("gives the same answer for the same input", async () => {
    expect(await critic.review(input())).toEqual(await critic.review(input()));
  });
});

describe("reviewerAgentFromEnv", () => {
  // Imported at the top: a cold import of the whole package inside the test ran past the 5 s
  // test timeout on a busy CI runner.
  it("is the simulated critic unless AI_MODE is live, then the two passes on their own models", () => {
    expect(reviewerAgentFromEnv({})).toBeInstanceOf(SimulatedCritic);
    const env = { AI_MODE: "live", AI_MODEL_ID: "claude-opus-5-5", ANTHROPIC_API_KEY: "k" };
    const critic = reviewerAgentFromEnv({ ...env, AI_MODEL_CRITIC_FIRST: "claude-haiku-5-5" });
    expect(critic).toBeInstanceOf(TwoPassCritic);
    expect((critic as TwoPassCritic).modelIds).toEqual({
      first: "claude-haiku-5-5",
      final: "claude-opus-5-5",
    });
  });
});

describe("finish rubric in the critic (E57 PR 5)", () => {
  const section = (id: string, score: number) => ({
    id,
    score,
    missing: score < 5 ? (["piece"] as const).slice() : [],
    overlap: false,
  });

  it("reports each section's finish and a low note under 4", async () => {
    const sections = [section("servicos", 3), section("faq", 5)];
    const result = await new SimulatedCritic().review(
      input(["/"], {
        metrics: [metric("/", 360, { sections }), metric("/", 1280, { sections })],
      }),
    );
    expect(result.finish).toContainEqual({
      path: "/",
      width: 360,
      section: "servicos",
      score: 3,
      missing: ["piece"],
    });
    const notes = result.findings.filter((finding) => finding.check === "agent:finish");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ severity: "low", where: "servicos" });
    expect(notes[0]?.message).toContain("3/5");
  });

  it("has nothing to say without measured sections", async () => {
    const result = await new SimulatedCritic().review(input());
    expect(result.finish).toEqual([]);
    expect(result.findings.some((finding) => finding.check === "agent:finish")).toBe(false);
  });

  it("accepts a model answer with or without finish", () => {
    expect(criticAnswerSchema.safeParse({ criteria: all(90), findings: [] }).success).toBe(true);
    expect(
      criticAnswerSchema.safeParse({
        criteria: all(90),
        findings: [],
        finish: [{ section: "servicos", phone: 3, desktop: 5 }],
      }).success,
    ).toBe(true);
    expect(
      criticAnswerSchema.safeParse({
        criteria: all(90),
        findings: [],
        finish: [{ section: "servicos", phone: 6, desktop: 5 }],
      }).success,
    ).toBe(false);
  });

  it("turns a model's low finish into a note", async () => {
    const first = new ScriptedModelClient([
      JSON.stringify({
        criteria: all(90),
        findings: [],
        finish: [{ section: "servicos", phone: 3, desktop: 5 }],
      }),
    ]);
    const result = await new TwoPassCritic(first, new ScriptedModelClient([])).review(input());
    const notes = result.findings.filter((finding) => finding.check === "agent:finish");
    expect(notes).toHaveLength(1);
    expect(notes[0]?.where).toBe("servicos");
    expect(result.finish).toContainEqual({
      path: "/",
      width: 360,
      section: "servicos",
      score: 3,
      missing: [],
    });
  });

  it("bumps the versions", () => {
    expect(CRITIC_FIRST_PROMPT_VERSION).toBe("critic-first-2026-12-13.1");
    expect(CRITIC_FINAL_PROMPT_VERSION).toBe("critic-final-2026-12-13.1");
    expect(SIMULATED_CRITIC_VERSION).toBe("simulated-critic-2026-12-13.1");
  });

  it("files a finish note on a section it knows, or on the page", () => {
    const notes = finishFindings([
      { path: "/", width: 360, section: "servicos", score: 3, missing: ["piece"] },
      { path: "/", width: 360, section: "Serviços (cards)", score: 2, missing: [] },
    ]);
    expect(notes.map((note) => note.where)).toEqual(["servicos", "page"]);
  });
});
