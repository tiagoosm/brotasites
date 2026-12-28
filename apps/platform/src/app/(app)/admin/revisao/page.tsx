"use client";

import { isClientFix } from "@brotasites/schema/job-error";
import { categoryInfo } from "@brotasites/schema/v1.2";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Loading, Notice } from "@/components/shared/page-state";
import { adminGet } from "@/lib/admin/client";
import { formatUsd } from "@/lib/admin/format";
import { infoFor } from "@/lib/site-status";
import { cn } from "@/lib/utils";

interface QueueItem {
  id: string;
  status: string;
  statusMessage: string | null;
  subdomain: string | null;
  updatedAt: string;
  name: string | null;
  category: string | null;
  city: string | null;
  state: string | null;
  review: string | null;
  costUsd: number | null;
  rounds: number | null;
  /** E39: the newest failed step, in a short line (sites that need attention). */
  failure?: { step: string; summary: string; at: string } | null;
}

/** E56 PR 3: released with no person, the reviewer's opinion below the bar (last 30 days). */
interface SampleItem {
  siteId: string;
  name: string | null;
  status: string | null;
  agentScore: number | null;
  stage: number | null;
  notes: string[];
  at: string;
}

const tabs = [
  { status: "needs_attention", label: "Incidentes" },
  { status: "client", label: "Com o cliente" },
  { status: "suspended", label: "Suspensos" },
  { status: "sample", label: "Amostragem" },
] as const;

/** E64: a site stopped by the client's own answers waits for them, not for the team. */
const tabOf = (item: QueueItem) =>
  item.status === "needs_attention" && isClientFix(item.statusMessage) ? "client" : item.status;

const reviewLabels: Record<string, string> = {
  passed: "Revisor: sem problemas",
  changesNeeded: "Revisor: ajustes sugeridos",
  needsAttention: "Revisor: precisa de uma pessoa",
};

export default function AdminQueuePage() {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [tab, setTab] = useState<(typeof tabs)[number]["status"]>("needs_attention");
  useEffect(() => {
    document.title = "Incidentes · BrotaSites";
    adminGet<QueueItem[]>("/api/admin/queue").then(setItems, (caught: Error) =>
      setError(caught.message),
    );
    // Optional list: when it does not load, the queue itself still works.
    adminGet<SampleItem[]>("/api/admin/queue/sample").then(setSamples, () => setSamples([]));
  }, []);

  if (error) return <Notice title="Não foi possível abrir os incidentes" text={error} />;
  if (!items) return <Loading />;
  const shown = items.filter((item) => tabOf(item) === tab);

  return (
    <div className="grid gap-8">
      <h1 className="font-display text-[2.5rem] leading-[1.05]">Incidentes</h1>
      <div role="tablist" aria-label="Situação" className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const count =
            item.status === "sample"
              ? samples.length
              : items.filter((site) => tabOf(site) === item.status).length;
          return (
            <button
              key={item.status}
              type="button"
              role="tab"
              aria-selected={tab === item.status}
              onClick={() => setTab(item.status)}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[0.9375rem]",
                tab === item.status
                  ? "border-leaf bg-leaf-wash font-semibold text-leaf-deep"
                  : "border-input bg-card",
              )}
            >
              {item.label} <span className="tag">{count}</span>
            </button>
          );
        })}
      </div>
      {tab === "sample" ? (
        <section aria-labelledby="amostragem" className="grid gap-4">
          <p id="amostragem" className="text-[0.9375rem] text-ink-soft">
            Sites com a nota do revisor automático abaixo de 60 ou uma observação grave, nos últimos
            30 dias. Olhar é opcional: nada aqui segura um site.
          </p>
          {samples.length === 0 ? (
            <p className="text-ink-soft">Nada aqui agora.</p>
          ) : (
            <ul className="grid gap-3">
              {samples.map((item) => (
                <li key={`${item.siteId}-${item.at}`}>
                  <Link
                    href={`/admin/sites/${item.siteId}`}
                    className="grid gap-1 rounded-xl border border-input bg-card p-5 transition-colors hover:border-leaf"
                  >
                    <span className="text-[1.125rem] font-semibold">
                      {item.name ?? "Site sem nome"}
                    </span>
                    <span className="text-sm text-ink-soft">
                      {[
                        item.agentScore !== null && `Nota ${item.agentScore}`,
                        item.stage !== null && `etapa ${item.stage} da cascata`,
                        item.status && infoFor(item.status).label,
                        new Date(item.at).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {item.notes.map((note) => (
                      <span key={note} className="text-sm">
                        {note}
                      </span>
                    ))}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : shown.length === 0 ? (
        <p className="text-ink-soft">Nada aqui agora.</p>
      ) : (
        <ul className="grid gap-3">
          {shown.map((item) => (
            <li key={item.id}>
              <Link
                href={`/admin/sites/${item.id}`}
                className="grid gap-1 rounded-xl border border-input bg-card p-5 transition-colors hover:border-leaf"
              >
                <span className="text-[1.125rem] font-semibold">
                  {item.name ?? "Site sem nome"}
                </span>
                <span className="text-sm text-ink-soft">
                  {[
                    item.category && (categoryInfo(item.category)?.label ?? item.category),
                    [item.city, item.state].filter(Boolean).join(" - "),
                    infoFor(item.status).label,
                    item.review && reviewLabels[item.review],
                    item.costUsd !== null && `IA ${formatUsd(item.costUsd)}`,
                    item.rounds !== null &&
                      `${item.rounds} ${item.rounds === 1 ? "rodada" : "rodadas"} de direções`,
                    `desde ${new Date(item.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {item.statusMessage && <span className="text-sm">{item.statusMessage}</span>}
                {item.failure && (
                  <span className="text-sm">
                    <span className="font-semibold">{item.failure.step} falhou:</span>{" "}
                    {item.failure.summary}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
