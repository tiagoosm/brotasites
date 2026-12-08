"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { CustomDomain } from "@/components/domains/custom-domain";
import { Button } from "@/components/ui/button";
import { LEGAL_REVIEW_PENDING, pricing } from "@/config/pricing";
import { formatDate } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

// The domain on the page of a published site (E51 part 3). When BrotaSites registers domains
// (lib/domains/automated.ts), the plans with one get it here: a few names that can be
// registered now, the chosen one typed again to confirm (it cannot change later), then its
// progress in plain words until it opens the site. "Já tenho um domínio" leads to connecting
// the client's own domain (E25). The BrotaSites address keeps working throughout (Murphy).

type Step = "confirmed" | "registering" | "preparing" | "active" | "failed";

interface Order {
  domain: string;
  step: Step;
  slowRegistry: boolean;
  /** At launch the registration waits the guarantee days (E54): the day it starts. */
  registersFrom: string | null;
}

interface View {
  automated: boolean;
  included: boolean;
  ownDomain: boolean;
  order: Order | null;
}

/** E50: the same words as the server for a plan without a domain. */
const notIncluded =
  "O plano deste site usa o endereço do BrotaSites. Domínio próprio faz parte dos planos Completo e Premium.";

async function call<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(
      payload.error ?? "Não foi possível fazer isso agora. Tente de novo em instantes.",
    );
  }
  return payload;
}

/** Picks the domain flow for the site: the managed one, or connecting the client's own. */
export function DomainSection({
  siteId,
  siteAddress,
  wish,
}: {
  siteId: string;
  siteAddress: string | null;
  wish?: string;
}) {
  const [view, setView] = useState<View | null | "off">(null);
  const [own, setOwn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    call<View>(`/api/sites/${siteId}/managed-domain`)
      .then((result) => !cancelled && setView(result))
      .catch(() => !cancelled && setView("off"));
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  const ownFlow = (alternative?: React.ReactNode) => (
    <CustomDomain siteId={siteId} siteAddress={siteAddress} wish={wish} alternative={alternative} />
  );
  // Not loaded yet, or the managed flow off: the client's own domain, exactly as before.
  if (view === null) return <ManagedShell loading />;
  if (view === "off" || !view.automated || view.ownDomain) return ownFlow();
  if (own && !view.order) {
    return ownFlow(
      <button
        type="button"
        className="touch-target justify-self-start text-[0.9375rem] font-semibold text-leaf-deep underline underline-offset-4"
        onClick={() => setOwn(false)}
      >
        Prefiro um domínio novo, incluído no plano
      </button>,
    );
  }
  return <ManagedDomain siteId={siteId} initial={view} onOwn={() => setOwn(true)} />;
}

function ManagedShell({ loading, children }: { loading?: boolean; children?: React.ReactNode }) {
  return (
    <section id="dominio" aria-labelledby="dominio-titulo" className="grid scroll-mt-24 gap-5">
      <div className="grid gap-1.5">
        <h2 id="dominio-titulo" className="font-display text-[1.75rem] leading-tight">
          Seu domínio
        </h2>
        {!loading && (
          <p className="text-[0.9375rem] text-ink-soft">
            Incluído no seu plano: o BrotaSites registra o domínio e deixa tudo pronto. Você não
            precisa configurar nada.
          </p>
        )}
      </div>
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-[0.9375rem] text-ink-soft">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Carregando…
        </p>
      ) : (
        children
      )}
    </section>
  );
}

export function ManagedDomain({
  siteId,
  initial,
  onOwn,
}: {
  siteId: string;
  initial: View;
  onOwn: () => void;
}) {
  const base = `/api/sites/${siteId}/managed-domain`;
  const [view, setView] = useState(initial);
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchId = useId();
  const confirmId = useId();

  const choosing = view.included && (!view.order || view.order.step === "failed");

  const search = useCallback(
    async (q?: string) => {
      setSearching(true);
      setError(null);
      try {
        const result = await call<{ suggestions: { domain: string }[] }>(
          `${base}/suggestions`,
          q ? { q } : {},
        );
        setSuggestions(result.suggestions.map((item) => item.domain));
      } catch (caught) {
        setSuggestions([]);
        setError(caught instanceof Error ? caught.message : null);
      }
      setSearching(false);
    },
    [base],
  );

  useEffect(() => {
    if (choosing && suggestions === null) void search();
  }, [choosing, suggestions, search]);

  if (!view.included) {
    return (
      <ManagedShell>
        <p className="rounded-lg border border-border bg-paper p-4 text-[0.9375rem] text-ink-soft">
          {notIncluded}
        </p>
      </ManagedShell>
    );
  }

  if (view.order && view.order.step !== "failed") {
    return (
      <ManagedShell>
        <Progress order={view.order} />
      </ManagedShell>
    );
  }

  const confirmed = chosen !== null && typed.trim().toLowerCase() === chosen;

  return (
    <ManagedShell>
      {view.order?.step === "failed" && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-card p-4 text-[0.9375rem]"
        >
          Não foi possível registrar{" "}
          <span className="font-mono break-all">{view.order.domain}</span>. Nada muda para você: o
          site continua no endereço do BrotaSites. Escolha outro nome abaixo.
        </p>
      )}

      {chosen ? (
        <form
          noValidate
          aria-labelledby={`${confirmId}-titulo`}
          className="grid gap-4 rounded-xl border border-input bg-card p-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!confirmed || busy) return;
            setBusy(true);
            setError(null);
            call<{ order: Order }>(base, {
              domain: chosen,
              confirmedName: typed.trim().toLowerCase(),
              confirm: true,
            })
              .then((result) => setView({ ...view, order: result.order }))
              .catch((caught: unknown) =>
                setError(
                  caught instanceof Error ? caught.message : "Não foi possível registrar agora.",
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          <h3 id={`${confirmId}-titulo`} className="text-[1.0625rem] font-semibold">
            Confirme o domínio
          </h3>
          <p className="font-mono text-[1.25rem] break-all">{chosen}</p>
          <p className="text-[0.9375rem] text-ink-soft">
            Confira com atenção: depois de registrado, o nome não pode ser trocado.
          </p>
          <label htmlFor={confirmId} className="text-[0.9375rem] font-semibold">
            Digite <span className="font-mono">{chosen}</span> para confirmar
          </label>
          <input
            id={confirmId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={253}
            aria-describedby={error ? `${confirmId}-erro` : undefined}
            className="h-13 rounded-lg border border-input bg-background px-4 font-mono text-[0.9375rem] outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15"
          />
          {error && (
            <p
              id={`${confirmId}-erro`}
              role="alert"
              className="text-[0.9375rem] font-semibold text-destructive"
            >
              {error}
            </p>
          )}
          <p className="text-[0.875rem] text-ink-soft">
            O domínio fica registrado em nome do BrotaSites, que cuida da renovação, do endereço e
            do HTTPS enquanto o plano do site estiver ativo. Se quiser levá-lo para outro lugar, é
            só pedir.
            {!pricing.legalReviewed && (
              <span className="tag mt-1 block text-[0.75rem]">Texto {LEGAL_REVIEW_PENDING}</span>
            )}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              size="lg"
              disabled={!confirmed || busy}
              aria-busy={busy || undefined}
            >
              {busy ? "Registrando…" : `Registrar ${chosen}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={busy}
              onClick={() => {
                setChosen(null);
                setTyped("");
                setError(null);
              }}
            >
              Escolher outro
            </Button>
          </div>
        </form>
      ) : (
        <div className="grid gap-5">
          <fieldset className="grid gap-3">
            <legend className="mb-3 text-[0.9375rem] font-semibold">
              Escolha um nome disponível
            </legend>
            {searching || suggestions === null ? (
              <p role="status" className="flex items-center gap-2 text-[0.9375rem] text-ink-soft">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Procurando nomes disponíveis…
              </p>
            ) : suggestions.length === 0 ? (
              <p role="status" className="text-[0.9375rem] text-ink-soft">
                Nenhum nome disponível com essas palavras. Tente outras abaixo.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {suggestions.map((domain) => (
                  <li key={domain}>
                    <button
                      type="button"
                      onClick={() => {
                        setChosen(domain);
                        setTyped("");
                        setError(null);
                      }}
                      className="flex min-h-13 w-full items-center justify-between gap-3 rounded-xl border border-input bg-card px-4 py-3 text-left transition-[border-color,transform] duration-150 ease-out hover:border-line-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.98]"
                    >
                      <span className="font-mono text-[0.9375rem] break-all">{domain}</span>
                      <span className="tag shrink-0 text-leaf-deep">Disponível</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          <form
            noValidate
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (query.trim()) void search(query.trim());
            }}
          >
            <label htmlFor={searchId} className="text-[0.9375rem] font-semibold">
              Procurar outro nome
            </label>
            <div className="flex flex-wrap gap-3">
              <input
                id={searchId}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="padariadoze"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={100}
                className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-card px-4 font-mono text-[0.9375rem] outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15"
              />
              <Button
                type="submit"
                variant="outline"
                size="lg"
                disabled={searching || !query.trim()}
              >
                Procurar
              </Button>
            </div>
          </form>

          {error && (
            <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
              {error}
            </p>
          )}

          <p className="text-[0.9375rem] text-ink-soft">
            Já tem um domínio registrado?{" "}
            <button
              type="button"
              className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
              onClick={onOwn}
            >
              Conectar o meu domínio
            </button>
          </p>
        </div>
      )}
    </ManagedShell>
  );
}

const STEPS: { key: Exclude<Step, "failed">; title: string }[] = [
  { key: "confirmed", title: "Pedido confirmado" },
  { key: "registering", title: "Registro do domínio" },
  { key: "preparing", title: "Endereço e HTTPS" },
  { key: "active", title: "No ar" },
];

/** The order's way to the air, honest about what is slow. */
function Progress({ order }: { order: Order }) {
  const current = STEPS.findIndex((step) => step.key === order.step);
  const text: Record<(typeof STEPS)[number]["key"], string> = {
    confirmed: order.registersFrom
      ? `Recebemos o seu pedido. O registro começa em ${formatDate(order.registersFrom)}, depois dos ${pricing.guaranteeDays} dias de garantia. Até lá, o site continua no endereço do BrotaSites.`
      : "Recebemos o seu pedido. O registro começa em breve.",
    registering: order.slowRegistry
      ? "Domínios .com.br passam pela conferência do registro brasileiro, que pode levar alguns dias."
      : "Estamos registrando o domínio.",
    preparing:
      "Estamos ligando o domínio ao seu site e emitindo o certificado de segurança (HTTPS). Pode levar algumas horas.",
    active: `${order.domain} já abre o seu site, e www.${order.domain} leva a ele.`,
  };
  return (
    <div className="grid gap-5">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-input bg-card p-4">
        <span className="font-mono text-[1.0625rem] break-all">{order.domain}</span>
        <span className={cn("tag", order.step === "active" ? "text-leaf-deep" : "text-stem")}>
          {order.step === "active" ? "No ar" : "Em andamento"}
        </span>
      </p>
      <ol className="grid gap-4">
        {STEPS.map((step, index) => {
          const done = index < current || order.step === "active";
          const now = index === current && order.step !== "active";
          return (
            <li key={step.key} aria-current={now ? "step" : undefined} className="flex gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-[0.75rem]",
                  done
                    ? "border-leaf bg-leaf text-white"
                    : now
                      ? "border-leaf text-leaf-deep"
                      : "border-line text-ink-soft",
                )}
              >
                {done ? <Check className="size-3.5" /> : index + 1}
              </span>
              <div className="grid gap-0.5">
                <p
                  className={cn("text-[0.9375rem] font-semibold", !done && !now && "text-ink-soft")}
                >
                  {step.title}
                  <span className="sr-only">
                    {done ? " (concluído)" : now ? " (em andamento)" : " (a seguir)"}
                  </span>
                </p>
                {(now || (step.key === "active" && done)) && (
                  <p className="text-[0.9375rem] text-ink-soft">{text[step.key]}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {order.step === "active" ? (
        <a
          href={`https://${order.domain}`}
          target="_blank"
          rel="noreferrer"
          className="touch-target justify-self-start text-[0.9375rem] font-semibold text-leaf-deep underline underline-offset-4"
        >
          Abrir {order.domain}
        </a>
      ) : (
        <p className="text-[0.9375rem] text-ink-soft">
          Você não precisa fazer nada. Enquanto isso, o site continua no endereço do BrotaSites, e o
          andamento aparece aqui.
        </p>
      )}
    </div>
  );
}
