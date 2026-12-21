"use client";

import { fewFacts, pageTips, photoTipShort } from "@brotasites/schema/v1.3";
import { ArrowRight, ExternalLink, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { DiscardSite } from "@/components/dashboard/discard-site";
import { canWithdraw, ManageSite } from "@/components/dashboard/manage-site";
import { RedoPanel } from "@/components/dashboard/redo-panel";
import { RenewalSection } from "@/components/dashboard/renewal-section";
import { DomainSection } from "@/components/domains/managed-domain";
import { Loading, Notice } from "@/components/shared/page-state";
import { Tip } from "@/components/shared/tip";
import { Button } from "@/components/ui/button";
import { adjustmentsPeriod, planOf, pricing } from "@/config/pricing";
import { brandNote, holdsBrandColors, yourColors } from "@/lib/brand-colors";
import { chosenPlan } from "@/lib/chosen-plan";
import { isFinishing } from "@/lib/dashboard";
import { extraRoundRule, nextRoundAt, redoUsage } from "@/lib/limits-copy";
import { brazilDate, ownership } from "@/lib/ownership";
import { canDiscard, infoFor } from "@/lib/site-status";
import { SITES_DOMAIN } from "@/lib/site-url";
import {
  approveSite,
  chooseDirection,
  type DirectionRow,
  type DirectionsQuota,
  directionLabels,
  type EventRow,
  loadDirections,
  loadDirectionsQuota,
  loadEvents,
  loadLatestJob,
  loadSite,
  loadWithdrawal,
  previewUrl,
  renderUrls,
  requestDirections,
  requestRebuild,
  retryJob,
  SiteActionError,
  type SiteWithDraft,
  type WithdrawalInfo,
} from "@/lib/sites";
import { isStuck, type JobState } from "@/lib/stuck-job";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** E41: the photo tip's call to action, lowercase when it follows "Conte mais e". */
const finishedPhotoAction = "envie fotos";
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// One site of the dashboard: where it is, what the client can do now, and what happened. It
// refreshes on its own while the system works; nothing here waits on a loading screen.

const POLL_MS = 4000;

const directionNotes: Record<DirectionRow["direction"], string> = {
  "fiel-a-marca": "Segue de perto as suas cores e o seu jeito.",
  evolucao: "Parte da sua marca e dá um passo além.",
  contraste: "Um caminho diferente, para comparar.",
};

interface View {
  site: SiteWithDraft;
  directions: DirectionRow[];
  events: EventRow[];
  renders: Record<string, string>;
  /** Rounds of directions used and free (E24), while choosing. */
  quota: DirectionsQuota | null;
  /** The latest job, while the system works: a stuck one offers "Tentar de novo" (E34). */
  job: JobState | null;
  /** E43: the publication payment and the withdrawal, once published. */
  withdrawal: WithdrawalInfo | null;
}

const PUBLISHED = ["live", "grace", "offline", "suspended"];

// Where an unpaid site waits on the person, they may discard it (E24).

export function SiteDashboard({ siteId }: { siteId: string }) {
  const router = useRouter();
  const [view, setView] = useState<View | null | "missing" | "failed">(null);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // E41: "Nenhuma serviu" opens "O que você não gostou?" before the round is spent.
  const [redoOpen, setRedoOpen] = useState(false);
  // E42: what "Gerenciar o site" just did, announced once.
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    try {
      const site = await loadSite(supabase, siteId);
      if (!site) {
        setView("missing");
        return;
      }
      const choosing = site.status === "awaiting_direction_choice";
      const [events, directions, renders, quota, job, withdrawal] = await Promise.all([
        loadEvents(supabase, siteId),
        choosing ? loadDirections(supabase, siteId, site.round) : Promise.resolve([]),
        choosing ? renderUrls(siteId) : Promise.resolve({}),
        choosing ? loadDirectionsQuota(supabase, siteId) : Promise.resolve(null),
        infoFor(site.status).busy ? loadLatestJob(supabase, siteId) : Promise.resolve(null),
        PUBLISHED.includes(site.status)
          ? loadWithdrawal(supabase, siteId, pricing.guaranteeDays).catch(() => null)
          : Promise.resolve(null),
      ]);
      setView((current) => ({
        site,
        events,
        directions,
        quota,
        job,
        withdrawal,
        // Keep addresses already signed, so the images do not flash on each refresh.
        renders: { ...(typeof current === "object" && current ? current.renders : {}), ...renders },
      }));
    } catch {
      setView((current) => (typeof current === "object" && current ? current : "failed"));
    }
  }, [siteId]);

  useEffect(() => {
    void load();
  }, [load]);

  const busy = typeof view === "object" && view !== null && infoFor(view.site.status).busy;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [busy, load]);

  async function act(name: string, run: () => Promise<void>) {
    setActing(name);
    setError(null);
    try {
      await run();
      await load();
    } catch (caught) {
      setError(
        caught instanceof SiteActionError
          ? caught.message
          : "Não foi possível fazer isso agora. Tente de novo.",
      );
    }
    setActing(null);
  }

  if (view === null) return <Loading />;
  if (view === "missing") {
    return (
      <Notice
        title="Site não encontrado"
        text="Este site não está na sua conta. Confira se entrou com o mesmo e-mail."
        action={{ href: "/meus-sites", label: "Ir para Meus sites" }}
      />
    );
  }
  if (view === "failed")
    return <Notice title="Não foi possível abrir agora" text="Tente de novo em instantes." />;

  const { site, directions, events, renders, quota, job, withdrawal } = view;
  const stuck = infoFor(site.status).busy && isStuck(job);
  // The next round opens later (E24): the button says why instead of failing on click.
  const waitUntil =
    quota?.availableAt && new Date(quota.availableAt) > new Date()
      ? new Date(quota.availableAt)
      : null;
  const supabase = getBrowserSupabase();
  const info = infoFor(site.status);
  const name = site.draft.business?.name || "Site sem nome";
  const preview = previewUrl(site);
  const locked = Boolean(site.approved_direction);
  // E56 PR 3: the review cascade could not finish the site alone; the team does it.
  const finishing = isFinishing(site.status, site.status_message);
  const liveUrl = site.subdomain ? `https://${site.subdomain}.${SITES_DOMAIN}` : null;
  // E41: what would make the finished site better, from the client's own answers.
  const finishedTips = [
    ...(fewFacts(site.draft.business ?? {})
      ? [
          {
            text: "Seu site ficaria ainda melhor com mais detalhes sobre o seu negócio.",
            action: "Conte mais",
          },
        ]
      : []),
    ...((site.draft.content?.photos ?? []).length === 0
      ? [{ text: photoTipShort, action: finishedPhotoAction }]
      : []),
  ];
  // E56 PR 5b: what would earn the site a page, from the hybrid rule on the client's answers.
  const tipsForPages = pageTips(site.draft);
  const download = () =>
    act("export", async () => {
      const response = await fetch(`/api/sites/${site.id}/export`);
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        throw new SiteActionError(body.error ?? "O download não está disponível agora.");
      }
      window.location.assign(body.url);
    });

  return (
    <div className="grid gap-12">
      <header className="grid gap-3">
        <Link
          href="/meus-sites"
          className="touch-target justify-self-start text-sm font-semibold text-leaf-deep underline-offset-4 hover:underline"
        >
          ← Meus sites
        </Link>
        <h1 className="font-display text-[2.5rem] leading-[1.05] sm:text-[2.875rem]">{name}</h1>
        <div role="status" className="grid gap-1">
          <p className="flex items-center gap-2 text-[1.0625rem] font-semibold">
            {info.busy && (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-leaf" />
            )}
            {finishing ? "Finalizando o seu site" : info.label}
          </p>
          <p className="text-[1.0625rem] text-ink-soft">{site.status_message || info.text}</p>
        </div>
      </header>

      {error && (
        <p role="alert" className="text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="empty:hidden text-[0.9375rem] font-semibold text-leaf-deep">
        {done}
      </p>

      {stuck && job && (
        // E34: a job that waited in the queue too long (the queue was down or not set up).
        <section
          aria-labelledby="demorando"
          className="grid gap-3 rounded-xl border border-pollen/60 bg-pollen/10 p-5"
        >
          <h2 id="demorando" className="text-[1.0625rem] font-semibold">
            Isto está demorando mais que o normal
          </h2>
          <p className="text-[0.9375rem] text-ink-soft">
            Suas respostas estão guardadas. Peça para começar de novo; se ainda não der, a equipe já
            está vendo e avisamos aqui.
          </p>
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            aria-busy={acting === "retry" || undefined}
            disabled={acting !== null}
            onClick={() =>
              act("retry", async () => {
                if (!(await retryJob(job.id))) {
                  throw new SiteActionError(
                    "Ainda não foi possível começar. Tente de novo mais tarde.",
                  );
                }
              })
            }
          >
            {acting === "retry" ? "Tentando…" : "Tentar de novo"}
          </Button>
        </section>
      )}

      {site.status === "draft" && (
        <Button asChild size="lg" className="justify-self-start">
          <Link href={`/criar/${site.id}/negocio`}>
            Continuar respondendo
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      )}

      {site.status === "awaiting_direction_choice" && (
        <section aria-labelledby="direcoes" className="grid gap-6">
          <div className="grid gap-2">
            <h2 id="direcoes" className="font-display text-[1.75rem] leading-tight">
              As 3 direções
            </h2>
            <p className="text-[0.9375rem] text-ink-soft">
              A escolhida fixa cores, letras e formas. Textos, fotos e contato ainda mudam.
            </p>
          </div>
          <ul className="grid gap-5 md:grid-cols-3">
            {directions.map((direction) => (
              <DirectionCard
                key={direction.id}
                direction={direction}
                brandColors={site.draft.brand?.brandColors ?? []}
                renders={renders}
                busy={acting !== null}
                choosing={acting === direction.id}
                onChoose={() =>
                  act(direction.id, async () => {
                    if (supabase) await chooseDirection(supabase, site.id, direction.id);
                  })
                }
              />
            ))}
          </ul>
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button
                variant="outline"
                size="lg"
                disabled={acting !== null || waitUntil !== null}
                aria-describedby="refazer-info"
                aria-expanded={redoOpen}
                aria-controls="refazer-motivo"
                onClick={() => setRedoOpen((open) => !open)}
              >
                Nenhuma serviu: criar outras 3
              </Button>
              <Link
                href={`/criar/${site.id}/marca`}
                className="touch-target text-sm font-semibold text-leaf-deep underline underline-offset-4"
              >
                Mudar cores ou sensação antes
              </Link>
            </div>
            {redoOpen && waitUntil === null && (
              <div id="refazer-motivo">
                <RedoPanel
                  busy={acting === "redo"}
                  onSubmit={(feedback) =>
                    act("redo", async () => {
                      await requestDirections(site.id, feedback);
                      setRedoOpen(false);
                    })
                  }
                />
              </div>
            )}
            {quota && (
              <p id="refazer-info" className="text-sm text-ink-soft">
                {waitUntil
                  ? `${nextRoundAt(waitUntil)} ${extraRoundRule}`
                  : redoUsage(quota.used, quota.free)}
              </p>
            )}
          </div>
        </section>
      )}

      {preview && ["awaiting_approval", "publishing", "live"].includes(site.status) && (
        <section
          aria-labelledby="site-pronto"
          className="grid gap-4 rounded-xl border border-input bg-card p-6"
        >
          <h2 id="site-pronto" className="font-display text-[1.75rem] leading-tight">
            Site pronto
          </h2>
          <p className="text-[0.9375rem] text-ink-soft">
            Um endereço particular, só para você conferir. Ele não aparece no Google.
          </p>
          {site.status === "awaiting_approval" && finishedTips.length > 0 && (
            // E41: the text is lean when the answers were, and real photos make the site the
            // client's own; one note, one way to act on it.
            <Tip>
              <p>
                {finishedTips.map((tip) => tip.text).join(" ")}{" "}
                {capitalize(finishedTips.map((tip) => tip.action).join(" e "))} em{" "}
                <a
                  href="#ajustes"
                  className="font-semibold text-leaf-deep underline underline-offset-4"
                >
                  Pedir ajustes
                </a>
                .
              </p>
            </Tip>
          )}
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
          {site.status === "awaiting_approval" && (
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {site.subdomain ? (
                <Button
                  aria-busy={acting === "approve" || undefined}
                  size="lg"
                  disabled={acting !== null}
                  onClick={() =>
                    act("approve", async () => {
                      const result = await approveSite(site.id, chosenPlan());
                      if (result.paymentId)
                        router.push(`/meus-sites/${site.id}/pagamento?p=${result.paymentId}`);
                    })
                  }
                >
                  {acting === "approve" ? "Aprovando…" : "Aprovar e publicar"}
                </Button>
              ) : (
                <Button asChild size="lg">
                  <Link href={`/meus-sites/${site.id}/publicar`}>
                    Publicar: endereço e aprovação
                  </Link>
                </Button>
              )}
            </div>
          )}
        </section>
      )}

      {site.status === "live" && liveUrl && (
        <a
          href={liveUrl}
          target="_blank"
          rel="noopener"
          className="touch-target inline-flex items-center gap-2 justify-self-start text-[1.0625rem] font-semibold text-leaf-deep underline underline-offset-4"
        >
          {liveUrl.replace("https://", "")}
          <ExternalLink aria-hidden="true" className="size-4" />
          <span className="sr-only">(abre em outra aba)</span>
        </a>
      )}

      {withdrawal && !withdrawal.request && (
        // E54: the yearly renewal; in grace it comes before the copy, which is the way out.
        // Offline by the owner or the team, or suspended, only withdrawing from the last renewal
        // stays (E55): the right does not depend on the site being online.
        <Suspense>
          <RenewalSection
            siteId={site.id}
            siteStatus={site.status}
            onRenewed={load}
            withdrawalOnly={
              !(
                ["live", "grace"].includes(site.status) ||
                (site.status === "offline" && site.offline_by === "system")
              )
            }
          />
        </Suspense>
      )}

      {["live", "grace", "offline"].includes(site.status) && withdrawal && !withdrawal.request && (
        <Ownership withdrawal={withdrawal} disabled={acting !== null} onDownload={download} />
      )}

      {locked && site.status === "needs_attention" && !finishing && (
        // E39: the build failed on our side. The answers and the chosen look are kept; the
        // client asks for the same build again (request_rebuild, limited per day), no new site.
        <section
          aria-labelledby="tentar-de-novo"
          className="grid gap-3 rounded-xl border border-pollen/60 bg-pollen/10 p-5"
        >
          <h2 id="tentar-de-novo" className="text-[1.0625rem] font-semibold">
            Não conseguimos terminar o seu site
          </h2>
          <p className="text-[0.9375rem] text-ink-soft">
            Suas respostas e o visual escolhido estão guardados. Peça para tentar de novo; se ainda
            não der, nossa equipe já foi avisada e resolve por aqui.
          </p>
          <Button
            type="button"
            size="lg"
            className="justify-self-start"
            aria-busy={acting === "rebuild" || undefined}
            disabled={acting !== null}
            onClick={() =>
              act("rebuild", async () => {
                if (supabase) await requestRebuild(supabase, site.id);
              })
            }
          >
            {acting === "rebuild" ? "Pedindo…" : "Tentar de novo"}
          </Button>
        </section>
      )}

      {locked &&
        !finishing &&
        ["awaiting_approval", "needs_attention", "live"].includes(site.status) && (
          <section aria-labelledby="ajustes" className="grid gap-4">
            <h2 id="ajustes" className="font-display text-[1.75rem] leading-tight">
              Pedir ajustes
            </h2>
            <p className="text-[0.9375rem] text-ink-soft">
              {site.status === "needs_attention"
                ? "Se quiser mudar alguma resposta, mude antes de tentar de novo. O visual escolhido continua."
                : "Mude as respostas, ligue ou desligue páginas e peça uma nova versão. O visual aprovado continua."}
              {site.status === "live" &&
                ` Ajustes incluídos por ${adjustmentsPeriod(withdrawal?.plan ?? pricing.defaultPlan)} depois de publicar, no seu plano.`}
            </p>
            {tipsForPages.length > 0 && (
              <Tip>
                <p className="font-semibold">Para ganhar páginas</p>
                <ul className="mt-1 grid list-disc gap-1 pl-5">
                  {tipsForPages.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </Tip>
            )}
            <div className="flex flex-wrap gap-x-6 gap-y-6 text-[0.9375rem]">
              {[
                ["conteudo", "Textos, itens das páginas e fotos"],
                ["contato", "Contato e horários"],
                ["secoes", "Páginas"],
                ["negocio", "Sobre o negócio"],
              ].map(([slug, label]) => (
                <Link
                  key={slug}
                  href={`/criar/${site.id}/${slug}`}
                  className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
                >
                  {label}
                </Link>
              ))}
            </div>
            {/* In needs_attention, "Tentar de novo" above is the one button for this (Hick). */}
            {site.status !== "needs_attention" && (
              <Button
                aria-busy={acting === "rebuild" || undefined}
                variant="outline"
                size="lg"
                // Wraps on phones: on one line it was wider than a 360px screen.
                className="h-auto min-h-12 justify-self-start py-3 text-center whitespace-normal"
                disabled={acting !== null}
                onClick={() =>
                  act("rebuild", async () => {
                    if (supabase) await requestRebuild(supabase, site.id);
                  })
                }
              >
                {acting === "rebuild" ? "Pedindo…" : "Montar o site de novo com as mudanças"}
              </Button>
            )}
          </section>
        )}

      {site.status === "needs_attention" && !locked && (
        <Button asChild size="lg" className="justify-self-start">
          <Link href={`/criar/${site.id}/contato`}>Revisar as respostas e tentar de novo</Link>
        </Button>
      )}

      {canDiscard(site.status) && (
        <DiscardSite
          siteId={site.id}
          siteName={name}
          busy={acting !== null}
          working={infoFor(site.status).busy}
        />
      )}

      {["publishing", "live", "grace", "suspended", "offline"].includes(site.status) && (
        <DomainSection
          siteId={site.id}
          siteAddress={liveUrl ? liveUrl.replace("https://", "") : null}
          wish={site.draft.site?.customDomain}
        />
      )}

      {(["live", "grace", "offline"].includes(site.status) ||
        (site.status === "suspended" && (canWithdraw(withdrawal) || withdrawal?.request))) &&
        liveUrl && (
          <ManageSite
            site={site}
            withdrawal={withdrawal}
            address={liveUrl.replace("https://", "")}
            busy={acting !== null}
            onDownload={download}
            onChanged={async (message) => {
              setDone(message);
              await load();
            }}
          />
        )}

      {events.length > 0 && (
        <section aria-labelledby="historico" className="grid gap-4">
          <h2 id="historico" className="font-display text-[1.375rem] leading-tight">
            O que aconteceu
          </h2>
          <ol className="grid gap-3 border-l border-line-strong pl-5">
            {events.map((event) => (
              <li key={event.id} className="grid gap-0.5">
                <span className="text-[0.9375rem]">{event.message}</span>
                <time dateTime={event.created_at} className="text-[0.8125rem] text-ink-soft">
                  {new Date(event.created_at).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function DirectionCard({
  direction,
  brandColors,
  renders,
  busy,
  choosing,
  onChoose,
}: {
  direction: DirectionRow;
  /** The colors the client chose. */
  brandColors: readonly string[];
  renders: Record<string, string>;
  busy: boolean;
  choosing: boolean;
  onChoose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const desktop = direction.screenshots.find((path) => path.endsWith("-1280.png"));
  const phone = direction.screenshots.find((path) => path.endsWith("-390.png"));
  const label = directionLabels[direction.direction];
  const palette = direction.identity.palette;
  // E57 PR 1: only a direction that holds the chosen colors says "Suas cores" (one drawn before
  // E57 may have moved the hue).
  const chosen =
    palette?.background && holdsBrandColors(brandColors, palette)
      ? yourColors(brandColors, { background: palette.background })
      : [];
  const note = brandNote(direction.direction, brandColors, palette ?? {});
  const colors = Object.values(palette ?? {})
    .filter((value) => /^#[0-9a-f]{6}$/i.test(value))
    .slice(0, 5);

  return (
    // A column, so the buttons line up at the bottom whatever each note's length.
    <li className="flex flex-col gap-4 rounded-xl border border-input bg-card p-4">
      <div className="relative">
        <Shot
          url={desktop && renders[desktop]}
          alt={`Direção ${label}, no computador`}
          className="aspect-[1280/800]"
        />
        {phone && (
          <Shot
            url={renders[phone]}
            alt={`Direção ${label}, no celular`}
            className="absolute right-2 -bottom-3 aspect-[390/844] w-[26%] shadow-lg"
          />
        )}
      </div>
      <div className="grid gap-1 pt-2">
        <h3 className="text-[1.125rem] font-semibold">{label}</h3>
        <p className="text-sm text-ink-soft">{directionNotes[direction.direction]}</p>
      </div>
      {chosen.length > 0 ? (
        <div className="grid gap-2">
          <p id={`cores-${direction.id}`} className="text-sm font-semibold">
            Suas cores
          </p>
          <ul aria-labelledby={`cores-${direction.id}`} className="grid gap-1.5">
            {chosen.map((color) => (
              <li key={color.hex} className="flex items-start gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 rounded-full border border-border"
                  style={{ backgroundColor: color.hex }}
                />
                <span className="grid">
                  <span className="font-mono text-[0.8125rem]">{color.hex}</span>
                  {color.note && <span className="text-ink-soft">{color.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        colors.length > 0 && (
          <div className="grid gap-1.5">
            <div className="flex gap-1.5" aria-hidden="true">
              {colors.map((color) => (
                <span
                  key={color}
                  className="size-5 rounded-full border border-border"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            {note && <p className="text-sm text-ink-soft">{note}</p>}
          </div>
        )
      )}
      {confirming ? (
        <div className="mt-auto grid gap-2">
          <p className="text-sm">Escolher “{label}”? A identidade fica fixa depois disso.</p>
          <div className="flex gap-2">
            <Button aria-busy={choosing || undefined} size="lg" disabled={busy} onClick={onChoose}>
              {choosing ? "Escolhendo…" : "Sim, escolher"}
            </Button>
            <Button size="lg" variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
              Voltar
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" disabled={busy} onClick={() => setConfirming(true)} className="mt-auto">
          Escolher esta
        </Button>
      )}
    </li>
  );
}

function Shot({ url, alt, className }: { url?: string | false; alt: string; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-table", className)}>
      {url ? (
        // biome-ignore lint/performance/noImgElement: a short-lived signed address of a private file
        <img src={url} alt={alt} className="size-full object-cover object-top" />
      ) : (
        <span className="sr-only">{alt}</span>
      )}
    </div>
  );
}

/**
 * E50: "O site é seu" only after the guarantee days from the payment. During them, the copy's
 * button is shown off, with the day it opens; the Essencial plan has no copy (said in one
 * sentence, no promise of another plan).
 */
function Ownership({
  withdrawal,
  disabled,
  onDownload,
}: {
  withdrawal: WithdrawalInfo;
  disabled: boolean;
  onDownload: () => void;
}) {
  const state = ownership(withdrawal.plan, withdrawal.paidAt);
  if (state.kind === "not-paid") return null;
  const day = brazilDate(state.ownedFrom);
  if (state.kind === "no-copy") {
    return (
      <div id="baixar" className="grid scroll-mt-6 gap-1.5">
        <p className="font-semibold">
          {state.owned ? "O site é seu." : `O site passa a ser seu em ${day}.`}
        </p>
        <p className="text-sm text-ink-soft">
          O plano {planOf(withdrawal.plan ?? pricing.defaultPlan).name} não inclui a cópia do site
          para baixar.
        </p>
      </div>
    );
  }
  const waiting = state.kind === "waiting";
  return (
    <div id="baixar" className="grid scroll-mt-6 gap-2">
      <p className="font-semibold">
        {waiting ? `O site passa a ser seu em ${day}.` : "O site é seu."}
      </p>
      <Button
        variant="outline"
        size="lg"
        className="justify-self-start"
        disabled={disabled || waiting}
        aria-describedby="baixar-nota"
        onClick={onDownload}
      >
        Baixar o site (.zip)
      </Button>
      <p id="baixar-nota" className="text-sm text-ink-soft">
        {waiting
          ? `A cópia fica disponível a partir de ${day}, depois dos ${pricing.guaranteeDays} dias de garantia. Até lá, você ainda pode desistir da compra.`
          : "Guarde ou hospede onde quiser."}
      </p>
    </div>
  );
}
