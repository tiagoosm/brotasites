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
