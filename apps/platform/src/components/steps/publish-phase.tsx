"use client";

import { suggestSubdomain } from "@brotasites/schema";
import { ArrowRight, Check, ExternalLink, LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { chosenPlan } from "@/lib/chosen-plan";
import { type BeforePaying, beforePaying, listed } from "@/lib/drawn-site";
import { useForm12 } from "@/lib/form-store";
import {
  AddressError,
  type Availability,
  alternativeSubdomain,
  checkSubdomain,
  localSubdomainProblem,
  reserveSubdomain,
  tidySubdomain,
} from "@/lib/publication";
import { pendingLabel } from "@/lib/site-edits";
import { infoFor, statusText } from "@/lib/site-status";
import { COURTESY_LABEL } from "@/lib/site-top";
import { SITES_DOMAIN } from "@/lib/site-url";
import { approveSite, loadBuiltConfig, previewUrl, SiteActionError } from "@/lib/sites";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { useTeam } from "@/lib/use-team";
import { cn } from "@/lib/utils";
import { AnswersSummary } from "./answers-summary";
import { SectionCard } from "./fields";

// "Publicar" (E25): after the 5 steps and the choice of a direction, not a numbered step. The
// address, a last look at the answers, the finished site and the approval, on the site's own
// page (/meus-sites/<site>/publicar). Approving leads to the one-time payment; the site goes
// live once it is paid. E67: the team publishes its own sites here, with no payment after.

const CHECK_DELAY_MS = 400;
const LOCKED_ADDRESS = ["publishing", "live", "grace", "suspended"];

export function PublishPhase() {
  const router = useRouter();
  const { draft, site, siteId, updateDraft, reloadSite } = useForm12();
  const typed = draft.site?.subdomain ?? site?.subdomain ?? "";
  const saved = site?.subdomain ?? null;
  const status = site?.status ?? "draft";
  const addressLocked = LOCKED_ADDRESS.includes(status);
  const availability = useAvailability(typed, draft.business?.city);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // E59 PR 5: what was built does not have these changes yet; approving would publish without them.
  const pending = draft.edits?.pending?.length ?? 0;
  const preview = site ? previewUrl(site) : null;
  const team = useTeam();
  // A new version of a site already online is not another courtesy.
  const teamLabel = site?.published_at ? "Publicar as mudanças" : COURTESY_LABEL;
  const [accepted, setAccepted] = useState(false);
  const before = useBeforePaying(siteId, status);
  const needsYes = before.newLook && !accepted;

  // Start from the business name, the way most clients would write it.
  useEffect(() => {
    if (draft.site?.subdomain !== undefined || saved) return;
    const suggestion = suggestSubdomain(draft.business?.name);
    if (suggestion) updateDraft((d) => ({ ...d, site: { ...d.site, subdomain: suggestion } }));
  }, [draft.site?.subdomain, draft.business?.name, saved, updateDraft]);

  async function keepAddress() {
    const supabase = getBrowserSupabase();
    if (!supabase || availability.state !== "available") return;
    setSaving(true);
    setError(null);
    try {
      await reserveSubdomain(supabase, siteId, typed);
      await reloadSite();
    } catch (caught) {
      setError(
        caught instanceof AddressError
          ? caught.message
          : "Não foi possível guardar o endereço agora.",
      );
    }
    setSaving(false);
  }

  async function approve() {
    if (!saved || status !== "awaiting_approval" || pending > 0 || needsYes) return;
    setApproving(true);
    setError(null);
    try {
      const result = await approveSite(siteId, chosenPlan(), before.newLook && accepted);
      router.push(
        result.paymentId
          ? `/meus-sites/${siteId}/pagamento?p=${result.paymentId}`
          : `/meus-sites/${siteId}`,
      );
    } catch (caught) {
      setError(
        caught instanceof SiteActionError ? caught.message : "Não foi possível aprovar agora.",
      );
      setApproving(false);
    }
  }

  const action =
    pending > 0 ? (
      <Button asChild size="lg" className="ml-auto flex-1 sm:flex-none">
        <Link href={`/meus-sites/${siteId}#ajustes`}>Atualizar meu site</Link>
      </Button>
    ) : status === "awaiting_approval" ? (
      <Button
        aria-busy={approving || undefined}
        type="submit"
        size="lg"
        disabled={!saved || approving || needsYes}
        className="group ml-auto h-auto min-h-12 min-w-0 flex-1 py-2.5 whitespace-normal sm:flex-none"
      >
        {approving ? (
          <>
            <LoaderCircle aria-hidden="true" className="animate-spin" />
            {team ? "Publicando…" : "Aprovando…"}
          </>
        ) : (
          <>
            {team ? teamLabel : "Aprovar e publicar"}
            <ArrowRight
              aria-hidden="true"
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </>
        )}
      </Button>
    ) : (
      <Button asChild size="lg" className="ml-auto flex-1 sm:flex-none">
        <Link href={`/meus-sites/${siteId}`}>Acompanhar o site</Link>
      </Button>
    );

  return (
    <form
      noValidate
      className="flex flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void approve();
      }}
    >
      <header className="mb-9 grid gap-3">
        <p className="tag text-stem">Publicar</p>
        <h1 className="font-display text-[2.375rem] leading-[1.06] sm:text-[2.75rem]">
          Onde o seu site vai morar?
        </h1>
        <p className="max-w-[40ch] text-[1.0625rem] text-ink-soft">
          Escolha o endereço, confira o site pronto e aprove.
        </p>
      </header>
      <div className="grid gap-10">
        <SectionCard name="Endereço do site" note="Depois de publicado, o endereço não muda.">
          <SubdomainField
            value={typed}
            disabled={addressLocked}
            availability={saved === typed ? { state: "available" } : availability}
            onChange={(value) =>
              updateDraft((d) => ({ ...d, site: { ...d.site, subdomain: value } }))
            }
          />
          {!addressLocked &&
            (saved === typed ? (
              <p className="flex items-center gap-2 text-sm font-semibold text-leaf-deep">
                <Check aria-hidden="true" className="size-4" />
                Endereço guardado para o seu site.
              </p>
            ) : (
              <Button
                aria-busy={saving || undefined}
                type="button"
                variant="outline"
                size="lg"
                className="justify-self-start"
                disabled={availability.state !== "available" || saving}
                onClick={() => void keepAddress()}
              >
                {saving ? "Guardando…" : "Guardar este endereço"}
              </Button>
            ))}
        </SectionCard>

        <SectionCard name="Site pronto">
          <p className="text-[0.9375rem]">
            <strong>{infoFor(status).label}.</strong> {statusText(status, team)}
          </p>
          {preview && ["awaiting_approval", "publishing", "live"].includes(status) && (
            <a
              href={preview}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 justify-self-start font-semibold text-leaf-deep underline underline-offset-4"
            >
              Ver o site pronto
              <ExternalLink aria-hidden="true" className="size-4" />
              <span className="sr-only">(abre em outra aba)</span>
            </a>
          )}
          {pending > 0 && (
            <p className="text-[0.9375rem]">
              <strong>{pendingLabel(pending)}.</strong> Atualize o site antes de publicar.
            </p>
          )}
          {status === "awaiting_approval" && pending === 0 && (
            <p className="text-sm text-ink-soft">
              Quer mudar algo? Ajuste as respostas e peça uma nova versão na{" "}
              <Link
                href={`/meus-sites/${siteId}`}
                className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
              >
                página do site
              </Link>
              . {saved ? "" : "Guarde o endereço antes de aprovar."}
            </p>
          )}
        </SectionCard>

        {status === "awaiting_approval" && before.later.length > 0 && (
          <SectionCard name={team ? "O que vem depois" : "O que vem depois do pagamento"}>
            <p className="text-[0.9375rem]">
              Você já viu a página inicial inteira.{" "}
              {before.later.length === 1
                ? `A página ${listed(before.later)} é criada`
                : `As páginas ${listed(before.later)} são criadas`}{" "}
              no mesmo estilo, com o conteúdo que você preencheu, assim que{" "}
              {team ? "você publicar" : "o pagamento é confirmado"}. O site entra no ar completo, em
              geral no mesmo dia.
            </p>
            {!team && (
              <p className="text-sm text-ink-soft">
                Não gostou de alguma? Você pode mudar textos e fotos no período do plano ou desistir
                em até 7 dias, com o valor de volta.
              </p>
            )}
          </SectionCard>
        )}

        {status === "awaiting_approval" && before.newLook && (
          <SectionCard name="O visual mudou">
            <p className="text-[0.9375rem]">
              O visual que você escolheu não ficou bom no site inteiro. Montamos outro, com as
              mesmas cores e todo o seu conteúdo.
            </p>
            <label className="flex min-h-11 items-center gap-3 text-[0.9375rem] font-semibold">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
                className="size-5 shrink-0 accent-leaf-deep"
              />
              Vi o site novo e quero publicar assim
            </label>
          </SectionCard>
        )}

        <SectionCard name="Revisão" note="Confira as respostas. Toque em uma parte para mudar.">
          <AnswersSummary />
        </SectionCard>

        {error && (
          <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="sticky bottom-0 z-10 mt-10 -mx-5 flex items-center gap-3 border-t border-border bg-card/95 px-5 py-4 backdrop-blur sm:-mx-10 sm:px-10 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
        {status === "awaiting_approval" && (
          <Button asChild variant="ghost" className="h-12 px-4 text-ink-soft">
            <Link href={`/meus-sites/${siteId}`}>Voltar</Link>
          </Button>
        )}
        {action}
      </div>
    </form>
  );
}

/** What is made after the payment, from the site as it was built. */
function useBeforePaying(siteId: string, status: string): BeforePaying {
  const [value, setValue] = useState<BeforePaying>({ later: [], newLook: false });
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase || status !== "awaiting_approval") return;
    let cancelled = false;
    loadBuiltConfig(supabase, siteId)
      .then((config) => {
        if (!cancelled) setValue(beforePaying(config));
      })
      // The server asks for the same yes, and says so.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [siteId, status]);
  return value;
}

/** Checks the address after a short pause in typing. */
function useAvailability(subdomain: string, city: string | undefined): Availability {
  const [result, setResult] = useState<{ for: string; availability: Availability }>({
    for: "",
    availability: { state: "checking" },
  });
  const problem = subdomain ? localSubdomainProblem(subdomain) : null;

  useEffect(() => {
    if (!subdomain || problem) return;
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setResult({ for: subdomain, availability: { state: "unknown" } });
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      checkSubdomain(supabase, subdomain)
        .then((free) => {
          if (cancelled) return;
          setResult({
            for: subdomain,
            availability: free
              ? { state: "available" }
              : { state: "taken", suggestion: alternativeSubdomain(subdomain, city) },
          });
        })
        .catch(
          () => !cancelled && setResult({ for: subdomain, availability: { state: "unknown" } }),
        );
    }, CHECK_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [subdomain, problem, city]);

  if (!subdomain) return { state: "invalid", message: "Escolha o endereço do site." };
  if (problem) return { state: "invalid", message: problem };
  return result.for === subdomain ? result.availability : { state: "checking" };
}

function SubdomainField({
  value,
  disabled,
  availability,
  onChange,
}: {
  value: string;
  disabled: boolean;
  availability: Availability;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const bad = availability.state === "invalid" || availability.state === "taken";
  return (
    <div className="grid gap-2.5">
      <label htmlFor={id} className="text-[0.9375rem] font-semibold">
        Endereço
      </label>
      <div
        className={cn(
          "flex h-13 min-w-0 items-center rounded-lg border bg-card transition-[border-color,box-shadow] duration-150 focus-within:ring-4",
          bad
            ? "border-destructive focus-within:ring-destructive/20"
            : "border-input focus-within:border-leaf focus-within:ring-leaf/15",
        )}
      >
        <input
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(tidySubdomain(event.target.value))}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={noteId}
          aria-invalid={bad || undefined}
          className="h-full min-w-0 flex-1 rounded-l-lg bg-transparent pl-4 font-mono text-[0.9375rem] text-ink outline-none"
        />
        <span className="shrink-0 truncate pr-4 font-mono text-[0.9375rem] text-ink-soft">
          .{SITES_DOMAIN}
        </span>
      </div>
      {!disabled && <AvailabilityNote id={noteId} availability={availability} onUse={onChange} />}
    </div>
  );
}

function AvailabilityNote({
  id,
  availability,
  onUse,
}: {
  id: string;
  availability: Availability;
  onUse: (value: string) => void;
}) {
  const base = "flex items-start gap-2 text-sm";
  switch (availability.state) {
    case "checking":
      return (
        <p id={id} role="status" className={cn(base, "text-ink-soft")}>
          <LoaderCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin" />
          Conferindo se está livre…
        </p>
      );
    case "available":
      return (
        <p id={id} role="status" className={cn(base, "font-semibold text-leaf-deep")}>
          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Disponível.
        </p>
      );
    case "taken":
      return (
        <div id={id} role="status" className={cn(base, "flex-wrap text-destructive")}>
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>Esse endereço já está em uso.</span>
          {availability.suggestion && (
            <button
              type="button"
              onClick={() => onUse(availability.suggestion as string)}
              className="font-semibold text-leaf-deep underline underline-offset-4"
            >
              Usar {availability.suggestion}
            </button>
          )}
        </div>
      );
    case "invalid":
      return (
        <p id={id} role="status" className={cn(base, "text-destructive")}>
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {availability.message}
        </p>
      );
    case "unknown":
      return (
        <p id={id} role="status" className={cn(base, "text-ink-soft")}>
          Não foi possível conferir agora. Tente de novo em instantes.
        </p>
      );
  }
}
