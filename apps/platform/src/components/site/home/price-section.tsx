import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { CreateSiteButton } from "@/components/site/create-site-button";
import { GlowCard } from "@/components/site/home/glow-card";
import { CREATE_HREF } from "@/components/site/nav";
import { SplitWords } from "@/components/site/split-words";
import {
  featuresOf,
  formatBRL,
  LEGAL_REVIEW_PENDING,
  type PlanId,
  planIds,
  planOf,
  pricing,
} from "@/config/pricing";
import { domainRegistrationAutomated } from "@/lib/domains/automated";
import { EXAMPLE_SITES_DOMAIN } from "@/lib/site-url";
import { cn } from "@/lib/utils";

// "Quanto custa" (E50): creating is free, publishing is a one-time payment, in three plans.
// Every value and every line comes from src/config/pricing.ts. Only the highlighted plan
// (Completo, "Mais popular") carries the border glow (GlowCard, E18); the others have a still
// border. Phones show the highlighted plan first; the reading order stays Essencial, Completo,
// Premium. Each card lists the same lines in the same order, so they compare line by line.

/** Where each plan's button leads: creating a site, with the plan chosen (E50 3/4). */
export const planHref = (id: PlanId) => `${CREATE_HREF}?plano=${id}`;

function Price({ id }: { id: PlanId }) {
  const plan = planOf(id);
  const launch = plan.launchPrice;
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {launch !== null && (
        <span className="text-[1.125rem] text-ink-soft line-through">
          <span className="sr-only">De </span>
          {formatBRL(plan.price)}
        </span>
      )}
      <span className="font-display text-[2.75rem] leading-none">
        {launch !== null && <span className="sr-only">por </span>}
        {formatBRL(launch ?? plan.price)}
      </span>
      <span className="text-[0.9375rem] text-ink-soft">
        pagamento único{launch !== null && ", preço de lançamento"}
      </span>
    </p>
  );
}

function PlanCard({ id }: { id: PlanId }) {
  const plan = planOf(id);
  const titleId = `plano-${id}`;
  const body = (
    <>
      <div className="grid gap-3">
        {plan.popular && (
          <span
            aria-hidden="true"
            // On the card's top edge, so the three titles and prices line up.
            className="tag absolute -top-3.5 left-6 z-10 rounded-full bg-leaf-deep px-2.5 py-1 text-[0.75rem] text-white sm:left-7"
          >
            Mais popular
          </span>
        )}
        <h3
          id={titleId}
          // The badge above is read as part of the plan's name.
          aria-label={plan.popular ? `${plan.name}, mais popular` : undefined}
          className="font-sans text-[1.25rem] font-semibold tracking-normal"
        >
          {plan.name}
        </h3>
        <p className="text-[0.9375rem] text-ink-soft">{plan.tagline}</p>
        <Price id={id} />
      </div>
      <div className="grid content-start gap-3 border-t border-line pt-5">
        <p className="tag text-[0.75rem] text-stem">Incluído</p>
        <ul className="grid gap-2.5 text-[0.9375rem]">
          {featuresOf(id, EXAMPLE_SITES_DOMAIN, domainRegistrationAutomated()).map((feature) => (
            <li
              key={feature.key}
              data-feature={feature.key}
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
      </div>
      <div className="mt-auto pt-2">
        {plan.popular ? (
          <CreateSiteButton href={planHref(id)} className="w-full">
            Começar com o {plan.name}
          </CreateSiteButton>
        ) : (
          <Link
            href={planHref(id)}
            prefetch={false}
            // The secondary look of the platform's buttons (outline), as plain classes: this card is
            // rendered on the server.
            className="inline-flex h-12 w-full items-center justify-center rounded-full border border-line-strong bg-background px-6 text-[0.9375rem] font-semibold transition-[background-color,transform] duration-150 ease-out outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97]"
          >
            Começar com o {plan.name}
          </Link>
        )}
      </div>
    </>
  );
  const card = "flex h-full flex-col gap-6 rounded-2xl border bg-card p-6 sm:p-7";
  return (
    <li
      aria-labelledby={titleId}
      data-plan={id}
      // Phones and tablets: the highlighted plan first. Wide screens: in price order.
      className={cn("grid", plan.popular && "order-first lg:order-none")}
    >
      {plan.popular ? (
        <GlowCard data-reveal="" className={cn(card, "border-line")}>
          {body}
        </GlowCard>
      ) : (
        <div
          data-reveal=""
          className={cn(
            card,
            "border-line transition-[border-color] duration-200 ease-out hover:border-line-strong",
          )}
        >
          {body}
        </div>
      )}
    </li>
  );
}

export function PriceSection() {
  const renewals = planIds
    .map((id) => `${planOf(id).name} ${formatBRL(planOf(id).renewalPerYear)}`)
    .join(" · ");
  const hostingMonths = planOf(pricing.defaultPlan).hostingMonths;
  return (
    <section id="preco" aria-labelledby="preco-titulo" className="scroll-mt-16 bg-table">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 sm:px-8 sm:py-28">
        <header className="grid max-w-2xl content-start gap-4">
          <SplitWords
            as="h2"
            id="preco-titulo"
            className="font-display text-[2.25rem] leading-[1.08] sm:text-[2.75rem]"
            segments={[{ text: "Quanto custa" }]}
          />
          <p data-reveal="" className="text-[1.0625rem] text-ink-soft">
            Criar e ver o site pronto é grátis. Você só paga para publicar, uma vez, no plano que
            escolher.
          </p>
        </header>

        <ul aria-label="Planos" className="isolate grid gap-6 lg:grid-cols-3 lg:items-stretch">
          {planIds.map((id) => (
            <PlanCard key={id} id={id} />
          ))}
        </ul>

        <dl className="grid gap-5 sm:grid-cols-2 sm:gap-6">
          <div data-reveal="" className="grid content-start gap-1.5">
            <dt className="font-semibold">Depois de {hostingMonths} meses</dt>
            <dd className="text-[0.9375rem] text-ink-soft">
              Renovação por ano, se quiser: {renewals}. Sem renovar, o site sai do ar.
            </dd>
          </div>
          <div data-reveal="" className="grid content-start gap-1.5">
            <dt className="font-semibold">{pricing.guaranteeDays} dias para desistir</dt>
            <dd className="text-[0.9375rem] text-ink-soft">
              Desistiu? Devolvemos o valor integral em até {pricing.guaranteeDays} dias do
              pagamento, em qualquer plano.
              {!pricing.legalReviewed && (
                <span className="tag mt-2 block text-[0.75rem] text-ink-soft">
                  Texto {LEGAL_REVIEW_PENDING}
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
