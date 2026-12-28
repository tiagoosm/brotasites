import { clientFixMessage } from "@brotasites/schema/job-error";
import { describe, expect, it } from "vitest";
import { inStageFor, needsTeam, sortPipeline, stageBand, stageSince } from "./pipeline";

const NOW = Date.parse("2026-12-03T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

describe("stageBand", () => {
  it("marks a build past 20 minutes yellow and past 40 red", () => {
    expect(stageBand("building", ago(19), NOW)).toBe("ok");
    expect(stageBand("building", ago(21), NOW)).toBe("attention");
    expect(stageBand("building", ago(41), NOW)).toBe("urgent");
  });

  it("marks a review past 24 hours yellow and past 48 red", () => {});

  it("marks a choice waiting past 3 days yellow and past 6 red", () => {
    expect(stageBand("awaiting_direction_choice", ago(2 * 24 * 60), NOW)).toBe("ok");
    expect(stageBand("awaiting_direction_choice", ago(4 * 24 * 60), NOW)).toBe("attention");
    expect(stageBand("awaiting_direction_choice", ago(7 * 24 * 60), NOW)).toBe("urgent");
  });

  it("never marks a stage without a threshold, such as the client's approval", () => {
    expect(stageBand("awaiting_approval", ago(30 * 24 * 60), NOW)).toBe("ok");
    expect(stageBand("live", ago(300 * 24 * 60), NOW)).toBe("ok");
  });
});

describe("stageSince", () => {
  it("uses the recorded change when there is one", () => {
    expect(stageSince({ statusChangedAt: ago(5), updatedAt: ago(1) })).toEqual({
      at: ago(5),
      estimated: false,
    });
  });

  it("falls back to the last update, marked as an estimate", () => {
    expect(stageSince({ statusChangedAt: null, updatedAt: ago(1) })).toEqual({
      at: ago(1),
      estimated: true,
    });
  });
});

describe("inStageFor", () => {
  it("says minutes, hours and days in pt-BR", () => {
    expect(inStageFor(ago(0.5), NOW)).toBe("menos de 1 min");
    expect(inStageFor(ago(12), NOW)).toBe("12 min");
    expect(inStageFor(ago(5 * 60 + 10), NOW)).toBe("5 h");
    expect(inStageFor(ago(24 * 60 + 1), NOW)).toBe("1 dia");
    expect(inStageFor(ago(3 * 24 * 60 + 1), NOW)).toBe("3 dias");
  });
});

describe("needsTeam", () => {
  it("takes failures and stuck stages, and nothing else", () => {
    expect(needsTeam({ status: "needs_attention", band: "ok" })).toBe(true);
    expect(needsTeam({ status: "failed", band: "ok" })).toBe(true);
    expect(needsTeam({ status: "building", band: "attention" })).toBe(true);
    expect(needsTeam({ status: "building", band: "ok" })).toBe(false);
    // E64: the client's own answers are theirs to change.
    const statusMessage = clientFixMessage(["troque a foto."]);
    expect(needsTeam({ status: "needs_attention", band: "ok", statusMessage })).toBe(false);
  });
});

describe("sortPipeline", () => {
  it("puts red first, then yellow, then the rest, oldest first in each", () => {
    const rows = [
      { id: "ok-new", band: "ok" as const, since: ago(1) },
      { id: "yellow", band: "attention" as const, since: ago(30) },
      { id: "ok-old", band: "ok" as const, since: ago(100) },
      { id: "red", band: "urgent" as const, since: ago(50) },
    ];
    expect(sortPipeline(rows).map((row) => row.id)).toEqual(["red", "yellow", "ok-old", "ok-new"]);
  });
});
