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

// One query per dataset, so a wrong name ("to verify") blanks only its own metrics.
const QUERIES = {
  workers: `query Workers($account: string!, $dayStart: Time!, $dayEnd: Time!) {
  viewer { accounts(filter: { accountTag: $account }) {
    workers: workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: $dayStart, datetime_lt: $dayEnd }) {
      sum { requests }
    }
  } }
}`,
  storage: `query Storage($account: string!, $recent: Time!, $now: Time!) {
  viewer { accounts(filter: { accountTag: $account }) {
    r2Storage: r2StorageAdaptiveGroups(limit: 1000, filter: { datetime_geq: $recent, datetime_leq: $now }, orderBy: [datetime_DESC]) {
      max { payloadSize metadataSize }
      dimensions { datetime bucketName }
    }
  } }
}`,
  operations: `query Operations($account: string!, $monthStart: Time!, $now: Time!) {
  viewer { accounts(filter: { accountTag: $account }) {
    r2Operations: r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $monthStart, datetime_leq: $now }) {
      sum { requests }
      dimensions { actionType }
    }
  } }
}`,
} as const;

const DATASET_METRICS = {
  workers: ["workers_requests"],
  storage: ["r2_storage_bytes"],
  operations: ["r2_class_a", "r2_class_b"],
} as const;

const ANALYTICS = ["workers_requests", "r2_storage_bytes", "r2_class_a", "r2_class_b"] as const;

/** Cloudflare's GraphQL can hang; the panel waits this long per query. */
const TIMEOUT_MS = 10_000;

interface Account {
  workers?: Array<{ sum?: { requests?: number } }>;
  r2Storage?: Array<{
    max?: { payloadSize?: number; metadataSize?: number };
    dimensions?: { datetime?: string; bucketName?: string };
  }>;
  r2Operations?: Array<{ sum?: { requests?: number }; dimensions?: { actionType?: string } }>;
}

interface Answer {
  data?: { viewer?: { accounts?: Account[] } } | null;
  errors?: unknown[] | null;
}

function previousUtcDay(now: Date): string {
  const day = new Date(now);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/** Each bucket's newest sample, summed: the stored size now, across buckets. */
function storedBytes(groups: NonNullable<Account["r2Storage"]>): number {
  const newest = new Map<string, { at: string; bytes: number }>();
  for (const group of groups) {
    const bucket = group.dimensions?.bucketName ?? "";
    const at = group.dimensions?.datetime ?? "";
    const bytes = (group.max?.payloadSize ?? 0) + (group.max?.metadataSize ?? 0);
    const seen = newest.get(bucket);
    if (!seen || at > seen.at) newest.set(bucket, { at, bytes });
  }
  return [...newest.values()].reduce((sum, item) => sum + item.bytes, 0);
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

  async function query(
    name: keyof typeof QUERIES,
    variables: Record<string, string>,
  ): Promise<Account | null> {
    let response: Response;
    try {
      response = await options.fetch(ENDPOINT, {
        method: "POST",
        headers: { authorization: `Bearer ${options.token}`, "content-type": "application/json" },
        body: JSON.stringify({ query: QUERIES[name], variables }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      log(`services/cloudflare: ${name} network`);
      return null;
    }
    if (!response.ok) {
      log(`services/cloudflare: http_${response.status}`);
      return null;
    }
    const body = (await response.json().catch(() => null)) as Answer | null;
    const account = body?.data?.viewer?.accounts?.[0];
    if (!body || (body.errors && body.errors.length > 0) || !account) {
      log(`services/cloudflare: ${name} graphql_errors`);
      return null;
    }
    return account;
  }

  async function analytics(day: string): Promise<{ rows: UsageSnapshot[]; missing: Missing[] }> {
    if (!options.token || !options.accountId) {
      return {
        rows: [],
        missing: ANALYTICS.map((key) => ({ metric: key, reason: "not_configured" })),
      };
    }
    const now = options.now?.() ?? new Date();
    const iso = now.toISOString();
    // Workers Free counts requests per UTC day: the last complete one, filed under that day.
    const requestsDay = previousUtcDay(now);
    const recent = new Date(now.getTime() - 2 * 24 * 3600_000).toISOString();
    const account = options.accountId;
    const [workers, storage, operations] = await Promise.all([
      query("workers", {
        account,
        dayStart: `${requestsDay}T00:00:00Z`,
        dayEnd: `${iso.slice(0, 10)}T00:00:00Z`,
      }),
      query("storage", { account, recent, now: iso }),
      // R2 bills by UTC calendar month.
      query("operations", { account, monthStart: `${iso.slice(0, 7)}-01T00:00:00Z`, now: iso }),
    ]);
    const rows: UsageSnapshot[] = [];
    const missing: Missing[] = [];
    const unreadable = (dataset: keyof typeof DATASET_METRICS) => {
      for (const key of DATASET_METRICS[dataset])
        missing.push({ metric: key, reason: "unreadable" });
    };
    if (workers) {
      const requests = (workers.workers ?? []).reduce(
        (sum, row) => sum + (row.sum?.requests ?? 0),
        0,
      );
      rows.push(snapshot("workers_requests", requestsDay, requests));
    } else unreadable("workers");
    // An empty storage answer is a delay or a wrong filter, never "0 bytes stored".
    if (storage?.r2Storage && storage.r2Storage.length > 0) {
      rows.push(snapshot("r2_storage_bytes", day, storedBytes(storage.r2Storage)));
    } else {
      if (storage) log("services/cloudflare: storage empty");
      unreadable("storage");
    }
    if (operations) {
      let classA = 0;
      let classB = 0;
      for (const row of operations.r2Operations ?? []) {
        const action = row.dimensions?.actionType ?? "";
        const count = row.sum?.requests ?? 0;
        if (CLASS_A.has(action)) classA += count;
        else if (CLASS_B.has(action)) classB += count;
      }
      rows.push(snapshot("r2_class_a", day, classA), snapshot("r2_class_b", day, classB));
    } else unreadable("operations");
    return { rows, missing };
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
