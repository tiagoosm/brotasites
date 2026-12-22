"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { offeredEndingsText } from "@/config/domains";
import { pricing } from "@/config/pricing";
import { CONTACT_EMAIL } from "@/content/contact";
import { formatDate } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

// The domain on the page of a published site. BrotaSites registers the one of the plans that
// include it (E51), and since E59 that is the only way to have one: the client types a name, sees
// whether it is free (and others that are), types the chosen one again to confirm (it cannot
// change later), then follows its progress in plain words until it opens the site. The BrotaSites
// address keeps working throughout (Murphy).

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
  /** A domain connected before E59 and still working: shown, never changed here. */
  connected: string | null;
  order: Order | null;
}

interface TypedName {
  domain: string | null;
  status: "available" | "taken" | "unavailable" | "invalid" | "platform" | "protected";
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

export function DomainSection({
  siteId,
  siteAddress,
}: {
  siteId: string;
  /** The BrotaSites address, only while it opens the site. */
  siteAddress: string | null;
}) {
  const [view, setView] = useState<View | null | "error">(null);

  const load = useCallback(async () => {
    setView(null);
    setView(await call<View>(`/api/sites/${siteId}/managed-domain`).catch(() => "error" as const));
  }, [siteId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (view === null) {
    return (
      <Shell>
        <Waiting>Carregando…</Waiting>
      </Shell>
    );
  }
  if (view === "error") {
    return (
      <Shell>
        <p role="alert" className="text-[0.9375rem]">
          Não foi possível carregar o domínio agora. O site não muda por isso.
        </p>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="justify-self-start"
          onClick={() => void load()}
        >
          Tentar de novo
        </Button>
      </Shell>
    );
  }
  if (view.connected) {
    return (
      <Shell>
        <p className="rounded-xl border border-input bg-card p-4 text-[0.9375rem]">
          <span className="font-mono break-all">{view.connected}</span> está ligado a este site.
          {CONTACT_EMAIL && ` Para tirar ou trocar, escreva para ${CONTACT_EMAIL}.`}
        </p>
      </Shell>
    );
  }
  if (view.order && view.order.step !== "failed") {
    return (
      <Shell included>
        <Progress order={view.order} siteAddress={siteAddress} paused={!view.automated} />
      </Shell>
    );
  }
  if (!view.included) {
    return (
      <Shell>
        <p className="rounded-lg border border-border bg-paper p-4 text-[0.9375rem] text-ink-soft">
          {view.automated ? notIncluded : "O seu site fica no endereço do BrotaSites."}
        </p>
      </Shell>
    );
  }
  return (
    <Shell included={view.automated}>
      {view.order && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-card p-4 text-[0.9375rem]"
        >
          Não foi possível registrar{" "}
          <span className="font-mono break-all">{view.order.domain}</span>. Nada muda para você: o
          site continua no endereço do BrotaSites.{view.automated && " Escolha outro nome abaixo."}
        </p>
      )}
      {view.automated ? (
        <ChooseDomain
          siteId={siteId}
          onOrder={(order) => {
            setView({ ...view, order });
            focusLater("dominio-titulo");
          }}
        />
      ) : (
        <p className="rounded-lg border border-border bg-paper p-4 text-[0.9375rem] text-ink-soft">
          O registro de domínios está parado agora. O seu site continua no endereço do BrotaSites, e
          a escolha do nome aparece aqui quando o registro voltar.
        </p>
      )}
    </Shell>
  );
}

function Shell({ included, children }: { included?: boolean; children: React.ReactNode }) {
  return (
    <section id="dominio" aria-labelledby="dominio-titulo" className="grid scroll-mt-24 gap-5">
      <div className="grid gap-1.5">
        <h2
          id="dominio-titulo"
          tabIndex={-1}
          className="font-display text-[1.75rem] leading-tight outline-none"
        >
          Seu domínio
        </h2>
        {included && (
          <p className="text-[0.9375rem] text-ink-soft">
            Incluído no seu plano: você escolhe o nome, e o BrotaSites registra e liga ao site.
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

function Waiting({ live = true, children }: { live?: boolean; children: React.ReactNode }) {
  return (
    <p
      role={live ? "status" : undefined}
      className="flex items-center gap-2 text-[0.9375rem] text-ink-soft"
    >
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {children}
    </p>
  );
}

/** The button pressed is gone from the page: the focus goes to what took its place. */
const focusLater = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.focus());

/** What the page answers about the name typed. */
const typedTexts: Record<TypedName["status"], string> = {
  available: "está livre.",
  taken: "já tem dono. Veja os nomes livres abaixo ou tente outro.",
  unavailable: "não está disponível para o seu plano. Tente outro nome.",
  invalid: "Use letras, números e hífen, com pelo menos 2 caracteres.",
  platform: "Escolha um nome sem “brotasites”, que é a nossa marca.",
  protected:
    "Esse nome parece de um banco, de um órgão público ou de outra marca, e não pode ser registrado.",
};

function ChooseDomain({ siteId, onOrder }: { siteId: string; onOrder: (order: Order) => void }) {
  const base = `/api/sites/${siteId}/managed-domain`;
  const [found, setFound] = useState<{ typed: TypedName | null; names: string[] } | null>(null);
  const [searching, setSearching] = useState(true);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the latest search may change the screen.
  const latest = useRef(0);
  const searchId = useId();

  const search = useCallback(
    async (q?: string) => {
      const mine = ++latest.current;
      setSearching(true);
      setError(null);
      try {
        const result = await call<{ typed: TypedName | null; suggestions: { domain: string }[] }>(
          `${base}/suggestions`,
          q ? { q } : {},
        );
        if (mine !== latest.current) return;
        setFound({ typed: result.typed, names: result.suggestions.map((item) => item.domain) });
      } catch (caught) {
        if (mine !== latest.current) return;
        setFound(null);
        setError(caught instanceof Error ? caught.message : null);
      }
      setSearching(false);
    },
    [base],
  );
  useEffect(() => {
    void search();
  }, [search]);

  if (chosen) {
    return (
      <ConfirmDomain
        base={base}
        domain={chosen}
        onOrder={onOrder}
        onBack={() => {
          setChosen(null);
          focusLater(searchId);
        }}
      />
    );
  }

  const typed = found?.typed ?? null;
  return (
    <div className="grid gap-5">
      <form
        noValidate
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim()) void search(query.trim());
        }}
      >
        <label htmlFor={searchId} className="text-[0.9375rem] font-semibold">
          Que nome você quer?
        </label>
        <p id={`${searchId}-dica`} className="text-[0.875rem] text-ink-soft">
          Só o nome, sem www. O final é {offeredEndingsText()}.
        </p>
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
            aria-describedby={`${searchId}-dica`}
            className="h-12 min-w-56 flex-1 rounded-lg border border-input bg-card px-4 font-mono text-[0.9375rem] outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15"
          />
          <Button
            type="submit"
            size="lg"
            className="max-sm:w-full"
            disabled={searching || !query.trim()}
          >
            Ver se está livre
          </Button>
        </div>
      </form>

      {/* Always on the page, so a screen reader hears each answer. */}
      <div role="status" className="grid gap-3 empty:-mb-5">
        {searching && <Waiting live={false}>Procurando nomes livres…</Waiting>}
        {!searching && typed && <TypedAnswer typed={typed} />}
      </div>
      {!searching && (
        <>
          {typed?.status === "available" && typed.domain && (
            <NameButton domain={typed.domain} onChoose={setChosen} />
          )}
          {found && found.names.length > 0 ? (
            <fieldset>
              <legend className="mb-3 text-[0.9375rem] font-semibold">
                {typed ? "Outros nomes livres" : "Nomes livres para o seu negócio"}
              </legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {found.names.map((domain) => (
                  <li key={domain}>
                    <NameButton domain={domain} onChoose={setChosen} />
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : (
            found &&
            typed?.status !== "available" && (
              <p className="text-[0.9375rem] text-ink-soft">
                Não achamos outros nomes livres. Tente um diferente acima.
              </p>
            )
          )}
          {error && (
            <div className="grid gap-3">
              <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
                {error}
              </p>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="justify-self-start"
                onClick={() => void search(query.trim() || undefined)}
              >
                Tentar de novo
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TypedAnswer({ typed }: { typed: TypedName }) {
  return (
    <p className="text-[0.9375rem]">
      {typed.domain && ["available", "taken", "unavailable"].includes(typed.status) && (
        <>
          <strong className="font-mono break-all">{typed.domain}</strong>{" "}
        </>
      )}
      {typedTexts[typed.status]}
    </p>
  );
}

function NameButton({ domain, onChoose }: { domain: string; onChoose: (domain: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChoose(domain)}
      className="flex min-h-13 w-full items-center justify-between gap-3 rounded-xl border border-input bg-card px-4 py-3 text-left transition-[border-color,transform] duration-150 ease-out hover:border-line-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.98]"
    >
      <span className="font-mono text-[0.9375rem] break-all">{domain}</span>
      <span className="shrink-0 text-[0.875rem] font-semibold text-leaf-deep">Escolher</span>
    </button>
  );
}

function ConfirmDomain({
  base,
  domain,
  onOrder,
  onBack,
}: {
  base: string;
  domain: string;
  onOrder: (order: Order) => void;
  onBack: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const name = typed.trim().toLowerCase();
  const confirmed = name === domain;
  return (
    <form
      noValidate
      aria-labelledby={`${id}-titulo`}
      className="grid gap-4 rounded-xl border border-input bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!confirmed || busy) return;
        setBusy(true);
        setError(null);
        call<{ order: Order }>(base, { domain, confirmedName: name, confirm: true })
          .then((result) => onOrder(result.order))
          .catch((caught: unknown) => {
            setError(
              caught instanceof Error ? caught.message : "Não foi possível fazer o pedido agora.",
            );
            setBusy(false);
          });
      }}
    >
      <h3
        id={`${id}-titulo`}
        ref={(heading) => heading?.focus()}
        tabIndex={-1}
        className="text-[1.0625rem] font-semibold outline-none"
      >
        Confirme o domínio
      </h3>
      <p className="font-mono text-[1.25rem] break-all">{domain}</p>
      <p className="text-[0.9375rem] text-ink-soft">
        Confira com atenção: depois do pedido, o nome não pode ser trocado.
      </p>
      <label htmlFor={id} className="text-[0.9375rem] font-semibold">
        Digite <span className="font-mono">{domain}</span> para confirmar
      </label>
      <input
        id={id}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={253}
        aria-describedby={error ? `${id}-erro` : undefined}
        className="h-13 rounded-lg border border-input bg-background px-4 font-mono text-[0.9375rem] outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15"
      />
      {error && (
        <p
          id={`${id}-erro`}
          role="alert"
          className="text-[0.9375rem] font-semibold text-destructive"
        >
          {error}
        </p>
      )}
      <p className="text-[0.875rem] text-ink-soft">
        O registro começa depois dos {pricing.guaranteeDays} dias de garantia, contados do
        pagamento. O domínio fica em nome do BrotaSites, que cuida da renovação, do endereço e do
        HTTPS enquanto a hospedagem estiver paga. Se quiser levá-lo para outro lugar, é só pedir.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={!confirmed || busy} aria-busy={busy || undefined}>
          {busy ? "Pedindo…" : "Pedir este domínio"}
        </Button>
        <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={onBack}>
          Escolher outro
        </Button>
      </div>
    </form>
  );
}

const STEPS: { key: Exclude<Step, "failed">; title: string }[] = [
  { key: "confirmed", title: "Pedido confirmado" },
  { key: "registering", title: "Registro do domínio" },
  { key: "preparing", title: "Endereço e HTTPS" },
  { key: "active", title: "No ar" },
];

/** The order's way to the air, honest about what is slow. */
function Progress({
  order,
  siteAddress,
  paused,
}: {
  order: Order;
  siteAddress: string | null;
  /** New registrations are off now: no date can be promised. */
  paused: boolean;
}) {
  const current = STEPS.findIndex((step) => step.key === order.step);
  const text: Record<(typeof STEPS)[number]["key"], string> = {
    confirmed: paused
      ? "O registro de domínios está parado agora. O seu pedido está guardado e segue quando ele voltar. Até lá o nome não fica reservado."
      : order.registersFrom
        ? `Recebemos o seu pedido. O registro começa em ${formatDate(order.registersFrom)}, depois dos ${pricing.guaranteeDays} dias de garantia. Até lá o nome não fica reservado: se alguém o registrar antes, você escolhe outro aqui.`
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
          {siteAddress ? (
            <>
              Seu site já está no ar em{" "}
              <a
                href={`https://${siteAddress}`}
                target="_blank"
                rel="noreferrer"
                className="touch-target font-semibold break-all text-leaf-deep underline underline-offset-4"
              >
                {siteAddress}
                <span className="sr-only"> (abre em outra aba)</span>
              </a>
              , o endereço provisório.{" "}
            </>
          ) : null}
          Você não precisa fazer nada: o andamento aparece aqui.
        </p>
      )}
    </div>
  );
}
