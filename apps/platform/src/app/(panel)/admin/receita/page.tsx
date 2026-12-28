"use client";

import { useEffect } from "react";
import {
  currentLabel,
  formats,
  latest,
  PeriodSwitch,
  QualityTag,
  TrendCard,
  Unreadable,
  useTrends,
} from "@/components/admin/trends";
import { AdminPage, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";

// E52 PR 5: revenue, costs and profit per day, week or month. Revenue counts only real (Stripe live mode)
// payments; until they exist it reads "Sem dados ainda" and profit is not computed, while the
// costs still show. Costs are billed in dollars; reais are an estimate at the configured rate.

const NO_REVENUE =
  "Sem dados ainda: os pagamentos reais começam quando a Stripe for ligada em modo real. Pagamentos de teste não contam como receita.";

export default function RevenuePage() {
  const { period, data, error, load, choose } = useTrends();

  useEffect(() => {
    document.title = "Receita e lucro · BrotaSites";
  }, []);

  const rateText = data
    ? `Custos cobrados em dólar; os valores em reais usam o câmbio de ${formats.brl(data.rate.brlPerUsd)} por dólar${data.rate.toVerify ? ", a verificar (config/limits.ts)" : ""}.`
    : "";

  return (
    <AdminPage
      title="Receita e lucro"
      description="Quanto entrou, quanto custou para manter tudo no ar e o que sobrou, por período."
      actions={<PeriodSwitch period={period} onChange={choose} />}
    >
      {error ? (
        <ErrorState title="Não foi possível abrir a receita." text={error} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Unreadable data={data} />
          <section aria-label={`Resumo: ${currentLabel(period)}`}>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Tile
                label={`Receita líquida · ${currentLabel(period)}`}
                value={data.revenue ? formats.brl(latest(data.revenue.net)) : "Sem dados ainda"}
                quality={data.revenue?.net.quality ?? null}
                note={
                  data.revenue
                    ? `Bruta ${formats.brl(latest(data.revenue.gross))}, reembolsos ${formats.brl(latest(data.revenue.refunds))}`
                    : "Stripe ainda não ligada em modo real"
                }
              />
              <Tile
                label={`Custos · ${currentLabel(period)}`}
                value={formats.brl(latest(data.costBrl))}
                quality={data.costBrl.quality}
                note={`${formats.usd(latest(data.costUsd))} (IA ${formats.usd(latest(data.aiUsd))})`}
              />
              <Tile
                label={`Lucro · ${currentLabel(period)}`}
                value={data.profit ? formats.brl(latest(data.profit)) : "Sem dados ainda"}
                quality={data.profit?.quality ?? null}
                note={
                  data.profit
                    ? (latest(data.profit) ?? 0) < 0
                      ? "Prejuízo no período"
                      : "Receita líquida menos os custos de uso"
                    : "Só com receita real"
                }
                loss={(latest(data.profit) ?? 0) < 0}
              />
              <Tile
                label="Margem por site publicado"
                value={
                  data.marginPerSite
                    ? latest(data.marginPerSite) === null
                      ? "Nenhum publicado"
                      : formats.brl(latest(data.marginPerSite))
                    : "Sem dados ainda"
                }
                quality={data.marginPerSite?.quality ?? null}
                note={`Sites publicados (${currentLabel(period).toLowerCase()}): ${formats.count(latest(data.published))}`}
              />
            </dl>
          </section>
          <p className="text-[0.8125rem] text-ink-soft">{rateText}</p>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <TrendCard
              id="receita"
              title="Receita líquida (R$)"
              series={data.revenue?.net ?? null}
              format={formats.brl}
              data={data}
              missing={NO_REVENUE}
            />
            <TrendCard
              id="lucro"
              title="Lucro (R$)"
              series={data.profit}
              format={formats.brl}
              data={data}
              missing="Sem dados ainda: o lucro aparece quando houver receita real."
              signed
              note={
                data.profit
                  ? "Antes das mensalidades fixas dos planos (todos gratuitos hoje). Barras abaixo da linha são prejuízo."
                  : undefined
              }
            />
            <TrendCard
              id="custos"
              title="Custos (US$)"
              series={data.costUsd}
              format={formats.usd}
              data={data}
              note="IA (gasto real) e os serviços pagos acima do plano gratuito. Planos gratuitos custam US$ 0."
            />
            <TrendCard
              id="publicados"
              title="Sites publicados"
              series={data.published}
              format={formats.count}
              data={data}
            />
            {data.revenue && (
              <TrendCard
                id="renovacoes"
                title="Renovações (R$)"
                series={data.revenue.renewals}
                format={formats.brl}
                data={data}
                note="Parte da receita bruta que veio das renovações anuais."
              />
            )}
            {data.revenue && (
              <TrendCard
                id="reembolsos"
                title="Reembolsos (R$)"
                series={data.revenue.refunds}
                format={formats.brl}
                data={data}
              />
            )}
          </div>
        </>
      )}
    </AdminPage>
  );
}

function Tile({
  label,
  value,
  note,
  quality,
  loss = false,
}: {
  label: string;
  value: string;
  note: string;
  quality: "real" | "estimado" | null;
  loss?: boolean;
}) {
  return (
    <div className="grid content-start gap-1 rounded-xl border border-line bg-card p-4">
      <dt className="flex items-center justify-between gap-2 text-[0.8125rem] text-ink-soft">
        {label}
        {quality && <QualityTag quality={quality} />}
      </dt>
      <dd className={`text-[1.5rem] font-semibold tabular-nums ${loss ? "text-chart-loss" : ""}`}>
        {value}
      </dd>
      <dd className="text-[0.8125rem] text-ink-soft">{note}</dd>
    </div>
  );
}
