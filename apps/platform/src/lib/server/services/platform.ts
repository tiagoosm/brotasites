import { type ServiceId, serviceConfig } from "@/config/services";
import type { UsageSnapshot } from "@/lib/admin/services";
import type { Missing, ServiceCollector, UsageReaders } from "./types";

// E52 PR 4: the services read from the platform's own database (Trigger.dev jobs, the team's
// alert emails, managed domains, Asaas payments) and the ones with no reader yet (Vercel, the
// account emails Resend sends for Supabase). A metric with no reader is named "to_verify",
// never filled with a 0.

function snapshot(
  service: ServiceId,
  key: string,
  day: string,
  value: number,
  costUsd: number | null = null,
): UsageSnapshot {
  const metric = serviceConfig(service).metrics.find((item) => item.key === key);
  if (!metric) throw new Error(`unknown metric ${service}/${key}`);
  return { service, metric: key, day, value, limit: metric.limit, costUsd, quality: "real" };
}

export function jobsCollector(readers: Pick<UsageReaders, "jobsOnDay">): ServiceCollector {
  return {
    id: "trigger",
    async collect(day) {
      const { runs, failures } = await readers.jobsOnDay(day);
      return {
        service: "trigger",
        snapshots: [
          snapshot("trigger", "job_runs", day, runs),
          snapshot("trigger", "job_failures", day, failures),
        ],
        missing: [],
      };
    },
  };
}

export function resendCollector(readers: Pick<UsageReaders, "alertEmailsOnDay">): ServiceCollector {
  return {
    id: "resend",
    async collect(day) {
      const sent = await readers.alertEmailsOnDay(day);
      return {
        service: "resend",
        snapshots: [snapshot("resend", "alert_emails_day", day, sent)],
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
      const usage = await readers.domainUsage(day);
      return {
        service: "domains",
        snapshots: [
          snapshot("domains", "managed_active", day, usage.active),
          snapshot("domains", "registrations_month", day, usage.monthUsd, usage.monthUsd),
          snapshot("domains", "alerts_open", day, usage.alerts),
        ],
        missing: [],
      };
    },
  };
}

/** Until Asaas is on, payments are tests (stub): never read, never shown. */
export function paymentsCollector(
  readers: Pick<UsageReaders, "asaasPaidInMonth">,
  env: Record<string, string | undefined>,
): ServiceCollector {
  return {
    id: "asaas",
    async collect(day) {
      if (env.PAYMENTS_MODE !== "asaas") {
        return {
          service: "asaas",
          snapshots: [],
          missing: [{ metric: "payments_received", reason: "not_configured" }],
        };
      }
      const paid = await readers.asaasPaidInMonth(day);
      return {
        service: "asaas",
        snapshots: [snapshot("asaas", "payments_received", day, paid)],
        missing: [],
      };
    },
  };
}
