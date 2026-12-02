"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PanelSection, Stat } from "@/components/admin/panel";
import { Loading, Notice } from "@/components/shared/page-state";
import { Button } from "@/components/ui/button";
import { adminGet, adminPost } from "@/lib/admin/client";
import { dateTime, formatBrlEstimate, formatCount, formatUsd, rateNote } from "@/lib/admin/format";

// Team panel, managed domains (E51 part 4): every order with its state and alert first, the
// actions a person takes (try again, alert handled, ICANN email confirmed, cancel before any
// cost), and what the domains cost. Taking a domain to another registrar is on request, done
// in the registrar's panel (docs/hosting.md, "Managed domains").

interface Order {
  id: string;
  siteId: string | null;
  subdomain: string;
  domain: string;
  registrar: string;
  state: string;
  verification: string;
  priceUsd: number | null;
  renewalUsd: number | null;
  expiresAt: string | null;
  attempts: number;
  lastError: string | null;
  alert: string | null;
  alertedAt: string | null;
  updatedAt: string;
}

interface Data {
  orders: Order[];
  costs: {
    registeredLast30: number;
    costLast30Usd: number;
    renewedLast30: number;
    active: number;
    yearlyRenewalUsd: number;
    alerts: number;
  };
  lifecycle: {
    registerWhen: string;
    renewDaysBefore: number;
    unpaidNoticeDays: number[];
    unpaidGraceDays: number;
  };
}

const stateLabels: Record<string, string> = {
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

const domains = (count: number) => `${formatCount(count)} ${count === 1 ? "domínio" : "domínios"}`;

const canRetry = (o: Order) =>
  [
    "requested",
    "registering",
    "registry_pending",
    "registered",
    "dns_pending",
    "activating",
    "active",
    "expiring",
  ].includes(o.state);
const canCancel = (o: Order) =>
  o.state === "requested" ||
  (o.state === "registering" && o.attempts === 0) ||
  // A test order (Cloudflare's sandbox): nothing was paid, the team clears it after the test.
  (o.registrar === "cloudflare_sandbox" && o.state !== "cancelled" && o.state !== "expired");

export default function DomainsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    adminGet<Data>("/api/admin/domains").then(setData, (caught: Error) => setError(caught.message));
  }, []);
  useEffect(() => {
    document.title = "Domínios · BrotaSites";
    load();
  }, [load]);

  async function act(order: Order, action: "retry" | "resolve" | "verified" | "cancel") {
    setBusy(`${order.id}:${action}`);
    setNote(null);
    try {
      await adminPost("/api/admin/domains", { id: order.id, action });
      setNote(`${order.domain}: feito.`);
      load();
    } catch (caught) {
      setNote(caught instanceof Error ? caught.message : "Não foi possível agora.");
    }
    setBusy(null);
  }

  if (error) return <Notice title="Não foi possível abrir os domínios" text={error} />;
  if (!data) return <Loading />;
  const { costs, orders, lifecycle } = data;

  return (
    <div className="grid gap-10">
      <h1 className="font-display text-[2.5rem] leading-[1.05]">Domínios</h1>
      {costs.alerts > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-card p-4 font-semibold"
        >
          {costs.alerts === 1
            ? "1 domínio pede atenção."
            : `${formatCount(costs.alerts)} domínios pedem atenção.`}
        </p>
      )}

      <PanelSection id="custos" title="Custos">
        <dl className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="Registrados em 30 dias"
            value={formatUsd(costs.costLast30Usd)}
            note={`${domains(costs.registeredLast30)} · ${formatBrlEstimate(costs.costLast30Usd)}`}
          />
          <Stat label="Renovados em 30 dias" value={formatCount(costs.renewedLast30)} />
          <Stat
            label="Renovação anual dos ativos"
            value={formatUsd(costs.yearlyRenewalUsd)}
            note={`${domains(costs.active)} no ar · ${formatBrlEstimate(costs.yearlyRenewalUsd)}`}
          />
        </dl>
        <p className="text-[0.8125rem] text-ink-soft">
          Preços que o registrador informou no pedido. {rateNote} Regras: registro{" "}
          {lifecycle.registerWhen === "payment" ? "no pagamento" : "depois da garantia"}; renovação{" "}
          {lifecycle.renewDaysBefore} dias antes, se a hospedagem estiver paga; sem pagamento,
          avisos a {lifecycle.unpaidNoticeDays.join(", ")} dias e {lifecycle.unpaidGraceDays} dias
          de carência. Transferência para outro registrador: sob pedido, no painel do registrador.
        </p>
      </PanelSection>

      <PanelSection id="pedidos" title="Pedidos">
        {note && (
          <p role="status" className="font-semibold text-leaf-deep">
            {note}
          </p>
        )}
        {orders.length === 0 ? (
          <p className="text-ink-soft">Nenhum domínio pedido ainda.</p>
        ) : (
          <ul className="grid gap-3">
            {orders.map((order) => (
              <li key={order.id} className="grid gap-2 rounded-xl border border-line bg-card p-4">
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-mono break-all">{order.domain}</span>
                  <span className="tag text-stem">{stateLabels[order.state] ?? order.state}</span>
                  <span className="text-[0.8125rem] text-ink-soft">
                    {order.registrar === "cloudflare_sandbox" ? "teste (sandbox)" : order.registrar}{" "}
                    ·{" "}
                    {order.siteId ? (
                      <Link
                        href={`/admin/sites/${order.siteId}`}
                        className="touch-target underline underline-offset-4"
                      >
                        {order.subdomain}
                      </Link>
                    ) : (
                      `${order.subdomain} (site excluído)`
                    )}
                  </span>
                </p>
                {order.alert && (
                  <p className="text-[0.9375rem] font-semibold text-destructive">
                    {alertTexts[order.alert] ?? order.alert}
                  </p>
                )}
                <p className="text-[0.8125rem] text-ink-soft">
                  {order.priceUsd !== null && `Preço ${formatUsd(order.priceUsd)} · `}
                  {order.expiresAt && `Expira ${dateTime(order.expiresAt)} · `}
                  {order.verification === "pending" && "E-mail ICANN pendente · "}
                  {order.lastError && `Último erro: ${order.lastError} · `}
                  Atualizado {dateTime(order.updatedAt)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {canRetry(order) && (
                    <Button
                      size="sm"
                      className="h-11 px-4"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => void act(order, "retry")}
                    >
                      Tentar agora
                    </Button>
                  )}
                  {order.alert && (
                    <Button
                      size="sm"
                      className="h-11 px-4"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => void act(order, "resolve")}
                    >
                      Alerta resolvido
                    </Button>
                  )}
                  {order.verification === "pending" && (
                    <Button
                      size="sm"
                      className="h-11 px-4"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => void act(order, "verified")}
                    >
                      E-mail ICANN confirmado
                    </Button>
                  )}
                  {canCancel(order) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-11 px-4 text-destructive"
                      disabled={busy !== null}
                      onClick={() => void act(order, "cancel")}
                    >
                      Cancelar pedido
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>
    </div>
  );
}
