"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BarChart } from "@/components/admin/bar-chart";
import { PanelSection, Stat } from "@/components/admin/panel";
import { AdminPage, EmptyState, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import type { AiQuality } from "@/lib/admin/ai-quality";
import { checkLabel } from "@/lib/admin/check-labels";
import { adminGet } from "@/lib/admin/client";
import { dateTime, formatCount, formatUsd } from "@/lib/admin/format";
import { criterionLabels, qualityCriteria } from "@/lib/admin/quality-criteria";

// E56 PR 8, "IA e gosto" (docs/ai-and-reviewer.md, "Team panel"): how the visual critic scores
// the sites, what the review held, how varied the directions clients see are, what the catalog
// learned from their choices and what the model evaluator measured. Read only.

const PERIODS = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
];

const score = (value: number | null) => (value === null ? "—" : `${value} de 100`);

function Table({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <section
      className="relative min-w-0 overflow-x-auto rounded-xl border border-input bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the table scrolls sideways on a phone; the keyboard needs to reach it
      tabIndex={0}
      aria-label={`${caption}; role para os lados para ver tudo`}
    >
      <table className="w-full min-w-[28rem] text-left text-[0.875rem]">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border text-ink-soft">
          <tr>
            {head.map((title) => (
              <th key={title} scope="col" className="px-4 py-3 font-semibold">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are fixed for one answer
            <tr key={index} className="border-b border-border last:border-0">
              {cells.map((cell, column) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: columns are fixed
                <td key={column} className="px-4 py-3 tabular-nums">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const siteLink = (siteId: string, subdomain: string | null) => (
  <Link href={`/admin/sites/${siteId}`} className="touch-target font-semibold underline">
    {subdomain ?? "site sem endereço"}
  </Link>
);

export default function AiQualityPage() {
  const [days, setDays] = useState(30);
  const [quality, setQuality] = useState<AiQuality | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "IA e gosto · BrotaSites";
  }, []);
  const load = useCallback(() => {
    setQuality(null);
    setError(null);
    adminGet<{ quality: AiQuality }>(`/api/admin/ai-quality?dias=${days}`).then(
      (data) => setQuality(data.quality),
      (caught: Error) => setError(caught.message),
    );
  }, [days]);
  useEffect(() => load(), [load]);

  return (
    <AdminPage
      title="IA e gosto"
      description="Notas do crítico visual, incidentes da revisão, variedade das direções, o que o catálogo aprendeu com os clientes e as avaliações do modelo."
      actions={
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Período</legend>
          {PERIODS.map((period) => (
            <button
              key={period.days}
              type="button"
              aria-pressed={days === period.days}
              className="touch-target rounded-full border border-input px-4 py-2 text-sm aria-pressed:border-leaf aria-pressed:bg-leaf-wash aria-pressed:font-semibold"
              onClick={() => setDays(period.days)}
            >
              {period.label}
            </button>
          ))}
        </fieldset>
      }
    >
      {error ? (
        <ErrorState title="Não foi possível abrir IA e gosto." text={error} onRetry={load} />
      ) : !quality ? (
        <Loading />
      ) : (
        <div className="grid gap-10">
          {quality.capped && (
            <p
              role="status"
              className="rounded-lg border border-pollen/60 bg-pollen/10 p-3 text-[0.9375rem]"
            >
              Muitos registros neste período: os números cobrem os mais recentes (até 2.000 revisões
              e 3.000 direções).
            </p>
          )}
          <Scores quality={quality} />
          <Steps quality={quality} />
          <Incidents quality={quality} />
          <Variety quality={quality} />
          <Learned quality={quality} />
          <EvalRuns quality={quality} />
        </div>
      )}
    </AdminPage>
  );
}

function Scores({ quality }: { quality: AiQuality }) {
  return (
    <PanelSection id="notas" title="Notas visuais">
      <dl className="grid gap-3 sm:grid-cols-4">
        <Stat
          label="Revisões com notas"
          value={formatCount(quality.scored)}
          note={`de ${formatCount(quality.reviews)} revisões lidas`}
        />
        <Stat label="Nota média" value={score(quality.meanScore)} />
        <Stat
          label="Abaixo da barra"
          value={formatCount(quality.belowBar)}
          note="nota abaixo de 60, um critério abaixo de 40 ou um problema grave apontado pelo crítico"
        />
        <Stat
          label="Foram ao revisor final"
          value={formatCount(quality.escalated)}
          note="casos duvidosos ou de risco"
        />
      </dl>
      {!quality.criteria ? (
        <EmptyState
          title="Nenhuma revisão com notas neste período."
          text="As notas por critério existem desde o crítico em duas passadas (E56 PR 7)."
        />
      ) : (
        <>
          <Table
            caption="Média de cada critério"
            head={["Critério", "Média"]}
            rows={qualityCriteria.map((key) => [
              criterionLabels[key],
              score(quality.criteria?.[key] ?? null),
            ])}
          />
          {quality.weekly.length > 0 && (
            <BarChart
              label="Nota média por semana"
              points={quality.weekly}
              format={(value) => score(value)}
              bucketWord="semana"
            />
          )}
          <h3 className="text-[1rem] font-semibold">As notas mais baixas</h3>
          <Table
            caption="Os sites com as notas mais baixas"
            head={["Site", "Nota", "Quando"]}
            rows={quality.lowest.map((item) => [
              siteLink(item.siteId, item.subdomain),
              score(item.score),
              dateTime(item.createdAt),
            ])}
          />
        </>
      )}
    </PanelSection>
  );
}

function CheckName({ check }: { check: string }) {
  const label = checkLabel(check);
  return label ? (
    <span>
      {label} <code className="text-ink-soft">{check}</code>
    </span>
  ) : (
    <code>{check}</code>
  );
}

const STEP_NAMES: Record<AiQuality["steps"][number]["step"], string> = {
  "1": "Passou, com correções quando preciso",
  "2": "Outra composição",
  "3": "Composição de segurança",
  client: "Pediu um ajuste ao cliente",
  "4": "Virou incidente",
};

function Steps({ quality }: { quality: AiQuality }) {
  const total = quality.steps.reduce((sum, item) => sum + item.sites, 0);
  return (
    <PanelSection id="degraus" title="Até onde cada site foi">
      <p className="max-w-[60ch] text-[0.9375rem] text-ink-soft">
        O sistema resolve sozinho, um degrau de cada vez. Cada site conta uma vez, pela última
        revisão, com as verificações que o fizeram descer.
      </p>
      {total === 0 ? (
        <EmptyState title="Nenhuma revisão neste período." />
      ) : (
        <Table
          caption="Sites por degrau"
          head={["Degrau", "Sites", "Por quê"]}
          rows={quality.steps.map((item) => [
            STEP_NAMES[item.step],
            formatCount(item.sites),
            item.checks.length === 0
              ? "—"
              : item.checks
                  .slice(0, 5)
                  .map(({ check, count }) => `${checkLabel(check) ?? check} (${count})`)
                  .join(" · "),
          ])}
        />
      )}
    </PanelSection>
  );
}

function Incidents({ quality }: { quality: AiQuality }) {
  const { byCheck, latest, brand, look } = quality.incidents;
  return (
    <PanelSection id="incidentes" title="Incidentes da revisão">
      <p className="max-w-[60ch] text-[0.9375rem] text-ink-soft">
        Revisões que terminaram em "precisa de atenção", pela verificação que segurou o site. Só
        problemas medidos seguram um site; a opinião da IA nunca.
      </p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <Stat label="Cor da marca alterada" value={formatCount(brand.brandColor)} />
        <Stat label="Logo com contraste ruim" value={formatCount(brand.logoHeader)} />
      </dl>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Topo com mais que nome, linha e botão"
          value={formatCount(look.heroExtraText)}
        />
        <Stat
          label="Texto do topo sem contraste sobre a foto"
          value={formatCount(look.heroScrimContrast)}
        />
        <Stat label="Rodapé com fonte diferente do site" value={formatCount(look.footerFont)} />
      </dl>
      {byCheck.length === 0 ? (
        <EmptyState title="Nenhum incidente neste período." />
      ) : (
        <>
          <Table
            caption="Incidentes por verificação"
            head={["Verificação", "Incidentes"]}
            rows={byCheck.map((item) => [
              <CheckName key={item.check} check={item.check} />,
              formatCount(item.count),
            ])}
          />
          <h3 className="text-[1rem] font-semibold">Os mais recentes</h3>
          <Table
            caption="Os incidentes mais recentes"
            head={["Site", "Verificação", "Quando"]}
            rows={latest.map((item) => [
              siteLink(item.siteId, item.subdomain),
              <CheckName key="check" check={item.check} />,
              dateTime(item.createdAt),
            ])}
          />
        </>
      )}
    </PanelSection>
  );
}

function Variety({ quality }: { quality: AiQuality }) {
  const { variety } = quality;
  return (
    <PanelSection id="variedade" title="Variedade">
      <p className="max-w-[60ch] text-[0.9375rem] text-ink-soft">
        As direções mostradas aos clientes, contadas como na regressão de gosto da CI.{" "}
        <Link href="/admin/catalogo#pecas" className="touch-target font-semibold underline">
          Ver as peças geradas
        </Link>{" "}
        (é lá que se aposenta uma peça).
      </p>
      {variety.directions === 0 ? (
        <EmptyState title="Nenhuma direção neste período." />
      ) : (
        <dl className="grid gap-3 sm:grid-cols-4">
          <Stat label="Direções mostradas" value={formatCount(variety.directions)} />
          <Stat label="Heróis diferentes" value={formatCount(variety.heroes)} />
          <Stat label="Composições" value={formatCount(variety.compositions)} />
          <Stat label="Pares de fontes" value={formatCount(variety.fontPairs)} />
          <Stat label="Paletas" value={formatCount(variety.palettes)} />
          <Stat label="Estruturas de página" value={formatCount(variety.structures)} />
          <Stat label="Arranjos de blocos" value={formatCount(variety.arrangements)} />
          <Stat label="Peças geradas em uso" value={formatCount(variety.pieces)} />
        </dl>
      )}
    </PanelSection>
  );
}

function Learned({ quality }: { quality: AiQuality }) {
  const { rows: learnedRows, up, down, updatedAt } = quality.learned;
  const rows = (list: AiQuality["learned"]["up"]) =>
    list.map((item) => [
      <code key="ref">{item.ref}</code>,
      item.weight.toFixed(2).replace(".", ","),
      formatCount(item.suggested),
      formatCount(item.chosen),
      formatCount(item.redone),
      formatCount(item.approved),
    ]);
  const head = ["Variante", "Peso", "Mostrada", "Escolhida", "Refeita", "Aprovada"];
  return (
    <PanelSection id="pesos" title="Pesos aprendidos">
      <p className="max-w-[60ch] text-[0.9375rem] text-ink-soft">
        O sorteio do catálogo aprende com as escolhas, refações e aprovações dos clientes (peso de
        0,5 a 2, recalculado todo dia). "Recomendada" e "aposentada" no catálogo valem acima disso.
        {updatedAt ? ` Último cálculo: ${dateTime(updatedAt)}.` : ""}
      </p>
      {learnedRows === 0 ? (
        <EmptyState
          title="Os pesos ainda não foram calculados."
          text="Uma variante precisa ser mostrada 5 vezes antes de mudar de peso."
        />
      ) : up.length === 0 && down.length === 0 ? (
        <p className="text-ink-soft">
          Todas as variantes estão com peso 1: nenhuma subiu nem desceu.
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="grid gap-2">
            <h3 className="text-[1rem] font-semibold">Mais escolhidas</h3>
            {up.length === 0 ? (
              <p className="text-ink-soft">Nenhuma acima de 1.</p>
            ) : (
              <Table
                caption="Variantes que os clientes mais escolheram"
                head={head}
                rows={rows(up)}
              />
            )}
          </div>
          <div className="grid gap-2">
            <h3 className="text-[1rem] font-semibold">Menos escolhidas</h3>
            {down.length === 0 ? (
              <p className="text-ink-soft">Nenhuma abaixo de 1.</p>
            ) : (
              <Table
                caption="Variantes que os clientes menos escolheram"
                head={head}
                rows={rows(down)}
              />
            )}
          </div>
        </div>
      )}
    </PanelSection>
  );
}

function EvalRuns({ quality }: { quality: AiQuality }) {
  return (
    <PanelSection id="avaliacoes" title="Avaliações do modelo">
      {quality.evalRuns.length === 0 ? (
        <EmptyState
          title="Nenhuma avaliação ainda."
          text="Ela é rodada pelo dono no Trigger.dev (tarefa ai-eval, com teto de gasto)."
        />
      ) : (
        <Table
          caption="Avaliações do modelo"
          head={["Quando", "Gasto", "Teto", "Recomendação"]}
          rows={quality.evalRuns.map((run) => [
            dateTime(run.createdAt),
            `${formatUsd(run.spentUsd)}${run.stopped ? " (parou no teto)" : ""}`,
            run.capUsd === null ? "—" : formatUsd(run.capUsd),
            Object.entries(run.recommendation).length === 0
              ? "—"
              : Object.entries(run.recommendation)
                  .map(([task, model]) => `${task}: ${model}`)
                  .join(" · "),
          ])}
        />
      )}
    </PanelSection>
  );
}
