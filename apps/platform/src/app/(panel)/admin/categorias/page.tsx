"use client";

import type { Classification } from "@brotasites/ai/classify";
import { categoryInfo, familyInfo } from "@brotasites/schema/v1.2";
import { useEffect, useState } from "react";
import { Loading, Notice } from "@/components/shared/page-state";
import { adminGet } from "@/lib/admin/client";
import { dateTime, formatCount } from "@/lib/admin/format";

// Team panel, "Categorias pedidas" (E56, docs/categories.md): what clients typed in "Não achei o
// meu", most asked first. "Gerar trecho" drafts the catalog row for a pull request; nothing here
// changes the catalog.

interface Group {
  text: string;
  count: number;
  confirmed: number;
  confirmedCategory: string | null;
  result: Classification | null;
  lastAt: string;
  snippet: string | null;
}

const PERIODS = [
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
];

function understood(result: Classification | null): string {
  if (!result) return "Aguardando";
  if (result.status === "blocked") return `Bloqueado${result.topic ? ` (${result.topic})` : ""}`;
  if (result.status === "unknown") return "Não entendido";
  const category = categoryInfo(result.categoryId);
  const by = result.source === "ai" ? "IA" : "busca";
  return `${category?.label ?? result.categoryId} · ${familyInfo[result.family].label} (${by})`;
}

export default function CategoryRequestsPage() {
  const [days, setDays] = useState(30);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    document.title = "Categorias pedidas · BrotaSites";
  }, []);
  useEffect(() => {
    setGroups(null);
    adminGet<{ groups: Group[] }>(`/api/admin/categories?dias=${days}`).then(
      (data) => setGroups(data.groups),
      (caught: Error) => setError(caught.message),
    );
  }, [days]);
  if (error) return <Notice title="Não foi possível abrir as categorias pedidas" text={error} />;

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="font-display text-[2.5rem] leading-[1.05]">Categorias pedidas</h1>
        <p className="max-w-[60ch] text-ink-soft">
          O que os clientes escreveram em "Não achei o meu". Os mais pedidos podem virar tipos do
          catálogo: o trecho vai para um pull request, revisado antes de entrar.
        </p>
      </div>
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
      {!groups ? (
        <Loading />
      ) : groups.length === 0 ? (
        <p className="text-ink-soft">Nenhum pedido nesse período.</p>
      ) : (
        <div className="relative min-w-0 overflow-x-auto rounded-xl border border-input bg-card">
          <table className="w-full min-w-[48rem] text-left text-[0.875rem]">
            <thead className="border-b border-border text-ink-soft">
              <tr>
                {["Texto", "Pedidos", "Entendido como", "Confirmados", "Último", ""].map(
                  (title) => (
                    <th key={title} scope="col" className="px-4 py-3 font-semibold">
                      {title}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <GroupRow key={`${group.text}-${group.lastAt}`} group={group} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function GroupRow({ group }: { group: Group }) {
  const [open, setOpen] = useState(false);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const confirmedLabel = group.confirmedCategory
    ? (categoryInfo(group.confirmedCategory)?.label ?? group.confirmedCategory)
    : null;
  return (
    <>
      <tr className="border-b border-border last:border-0 align-top">
        <th scope="row" className="px-4 py-3 font-semibold">
          {group.text}
        </th>
        <td className="px-4 py-3 tabular-nums">{formatCount(group.count)}</td>
        <td className="px-4 py-3">{understood(group.result)}</td>
        <td className="px-4 py-3">
          {formatCount(group.confirmed)}
          {confirmedLabel && <span className="block text-ink-soft">{confirmedLabel}</span>}
        </td>
        <td className="px-4 py-3 text-ink-soft">{dateTime(group.lastAt)}</td>
        <td className="px-4 py-3">
          {group.snippet && (
            <button
              type="button"
              aria-expanded={open}
              className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
              onClick={() => setOpen((value) => !value)}
            >
              {open ? "Fechar trecho" : "Gerar trecho"}
            </button>
          )}
        </td>
      </tr>
      {open && group.snippet && (
        <tr className="border-b border-border">
          <td colSpan={6} className="px-4 py-3">
            <div className="grid gap-2">
              <pre className="overflow-x-auto rounded-lg bg-paper p-3 text-[0.8125rem]">
                <code>{group.snippet}</code>
              </pre>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
                  onClick={() =>
                    navigator.clipboard.writeText(group.snippet ?? "").then(
                      () => setCopy("copied"),
                      () => setCopy("failed"),
                    )
                  }
                >
                  Copiar o trecho
                </button>
                <span aria-live="polite" className="text-ink-soft">
                  {copy === "copied" ? "Copiado." : copy === "failed" ? "Não deu para copiar." : ""}
                </span>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
