"use client";

import { useCallback, useEffect, useState } from "react";
import { RankBars, SplitBar, StackedBars } from "@/components/admin/charts";
import { PanelSection, Stat } from "@/components/admin/panel";
import {
  AccountCeilings,
  MonthCards,
  type MonthSpending,
  ServiceCosts,
  usd,
} from "@/components/admin/spending";
import { AdminPage, Card } from "@/components/admin/ui";
import { Loading, Notice } from "@/components/shared/page-state";
import {
  aiTaskLabels,
  costTarget,
  perSiteAlert,
  type TaskModelCost,
  taskModelRows,
} from "@/lib/admin/ai-costs";
import type { AiBudget } from "@/lib/admin/budget";
import { adminGet } from "@/lib/admin/client";
import { formatCount, formatUsd, NO_DATA, rateNote } from "@/lib/admin/format";
import { TASK_GROUPS, taskGroup } from "@/lib/admin/spending";
import { buckets } from "@/lib/admin/trends";
import { infoFor } from "@/lib/site-status";

// Team panel, "Custos": the month first (spent, expected, revenue, result), then the AI's last 30
// days (per day, task, model and site, E24 and E56), every service with its real or typed cost,
// and the accounts against their ceiling. A warning shows when the average per site passes the
// target (limits.ai.alertAveragePerSiteUsd).

interface Costs {
  byDay: { day: string; usd: number; calls: number }[];
  byTask: { task: string; usd: number; calls: number }[];
  byTaskModel: TaskModelCost[];
  last7Usd: number;
  byModel: {
    model: string;
    usd: number;
    calls: number;
    inputTokens: number;
    outputTokens: number;
  }[];
  topSites: { siteId: string; name: string | null; status: string; usd: number }[];
  topAccounts: { userId: string; email: string; usd: number }[];
  perSite: {
    sites: number;
    average: number | null;
    median: number | null;
    paidUsd: number;
    unpaidUsd: number;
    paidSites: number;
    unpaidSites: number;
  };
  removedUsd: number;
  jobs: { kind: string; runs: number; averageSeconds: number; maxSeconds: number }[];
}

const jobLabels: Record<string, string> = {
  directions: "Direções",
  build: "Montagem",
  publish: "Publicação",
};

/** The last 30 days, each with its four groups of tasks; a day without calls is empty. */
function stacked(month: MonthSpending) {
  return buckets("dia", month.today).map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    values: TASK_GROUPS.map((group) =>
      month.byDayTask
        .filter((row) => row.day === bucket.key && taskGroup(row.task) === group.id)
        .reduce((sum, row) => sum + Number(row.usd), 0),
    ),
  }));
}

export default function CostsPage() {
  const [data, setData] = useState<{
    costs: Costs;
    budget: AiBudget;
    month: MonthSpending | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    adminGet<NonNullable<typeof data>>("/api/admin/costs").then(setData, (caught: Error) =>
      setError(caught.message),
    );
  }, []);
  useEffect(() => {
    document.title = "Custos · BrotaSites";
    load();
  }, [load]);
  if (error) return <Notice title="Não foi possível abrir os custos" text={error} />;
  if (!data) return <Loading />;
  const { costs, month } = data;
  const empty = costs.byDay.length === 0;
  const alert = perSiteAlert(costs.perSite.average);
  const target = costTarget(costs.perSite.average);
  const taskModels = taskModelRows(costs.byTaskModel ?? []);
  const savingUsd = taskModels.reduce((sum, row) => sum + row.savingUsd, 0);

  return (
    <AdminPage
      title="Custos"
      description="Quanto custou manter tudo no ar neste mês e para onde foi o dinheiro."
    >
      {alert && (
        <p
          role="status"
          className="rounded-lg border border-pollen/60 bg-pollen/10 p-3 text-[0.9375rem] font-semibold"
        >
          Atenção: {alert}
        </p>
      )}
      <PanelSection id="mes" title="Este mês">
        {month ? (
          <MonthCards month={month} />
        ) : (
          <p className="text-ink-soft">Não deu para ler o resumo do mês agora.</p>
        )}
        <p className="text-[0.8125rem] text-ink-soft">{rateNote}</p>
      </PanelSection>

      {empty ? (
        <p className="text-ink-soft">Nenhuma chamada à IA nos últimos 30 dias: {NO_DATA}.</p>
      ) : (
        <>
          {month && (
            <PanelSection id="por-dia" title="IA por dia, nos últimos 30 dias">
              <Card>
                <StackedBars
                  label="Gasto de IA por dia e por tipo de tarefa"
                  parts={TASK_GROUPS.map((group) => group.label)}
                  points={stacked(month)}
                  format={usd}
                />
              </Card>
            </PanelSection>
          )}

          <PanelSection id="por-tarefa" title="IA por tarefa e por modelo">
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Card>
                <RankBars
                  label="Gasto por tarefa"
                  items={costs.byTask.map((row) => ({
                    key: row.task,
                    label: aiTaskLabels[row.task] ?? row.task,
                    value: Number(row.usd),
                    note: `${formatCount(row.calls)} ${row.calls === 1 ? "chamada" : "chamadas"}`,
                  }))}
                  format={formatUsd}
                  empty="Sem dados ainda."
                />
              </Card>
              <Card>
                <RankBars
                  label="Gasto por modelo"
                  items={costs.byModel.map((row) => ({
                    key: row.model,
                    label: row.model,
                    value: Number(row.usd),
                    note: `${formatCount(row.calls)} ${row.calls === 1 ? "chamada" : "chamadas"}`,
                  }))}
                  format={formatUsd}
                  empty="Sem dados ainda."
                />
              </Card>
            </div>
            <details>
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-[0.9375rem] font-semibold text-leaf-deep">
                Ver a tabela por tarefa e modelo
              </summary>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-[0.9375rem]">
                  <caption className="sr-only">
                    Custo por tarefa e modelo, do maior para o menor
                  </caption>
                  <thead className="text-[0.8125rem] text-ink-soft">
                    <tr>
                      <th scope="col" className="py-2 font-normal">
                        Tarefa
                      </th>
                      <th scope="col" className="py-2 font-normal">
                        Modelo
                      </th>
                      <th scope="col" className="py-2 text-right font-normal">
                        Custo
                      </th>
                      <th scope="col" className="py-2 text-right font-normal">
                        Chamadas
                      </th>
                      <th scope="col" className="py-2 text-right font-normal">
                        Por chamada
                      </th>
                      <th scope="col" className="py-2 text-right font-normal">
                        Economia do cache
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {taskModels.map((row) => (
                      <tr key={`${row.task}|${row.model}`} className="border-t border-line">
                        <td className="py-2">{aiTaskLabels[row.task] ?? row.task}</td>
                        <td className="py-2">
                          <span className="tag">{row.model}</span>
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">
                          {formatUsd(row.usd)}
                        </td>
                        <td className="py-2 text-right tabular-nums">{formatCount(row.calls)}</td>
                        <td className="py-2 text-right tabular-nums">
                          {formatUsd(row.perCallUsd)}
                        </td>
                        <td className="py-2 text-right tabular-nums">{formatUsd(row.savingUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </PanelSection>

          <PanelSection id="por-site" title="IA por site">
            {target && (
              <p className="text-[0.9375rem]" data-place={target.place}>
                {target.text}
              </p>
            )}
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Média por site" value={formatUsd(costs.perSite.average)} />
              <Stat label="Mediana por site" value={formatUsd(costs.perSite.median)} />
              <Stat
                label="Economia do cache"
                value={formatUsd(savingUsd)}
                note="partes fixas do pedido lidas do cache"
              />
              <Stat label="Sites já apagados" value={formatUsd(costs.removedUsd)} />
            </dl>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Card>
                <SplitBar
                  label="Sites pagos e não pagos"
                  parts={[
                    {
                      label: "Pagos",
                      value: Number(costs.perSite.paidUsd),
                      note: siteCount(costs.perSite.paidSites),
                    },
                    {
                      label: "Não pagos",
                      value: Number(costs.perSite.unpaidUsd),
                      note: siteCount(costs.perSite.unpaidSites),
                    },
                  ]}
                  format={formatUsd}
                />
              </Card>
              <Card>
                <RankBars
                  label="Sites que mais gastaram"
                  items={costs.topSites.map((row) => ({
                    key: row.siteId,
                    label: row.name ?? "Site sem nome",
                    value: Number(row.usd),
                    note: infoFor(row.status).label,
                    href: `/admin/sites/${row.siteId}`,
                  }))}
                  format={formatUsd}
                  empty="Nenhum site com gasto."
                />
              </Card>
            </div>
          </PanelSection>
        </>
      )}

      {month && (
        <PanelSection id="por-servico" title="Por serviço, neste mês">
          <Card>
            <ServiceCosts month={month} onSaved={load} />
          </Card>
        </PanelSection>
      )}

      {month && (
        <PanelSection id="contas" title="Contas e o teto de IA, em 30 dias">
          <AccountCeilings accounts={month.accounts} />
        </PanelSection>
      )}

      <PanelSection id="maquina" title="Tempo de máquina">
        {costs.jobs.length === 0 ? (
          <p className="text-ink-soft">{NO_DATA}.</p>
        ) : (
          <ul className="grid gap-1 text-[0.9375rem]">
            {costs.jobs.map((row) => (
              <li key={row.kind}>
                {jobLabels[row.kind] ?? row.kind}: média de {row.averageSeconds}s, máximo de{" "}
                {row.maxSeconds}s ({formatCount(row.runs)} vezes)
              </li>
            ))}
          </ul>
        )}
      </PanelSection>
    </AdminPage>
  );
}

const siteCount = (count: number) => `${formatCount(count)} ${count === 1 ? "site" : "sites"}`;
