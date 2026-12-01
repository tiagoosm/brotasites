"use client";

import { Check, Minus } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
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
  pricing,
} from "@/config/pricing";
import { rememberPlan } from "@/lib/chosen-plan";
import { EXAMPLE_SITES_DOMAIN } from "@/lib/site-url";
import { approveSite, SiteActionError } from "@/lib/sites";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

// The checkout (E50): the client sees and confirms the plan of the payment, can switch to
// another one (a new pending payment, its amount computed by the server from the plan), and
// pays. Payments are a stub for now (CLAUDE.md): this screen confirms a test payment, and the
// server accepts it only with PAYMENTS_MODE=stub. Asaas (Pix and card) comes later.

export default function PaymentPage() {
  return (
    <Suspense>
      <Payment />
    </Suspense>
  );
}

interface PendingPayment {
  plan: PlanId;
  amountCents: number;
  status: string;
}

function Payment() {
  const router = useRouter();
  const { site } = useParams<{ site: string }>();
  const paymentId = useSearchParams().get("p") ?? "";
  const valid = /^[0-9a-f-]{36}$/i.test(paymentId);
  const [payment, setPayment] = useState<PendingPayment | null | "missing">(null);
  const [switching, setSwitching] = useState<PlanId | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const legendId = useId();
  // E51: whether the plans' domain is registered by BrotaSites now (the address line says so).
  const [domainAutomated, setDomainAutomated] = useState(false);

  useEffect(() => {
    void fetch("/api/domains/offer", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { automated?: boolean } | null) => setDomainAutomated(body?.automated === true))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!valid) return;
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setPayment("missing");
      return;
    }
    let cancelled = false;
    setPayment(null);
    // The owner reads their own payments (RLS): the plan and the amount the server recorded.
    void supabase
      .from("payments")
      .select("plan, amount_cents, status")
      .eq("id", paymentId)
      .eq("site_id", site)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const row = data as { plan: unknown; amount_cents: number; status: string } | null;
        setPayment(
          row && isPlanId(row.plan)
            ? { plan: row.plan, amountCents: row.amount_cents, status: row.status }
            : "missing",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [paymentId, site, valid]);

  if (!valid || payment === "missing") {
    return (
      <Notice
        title="Pagamento não encontrado"
        text="Volte para o seu site e aprove de novo."
        action={{ href: `/meus-sites/${site}`, label: "Voltar" }}
      />
    );
  }
  if (!payment) return <Loading label="Abrindo o pagamento…" />;
  if (payment.status !== "pending") {
    return (
      <Notice
        title="Este pagamento já foi feito"
        text="Acompanhe a publicação do site em Meus sites."
        action={{ href: `/meus-sites/${site}`, label: "Ir para o site" }}
      />
    );
  }

  const plan = planOf(payment.plan);

  async function choose(id: PlanId) {
    if (id === (payment as PendingPayment).plan || switching) return;
    setSwitching(id);
    setError(null);
    try {
      // Another plan: the server records a new pending payment with that plan's amount.
      const result = await approveSite(site, id);
      rememberPlan(id);
      if (result.paymentId) router.replace(`/meus-sites/${site}/pagamento?p=${result.paymentId}`);
      else router.push(`/meus-sites/${site}`);
    } catch (caught) {
      setError(
        caught instanceof SiteActionError
          ? caught.message
          : "Não foi possível trocar de plano. Tente de novo.",
      );
    }
    setSwitching(null);
  }

  async function pay() {
    setPaying(true);
    setError(null);
    const response = await fetch(`/api/payments/${paymentId}/confirm-stub`, {
      method: "POST",
    }).catch(() => null);
    if (response?.ok) {
      router.push(`/meus-sites/${site}`);
      return;
    }
    const body = (await response?.json().catch(() => null)) as { error?: string } | null;
    setError(body?.error ?? "Não foi possível confirmar o pagamento. Tente de novo.");
    setPaying(false);
  }

  return (
    <section aria-labelledby="pagamento" className="mx-auto grid max-w-[34rem] gap-8">
      <div className="grid gap-3">
        <h1 id="pagamento" className="font-display text-[2.5rem] leading-[1.05]">
          Publicar o site
        </h1>
        <p className="text-[1.0625rem] text-ink-soft">Pagamento único. Sem mensalidade.</p>
      </div>

      <fieldset className="grid gap-3" aria-describedby={legendId}>
        <legend className="mb-3 text-[1.0625rem] font-semibold">Plano</legend>
        <p id={legendId} className="sr-only">
          Trocar de plano muda o valor do pagamento.
        </p>
        {planIds.map((id) => {
          const option = planOf(id);
          const selected = id === payment.plan;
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
                onChange={() => void choose(id)}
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
                {switching === id ? "Trocando…" : formatBRL(option.launchPrice ?? option.price)}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div data-summary="" className="grid gap-4 rounded-xl border border-input bg-card p-6">
        <p className="text-[0.9375rem] font-semibold">Plano {plan.name}</p>
        <p className="font-display text-[2.25rem] leading-none">
          {/* The amount the server recorded for this payment. */}
          {formatBRL(payment.amountCents / 100)}
        </p>
        <ul className="grid gap-2 text-[0.9375rem]">
          {featuresOf(payment.plan, EXAMPLE_SITES_DOMAIN, domainAutomated).map((feature) => (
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
          o site já terá sido entregue.
          {!pricing.legalReviewed && ` (Texto ${LEGAL_REVIEW_PENDING}.)`}
        </p>
      </div>
      <div className="grid gap-3 rounded-lg border border-pollen/60 bg-pollen/10 p-4 text-[0.9375rem]">
        <p className="font-semibold">Ambiente de teste</p>
        <p>Pix e cartão ainda não estão ligados. Este botão simula o pagamento; nada é cobrado.</p>
      </div>
      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      <Button
        aria-busy={paying || undefined}
        size="lg"
        disabled={paying || switching !== null}
        onClick={() => void pay()}
        className="justify-self-start"
      >
        {paying ? "Confirmando…" : "Simular pagamento aprovado"}
      </Button>
    </section>
  );
}
