"use client";

import { useCallback, useEffect, useState } from "react";
import { ServiceCard } from "@/components/admin/service-card";
import { AdminPage, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import { Button } from "@/components/ui/button";
import { AdminError, adminGet, adminPost } from "@/lib/admin/client";
import { dateTime, formatBrlEstimate, formatUsd, rateNote } from "@/lib/admin/format";
import type { ServicesAnswer } from "@/lib/admin/services";

// E52 PR 3: each service's usage against its limit, the cost, and the last 30 days. Collected
// once a day (Vercel cron and Trigger.dev) and on demand ("Atualizar agora", every 5 minutes at
// most). Every value says whether it is real, estimated or missing.

export default function ServicesPage() {
  const [data, setData] = useState<ServicesAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    adminGet<ServicesAnswer>("/api/admin/services").then(setData, (caught: Error) =>
      setError(caught.message),
    );
  }, []);

  useEffect(() => {
    document.title = "Serviços · BrotaSites";
    load();
  }, [load]);

  async function refresh() {
    setBusy(true);
    setNotice(null);
    try {
      const answer = await adminPost<{
        failed: string[];
        missing: Array<{ reason: string }>;
      }>("/api/admin/services/refresh", {});
      const partial =
        answer.failed.length > 0 || answer.missing.some((item) => item.reason === "unreadable");
      setNotice(
        partial
          ? "Atualizado em parte: algum serviço não respondeu. Veja os avisos em cada um."
          : "Valores atualizados agora.",
      );
      load();
    } catch (caught) {
      setNotice(
        caught instanceof AdminError && caught.message === "too_soon"
          ? "Atualizado há pouco. Tente de novo em alguns minutos."
          : "Não foi possível atualizar agora. Os valores abaixo são da última coleta.",
      );
    } finally {
      setBusy(false);
    }
  }

  // Services, not metrics; a stale value carries no level, so it never counts here.
  const services = data?.services ?? [];
  const over = services.filter((service) =>
    service.metrics.some((metric) => metric.level === "over"),
  ).length;
  const alerts = services.filter(
    (service) =>
      !service.metrics.some((metric) => metric.level === "over") &&
      service.metrics.some((metric) => metric.level === "alert"),
  ).length;
  const aiMonthMetric = services
    .find((service) => service.id === "ai")
    ?.metrics.find((metric) => metric.key === "spend_month");
  const aiMonth = aiMonthMetric && !aiMonthMetric.stale ? aiMonthMetric.value : null;

  return (
    <AdminPage
      title="Uso dos serviços"
      description="Quanto cada serviço está usando do limite do plano, quanto custa e como foi nos últimos 30 dias."
      actions={
        <Button onClick={refresh} disabled={busy} className="min-h-11">
          {busy ? "Atualizando…" : "Atualizar agora"}
        </Button>
      }
    >
      {notice && (
        <p role="status" className="text-[0.9375rem] font-semibold">
          {notice}
        </p>
      )}
      {error ? (
        <ErrorState
          title="Não foi possível abrir o uso dos serviços."
          text={error}
          onRetry={load}
        />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <section aria-label="Resumo" className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="text-[0.8125rem] text-ink-soft">
                Serviços perto do limite (80% ou mais)
              </p>
              <p className="text-[1.75rem] font-semibold tabular-nums">{alerts}</p>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="text-[0.8125rem] text-ink-soft">Serviços no limite ou acima</p>
              <p
                className={`text-[1.75rem] font-semibold tabular-nums ${over > 0 ? "text-destructive" : ""}`}
              >
                {over}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="text-[0.8125rem] text-ink-soft">IA no mês (real)</p>
              <p className="text-[1.75rem] font-semibold tabular-nums">
                {formatUsd(aiMonth ?? null)}
              </p>
              <p className="text-[0.8125rem] text-ink-soft">{formatBrlEstimate(aiMonth ?? null)}</p>
            </div>
          </section>
          <p className="text-[0.8125rem] text-ink-soft">
            {data.collectedAt
              ? `Última coleta: ${dateTime(data.collectedAt)}.`
              : 'Ainda sem coleta: use "Atualizar agora".'}{" "}
            {rateNote}
          </p>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {data.services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        </>
      )}
    </AdminPage>
  );
}
