import { serviceConfig } from "@/config/services";
import { overageUsd, type UsageSnapshot } from "@/lib/admin/services";
import type { Log, Missing, ServiceCollector, UsageReaders } from "./types";

// Cloudflare usage of the client sites (one Worker, R2), read from the GraphQL Analytics API with
// a read-only token (Account Analytics Read, `CLOUDFLARE_ANALYTICS_API_TOKEN`). Custom domains
// come from our own `site_domains`. KV is "a verificar".
//
// TO VERIFY (developers.cloudflare.com could not be read on 2026-12-03): the dataset and field
// names below and the Class A/B lists, from /analytics/graphql-api/ and /r2/pricing/. A wrong
// name makes Cloudflare answer with `errors`, which the panel shows as "sem dados", never as 0.

const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";

/** R2 actions billed as Class A (writes and lists); Class B are reads. Deletes are free. */
const CLASS_A = new Set([
  "ListBuckets",
  "PutBucket",
  "ListObjects",
  "PutObject",
  "CopyObject",
  "CompleteMultipartUpload",
  "CreateMultipartUpload",
  "ListMultipartUploads",
  "UploadPart",
  "UploadPartCopy",
  "ListParts",
  "PutBucketEncryption",
  "PutBucketCors",
  "PutBucketLifecycleConfiguration",
  "LifecycleStorageTierTransition",
]);
const CLASS_B = new Set([
  "HeadBucket",
  "HeadObject",
  "GetObject",
  "UsageSummary",
  "GetBucketEncryption",
  "GetBucketLocation",
  "GetBucketCors",
  "GetBucketLifecycleConfiguration",
]);

const QUERY = `query Usage($account: string!, $dayStart: Time!, $dayEnd: Time!, $monthStart: Time!, $now: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      workers: workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: $dayStart, datetime_lt: $dayEnd }) {
        sum { requests }
      }
      r2Storage: r2StorageAdaptiveGroups(limit: 1, filter: { datetime_geq: $monthStart, datetime_leq: $now }, orderBy: [datetime_DESC]) {
        max { payloadSize metadataSize }
      }
      r2Operations: r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $monthStart, datetime_leq: $now }) {
        sum { requests }
        dimensions { actionType }
      }
    }
  }
}`;

const ANALYTICS = ["workers_requests", "r2_storage_bytes", "r2_class_a", "r2_class_b"] as const;

interface Answer {
  data?: {
    viewer?: {
      accounts?: Array<{
        workers?: Array<{ sum?: { requests?: number } }>;
        r2Storage?: Array<{ max?: { payloadSize?: number; metadataSize?: number } }>;
        r2Operations?: Array<{ sum?: { requests?: number }; dimensions?: { actionType?: string } }>;
      }>;
    };
  } | null;
  errors?: unknown[] | null;
}

function previousUtcDay(now: Date): string {
  const day = new Date(now);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export interface CloudflareOptions {
  accountId: string | undefined;
  token: string | undefined;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  readers: Pick<UsageReaders, "customHostnames">;
  log?: Log;
  now?: () => Date;
}

export function cloudflareCollector(options: CloudflareOptions): ServiceCollector {
  const config = serviceConfig("cloudflare");
  const log = options.log ?? ((line: string) => console.warn(line));
  const metric = (key: string) => config.metrics.find((item) => item.key === key);
  const snapshot = (key: string, day: string, value: number): UsageSnapshot => {
    const found = metric(key);
    const limit = found?.limit ?? null;
    return {
      service: "cloudflare",
      metric: key,
      day,
      value,
      limit,
      costUsd: overageUsd(value, limit, found?.overageUsdPerUnit ?? null),
      quality: "real",
    };
  };

  async function analytics(day: string): Promise<{ rows: UsageSnapshot[]; missing: Missing[] }> {
    if (!options.token || !options.accountId) {
      return {
        rows: [],
        missing: ANALYTICS.map((key) => ({ metric: key, reason: "not_configured" })),
      };
    }
    const unreadable = (code: string) => {
      log(`services/cloudflare: ${code}`);
      return {
        rows: [],
        missing: ANALYTICS.map((key) => ({ metric: key, reason: "unreadable" as const })),
      };
    };
    const now = options.now?.() ?? new Date();
    // Workers Free counts requests per UTC day: the last complete one, filed under that day.
    const requestsDay = previousUtcDay(now);
    const variables = {
      account: options.accountId,
      dayStart: `${requestsDay}T00:00:00Z`,
      dayEnd: `${now.toISOString().slice(0, 10)}T00:00:00Z`,
      monthStart: `${day.slice(0, 7)}-01T00:00:00Z`,
      now: now.toISOString(),
    };
    let response: Response;
    try {
      response = await options.fetch(ENDPOINT, {
        method: "POST",
        headers: { authorization: `Bearer ${options.token}`, "content-type": "application/json" },
        body: JSON.stringify({ query: QUERY, variables }),
      });
    } catch {
      return unreadable("network");
    }
    if (!response.ok) return unreadable(`http_${response.status}`);
    const body = (await response.json().catch(() => null)) as Answer | null;
    const account = body?.data?.viewer?.accounts?.[0];
    if (!body || (body.errors && body.errors.length > 0) || !account) {
      return unreadable("graphql_errors");
    }
    const requests = (account.workers ?? []).reduce(
      (sum, row) => sum + (row.sum?.requests ?? 0),
      0,
    );
    const stored = account.r2Storage?.[0]?.max;
    let classA = 0;
    let classB = 0;
    for (const row of account.r2Operations ?? []) {
      const action = row.dimensions?.actionType ?? "";
      const count = row.sum?.requests ?? 0;
      if (CLASS_A.has(action)) classA += count;
      else if (CLASS_B.has(action)) classB += count;
    }
    return {
      rows: [
        snapshot("workers_requests", requestsDay, requests),
        snapshot("r2_storage_bytes", day, (stored?.payloadSize ?? 0) + (stored?.metadataSize ?? 0)),
        snapshot("r2_class_a", day, classA),
        snapshot("r2_class_b", day, classB),
      ],
      missing: [],
    };
  }

  return {
    id: "cloudflare",
    async collect(day) {
      const [cloud, hostnames] = await Promise.all([
        analytics(day),
        options.readers.customHostnames().then(
          (count) => count,
          () => null,
        ),
      ]);
      const missing: Missing[] = [...cloud.missing];
      const snapshots = [...cloud.rows];
      if (hostnames === null) missing.push({ metric: "saas_hostnames", reason: "unreadable" });
      else snapshots.push(snapshot("saas_hostnames", day, hostnames));
      missing.push({ metric: "kv_operations", reason: "to_verify" });
      return { service: "cloudflare", snapshots, missing };
    },
  };
}
