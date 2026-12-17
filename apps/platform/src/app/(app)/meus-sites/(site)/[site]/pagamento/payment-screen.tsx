"use client";

import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { Loading, Notice } from "@/components/shared/page-state";
import { Button } from "@/components/ui/button";
import {
  featuresOf,
  formatBRL,
  isPlanId,
  LEGAL_REVIEW_PENDING,
  type PlanId,
  planIds,
  planOf,
  planPrice,
  pricing,
} from "@/config/pricing";
import { rememberPlan } from "@/lib/chosen-plan";
import {
  type FailureReason,
  type PaymentRowView,
  type PaymentView,
  paymentView,
  pollDelayMs,
  polls,
  SLOW_AFTER_MS,
} from "@/lib/payments/payment-view";
import { EXAMPLE_SITES_DOMAIN } from "@/lib/site-url";
import { approveSite, SiteActionError } from "@/lib/sites";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

// The payment screen (E50, E53). The client confirms the plan, can switch to another one (a new
// pending payment, its amount computed by the server from the plan) and pays on Stripe's hosted
// Checkout. Coming back, the screen shows only what the payment row says: the webhook, on the
// server, is the only thing that marks a payment paid. The test payment (stub) exists only when
// the server runs it, never in production.

type Mode = "stripe" | "stub" | null;

interface Row extends PaymentRowView {
  plan: PlanId;
  amountCents: number;
}

export function PaymentScreen({ mode }: { mode: Mode }) {
  return (
    <Suspense>
      <Payment mode={mode} />
    </Suspense>
  );
}

const reasonText: Record<FailureReason, { title: string; text: string }> = {
  pix_expired: {
    title: "O Pix venceu",
    text: "O código Pix passou do prazo sem pagamento, e nada foi cobrado. Gere um novo para pagar.",
  },
  boleto_expired: {
    title: "O boleto venceu",
    text: "O boleto passou do prazo sem pagamento, e nada foi cobrado. Gere um novo pagamento.",
  },
  session_expired: {
    title: "O tempo para pagar acabou",
    text: "A página de pagamento ficou aberta por muito tempo e fechou. Nada foi cobrado. Abra de novo para pagar.",
  },
};

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

function Payment({ mode }: { mode: Mode }) {
  const router = useRouter();
  const { site } = useParams<{ site: string }>();
  const params = useSearchParams();
  const paymentId = params.get("p") ?? "";
  const volta = params.get("volta");
  const valid = /^[0-9a-f-]{36}$/i.test(paymentId);
  const [row, setRow] = useState<Row | null | "missing" | "unreadable">(null);
  const [now, setNow] = useState(() => new Date());
  // When the current waiting state began (reset when the state changes), for the "slow" note.
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  // The checkout answered "being confirmed" (a card paid, the webhook on its way): words only.
  const [confirmingHint, setConfirmingHint] = useState(false);
  // Only the latest read may change the screen (a late read of the old plan never does).
  const readSeq = useRef(0);
  const [switching, setSwitching] = useState<PlanId | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // E51: whether the plans' domain is registered by BrotaSites now (the address line says so).
  const [domainAutomated, setDomainAutomated] = useState(false);

  useEffect(() => {
    void fetch("/api/domains/offer", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { automated?: boolean } | null) => setDomainAutomated(body?.automated === true))
      .catch(() => {});
  }, []);

  // The owner reads their own payment (RLS, and only the columns granted to them).
  const load = useCallback(async () => {
    const seq = ++readSeq.current;
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setRow("missing");
      return;
    }
    const { data, error: readError } = await supabase
      .from("payments")
      .select("plan, amount_cents, status, provider, method, expires_at, failure_reason")
      .eq("id", paymentId)
      .eq("site_id", site)
      // This screen is the publishing's; a renewal shows on the site's page (E54).
      .eq("purpose", "publish")
      .maybeSingle();
    if (seq !== readSeq.current) return;
    setNow(new Date());
    // A failed read while waiting keeps what is on screen; the next read tries again. A failed
    // first read says so, with a way to try again.
    if (readError) {
      setRow((current) => (current === null ? "unreadable" : current));
      return;
    }
    const found = data as {
      plan: unknown;
      amount_cents: number;
      status: string;
      provider: string;
      method: string | null;
      expires_at: string | null;
      failure_reason: string | null;
    } | null;
    setRow(
      found && isPlanId(found.plan)
        ? {
            plan: found.plan,
            amountCents: found.amount_cents,
            status: found.status,
            provider: found.provider,
            method: found.method,
            expiresAt: found.expires_at,
            failureReason: found.failure_reason,
          }
        : "missing",
    );
  }, [paymentId, site]);

  useEffect(() => {
    if (!valid) return;
    setRow(null);
    setConfirmingHint(false);
    void load();
  }, [load, valid]);

  const loaded = row !== null && row !== "missing" && row !== "unreadable" ? row : null;
  const view: PaymentView | null = loaded
    ? paymentView(loaded, confirmingHint ? "ok" : volta, now)
    : null;
  // Only a screen that can pay this payment waits on it (not behind a "aprove de novo" notice).
  const waitingKind =
    view && polls(view) && loaded?.provider === mode ? (view.kind as string) : null;

  // While Stripe confirms or a Pix waits, read the row again: often at first, then calmly, and
  // only while the tab is visible (coming back to it reads at once). Everything stops when the
  // state changes or the screen closes, including a read already on its way.
  useEffect(() => {
    if (!waitingKind) {
      setWaitingSince(null);
      return;
    }
    const started = Date.now();
    setWaitingSince(started);
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          if (!active) return;
          if (document.visibilityState === "visible") void load().finally(schedule);
          else schedule();
        },
        pollDelayMs(Date.now() - started),
      );
    };
    const onVisible = () => {
      if (!active || document.visibilityState !== "visible") return;
      clearTimeout(timer);
      void load().finally(schedule);
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waitingKind, load]);

  return (
    <>
      {/* One live region for the whole screen, present from the start, so each change of state
          is announced (a region inserted already filled is not reliably read). */}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement(view, row)}
      </p>
      {content()}
    </>
  );

  function content(): ReactNode {
    const back = `/meus-sites/${site}`;
    if (row === "unreadable") {
      return (
        <Notice
          title="Não foi possível abrir o pagamento"
          text="Confira a internet e tente de novo. Nada foi cobrado."
          action={{ href: `/meus-sites/${site}/pagamento?p=${paymentId}`, label: "Tentar de novo" }}
        />
      );
    }
    if (!valid || row === "missing") {
      return (
        <Notice
          title="Pagamento não encontrado"
          text="Volte para o seu site e aprove de novo."
          action={{ href: back, label: "Voltar" }}
        />
      );
    }
    if (!loaded || !view) return <Loading label="Abrindo o pagamento…" />;

    if (view.kind === "paid") {
      return (
        <Notice
          title="Pagamento confirmado"
          text="Estamos colocando o seu site no ar. Acompanhe em Meus sites; leva poucos minutos."
          action={{ href: back, label: "Ir para o site" }}
        />
      );
    }
    if (view.kind === "refunded") {
      return (
        <Notice
          title="Este pagamento foi devolvido"
          text="O valor volta pelo mesmo meio de pagamento. O prazo para aparecer depende do banco ou do cartão."
          action={{ href: back, label: "Ir para o site" }}
        />
      );
    }
    if (view.kind === "closed") {
      return (
        <Notice
          title="Este pagamento foi encerrado"
          text="Volte para o seu site e aprove de novo para pagar."
          action={{ href: back, label: "Voltar" }}
        />
      );
    }
    if (mode === null) {
      return (
        <Notice
          title="Os pagamentos ainda não estão ligados"
          text="Seu site continua guardado. Tente de novo mais tarde."
          action={{ href: back, label: "Voltar" }}
        />
      );
    }
    if (loaded.provider !== mode) {
      // A payment opened before the switch to Stripe (or the other way round): approving again
      // opens one the server can charge.
      return (
        <Notice
          title="Este pagamento precisa ser aberto de novo"
          text="Volte para o seu site e aprove de novo para pagar."
          action={{ href: back, label: "Voltar" }}
        />
      );
    }

    if (view.kind === "confirming" || view.kind === "pix_waiting") {
      return (
        <Waiting
          view={view}
          paymentId={paymentId}
          back={back}
          slow={waitingSince !== null && now.getTime() - waitingSince >= SLOW_AFTER_MS}
        />
      );
    }

    const current = loaded;
    async function choose(id: PlanId) {
      if (id === current.plan || switching) return;
      setSwitching(id);
      setError(null);
      try {
        // Another plan: the server records a new pending payment with that plan's amount, and
        // closes the old plan's open payment page at Stripe.
        const result = await approveSite(site, id);
        rememberPlan(id);
        if (result.paymentId) router.replace(`/meus-sites/${site}/pagamento?p=${result.paymentId}`);
        else router.push(back);
      } catch (caught) {
        setError(
          caught instanceof SiteActionError
            ? caught.message
            : "Não foi possível trocar de plano. Tente de novo.",
        );
      }
      setSwitching(null);
    }

    async function payWithStripe() {
      setPaying(true);
      setError(null);
      const response = await fetch(`/api/payments/${paymentId}/checkout`, { method: "POST" }).catch(
        () => null,
      );
      const body = (await response?.json().catch(() => null)) as {
        url?: string;
        error?: string;
      } | null;
      if (response?.ok && body?.url) {
        // Stripe's own page; "Pagar" stays busy until the browser leaves.
        window.location.assign(body.url);
        return;
      }
      setError(body?.error ?? "Não foi possível abrir o pagamento. Tente de novo.");
      setPaying(false);
      // A 409 means the payment moved on (a Pix waits, or it is being confirmed): show that.
      if (response?.status === 409) {
        if (body?.error?.includes("sendo confirmado")) setConfirmingHint(true);
        void load();
      }
    }

    async function payStub() {
      setPaying(true);
      setError(null);
      const response = await fetch(`/api/payments/${paymentId}/confirm-stub`, {
        method: "POST",
      }).catch(() => null);
      if (response?.ok) {
        router.push(back);
        return;
      }
      const body = (await response?.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Não foi possível confirmar o pagamento. Tente de novo.");
      setPaying(false);
    }

    const amount = formatBRL(loaded.amountCents / 100);
    const banner =
      view.kind === "expired"
        ? reasonText[view.reason]
        : view.kind === "cancelled"
          ? {
              title: "Você voltou sem pagar",
              text: "Nada foi cobrado. Quando quiser, é só pagar de novo.",
            }
          : null;

    return (
      <Checkout
        row={loaded}
        banner={banner}
        switching={switching}
        paying={paying}
        domainAutomated={domainAutomated}
        onChoose={(id) => void choose(id)}
        error={error}
      >
        {mode === "stripe" ? (
          <div className="grid gap-3">
            <Button
              aria-busy={paying || undefined}
              size="lg"
              disabled={paying || switching !== null}
              onClick={() => void payWithStripe()}
              className="justify-self-start"
            >
              {paying
                ? "Abrindo a página de pagamento…"
                : view.kind === "expired"
                  ? "Tentar de novo"
                  : `Pagar ${amount}`}
            </Button>
            <p className="text-sm text-ink-soft">
              Você paga com cartão ou Pix na página segura da Stripe, que processa o pagamento. Os
              dados do cartão ficam só com a Stripe.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-3 rounded-lg border border-pollen/60 bg-pollen/10 p-4 text-[0.9375rem]">
              <p className="font-semibold">Ambiente de teste</p>
              <p>Este botão simula o pagamento; nada é cobrado.</p>
            </div>
            <Button
              aria-busy={paying || undefined}
              size="lg"
              disabled={paying || switching !== null}
              onClick={() => void payStub()}
              className="justify-self-start"
            >
              {paying ? "Confirmando…" : "Simular pagamento aprovado"}
            </Button>
          </div>
        )}
      </Checkout>
    );
  }
}

/** The sentence the live region says for each state. */
function announcement(view: PaymentView | null, row: unknown): string {
  if (row === "missing") return "Pagamento não encontrado.";
  if (row === "unreadable") return "Não foi possível abrir o pagamento.";
  switch (view?.kind) {
    case "paid":
      return "Pagamento confirmado.";
    case "refunded":
      return "Este pagamento foi devolvido.";
    case "confirming":
      return "Confirmando o pagamento.";
    case "pix_waiting":
      return view.method === "boleto" ? "Falta pagar o boleto." : "Falta pagar o código Pix.";
    case "expired":
      return `${reasonText[view.reason].title}. Nada foi cobrado.`;
    case "cancelled":
      return "Você voltou sem pagar. Nada foi cobrado.";
    default:
      return "";
  }
}

/** While Stripe confirms a payment, or a Pix waits to be paid. Reads only; changes nothing. */
function Waiting({
  view,
  paymentId,
  back,
  slow,
}: {
  view: Extract<PaymentView, { kind: "confirming" | "pix_waiting" }>;
  paymentId: string;
  back: string;
  slow: boolean;
}) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pix = view.kind === "pix_waiting";
  const code = pix && view.method === "boleto" ? "boleto" : "código Pix";

  async function showCode() {
    setOpening(true);
    setError(null);
    const response = await fetch(`/api/payments/${paymentId}/pix`, { method: "POST" }).catch(
      () => null,
    );
    const body = (await response?.json().catch(() => null)) as {
      url?: string;
      error?: string;
    } | null;
    if (response?.ok && body?.url) {
      window.location.assign(body.url);
      return;
    }
    setError(body?.error ?? "Não foi possível abrir o código agora. Tente de novo.");
    setOpening(false);
  }

  return (
    <section aria-labelledby="pagamento" className="mx-auto grid max-w-[34rem] gap-6 py-6">
      <div className="grid gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-leaf-deep">
          <span aria-hidden="true" className="relative flex size-2.5">
            <span className="absolute inline-flex size-full rounded-full bg-leaf opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2.5 rounded-full bg-leaf" />
          </span>
          {pix ? `Aguardando o ${code === "boleto" ? "boleto" : "Pix"}` : "Confirmando"}
        </p>
        <h1 id="pagamento" className="font-display text-[2.25rem] leading-[1.05]">
          {pix ? `Falta pagar o ${code}` : "Confirmando o pagamento"}
        </h1>
      </div>
      <div className="grid gap-3 text-[1.0625rem]">
        {pix ? (
          <p>
            Pague o {code}
            {view.expiresAt && (
              <>
                {" "}
                até <strong>{dateTime.format(view.expiresAt)}</strong> (horário de Brasília)
              </>
            )}
            . Assim que o banco confirmar, esta página muda sozinha e o site vai para o ar.
          </p>
        ) : (
          <p>
            A Stripe está confirmando o pagamento com o banco. Esta página muda sozinha quando a
            confirmação chegar.
          </p>
        )}
        {slow && !pix && (
          <p className="text-ink-soft">
            Está levando mais tempo do que o normal. Você pode fechar esta página: o andamento
            também aparece em Meus sites. Se houver cobrança em dobro, devolvemos o valor.
          </p>
        )}
        {pix && (
          <p className="text-ink-soft">
            Você pode fechar esta página: o andamento também aparece em Meus sites. Se o prazo
            passar sem pagamento, nada é cobrado e você pode gerar outro.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        {pix && (
          <Button
            size="lg"
            aria-busy={opening || undefined}
            disabled={opening}
            onClick={() => void showCode()}
          >
            {opening ? "Abrindo…" : `Ver o ${code}`}
          </Button>
        )}
        <Link
          href={back}
          className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
        >
          Ir para Meus sites
        </Link>
      </div>
    </section>
  );
}

/** The plan, the summary and the way to pay. */
function Checkout({
  row,
  banner,
  switching,
  paying,
  domainAutomated,
  onChoose,
  error,
  children,
}: {
  row: Row;
  banner: { title: string; text: string } | null;
  switching: PlanId | null;
  paying: boolean;
  domainAutomated: boolean;
  onChoose: (id: PlanId) => void;
  error: string | null;
  children: ReactNode;
}) {
  const legendId = useId();
  const plan = planOf(row.plan);
  return (
    <section aria-labelledby="pagamento" className="mx-auto grid max-w-[34rem] gap-8">
      <div className="grid gap-3">
        <h1 id="pagamento" className="font-display text-[2.5rem] leading-[1.05]">
          Publicar o site
        </h1>
        <p className="text-[1.0625rem] text-ink-soft">Pagamento único. Sem mensalidade.</p>
      </div>

      {banner && (
        <div className="grid gap-1 rounded-lg border-l-4 border-pollen bg-pollen/10 p-4 text-[0.9375rem]">
          <p className="font-semibold">{banner.title}</p>
          <p>{banner.text}</p>
        </div>
      )}

      <fieldset className="grid gap-3" aria-describedby={legendId}>
        <legend className="mb-3 text-[1.0625rem] font-semibold">Plano</legend>
        <p id={legendId} className="sr-only">
          Trocar de plano muda o valor do pagamento.
        </p>
        {planIds.map((id) => {
          const option = planOf(id);
          const selected = id === row.plan;
          return (
            <label
              key={id}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-[border-color] duration-150 ease-out has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                selected ? "border-leaf-deep" : "border-input hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name="plano"
                value={id}
                checked={selected}
                disabled={switching !== null || paying}
                onChange={() => onChoose(id)}
                className="size-4 accent-[var(--leaf-deep)]"
              />
              <span className="grid flex-1 gap-0.5">
                <span className="font-semibold">
                  {option.name}{" "}
                  {option.popular && (
                    <span className="ml-2 text-[0.8125rem] font-normal text-ink-soft">
                      Mais popular
                    </span>
                  )}
                </span>
                <span className="text-sm text-ink-soft">{option.tagline}</span>
              </span>
              <span className="font-semibold">
                {switching === id ? "Trocando…" : formatBRL(planPrice(id))}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div data-summary="" className="grid gap-4 rounded-xl border border-input bg-card p-6">
        <p className="text-[0.9375rem] font-semibold">Plano {plan.name}</p>
        <p className="font-display text-[2.25rem] leading-none">
          {/* The amount the server recorded for this payment. */}
          {formatBRL(row.amountCents / 100)}
        </p>
        {plan.testPrice !== null && row.amountCents === Math.round(plan.testPrice * 100) && (
          // E58: the owner's temporary test price; the plan's normal price stays on every page.
          <p className="text-sm text-ink-soft">
            Preço de teste. O preço normal do plano é {formatBRL(plan.price)}.
          </p>
        )}
        <ul className="grid gap-2 text-[0.9375rem]">
          {featuresOf(row.plan, EXAMPLE_SITES_DOMAIN, domainAutomated).map((feature) => (
            <li
              key={feature.key}
              className={cn("flex gap-3", !feature.included && "text-ink-soft")}
            >
              {feature.included ? (
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-leaf" />
              ) : (
                <Minus aria-hidden="true" className="mt-1 size-4 shrink-0 text-ink-soft" />
              )}
              {feature.text}
            </li>
          ))}
        </ul>
        <p className="text-sm text-ink-soft">
          Direito de arrependimento: desista em até {pricing.guaranteeDays} dias depois do pagamento
          e receba o valor integral de volta, em Meus sites. Depois disso, não há devolução, porque
          o site já terá sido entregue. Veja os{" "}
          <Link
            href="/termos#preco"
            target="_blank"
            className="font-semibold text-leaf-deep underline underline-offset-4"
          >
            Termos de uso
          </Link>
          .{!pricing.legalReviewed && ` (Texto ${LEGAL_REVIEW_PENDING}.)`}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      {children}
    </section>
  );
}
