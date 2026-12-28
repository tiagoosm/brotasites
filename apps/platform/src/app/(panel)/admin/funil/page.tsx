"use client";

import Link from "next/link";
import { useEffect } from "react";
import { formats, PeriodSwitch, TrendCard, Unreadable, useTrends } from "@/components/admin/trends";
import { AdminPage, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";

// E52 PR 5: the funnel over time: sites started, finished by the generator and published, per
// day, week or month. The stage-by-stage numbers stay in "Números" (visao-geral).

export default function FunnelTrendsPage() {
  const { period, data, error, load, choose } = useTrends();

  useEffect(() => {
    document.title = "Tendências do funil · BrotaSites";
  }, []);

  return (
    <AdminPage
      title="Tendências do funil"
      description="Quantos sites começam, ficam prontos e vão ao ar, por período."
      actions={<PeriodSwitch period={period} onChange={choose} />}
    >
      {error ? (
        <ErrorState title="Não foi possível abrir o funil." text={error} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Unreadable data={data} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <TrendCard
              id="criados"
              shape="line"
              title="Sites começados"
              series={data.created}
              format={formats.count}
              data={data}
              note="Inclui os que foram descartados depois."
            />
            <TrendCard
              id="gerados"
              shape="line"
              title="Sites prontos (gerados)"
              series={data.built}
              format={formats.count}
              data={data}
            />
            <TrendCard
              id="no-ar"
              shape="line"
              title="Sites publicados"
              series={data.published}
              format={formats.count}
              data={data}
              note="A primeira publicação de cada site. Um site apagado depois sai da contagem."
            />
            <TrendCard
              id="ia-funil"
              title="Custo de IA (US$)"
              series={data.aiUsd}
              format={formats.usd}
              data={data}
            />
          </div>
          <p className="text-[0.9375rem]">
            A passagem de cada etapa para a próxima está em{" "}
            <Link
              href="/admin/visao-geral"
              className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
            >
              Números do funil
            </Link>
            .
          </p>
        </>
      )}
    </AdminPage>
  );
}
