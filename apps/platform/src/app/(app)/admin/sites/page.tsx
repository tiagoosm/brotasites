"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useId, useState } from "react";
import { type DataColumn, DataList } from "@/components/admin/data-list";
import { Stat } from "@/components/admin/panel";
import { AdminPage, EmptyState } from "@/components/admin/ui";
import { Loading, Notice } from "@/components/shared/page-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatBRL, isPlanId, pricing } from "@/config/pricing";
import { adminGet } from "@/lib/admin/client";
import { connectedStateLabels, orderStateLabels } from "@/lib/admin/domain-alerts";
import { dateTime, formatCount, NO_DATA } from "@/lib/admin/format";
import type { AdminSiteRow, OpenRefund } from "@/lib/admin/sites";
import { liveAddress } from "@/lib/dashboard";
import { infoFor } from "@/lib/site-status";

// Sites > "No ar" (E42, E52): the published sites with their plan, publish date, owner, own
// domain, version and last deploy, the search by address and the filters "No ar", "Fora do ar"
// and "Exclusão agendada". Each row opens the site's page, where "Retirada do ar" acts. A column
// that could not be read says "sem dados", never a guess.

interface Result {
  rows: AdminSiteRow[];
  total: number;
  scheduled: number;
  /** E43: withdrawals still to refund. */
  openRefunds?: OpenRefund[];
  /** E52: the side reads that failed (their columns say "sem dados"). */
  unreadable?: string[];
  page: number;
  pageSize: number;
}

const filters = [
  ["", "Todos"],
  ["live", "No ar"],
  ["grace", "Em carência"],
  ["unpaid", "Sem renovação"],
  ["offline", "Fora do ar"],
  ["scheduled", "Exclusão agendada"],
] as const;

const offlineBy: Record<string, string> = {
  owner: "pelo cliente",
  admin: "pela equipe",
  system: "sem renovação",
};

function rowFacts(row: AdminSiteRow): string {
  return [
    row.status === "offline" && row.offlineBy
      ? `Fora do ar ${offlineBy[row.offlineBy] ?? ""}`.trim()
      : infoFor(row.status).label,
    row.deleteAfter &&
      `exclusão em ${dateTime(row.deleteAfter)} (${row.deletionBy === "owner" ? "cliente" : "equipe"})`,
    row.deletionAttempts > 0 && `${row.deletionAttempts} tentativa(s) falharam`,
    row.publishedAt && `publicado em ${dateTime(row.publishedAt)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export default function SitesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SitesList />
    </Suspense>
  );
}

function SitesList() {
  const deleted = useSearchParams().get("excluido") === "1";
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((q: string, f: string, p: number) => {
    const params = new URLSearchParams({ q, filter: f, page: String(p) });
    setResult(null);
    adminGet<Result>(`/api/admin/sites?${params}`).then(setResult, (caught: Error) =>
      setError(caught.message),
    );
  }, []);

  useEffect(() => {
    document.title = "Sites · BrotaSites";
    load("", "", 0);
  }, [load]);

  if (error) return <Notice title="Não foi possível abrir os sites" text={error} />;
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const go = (f: string, p: number) => {
    setFilter(f);
    setPage(p);
    load(query, f, p);
  };

  const unreadable = result?.unreadable ?? [];
  const domainsUnread = unreadable.some((label) => label.includes("domínio"));
  const columns: DataColumn<AdminSiteRow>[] = [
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
          <span className="text-[0.8125rem] text-ink-soft">{rowFacts(row)}</span>
        </span>
      ),
    },
    {
      key: "plan",
      label: "Plano",
      cell: (row) =>
        row.plan && isPlanId(row.plan) ? pricing.plans[row.plan].name : (row.plan ?? NO_DATA),
    },
    { key: "owner", label: "Cliente", cell: (row) => row.ownerEmail ?? NO_DATA },
    {
      key: "domain",
      label: "Domínio próprio",
      cell: (row) =>
        row.domain ? (
          <span className="grid">
            <span className="break-all">{row.domain.host}</span>
            <span className="text-[0.8125rem] text-ink-soft">
              {row.domain.source === "connected"
                ? (connectedStateLabels[row.domain.state] ?? row.domain.state)
                : `Pedido: ${orderStateLabels[row.domain.state] ?? row.domain.state}`}
            </span>
          </span>
        ) : domainsUnread ? (
          NO_DATA
        ) : (
          "Só o endereço BrotaSites"
        ),
    },
    {
      key: "version",
      label: "Versão",
      cell: (row) => (row.version === null ? NO_DATA : `v${row.version}`),
    },
    { key: "published", label: "Publicado em", cell: (row) => dateTime(row.publishedAt) },
    {
      key: "deploy",
      label: "Último deploy",
      cell: (row) => (row.version === null ? NO_DATA : dateTime(row.lastDeployAt)),
    },
  ];

  return (
    <AdminPage
      title="Sites publicados"
      description="Os sites publicados: plano, cliente, domínio próprio, versão e último deploy."
    >
      <div className="grid gap-4">
        {deleted && (
          <p role="status" className="text-[0.9375rem] font-semibold">
            Site excluído. O registro ficou no log.
          </p>
        )}
        {result?.openRefunds && result.openRefunds.length > 0 && (
          <section
            aria-labelledby="a-devolver"
            className="grid gap-3 rounded-xl border border-destructive/40 bg-card p-4"
          >
            <h2 id="a-devolver" className="text-[1.0625rem] font-semibold">
              Desistências a devolver ({formatCount(result.openRefunds.length)})
            </h2>
            <p className="text-sm text-ink-soft">
              Direito de arrependimento: devolva o valor integral no provedor de pagamento e
              registre na página do site.
            </p>
            <ul className="grid gap-2">
              {result.openRefunds.map((refund) => (
                <li key={refund.id} className="text-[0.9375rem]">
                  {refund.site_id ? (
                    <Link
                      href={`/admin/sites/${refund.site_id}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center font-semibold text-leaf-deep underline underline-offset-4"
                    >
                      {refund.subdomain ?? "Site"}
                    </Link>
                  ) : (
                    <span className="font-semibold">{refund.subdomain ?? "Site excluído"}</span>
                  )}{" "}
                  {refund.kind === "renewal" ? "· renovação " : ""}·{" "}
                  {formatBRL(refund.amount_cents / 100)} · pedido em {dateTime(refund.requested_at)}
                </li>
              ))}
            </ul>
          </section>
        )}
        {result && (
          <dl className="grid max-w-xs">
            <Stat
              label="Exclusões agendadas"
              value={formatCount(result.scheduled)}
              note={result.scheduled ? "A rotina diária exclui quando vence." : undefined}
            />
          </dl>
        )}
      </div>

      <form
        aria-label="Buscar sites"
        className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          go(filter, 0);
        }}
      >
        <div className="grid gap-2">
          <label htmlFor={searchId} className="text-[0.9375rem] font-semibold">
            Buscar pelo endereço
          </label>
          <Input
            id={searchId}
            type="search"
            value={query}
            maxLength={120}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Button type="submit" size="lg">
          Buscar
        </Button>
      </form>

      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Filtro</legend>
        {filters.map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="lg"
            variant={filter === value ? "default" : "outline"}
            aria-pressed={filter === value}
            onClick={() => go(value, 0)}
          >
            {label}
            {value === "scheduled" && result ? ` (${formatCount(result.scheduled)})` : ""}
          </Button>
        ))}
      </fieldset>

      {!result ? (
        <Loading />
      ) : result.rows.length === 0 ? (
        <EmptyState title="Nenhum site encontrado." text="Mude o filtro ou a busca." />
      ) : (
        <>
          <p role="status" className="text-[0.9375rem] text-ink-soft">
            {formatCount(result.total)} {result.total === 1 ? "site" : "sites"}
          </p>
          {unreadable.length > 0 && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-[0.9375rem]"
            >
              <strong className="font-semibold">Não deu para ler: </strong>
              {unreadable.join(", ")}. Essas colunas mostram "{NO_DATA}".
            </p>
          )}
          <DataList
            caption="Sites publicados"
            rows={result.rows}
            rowKey={(row) => row.id}
            columns={columns}
            actions={(row) => {
              const address =
                row.status === "live" || row.status === "grace" ? liveAddress(row.subdomain) : null;
              return (
                <>
                  <Link
                    href={`/admin/sites/${row.id}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center font-semibold text-leaf-deep underline underline-offset-4"
                  >
                    Abrir
                  </Link>
                  {address && (
                    <a
                      href={`https://${address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 min-w-11 items-center justify-center font-semibold text-leaf-deep underline underline-offset-4"
                    >
                      Ver o site<span className="sr-only"> (abre em outra aba)</span>
                    </a>
                  )}
                </>
              );
            }}
          />
          {pages > 1 && (
            <nav aria-label="Páginas" className="flex items-center gap-4">
              <Button
                variant="outline"
                size="lg"
                disabled={page === 0}
                onClick={() => go(filter, page - 1)}
              >
                Anterior
              </Button>
              <span className="text-[0.9375rem]">
                Página {page + 1} de {pages}
              </span>
              <Button
                variant="outline"
                size="lg"
                disabled={page + 1 >= pages}
                onClick={() => go(filter, page + 1)}
              >
                Próxima
              </Button>
            </nav>
          )}
        </>
      )}
    </AdminPage>
  );
}
