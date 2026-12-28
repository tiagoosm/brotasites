"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { RankBar } from "@/components/admin/charts";
import { Meter } from "@/components/admin/service-card";
import { QualityTag } from "@/components/admin/trends";
import { Card } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deltaText } from "@/lib/admin/chart-scale";
import { adminPost } from "@/lib/admin/client";
import { formatUsd, shortDay } from "@/lib/admin/format";
import { usageLevel } from "@/lib/admin/services";
import type { FixedCost, SpendingAnswer, SpendingLine } from "@/lib/admin/spending";

// The month on the "Custos" page: what was spent, what is expected by its end, what came in and
// what is left; each service with a real, typed or missing amount; the accounts and their ceiling.

export interface AccountCeiling {
  userId: string;
  email: string;
  open: boolean;
  spentUsd: number;
  limitUsd: number;
  opensAt: string | null;
}

export type MonthSpending = SpendingAnswer & {
  unreadable: string[];
  byDayTask: Array<{ day: string; task: string; usd: number }>;
  accounts: AccountCeiling[];
  fixedCosts: FixedCost[];
};

const brlFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const usdFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });
export const usd = (value: number) => usdFormat.format(value);
export const brl = (value: number) => brlFormat.format(value);

function MonthCard({
  label,
  value,
  notes,
  loss = false,
}: {
  label: string;
  value: string | null;
  notes: Array<string | null>;
  loss?: boolean;
}) {
  return (
    <div className="grid content-start gap-1 rounded-xl border border-line bg-card p-4">
      <dt className="text-[0.8125rem] text-ink-soft">{label}</dt>
      <dd className={`text-[1.75rem] font-semibold tabular-nums ${loss ? "text-chart-loss" : ""}`}>
        {value ?? "sem dados"}
      </dd>
      {notes.map(
        (note) =>
          note && (
            <dd key={note} className="text-[0.8125rem] text-ink-soft">
              {note}
            </dd>
          ),
      )}
    </div>
  );
}

export function MonthCards({ month }: { month: MonthSpending }) {
  const until = shortDay(month.previousSameDay);
  const inReais = (value: number | null) =>
    value === null ? null : `≈ ${brl(value * month.rate)} (estimativa)`;
  const result = month.resultBrl;
  return (
    <div className="grid gap-3">
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MonthCard
          label="Gasto do mês até hoje"
          value={month.totalUsd === null ? null : usd(month.totalUsd)}
          notes={[
            inReais(month.totalUsd),
            deltaText(month.totalUsd, month.previousUsd, usd, until),
          ]}
        />
        <MonthCard
          label="Projeção até o fim do mês"
          value={month.projectionUsd === null ? null : usd(month.projectionUsd)}
          notes={[
            inReais(month.projectionUsd),
            "Estimativa: a IA no ritmo dos últimos 7 dias, mais o resto do mês até hoje",
          ]}
        />
        <MonthCard
          label="Receita do mês até hoje"
          value={month.revenueBrl === null ? null : brl(month.revenueBrl)}
          notes={[
            month.revenueBrl === null
              ? "Só pagamentos reais contam"
              : "Pagamentos reais, menos os reembolsos",
            deltaText(month.revenueBrl, month.previousRevenueBrl, brl, until),
          ]}
        />
        <MonthCard
          label="Resultado do mês até hoje"
          value={result === null ? null : brl(result)}
          loss={(result ?? 0) < 0}
          notes={[
            result === null
              ? "Aparece quando houver receita e gasto"
              : result < 0
                ? "Prejuízo: o gasto passou da receita"
                : "Receita menos o gasto (estimativa em reais)",
            deltaText(result, month.previousResultBrl, brl, until),
          ]}
        />
      </dl>
      {month.unknown.length > 0 && (
        <p className="text-[0.9375rem]">
          O gasto ainda não inclui: {month.unknown.join(", ")}. Os que você digita ficam em{" "}
          <a
            href="#por-servico"
            className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
          >
            Por serviço
          </a>
          .
        </p>
      )}
      {month.unreadable.length > 0 && (
        <p role="status" className="text-[0.9375rem]">
          Não deu para ler agora: {month.unreadable.join(", ")}.
        </p>
      )}
    </div>
  );
}

const whyMissing: Partial<Record<SpendingLine["id"], string>> = {
  ai: "Não deu para ler o registro da IA.",
  domains: "Não deu para ler os pedidos de domínio.",
  stripe: "As taxas aparecem com os pagamentos reais.",
};

export function ServiceCosts({ month, onSaved }: { month: MonthSpending; onSaved: () => void }) {
  // The largest first; the ones with no value after them, in their usual order.
  const lines = [...month.lines].sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
  const largest = lines[0]?.usd ?? 0;
  return (
    <ul className="grid gap-4">
      {lines.map((line) => (
        <li key={line.id} className="border-t border-line pt-4 first:border-t-0 first:pt-0">
          <ServiceLine
            line={line}
            largest={largest}
            typed={
              month.fixedCosts
                .filter((row) => row.service === line.id && row.fromMonth <= month.today)
                .sort((a, b) => b.fromMonth.localeCompare(a.fromMonth))[0] ?? null
            }
            onSaved={onSaved}
          />
        </li>
      ))}
    </ul>
  );
}

function ServiceLine({
  line,
  largest,
  typed,
  onSaved,
}: {
  line: SpendingLine;
  largest: number;
  typed: FixedCost | null;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="text-[0.9375rem] font-semibold">{line.name}</h3>
        <div className="flex flex-wrap items-center gap-3">
          {line.typed && !open && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-leaf-deep underline underline-offset-4"
            >
              {typed?.amount == null ? "Preencher custo por mês" : "Mudar custo por mês"}
              <span className="sr-only"> de {line.name}</span>
            </button>
          )}
          <strong className="font-semibold tabular-nums">
            {line.usd === null ? "sem dados" : usd(line.usd)}
          </strong>
          {line.source === "fixo" ? (
            <span className="rounded-full border border-line px-2 py-0.5 text-[0.75rem] font-semibold text-ink-soft">
              digitado
            </span>
          ) : (
            line.source && <QualityTag quality={line.source} />
          )}
        </div>
      </div>
      {line.usd === null && whyMissing[line.id] && (
        <p className="text-[0.8125rem] text-ink-soft">{whyMissing[line.id]}</p>
      )}
      {line.usd !== null && <RankBar value={line.usd} largest={largest} />}
      {open && (
        <FixedCostForm
          line={line}
          typed={typed}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            onSaved();
          }}
        />
      )}
    </div>
  );
}

function FixedCostForm({
  line,
  typed,
  onClose,
  onSaved,
}: {
  line: SpendingLine;
  typed: FixedCost | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [amount, setAmount] = useState(
    typed?.amount == null ? "" : String(typed.amount).replace(".", ","),
  );
  const [currency, setCurrency] = useState<"usd" | "brl">(typed?.currency ?? "usd");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(value: number | null) {
    setBusy(true);
    setError(null);
    try {
      await adminPost("/api/admin/costs", { service: line.id, amount: value, currency });
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar.");
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      className="grid max-w-md gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        // "1.234,56", "20,50" and "20.50" are all read as people type them.
        const text = amount.trim();
        const value = Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text);
        if (!text || !Number.isFinite(value) || value < 0 || value > 100_000) {
          setError("Escreva um valor de 0 a 100.000, como 20 ou 20,50.");
          return;
        }
        void save(Math.round(value * 100) / 100);
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <div className="grid gap-1">
          <label htmlFor={`${id}-amount`} className="text-[0.9375rem] font-semibold">
            Custo por mês
          </label>
          <Input
            id={`${id}-amount`}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-help`}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-currency`} className="text-[0.9375rem] font-semibold">
            Moeda
          </label>
          <select
            id={`${id}-currency`}
            value={currency}
            onChange={(event) => setCurrency(event.target.value === "brl" ? "brl" : "usd")}
            className="h-13 rounded-lg border border-input bg-card px-3 text-base"
          >
            <option value="usd">US$</option>
            <option value="brl">R$</option>
          </select>
        </div>
      </div>
      <p id={`${id}-help`} className="text-[0.8125rem] text-ink-soft">
        Vale deste mês em diante, até você mudar. Se o plano é gratuito, escreva 0.
      </p>
      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "Salvando…" : "Salvar"}
        </Button>
        {typed?.amount != null && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => save(null)}
          >
            Voltar para sem dados
          </Button>
        )}
        <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export function AccountCeilings({ accounts }: { accounts: AccountCeiling[] }) {
  if (accounts.length === 0) {
    return <p className="text-ink-soft">Nenhuma conta usou IA nos últimos 30 dias.</p>;
  }
  const reached = accounts.filter((account) => !account.open).length;
  return (
    <Card className="grid gap-4">
      <p className="text-[0.9375rem]">
        {reached === 0
          ? "Nenhuma conta chegou ao teto."
          : reached === 1
            ? "1 conta chegou ao teto."
            : `${reached} contas chegaram ao teto.`}{" "}
        <span className="text-ink-soft">Cada site pago soma mais um teto por 30 dias.</span>
      </p>
      <ol aria-label="Contas que mais gastaram" className="grid gap-4">
        {accounts.map((account) => (
          <li key={account.userId} className="grid gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-[0.9375rem]">
              <Link
                href={`/admin/contas/${account.userId}`}
                className="touch-target font-semibold break-all text-leaf-deep underline underline-offset-4"
              >
                {account.email}
              </Link>
              <span className="tabular-nums">
                {formatUsd(Number(account.spentUsd).toFixed(2))} de {usd(Number(account.limitUsd))}
              </span>
            </div>
            <Meter
              value={Number(account.spentUsd)}
              limit={Number(account.limitUsd)}
              level={usageLevel(Number(account.spentUsd), Number(account.limitUsd))}
            />
            {!account.open && (
              <p className="text-[0.8125rem] font-semibold text-destructive">
                No teto{account.opensAt ? `: volta em ${reopens(account.opensAt)}` : ""}. Os sites
                pagos continuam.
              </p>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** The day the client reads: the ceiling is open that whole day (aiCeilingMessage). */
function reopens(at: string): string {
  return new Date(Date.parse(at) + 86_400_000).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
  });
}
