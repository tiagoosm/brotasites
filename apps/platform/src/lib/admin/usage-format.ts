import { GB, MB, type MetricUnit, type ServiceId } from "@/config/services";
import type { MissingReason } from "./services";

// How the "Serviços" page writes a usage value (pt-BR): sizes in MB/GB, counts with a thousands
// separator, dollars as dollars. A missing value is "sem dados", never 0.

const oneDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const dollars = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatUsage(value: number | null, unit: MetricUnit): string {
  if (value === null) return "sem dados";
  if (unit === "usd") return dollars.format(value).replace(/\s/g, " ");
  if (unit === "count") return whole.format(value);
  if (value >= GB) return `${oneDecimal.format(value / GB)} GB`;
  return `${whole.format(value / MB)} MB`;
}

export function usageShare(value: number, limit: number | null, unit: MetricUnit): string {
  if (limit === null || limit <= 0) return formatUsage(value, unit);
  const percent = Math.round((value / limit) * 100);
  return `${formatUsage(value, unit)} de ${formatUsage(limit, unit)} (${percent}%)`;
}

export function missingText(reason: MissingReason, service?: ServiceId): string {
  switch (reason) {
    case "not_configured":
      return service === "stripe"
        ? "Sem dados ainda: os pagamentos reais começam quando a Stripe for ligada em modo real."
        : "Sem dados: falta o token de leitura da Cloudflare (docs/owner-steps.md).";
    case "to_verify":
      return "Sem dados: a forma de medir ainda está a verificar.";
    case "unreadable":
      return "Não foi possível ler agora. Tente atualizar mais tarde.";
    default:
      return 'Ainda sem coleta. Use "Atualizar agora" ou espere a coleta diária.';
  }
}
