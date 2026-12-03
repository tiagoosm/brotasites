"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { type DataColumn, DataList } from "@/components/admin/data-list";
import { AdminPage, EmptyState, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import { adminGet, adminPost } from "@/lib/admin/client";
import { formatUsd, NO_DATA } from "@/lib/admin/format";
import { inStageFor, type StageBand } from "@/lib/admin/pipeline";
import { teamStatusLabel } from "@/lib/admin/search";
import type { PipelineAnswer, PipelineRow } from "@/lib/admin/sites";

// Sites > "Em produção" and "Precisam de atenção" (E52): each site's stage, how long it has been
// there (yellow and red past the limits of config/admin.ts; "estimado" before the time was
// recorded), the AI cost, the rounds and the newest failure. Actions: open the site (where the
// review is), run the failed step again (after a confirmation) and write to the client.

const bandLabels: Record<StageBand, string | null> = {
  urgent: "Parado demais",
  attention: "Parado",
  ok: null,
};

const bandStyles: Record<StageBand, string> = {
  urgent: "bg-destructive/10 text-destructive",
  attention: "bg-pollen/20 text-ink",
  ok: "",
};

const rowBands: Record<StageBand, string | undefined> = {
  urgent: "border-l-4 border-l-destructive",
  attention: "border-l-4 border-l-pollen",
  ok: undefined,
};

export function PipelineList({
  view,
  title,
  description,
  empty,
}: {
  view: "production" | "attention";
  title: string;
  description: string;
  empty: { title: string; text: string };
}) {
  const [answer, setAnswer] = useState<PipelineAnswer | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setAnswer(await adminGet<PipelineAnswer>(`/api/admin/sites/pipeline?view=${view}`));
    } catch (caught) {
      setFailed(caught instanceof Error ? caught.message : "Falha ao carregar.");
    }
  }, [view]);

  useEffect(() => {
    document.title = `${title} · BrotaSites`;
    void load();
  }, [load, title]);

  const failedUnread = answer?.unreadable.some((label) => label.includes("falhas")) ?? false;
  const columns: DataColumn<PipelineRow>[] = [
    {
      key: "site",
      label: "Site",
      cell: (row) => (
        <span className="grid gap-0.5">
          <Link
            href={`/admin/sites/${row.id}`}
            className="touch-target justify-self-start font-semibold break-all text-ink underline-offset-4 hover:underline"
          >
            {row.name ?? "Site sem nome"}
          </Link>
          {row.subdomain && (
            <span className="font-mono text-[0.8125rem] break-all text-ink-soft">
              {row.subdomain}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "stage",
      label: "Etapa",
      cell: (row) => (
        <span className="grid justify-items-start gap-1">
          {teamStatusLabel(row.status)}
          {bandLabels[row.band] && (
            <span
              className={`rounded-full px-2 py-0.5 text-[0.8125rem] font-semibold ${bandStyles[row.band]}`}
            >
              {bandLabels[row.band]}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "since",
      label: "Na etapa há",
      cell: (row) => (
        <time dateTime={row.since}>
          {inStageFor(row.since)}
          {row.sinceEstimated && <span className="text-ink-soft"> (estimado)</span>}
        </time>
      ),
    },
    {
      key: "cost",
      label: "Custo de IA",
      cell: (row) => (row.aiCostUsd === null ? NO_DATA : formatUsd(row.aiCostUsd)),
    },
    { key: "rounds", label: "Rodadas", cell: (row) => String(row.rounds) },
    {
      key: "failure",
      label: "Última falha",
      cell: (row) =>
        row.lastFailure ? (
          <span className="grid">
            <span className="font-semibold">{row.lastFailure.step}</span>
            <span className="text-[0.8125rem] text-ink-soft">{row.lastFailure.summary}</span>
          </span>
        ) : failedUnread ? (
          NO_DATA
        ) : (
          "Nenhuma"
        ),
    },
  ];

  return (
    <AdminPage title={title} description={description}>
      {failed ? (
        <ErrorState text={failed} onRetry={() => void load()} />
      ) : !answer ? (
        <Loading />
      ) : (
        <div className="grid gap-4">
          {answer.unreadable.length > 0 && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-[0.9375rem]"
            >
              <strong className="font-semibold">Não deu para ler: </strong>
              {answer.unreadable.join(", ")}. Essas colunas mostram "{NO_DATA}".
            </p>
          )}
          {answer.truncated && (
            <p
              role="status"
              className="rounded-lg border border-line bg-card px-4 py-3 text-[0.9375rem]"
            >
              <strong className="font-semibold">Lista cortada: </strong>
              há mais sites do que cabem aqui. Os mais graves e mais antigos vêm primeiro.
            </p>
          )}
          {answer.rows.length === 0 ? (
            <EmptyState title={empty.title} text={empty.text} />
          ) : (
            <>
              <p className="text-[0.9375rem] text-ink-soft">
                {answer.rows.length} {answer.rows.length === 1 ? "site" : "sites"}
                {(["urgent", "attention"] as const)
                  .map(
                    (band) =>
                      [band, answer.rows.filter((row) => row.band === band).length] as const,
                  )
                  .filter(([, count]) => count > 0)
                  .map(([band, count]) => ` · ${count} ${bandLabels[band]?.toLowerCase()}`)
                  .join("")}
              </p>
              <DataList
                caption={title}
                rows={answer.rows}
                rowKey={(row) => row.id}
                columns={columns}
                rowClassName={(row) => rowBands[row.band]}
                actions={(row) => (
                  <>
                    <Link
                      href={`/admin/sites/${row.id}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center font-semibold text-leaf-deep underline underline-offset-4"
                    >
                      {row.status === "in_review" ? "Revisar" : "Abrir"}
                    </Link>
                    {row.canRetry && (
                      <ConfirmAction
                        label="Tentar de novo"
                        run={() => adminPost(`/api/admin/sites/${row.id}/retry`, { confirm: true })}
                        onDone={load}
                      />
                    )}
                    {row.ownerEmail && (
                      <a
                        href={`mailto:${row.ownerEmail}?subject=${encodeURIComponent(
                          `Seu site ${row.name ?? ""}`.trim(),
                        )}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center font-semibold text-leaf-deep underline underline-offset-4"
                      >
                        Contatar cliente
                      </a>
                    )}
                  </>
                )}
              />
            </>
          )}
        </div>
      )}
    </AdminPage>
  );
}
