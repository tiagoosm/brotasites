import { type ServiceId, serviceConfig } from "@/config/services";
import type { UsageSnapshot } from "@/lib/admin/services";
import { stripeLive } from "@/lib/payments/stripe-env";
import type { Missing, ServiceCollector, UsageReaders } from "./types";

// E52 PR 4: the services read from the platform's own database (Trigger.dev jobs, the team's
// alert emails, managed domains, Stripe payments) and the ones with no reader yet (Vercel, the
// account emails Resend sends for Supabase). A metric with no reader is named "to_verify",
// never filled with a 0. A day's or a month's count is read in the morning, so each run also
// files yesterday again with its final total (as the AI collector does).

function snapshot(
  service: ServiceId,
  key: string,
  day: string,
  value: number,
  costUsd: number | null = null,
  quality: UsageSnapshot["quality"] = "real",
): UsageSnapshot {
  const metric = serviceConfig(service).metrics.find((item) => item.key === key);
  if (!metric) throw new Error(`unknown metric ${service}/${key}`);
  return { service, metric: key, day, value, limit: metric.limit, costUsd, quality };
}

export function previousDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** Yesterday (its final total) and today (so far). */
const bothDays = (day: string) => [previousDay(day), day];

export function jobsCollector(readers: Pick<UsageReaders, "jobsOnDay">): ServiceCollector {
  return {
    id: "trigger",
    async collect(day) {
      const snapshots: UsageSnapshot[] = [];
      for (const date of bothDays(day)) {
        const { runs, failures } = await readers.jobsOnDay(date);
        snapshots.push(
          snapshot("trigger", "job_runs", date, runs),
          snapshot("trigger", "job_failures", date, failures),
        );
      }
      return { service: "trigger", snapshots, missing: [] };
    },
  };
}

export function resendCollector(readers: Pick<UsageReaders, "alertEmailsOnDay">): ServiceCollector {
  return {
    id: "resend",
    async collect(day) {
      const snapshots: UsageSnapshot[] = [];
      for (const date of bothDays(day)) {
        snapshots.push(
          snapshot("resend", "alert_emails_day", date, await readers.alertEmailsOnDay(date)),
        );
      }
      return {
        service: "resend",
        snapshots,
        missing: [
          { metric: "emails_day", reason: "to_verify" },
          { metric: "emails_month", reason: "to_verify" },
        ],
      };
    },
  };
}

export function vercelCollector(): ServiceCollector {
  return {
    id: "vercel",
    async collect() {
      return {
        service: "vercel",
        snapshots: [],
        missing: serviceConfig("vercel").metrics.map(
          (metric): Missing => ({ metric: metric.key, reason: "to_verify" }),
        ),
      };
    },
  };
}

export function domainsCollector(readers: Pick<UsageReaders, "domainUsage">): ServiceCollector {
  return {
    id: "domains",
    async collect(day) {
      const yesterday = await readers.domainUsage(previousDay(day));
      const usage = await readers.domainUsage(day);
      // An order registered without a known price makes the month's sum an estimate, never a
      // silent 0 for it.
      const month = (date: string, read: typeof usage) =>
        snapshot(
          "domains",
          "registrations_month",
          date,
          read.monthUsd,
          read.monthUsd,
          read.unpriced > 0 ? "estimado" : "real",
        );
      return {
        service: "domains",
        snapshots: [
          month(previousDay(day), yesterday),
          snapshot("domains", "managed_active", day, usage.active),
          month(day, usage),
          snapshot("domains", "alerts_open", day, usage.alerts),
        ],
        missing: [],
      };
    },
  };
}

/** Until Stripe runs live, payments are tests: never read, never shown (E53 PR 4). */
export function paymentsCollector(
  readers: Pick<UsageReaders, "stripeLivePaidInMonth">,
  env: Record<string, string | undefined>,
): ServiceCollector {
  return {
    id: "stripe",
    async collect(day) {
      if (!stripeLive(env)) {
        return {
          service: "stripe",
          snapshots: [],
          missing: [{ metric: "payments_received", reason: "not_configured" }],
        };
      }
      const snapshots: UsageSnapshot[] = [];
      for (const date of bothDays(day)) {
        snapshots.push(
          snapshot("stripe", "payments_received", date, await readers.stripeLivePaidInMonth(date)),
        );
      }
      return { service: "stripe", snapshots, missing: [] };
    },
  };
}
