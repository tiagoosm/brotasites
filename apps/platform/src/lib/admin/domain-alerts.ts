// What each managed-domain alert asks of the team, in plain words (E51 part 4; shared with
// "Hoje" in E52). An unknown code still reads as a sentence, with the code for searching.

/** What each alert asks of the team, in plain words. */
const alertTexts: Record<string, string> = {
  stuck: "Parado há muitas tentativas. Veja o último erro e tente de novo.",
  failed: "O pedido falhou. O cliente pode escolher outro nome; veja o motivo.",
  registry_slow: "O registro ainda não respondeu depois de 3 dias.",
  verification: "O e-mail da ICANN não foi confirmado em 3 dias: confirme na caixa do titular.",
  registrar_missing:
    "O registrador deste pedido não está disponível agora: credenciais ausentes ou o modo mudou entre teste e real.",
  registrant_invalid: "Dados do titular (DOMAIN_REGISTRANT_*) inválidos: veja os logs.",
  price_limit: "Preço acima de DOMAINS_MAX_PRICE_USD: não registrado.",
  daily_limit: "Teto diário de registros atingido.",
  zone_limit: "Limite de zonas da conta Cloudflare atingido.",
  registrar_action: "O registrador pede uma ação no painel dele.",
  renewal_failed: "A renovação não foi feita: renove no painel do registrador.",
};

export function domainAlertText(alert: string): string {
  return alertTexts[alert] ?? `Alerta sem descrição (${alert}): veja o pedido em Domínios.`;
}

/** The order states the routine can run again (admin_domain_order_act refuses the others). */
const RETRYABLE = [
  "requested",
  "registering",
  "registry_pending",
  "registered",
  "dns_pending",
  "activating",
  "active",
  "expiring",
];

export function canRetryDomain(state: string): boolean {
  return RETRYABLE.includes(state);
}

/** Alerts a retry cannot fix: a person acts first (a price, the holder's data, a mode, an email). */
const NEEDS_A_PERSON = ["price_limit", "registrant_invalid", "registrar_missing", "verification"];

export type DomainAction = "domain_retry" | "domain_resolve";

/** What "Hoje" offers on a domain alert: a retry when it can help, and "alert handled". */
export function domainActions(state: string, alert: string): DomainAction[] {
  const retry = canRetryDomain(state) && !NEEDS_A_PERSON.includes(alert);
  return retry ? ["domain_retry", "domain_resolve"] : ["domain_resolve"];
}

/** A domain order's state in plain words (Domínios and Sites > No ar). */
export const orderStateLabels: Record<string, string> = {
  requested: "Pedido",
  registering: "Registrando",
  registry_pending: "No registro",
  registered: "Registrado",
  dns_pending: "Aguardando DNS",
  activating: "Ativando",
  active: "No ar",
  failed: "Falhou",
  cancelled: "Cancelado",
  expiring: "Renovação pendente",
  expired: "Expirado",
};

/** A connected domain's state (site_domains), in plain words. */
export const connectedStateLabels: Record<string, string> = {
  pending: "Aguardando DNS",
  verifying: "Verificando",
  active: "No ar",
  failed: "Falhou",
};
