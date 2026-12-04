import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/jobs", () => ({ triggerJob: async (id: string) => id !== "bad" }));

const { auditRow, startWaitingJobs, who } = await import("./health");

describe("audit rows", () => {
  it("names the member as Você or by a short id, never by e-mail", () => {
    expect(who("t1", "t1")).toBe("Você");
    expect(who("0123456789abcdef", "t1")).toBe("Equipe (01234567)");
    expect(who(null, "t1")).toBe("Conta removida");
  });

  it("labels each action in pt-BR and keeps an unknown one as is", () => {
    const base = { id: 1, admin_id: "t1", created_at: "2026-12-04T10:00:00Z", detail: {} };
    expect(auditRow({ ...base, action: "generation_pause" }, "t1").label).toBe("Geração pausada");
    expect(auditRow({ ...base, action: "old_thing" }, "t1").label).toBe("old_thing");
  });
});

describe("startWaitingJobs", () => {
  it("starts every waiting job, page by page, and counts only the ones that started", async () => {
    const jobs = ["j1", "j2", "bad", "j4", "j5"].map((id, i) => ({
      id,
      created_at: `2026-12-04T10:0${i}:00Z`,
    }));
    const pages: (string | null)[] = [];
    const db = {
      from: () => {
        let after: string | null = null;
        const query = {
          select: () => query,
          eq: () => query,
          in: () => query,
          order: () => query,
          limit: () => query,
          gt: (_: string, value: string) => {
            after = value;
            return query;
          },
        };
        return Object.assign(query, {
          // biome-ignore lint/suspicious/noThenProperty: stands in for the awaited query builder
          then: (resolve: (value: unknown) => void) => {
            pages.push(after);
            const rows = jobs.filter((job) => !after || job.created_at > after).slice(0, 2);
            resolve({ data: rows, error: null });
          },
        });
      },
    };
    expect(await startWaitingJobs(db as never, 1000, 2)).toBe(4);
    expect(pages).toEqual([null, "2026-12-04T10:01:00Z", "2026-12-04T10:03:00Z"]);
  });
});
