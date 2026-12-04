import { beforeEach, describe, expect, it, vi } from "vitest";

// E52 PR 6: the pause. A reason and a confirmation are required; asking twice writes one audit
// row; lifting the pause starts the jobs that waited.

const state = vi.hoisted(() => ({
  changed: true,
  audits: [] as string[],
  set: [] as { paused: boolean; reason?: string }[],
  started: 0,
}));

vi.mock("@/lib/server/admin", async (original) => ({
  ...(await original<typeof import("@/lib/server/admin")>()),
  requireAdmin: async () => ({ userId: "t1", db: {}, session: {} }),
}));
vi.mock("@/lib/server/rate-limit", () => ({
  rulesFor: () => [],
  withinLimits: async () => true,
}));
vi.mock("@/lib/server/generation-pause", () => ({
  setPause: async (_db: unknown, change: { paused: boolean; reason?: string }) => {
    state.set.push({ paused: change.paused, reason: change.reason });
    return state.changed;
  },
}));
vi.mock("@/lib/server/audit", () => ({
  recordAdminAction: async (_db: unknown, _id: string, entry: { action: string }) => {
    state.audits.push(entry.action);
    return true;
  },
}));
vi.mock("@/lib/server/health", () => ({
  collectSystem: async () => ({ checks: [], pause: null, audit: null }),
  startWaitingJobs: async () => {
    state.started += 1;
    return 3;
  },
}));

const { POST } = await import("./route");
const post = (body: unknown) =>
  POST(
    new Request("https://brotasites.com.br/api/admin/system", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  state.changed = true;
  state.audits = [];
  state.set = [];
  state.started = 0;
});

describe("POST /api/admin/system", () => {
  it("needs a reason and a confirmation to pause", async () => {
    expect((await post({ action: "pause", confirm: true })).status).toBe(400);
    expect((await post({ action: "pause", reason: "Gasto alto" })).status).toBe(400);
    expect((await post({ action: "pause", reason: "x", confirm: true })).status).toBe(400);
    expect(state.set).toEqual([]);
  });

  it("pauses and writes one audit row", async () => {
    const answer = await post({ action: "pause", reason: "Gasto alto", confirm: true });
    expect(await answer.json()).toEqual({ paused: true, changed: true, started: 0 });
    expect(state.set).toEqual([{ paused: true, reason: "Gasto alto" }]);
    expect(state.audits).toEqual(["generation_pause"]);
  });

  it("writes nothing to the log when the pause was already on", async () => {
    state.changed = false;
    await post({ action: "pause", reason: "Gasto alto", confirm: true });
    expect(state.audits).toEqual([]);
  });

  it("lifting the pause starts the jobs that waited", async () => {
    const answer = await post({ action: "resume", confirm: true });
    expect(await answer.json()).toEqual({ paused: false, changed: true, started: 3 });
    expect(state.audits).toEqual(["generation_resume"]);
  });

  it("starts nothing when the pause was not on", async () => {
    state.changed = false;
    await post({ action: "resume", confirm: true });
    expect(state.started).toBe(0);
  });
});
