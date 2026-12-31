"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { type DataColumn, DataList } from "@/components/admin/data-list";
import { AdminPage, EmptyState, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pricing } from "@/config/pricing";
import { ALL_STATUSES, type AllSites, type AllSitesRow, statusCounts } from "@/lib/admin/all-sites";
import { adminPost } from "@/lib/admin/client";
import { dateTime, formatCount, NO_DATA } from "@/lib/admin/format";
import { inStageFor } from "@/lib/admin/pipeline";
import { teamStatusLabel } from "@/lib/admin/search";
import { liveAddress } from "@/lib/dashboard";

// Sites > "Todos": every site, drafts included, the ones changed last first. The count of each
// status is its filter (kept in the address, so "voltar" finds the list as it was); the search,
// which may be a client's e-mail, never goes to the address. A read that fails is an error with
// "Tentar de novo", never an empty list.

const offlineBy: Record<string, string> = {
  owner: "pelo cliente",
  admin: "pela equipe",
  system: "sem renovação",
};

const linkClass =
  "touch-target font-semibold text-leaf-deep underline underline-offset-4 break-all";

const asStatus = (value: string | null) =>
  (ALL_STATUSES as readonly string[]).includes(value ?? "") ? (value as string) : "";

function columnsFor(unreadable: string[]): DataColumn<AllSitesRow>[] {
  const noDomains = unreadable.includes("domínios próprios");
  return [
    {
      key: "site",
      label: "Site",
      cell: (row) => (
        <Link
          href={`/admin/sites/${row.id}`}
          className="touch-target font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
        >
          {row.name ?? "Site sem nome"}
        </Link>
      ),
    },
    {
      key: "owner",
      label: "Cliente",
      cell: (row) => <span className="break-all">{row.ownerEmail ?? NO_DATA}</span>,
    },
    {
      key: "status",
      label: "Status",
      cell: (row) => (
        <span className="grid gap-0.5">
          <span className="font-semibold">
            {teamStatusLabel(row.status)}
            {row.status === "offline" && row.offlineBy ? ` ${offlineBy[row.offlineBy] ?? ""}` : ""}
          </span>
          <span className="text-[0.8125rem] text-ink-soft">
            há {inStageFor(row.since)}
            {row.sinceEstimated && " (estimado)"}
          </span>
          {row.deleteAfter && (
            <span className="text-[0.8125rem] text-destructive">
              exclusão em {dateTime(row.deleteAfter)}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "plan",
      label: "Plano",
      cell: (row) =>
        row.plan
          ? `${pricing.plans[row.plan].name}${row.refunded ? " (devolvido)" : ""}`
          : row.courtesy
            ? "Cortesia da equipe"
            : unreadable.includes("cortesias")
              ? NO_DATA
              : "Ainda não pagou",
    },
    {
      key: "address",
      label: "Endereço",
      cell: (row) => {
        const address = liveAddress(row.subdomain);
        const online = row.status === "live" || row.status === "grace";
        const own = row.domain?.state === "active" ? row.domain.host : null;
        const shown = own ?? address;
        if (!shown) return <span className="text-ink-soft">Ainda sem endereço</span>;
        return (
          <span className="grid gap-0.5">
            {online ? (
              <a href={`https://${shown}`} target="_blank" rel="noopener" className={linkClass}>
                {shown}
                <span className="sr-only"> (abre em outra aba)</span>
              </a>
            ) : (
              <span className="break-all">{shown}</span>
            )}
            {noDomains && (
              <span className="text-[0.8125rem] text-ink-soft">domínio próprio: {NO_DATA}</span>
            )}
          </span>
        );
      },
    },
    { key: "updated", label: "Atualizado em", cell: (row) => dateTime(row.updatedAt) },
  ];
}

export default function SitesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AllSitesList />
    </Suspense>
  );
}

function AllSitesList() {
  const params = useSearchParams();
  const deleted = params.get("excluido") === "1";
  const searchId = useId();
  const [typed, setTyped] = useState("");
  const [ask, setAsk] = useState({ q: "", status: asStatus(params.get("status")), page: 0 });
  const [result, setResult] = useState<AllSites | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the last question's answer is shown: a slow one never replaces a newer one.
  const latest = useRef(0);

  const load = useCallback((next: { q: string; status: string; page: number }) => {
    latest.current += 1;
    const mine = latest.current;
    setAsk(next);
    setResult(null);
    setError(null);
    adminPost<AllSites>("/api/admin/sites/all", next).then(
      (answer) => mine === latest.current && setResult(answer),
      (caught: Error) => mine === latest.current && setError(caught.message),
    );
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the address is read once, on arrival
  useEffect(() => {
    document.title = "Sites · BrotaSites";
    load(ask);
  }, [load]);

  const choose = (status: string) => {
    window.history.replaceState(null, "", status ? `?status=${status}` : window.location.pathname);
    load({ ...ask, status, page: 0 });
  };

  const filters = result ? statusCounts(result.counts) : [];
  // The chosen status stays in the row even when a search leaves it with no site.
  if (result && ask.status && !filters.some((filter) => filter.status === ask.status))
    filters.push({ status: ask.status, label: teamStatusLabel(ask.status), count: 0 });
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <AdminPage
      title="Todos os sites"
      description="Todos os sites, inclusive rascunhos. Os que mudaram por último vêm primeiro."
    >
      {deleted && (
        <p role="status" className="text-[0.9375rem] font-semibold">
          Site excluído. O registro ficou no log.
        </p>
      )}
      <form
        aria-label="Buscar sites"
        className="grid gap-4 sm:flex sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          load({ ...ask, q: typed.trim(), page: 0 });
        }}
      >
        <div className="grid gap-2 sm:flex-1">
          <label htmlFor={searchId} className="text-[0.9375rem] font-semibold">
            Buscar por nome, e-mail ou endereço
          </label>
          <Input
            id={searchId}
            type="search"
            value={typed}
            minLength={2}
            maxLength={120}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        <Button type="submit" size="lg">
          Buscar
        </Button>
        {ask.q && (
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={() => {
              setTyped("");
              load({ ...ask, q: "", page: 0 });
            }}
          >
            Limpar busca
          </Button>
        )}
      </form>

      {error ? (
        <ErrorState title="Não foi possível ler os sites." text={error} onRetry={() => load(ask)} />
      ) : !result ? (
        <Loading />
      ) : (
        <div className="grid gap-6">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Filtrar por status</legend>
            {[{ status: "", label: "Todos", count: result.all }, ...filters].map((filter) => (
              <Button
                key={filter.status}
                type="button"
                size="lg"
                variant={ask.status === filter.status ? "default" : "outline"}
                aria-pressed={ask.status === filter.status}
                onClick={() => choose(filter.status)}
              >
                {filter.label} ({formatCount(filter.count)})
              </Button>
            ))}
          </fieldset>
          <p role="status" className="text-[0.9375rem] text-ink-soft">
            {formatCount(result.total)} {result.total === 1 ? "site" : "sites"}
            {ask.q && ` para "${ask.q}"`}
          </p>
          {result.truncated && (
            <p role="note" className="text-[0.9375rem]">
              A busca achou muita coisa e a lista pode estar incompleta. Escreva mais do nome, do
              e-mail ou do endereço.
            </p>
          )}
          {result.unreadable.length > 0 && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-[0.9375rem]"
            >
              <strong className="font-semibold">Não deu para ler: </strong>
              {result.unreadable.join(", ")}. O resto da lista está certo.
            </p>
          )}
          {result.rows.length === 0 ? (
            <EmptyState
              title={ask.q || ask.status ? "Nenhum site encontrado." : "Ainda não há sites."}
              text={ask.q || ask.status ? "Mude o status ou a busca." : undefined}
            />
          ) : (
            <DataList
              caption="Todos os sites"
              rows={result.rows}
              rowKey={(row) => row.id}
              columns={columnsFor(result.unreadable)}
            />
          )}
          {pages > 1 && (
            <nav aria-label="Páginas" className="flex items-center gap-4">
              <Button
                variant="outline"
                size="lg"
                disabled={ask.page === 0}
                onClick={() => load({ ...ask, page: ask.page - 1 })}
              >
                Anterior
              </Button>
              <span className="text-[0.9375rem]">
                Página {ask.page + 1} de {pages}
              </span>
              <Button
                variant="outline"
                size="lg"
                disabled={ask.page + 1 >= pages}
                onClick={() => load({ ...ask, page: ask.page + 1 })}
              >
                Próxima
              </Button>
            </nav>
          )}
        </div>
      )}
    </AdminPage>
  );
}
