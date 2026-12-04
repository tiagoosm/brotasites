"use client";

import { useEffect } from "react";
import { formats, PeriodSwitch, TrendCard, Unreadable, useTrends } from "@/components/admin/trends";
import { AdminPage, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";

// E52 PR 5: how well sites are made: how long the team takes to review a finished site, how
// often generation fails, how often the team asks for changes, and what the AI costs.

export default function QualityPage() {
  const { period, data, error, load, choose } = useTrends();

  useEffect(() => {
    document.title = "Qualidade · BrotaSites";
  }, []);

  return (
    <AdminPage
      title="Qualidade"
      description="Tempo de revisão, falhas de geração e pedidos de ajuste, por período."
      actions={<PeriodSwitch period={period} onChange={choose} />}
    >
      {error ? (
        <ErrorState title="Não foi possível abrir a qualidade." text={error} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Unreadable data={data} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <TrendCard
              id="revisao"
              title="Tempo médio de revisão"
              series={data.reviewHours}
              format={formats.hours}
              data={data}
              empty="Nenhuma aprovação da equipe nestes períodos."
              note="Do site pronto até a aprovação da equipe. Sem aprovação no período, a barra fica vazia."
            />
            <TrendCard
              id="falhas"
              title="Falhas de geração"
              series={data.failures}
              format={formats.count}
              data={data}
              note="Tarefas de gerar ou publicar que terminaram com erro."
            />
            <TrendCard
              id="ajustes"
              title="Pedidos de ajuste da equipe"
              series={data.changes}
              format={formats.count}
              data={data}
            />
            <TrendCard
              id="aprovacoes"
              title="Aprovações da equipe"
              series={data.approvals}
              format={formats.count}
              data={data}
            />
            <TrendCard
              id="ia"
              title="Custo de IA (US$)"
              series={data.aiUsd}
              format={formats.usd}
              data={data}
            />
          </div>
        </>
      )}
    </AdminPage>
  );
}
