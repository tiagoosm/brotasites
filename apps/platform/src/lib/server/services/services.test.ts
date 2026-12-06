import { describe, expect, it, vi } from "vitest";
import type { UsageSnapshot } from "@/lib/admin/services";
import { aiCollector } from "./ai";
import { cloudflareCollector } from "./cloudflare";
import { runServiceCollection } from "./run";
import { supabaseCollector } from "./supabase";
import type { ServiceCollector, UsageReaders } from "./types";

const DAY = "2026-12-03";
const TOKEN = "segredo-de-teste-123";

function readers(overrides: Partial<UsageReaders> = {}): UsageReaders {
  return {
    aiSpend: async () => [
      { day: "2026-12-01", usd: 1.5 },
      { day: "2026-12-03", usd: 4 },
    ],
    supabaseUsage: async () => ({ dbBytes: 30_000_000, storageBytes: 2_000_000, mau: 12 }),
    customHostnames: async () => 3,
    jobsOnDay: async () => ({ runs: 0, failures: 0 }),
    alertEmailsOnDay: async () => 0,
    domainUsage: async () => ({ active: 0, monthUsd: 0, unpriced: 0, alerts: 0 }),
    stripeLivePaidInMonth: async () => 0,
    save: vi.fn(async () => {}),
    ...overrides,
  };
}

function byMetric(rows: UsageSnapshot[]) {
  return (metric: string): UsageSnapshot => {
    const found = rows.find((row) => row.metric === metric);
    if (!found) throw new Error(`no ${metric}`);
    return found;
  };
}

describe("aiCollector", () => {
  it("reads today's spend against the budget and the month's sum", async () => {
    const result = await aiCollector(readers(), { dailyBudgetUsd: 20 }).collect(DAY);
    const rows = byMetric(result.snapshots.filter((row) => row.day === DAY));
    expect(rows("spend_today")).toMatchObject({
      day: DAY,
      value: 4,
      limit: 20,
      costUsd: 4,
      quality: "real",
    });
    expect(rows("spend_month")).toMatchObject({
      value: 5.5,
      limit: null,
      costUsd: 5.5,
      quality: "real",
    });
  });

  it("reads 0 for a day without any AI call (the table has no row)", async () => {
    const result = await aiCollector(readers({ aiSpend: async () => [] }), {
      dailyBudgetUsd: 20,
    }).collect(DAY);
    expect(byMetric(result.snapshots.filter((row) => row.day === DAY))("spend_today").value).toBe(
      0,
    );
  });
});

describe("supabaseCollector", () => {
  it("files the size, the files and the monthly people, the last one as an estimate", async () => {
    const result = await supabaseCollector(readers()).collect(DAY);
    const rows = byMetric(result.snapshots);
    expect(rows("db_bytes")).toMatchObject({ value: 30_000_000, quality: "real", costUsd: null });
    expect(rows("storage_bytes").value).toBe(2_000_000);
    expect(rows("mau")).toMatchObject({ value: 12, quality: "estimado" });
    expect(result.missing).toEqual([{ metric: "egress", reason: "to_verify" }]);
  });
});

function graphqlBody() {
  return {
    data: {
      viewer: {
        accounts: [
          {
            workers: [{ sum: { requests: 1200 } }, { sum: { requests: 300 } }],
            r2Storage: [{ max: { payloadSize: 5_000_000, metadataSize: 1000 } }],
            r2Operations: [
              { sum: { requests: 40 }, dimensions: { actionType: "PutObject" } },
              { sum: { requests: 10 }, dimensions: { actionType: "ListObjects" } },
              { sum: { requests: 900 }, dimensions: { actionType: "GetObject" } },
              { sum: { requests: 7 }, dimensions: { actionType: "DeleteObject" } },
            ],
          },
        ],
      },
    },
  };
}

describe("cloudflareCollector", () => {
  it("names every analytics metric as not configured without a token", async () => {
    const fetcher = vi.fn();
    const result = await cloudflareCollector({
      accountId: "acc",
      token: undefined,
      fetch: fetcher,
      readers: readers(),
    }).collect(DAY);
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.missing.map((item) => item.metric)).toEqual(
      expect.arrayContaining(["workers_requests", "r2_storage_bytes", "r2_class_a", "r2_class_b"]),
    );
    expect(result.missing.every((item) => item.reason !== "unreadable")).toBe(true);
    // The custom domains come from the database, so they are still read.
    expect(byMetric(result.snapshots)("saas_hostnames").value).toBe(3);
  });

  it("writes nothing for the analytics when Cloudflare refuses, and never logs the token", async () => {
    const log = vi.fn();
    const result = await cloudflareCollector({
      accountId: "acc",
      token: TOKEN,
      fetch: async () => new Response("{}", { status: 403 }),
      readers: readers(),
      log,
    }).collect(DAY);
    expect(result.snapshots.map((row) => row.metric)).toEqual(["saas_hostnames"]);
    expect(result.missing.find((item) => item.metric === "workers_requests")?.reason).toBe(
      "unreadable",
    );
    expect(log).toHaveBeenCalledWith("services/cloudflare: http_403");
    expect(JSON.stringify(log.mock.calls)).not.toContain(TOKEN);
  });

  it("reads GraphQL errors in a 200 answer as unreadable", async () => {
    const result = await cloudflareCollector({
      accountId: "acc",
      token: TOKEN,
      fetch: async () => Response.json({ data: null, errors: [{ message: "no" }] }),
      readers: readers(),
      log: () => {},
    }).collect(DAY);
    expect(result.missing.find((item) => item.metric === "r2_class_a")?.reason).toBe("unreadable");
  });

  it("maps the answer to requests, storage and the two R2 classes", async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json(graphqlBody()),
    );
    const result = await cloudflareCollector({
      accountId: "acc",
      token: TOKEN,
      fetch: fetcher,
      readers: readers(),
      // The requests are the last whole UTC day before "now": pin the clock to DAY.
      now: () => new Date(`${DAY}T15:00:00Z`),
    }).collect(DAY);
    const rows = byMetric(result.snapshots);
    // The day's requests are the last complete UTC day's, filed under that day.
    expect(rows("workers_requests")).toMatchObject({
      value: 1500,
      day: "2026-12-02",
      limit: 100_000,
    });
    expect(rows("r2_storage_bytes").value).toBe(5_001_000);
    expect(rows("r2_class_a").value).toBe(50);
    expect(rows("r2_class_b").value).toBe(900);
    expect(rows("r2_class_a").quality).toBe("real");
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe(
      `Bearer ${TOKEN}`,
    );
    expect(result.missing).toEqual([{ metric: "kv_operations", reason: "to_verify" }]);
  });
});

describe("runServiceCollection", () => {
  it("saves what the others collected when one collector throws", async () => {
    const save = vi.fn(async (_rows: UsageSnapshot[]) => {});
    const broken: ServiceCollector = {
      id: "supabase",
      collect: async () => {
        throw new Error("boom");
      },
    };
    const answer = await runServiceCollection(
      readers({ save }),
      [aiCollector(readers(), { dailyBudgetUsd: 20 }), broken],
      DAY,
      () => {},
    );
    expect(answer.failed).toEqual(["supabase"]);
    expect(answer.saved).toBe(4);
    expect(save.mock.calls[0]?.[0].map((row) => row.metric)).toEqual([
      "spend_today",
      "spend_month",
      "spend_today",
      "spend_month",
    ]);
  });

  it("reports what could not be read, per service", async () => {
    const answer = await runServiceCollection(
      readers(),
      [supabaseCollector(readers())],
      DAY,
      () => {},
    );
    expect(answer.missing).toEqual([
      { service: "supabase", metric: "egress", reason: "to_verify" },
    ]);
  });
});

describe("review fixes", () => {
  it("rewrites yesterday's AI spend with the day's final total", async () => {
    const result = await aiCollector(
      readers({
        aiSpend: async () => [
          { day: "2026-11-30", usd: 7 },
          { day: "2026-12-01", usd: 2 },
        ],
      }),
      { dailyBudgetUsd: 20 },
    ).collect("2026-12-01");
    const rows = result.snapshots.map((row) => `${row.metric} ${row.day} ${row.value}`);
    expect(rows).toEqual([
      "spend_today 2026-11-30 7",
      "spend_month 2026-11-30 7",
      "spend_today 2026-12-01 2",
      "spend_month 2026-12-01 2",
    ]);
  });

  it("bills nothing extra on the Supabase Free plan", async () => {
    const result = await supabaseCollector(readers()).collect(DAY);
    expect(result.snapshots.every((row) => row.costUsd === null)).toBe(true);
  });

  it("reads an empty storage answer as unreadable, not 0, and keeps the other datasets", async () => {
    const body = graphqlBody();
    const account = body.data.viewer.accounts[0];
    if (account) account.r2Storage = [];
    const result = await cloudflareCollector({
      accountId: "acc",
      token: TOKEN,
      fetch: async () => Response.json(body),
      readers: readers(),
      log: () => {},
    }).collect(DAY);
    expect(result.snapshots.map((row) => row.metric)).not.toContain("r2_storage_bytes");
    expect(result.missing).toContainEqual({ metric: "r2_storage_bytes", reason: "unreadable" });
    expect(result.snapshots.map((row) => row.metric)).toContain("workers_requests");
  });

  it("sums the newest sample of each bucket", async () => {
    const body = graphqlBody() as unknown as {
      data: { viewer: { accounts: Array<Record<string, unknown>> } };
    };
    const account = body.data.viewer.accounts[0];
    if (account)
      account.r2Storage = [
        {
          max: { payloadSize: 900, metadataSize: 0 },
          dimensions: { datetime: "2026-12-02T10:00:00Z", bucketName: "a" },
        },
        {
          max: { payloadSize: 500, metadataSize: 0 },
          dimensions: { datetime: "2026-12-03T10:00:00Z", bucketName: "a" },
        },
        {
          max: { payloadSize: 200, metadataSize: 10 },
          dimensions: { datetime: "2026-12-03T09:00:00Z", bucketName: "b" },
        },
      ];
    const result = await cloudflareCollector({
      accountId: "acc",
      token: TOKEN,
      fetch: async () => Response.json(body),
      readers: readers(),
    }).collect(DAY);
    expect(result.snapshots.find((row) => row.metric === "r2_storage_bytes")?.value).toBe(710);
  });

  it("files gaps it could not read, never the ones still to verify", async () => {
    const save = vi.fn(async () => {});
    const answer = await runServiceCollection(
      readers({ save }),
      [
        cloudflareCollector({
          accountId: undefined,
          token: undefined,
          fetch: vi.fn(),
          readers: readers(),
        }),
      ],
      DAY,
      () => {},
    );
    const gaps = (
      save.mock.calls[0] as unknown as [unknown[], Array<{ metric: string; reason: string }>]
    )[1];
    expect(gaps.map((gap) => gap.metric)).toContain("workers_requests");
    expect(gaps.every((gap) => gap.reason !== "to_verify")).toBe(true);
    expect(answer.missing.length).toBeGreaterThan(gaps.length);
  });
});
