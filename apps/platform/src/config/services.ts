// Limits and prices of the services the platform uses, for the team panel (E52, "Serviços").
// Every value says when it was checked in the official documentation; a value that could not be
// checked is `toVerify` and the panel says "a verificar". Prices in USD, before taxes. Changing a
// plan means changing it here.
//
// Sources:
// - Supabase: supabase.com/docs/guides/platform/billing-on-supabase and /manage-your-usage/*
//   (Free plan: database 500 MB per project, storage 1 GB, 50,000 MAU, egress 5 GB uncached;
//   Pro overage: $0.125/GB disk, $0.021/GB storage, $0.00325/MAU), checked 2026-12-03. Free does
//   not bill past its limits (the project is limited instead), and Pro has its own fee and larger
//   quotas, so no overage cost is shown while on Free (overageUsdPerUnit null).
// - Cloudflare: developers.cloudflare.com /workers/platform/pricing/, /r2/pricing/,
//   /cloudflare-for-platforms/cloudflare-for-saas/plans/ (CLAUDE.md table), checked 2026-10-25.
//   Workers KV limits: to verify (E12 left them open; the docs could not be read on 2026-12-03).
// - AI: the daily budget the jobs enforce (lib/admin/budget.ts), read at run time.
// - Trigger.dev: runs and failures come from the platform's own `jobs` table. The Free plan's
//   limits are to verify (trigger.dev could not be read from the build session on 2026-12-04).
// - Resend: 100 emails per day and 3,000 per month, read from the owner's Resend account (its
//   usage page, through the Resend MCP) on 2026-12-04. The account's own sends (sign-up,
//   resets) go through Supabase's SMTP and are not counted here: to verify, no reader yet.
// - Vercel: Hobby limits to verify (vercel.com/docs/limits could not be read on 2026-12-04);
//   no reader yet.
// - Domains: the managed domains (E51) from `domain_orders`; their price is what was paid.
// - Payments (Stripe, E53): only real payments (livemode) once Stripe runs live
//   (PAYMENTS_MODE=stripe with a live key and STRIPE_LIVE=on). Test and stub payments are never
//   shown.

export const MB = 1024 ** 2;
export const GB = 1024 ** 3;

/** A metric is "perto do limite" from this share of its limit. */
export const ALERT_RATIO = 0.8;

export type ServiceId =
  | "ai"
  | "supabase"
  | "cloudflare"
  | "trigger"
  | "resend"
  | "vercel"
  | "domains"
  | "stripe";
export type MetricUnit = "usd" | "bytes" | "count";

export interface MetricConfig {
  key: string;
  label: string;
  unit: MetricUnit;
  /** The free or included amount; null when there is none (or it is read elsewhere). */
  limit: number | null;
  /** What the limit counts: one day, the calendar month, or the current size. */
  period: "day" | "month" | "now";
  /** USD per unit past the limit (on the paid plan); null when unknown or not billed. */
  overageUsdPerUnit: number | null;
  toVerify?: boolean;
  /** The limit comes from the AI budget in the environment, not from here. */
  limitFrom?: "aiBudget";
  /** A setting the metric needs (a read-only token); without it the panel says so. */
  needs?: "cloudflare_analytics" | "stripe_live";
}

export interface ServiceConfig {
  id: ServiceId;
  name: string;
  plan: string;
  checkedOn: string | null;
  metrics: MetricConfig[];
}

export const services: ServiceConfig[] = [
  {
    id: "ai",
    name: "IA (Claude)",
    plan: "Orçamento diário do ambiente",
    checkedOn: "2026-12-03",
    metrics: [
      {
        key: "spend_today",
        label: "Gasto de hoje",
        unit: "usd",
        limit: null,
        limitFrom: "aiBudget",
        period: "day",
        overageUsdPerUnit: null,
      },
      {
        key: "spend_month",
        label: "Gasto do mês",
        unit: "usd",
        limit: null,
        period: "month",
        overageUsdPerUnit: null,
      },
    ],
  },
  {
    id: "supabase",
    name: "Supabase",
    plan: "Free",
    checkedOn: "2026-12-03",
    metrics: [
      {
        key: "db_bytes",
        label: "Banco de dados",
        unit: "bytes",
        limit: 500 * MB,
        period: "now",
        overageUsdPerUnit: null,
      },
      {
        key: "storage_bytes",
        label: "Arquivos",
        unit: "bytes",
        limit: 1 * GB,
        period: "now",
        overageUsdPerUnit: null,
      },
      {
        key: "mau",
        label: "Usuários ativos no mês",
        unit: "count",
        limit: 50_000,
        period: "month",
        overageUsdPerUnit: null,
      },
      {
        key: "egress",
        label: "Tráfego de saída",
        unit: "bytes",
        limit: 5 * GB,
        period: "month",
        overageUsdPerUnit: null,
        toVerify: true,
      },
    ],
  },
  {
    id: "cloudflare",
    name: "Cloudflare (sites dos clientes)",
    plan: "Workers Free + R2",
    checkedOn: "2026-10-25",
    metrics: [
      {
        key: "workers_requests",
        needs: "cloudflare_analytics",
        label: "Visitas aos sites (pedidos por dia)",
        unit: "count",
        limit: 100_000,
        period: "day",
        // Free fails past the limit; Workers Paid ($5/month) bills $0.30 per million past 10M.
        overageUsdPerUnit: null,
      },
      {
        key: "r2_storage_bytes",
        needs: "cloudflare_analytics",
        label: "Arquivos dos sites (R2)",
        unit: "bytes",
        limit: 10 * GB,
        period: "now",
        overageUsdPerUnit: 0.015 / GB,
      },
      {
        key: "r2_class_a",
        needs: "cloudflare_analytics",
        label: "Gravações no R2 (Classe A, mês)",
        unit: "count",
        limit: 1_000_000,
        period: "month",
        overageUsdPerUnit: 4.5 / 1_000_000,
      },
      {
        key: "r2_class_b",
        needs: "cloudflare_analytics",
        label: "Leituras no R2 (Classe B, mês)",
        unit: "count",
        limit: 10_000_000,
        period: "month",
        overageUsdPerUnit: 0.36 / 1_000_000,
      },
      {
        key: "saas_hostnames",
        label: "Domínios próprios conectados",
        unit: "count",
        limit: 100,
        period: "now",
        overageUsdPerUnit: 0.1,
      },
      {
        key: "kv_operations",
        label: "Leituras no KV (dia)",
        unit: "count",
        limit: null,
        period: "day",
        overageUsdPerUnit: null,
        toVerify: true,
      },
    ],
  },
  {
    id: "trigger",
    name: "Trigger.dev (tarefas)",
    plan: "Free",
    checkedOn: null,
    metrics: [
      {
        key: "job_runs",
        label: "Tarefas no dia",
        unit: "count",
        limit: null,
        period: "day",
        overageUsdPerUnit: null,
        toVerify: true,
      },
      {
        key: "job_failures",
        label: "Tarefas que falharam no dia",
        unit: "count",
        limit: null,
        period: "day",
        overageUsdPerUnit: null,
      },
    ],
  },
  {
    id: "resend",
    name: "Resend (e-mails)",
    plan: "Free",
    checkedOn: "2026-12-04",
    metrics: [
      {
        key: "emails_day",
        label: "E-mails enviados no dia",
        unit: "count",
        limit: 100,
        period: "day",
        overageUsdPerUnit: null,
        toVerify: true,
      },
      {
        key: "emails_month",
        label: "E-mails enviados no mês",
        unit: "count",
        limit: 3_000,
        period: "month",
        overageUsdPerUnit: null,
        toVerify: true,
      },
      {
        key: "alert_emails_day",
        label: "E-mails de alerta enviados à equipe no dia",
        unit: "count",
        limit: 100,
        period: "day",
        overageUsdPerUnit: null,
      },
    ],
  },
  {
    id: "vercel",
    name: "Vercel (plataforma)",
    plan: "Hobby",
    checkedOn: null,
    metrics: [
      {
        key: "function_invocations",
        label: "Chamadas de funções no mês",
        unit: "count",
        limit: null,
        period: "month",
        overageUsdPerUnit: null,
        toVerify: true,
      },
      {
        key: "fast_data_transfer",
        label: "Tráfego no mês",
        unit: "bytes",
        limit: null,
        period: "month",
        overageUsdPerUnit: null,
        toVerify: true,
      },
    ],
  },
  {
    id: "domains",
    name: "Domínios gerenciados",
    plan: "Registro pela BrotaSites (E51)",
    checkedOn: null,
    metrics: [
      {
        key: "managed_active",
        label: "Domínios no ar",
        unit: "count",
        limit: null,
        period: "now",
        overageUsdPerUnit: null,
      },
      {
        key: "registrations_month",
        label: "Gasto com registros no mês",
        unit: "usd",
        limit: null,
        period: "month",
        overageUsdPerUnit: null,
      },
      {
        key: "alerts_open",
        label: "Pedidos com alerta",
        unit: "count",
        limit: null,
        period: "now",
        overageUsdPerUnit: null,
      },
    ],
  },
  {
    id: "stripe",
    name: "Pagamentos (Stripe)",
    plan: "Ainda não ligado",
    checkedOn: null,
    metrics: [
      {
        key: "payments_received",
        needs: "stripe_live",
        label: "Pagamentos reais aprovados no mês",
        unit: "count",
        limit: null,
        period: "month",
        overageUsdPerUnit: null,
      },
    ],
  },
];

export function serviceConfig(id: ServiceId): ServiceConfig {
  const found = services.find((service) => service.id === id);
  if (!found) throw new Error(`unknown service ${id}`);
  return found;
}
