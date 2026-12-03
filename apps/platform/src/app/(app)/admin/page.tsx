"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminPage, EmptyState, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import { Button } from "@/components/ui/button";
import { adminGet, adminPost } from "@/lib/admin/client";
import type { TodayAnswer, TodayItem, TodaySeverity } from "@/lib/admin/today";
import { waitingFor } from "@/lib/admin/today";

// "Hoje" (E52): what needs the team, most urgent and oldest first, in one list. Each line says
// what it is, why, since when, and leads to where it is handled; a failed site and a domain
// alert can be retried here, after a second, deliberate click. A source that could not be read
// is said at the top, so an empty list never hides a failure.

const severityLabels: Record<TodaySeverity, string> = {
  urgent: "Urgente",
  attention: "Atenção",
  routine: "Rotina",
};

const severityStyles: Record<TodaySeverity, string> = {
  urgent: "border-l-destructive",
  attention: "border-l-pollen",
  routine: "border-l-leaf",
};

const badgeStyles: Record<TodaySeverity, string> = {
  urgent: "bg-destructive/10 text-destructive",
  attention: "bg-pollen/20 text-ink",
  routine: "bg-leaf-wash text-leaf-deep",
};

const kindLabels: Record<TodayItem["kind"], string> = {
  refund: "Desistência",
  failed: "Falha na geração",
  stuck_jobs: "Tarefas paradas",
  budget: "Orçamento de IA",
  domain: "Domínio",
  deletion: "Exclusão",
  payment: "Pagamento",
  suspended: "Suspenso",
  review: "Revisão",
};

const linkLabels: Record<TodayItem["kind"], string> = {
  refund: "Registrar a devolução",
  failed: "Ver o que deu errado",
  stuck_jobs: "Ver o funil",
  budget: "Ver custos",
  domain: "Abrir domínios",
  deletion: "Abrir o site",
  payment: "Abrir o site",
  suspended: "Decidir",
  review: "Revisar",
};

export default function TodayPage() {
  const [answer, setAnswer] = useState<TodayAnswer | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setAnswer(await adminGet<TodayAnswer>("/api/admin/today"));
    } catch (caught) {
      setFailed(caught instanceof Error ? caught.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = answer
    ? (["urgent", "attention", "routine"] as const).map(
        (severity) =>
          [severity, answer.items.filter((item) => item.severity === severity).length] as const,
      )
    : [];

  return (
    <AdminPage
      title="Hoje"
      description="O que precisa da equipe agora, do mais urgente e mais antigo para o resto."
    >
      {failed ? (
        <ErrorState text={failed} onRetry={() => void load()} />
      ) : !answer ? (
        <Loading />
      ) : (
        <div className="grid gap-6">
          {answer.unreadable.length > 0 && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-[0.9375rem]"
            >
              <strong className="font-semibold">Não deu para ler: </strong>
              {answer.unreadable.join(", ")}. A lista abaixo pode estar incompleta.
            </p>
          )}
          {answer.items.length > 0 && (
            <p className="text-[0.9375rem] text-ink-soft">
              {counts
                .filter(([, count]) => count > 0)
                .map(([severity, count]) => `${count} ${severityLabels[severity].toLowerCase()}`)
                .join(" · ")}
            </p>
          )}
          {answer.items.length === 0 ? (
            answer.unreadable.length === 0 && (
              <EmptyState
                title="Nada pendente. Tudo em dia por aqui."
                text="Revisões, falhas, desistências, domínios e pagamentos aparecem aqui quando pedirem a equipe."
              />
            )
          ) : (
            <ul className="grid gap-3">
              {answer.items.map((item) => (
                <TodayRow key={item.id} item={item} onDone={load} />
              ))}
            </ul>
          )}
        </div>
      )}
    </AdminPage>
  );
}

type TodayAction = NonNullable<TodayItem["actions"]>[number];

const actionLabels: Record<TodayAction["kind"], string> = {
  retry_site: "Tentar de novo",
  domain_retry: "Tentar de novo",
  domain_resolve: "Marcar como resolvido",
};

function TodayRow({ item, onDone }: { item: TodayItem; onDone: () => Promise<void> }) {
  const [confirming, setConfirming] = useState<TodayAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: TodayAction) {
    setBusy(true);
    setMessage(null);
    try {
      if (action.kind === "retry_site") {
        await adminPost(`/api/admin/sites/${action.id}/retry`, { confirm: true });
      } else {
        await adminPost("/api/admin/domains", {
          id: action.id,
          action: action.kind === "domain_retry" ? "retry" : "resolve",
        });
      }
      setConfirming(null);
      setMessage("Feito. A lista se atualiza.");
      await onDone();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Não foi possível.");
    }
    setBusy(false);
  }

  return (
    <li
      className={`grid gap-3 rounded-xl border border-l-4 border-line bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5 ${severityStyles[item.severity]}`}
    >
      <div className="grid min-w-0 gap-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem]">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${badgeStyles[item.severity]}`}>
            {severityLabels[item.severity]}
          </span>
          <span className="text-ink-soft">{kindLabels[item.kind]}</span>
          {item.since && (
            <time dateTime={item.since} className="text-ink-soft">
              · {waitingFor(item.since)}
            </time>
          )}
        </p>
        <p className="font-semibold break-words">{item.title}</p>
        <p className="text-[0.9375rem] text-ink-soft break-words">{item.context}</p>
        <p role="status" className="text-[0.875rem] font-semibold empty:hidden">
          {message}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:justify-end">
        {confirming ? (
          <>
            <Button
              size="sm"
              aria-busy={busy || undefined}
              disabled={busy}
              onClick={() => void run(confirming)}
              className="min-h-11"
            >
              {busy ? "Enviando…" : `Confirmar: ${actionLabels[confirming.kind].toLowerCase()}`}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirming(null)}
              className="min-h-11"
            >
              Cancelar
            </Button>
          </>
        ) : (
          item.actions?.map((action) => (
            <Button
              key={action.kind}
              size="sm"
              variant="outline"
              onClick={() => {
                setMessage(null);
                setConfirming(action);
              }}
              className="min-h-11"
            >
              {actionLabels[action.kind]}
            </Button>
          ))
        )}
        <Link
          href={item.href}
          className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
        >
          {linkLabels[item.kind]}
        </Link>
      </div>
    </li>
  );
}
