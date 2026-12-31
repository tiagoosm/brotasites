"use client";

import { AI_CEILING_ERROR, isAiCeilingMessage } from "@brotasites/schema/job-error";
import type { AnySiteConfig } from "@brotasites/schema/v1.3";
import { type EditArea, editAreas, fewFacts } from "@brotasites/schema/v1.3";
import { CreditCard, Download, Globe, History, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ActionError } from "@/components/action-error";
import { DiscardSite } from "@/components/dashboard/discard-site";
import { canWithdraw, ManageSite } from "@/components/dashboard/manage-site";
import { RenewalSection } from "@/components/dashboard/renewal-section";
import { type Area, type AreaId, Areas } from "@/components/dashboard/site/areas";
import { Directions } from "@/components/dashboard/site/directions";
import { EditCards } from "@/components/dashboard/site/edit-cards";
import { Ownership } from "@/components/dashboard/site/ownership";
import { SiteTop } from "@/components/dashboard/site/top";
import { DomainSection } from "@/components/domains/managed-domain";
import { Loading, Notice } from "@/components/shared/page-state";
import { Tip } from "@/components/shared/tip";
import { Button } from "@/components/ui/button";
import { planOf, pricing } from "@/config/pricing";
import { CONTACT_EMAIL } from "@/content/contact";
import { useRequiredAccount } from "@/lib/account";
import { chosenPlan } from "@/lib/chosen-plan";
import { includedWindow, isFinishing } from "@/lib/dashboard";
import { pendingLabel } from "@/lib/site-edits";
import { canDiscard, infoFor } from "@/lib/site-status";
import { type TopAction, topOf } from "@/lib/site-top";
import {
  approveSite,
  type DirectionRow,
  type DirectionsQuota,
  type EventRow,
  loadBuiltConfig,
  loadCourtesy,
  loadDirection,
  loadDirections,
  loadDirectionsQuota,
  loadEvents,
  loadLatestJob,
  loadSite,
  loadWithdrawal,
  manageSite,
  previewUrl,
  renderUrls,
  requestRebuild,
  retryJob,
  SiteActionError,
  type SiteWithDraft,
  type WithdrawalInfo,
} from "@/lib/sites";
import { isStuck, type JobState } from "@/lib/stuck-job";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { useTeam } from "@/lib/use-team";

// One site of the account (E59 PR 5): where it is and the one main action on top, then the areas
// (edit, domain, plan, history), then what is final, folded. It refreshes on its own while the
// system works; nothing here waits on a loading screen.

const POLL_MS = 4000;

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
  /** E67: published by the team's courtesy. */
  courtesy: boolean;
  /** The chosen look's picture. */
  thumb?: string;
  /** The last build, for the words the site shows now. */
  config: AnySiteConfig | null;
}

const PUBLISHED = ["live", "grace", "offline", "suspended"];
/** Published at least once: a new version of it is being made or checked. */
const wasPublished = (site: SiteWithDraft) =>
  PUBLISHED.includes(site.status) || Boolean(site.published_at);

/** Where an address like /meus-sites/<id>#dominio lands (notices, the dashboard's cards). */
function placeOf(hash: string): { area: AreaId; edit?: EditArea } | null {
  const id = hash.replace("#", "");
  if (id === "dominio" || id === "historico") return { area: id };
  if (id === "renovacao" || id === "baixar" || id === "plano") return { area: "plano" };
  if (id === "ajustes" || id === "editar") return { area: "editar" };
  const edit = editAreas.find((area) => id === `editar-${area}`);
  return edit ? { area: "editar", edit } : null;
}

export function SiteDashboard({ siteId }: { siteId: string }) {
  const router = useRouter();
  const account = useRequiredAccount();
  // Back from paying a renewal: the area that says how it went.
  const returned = useSearchParams().get("volta") !== null;
  const team = useTeam();
  const [view, setView] = useState<View | null | "missing" | "failed">(null);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // E42: what "Gerenciar o site" just did, announced once.
  const [done, setDone] = useState<string | null>(null);
  const [area, setArea] = useState<AreaId>(returned ? "plano" : "editar");
  const [editing, setEditing] = useState<EditArea | null>(null);
  const [canRenew, setCanRenew] = useState(false);

  // Only the last reading counts: an older one arriving late would undo what was saved since.
  const reading = useRef(0);
  const load = useCallback(async () => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    reading.current += 1;
    const mine = reading.current;
    try {
      const site = await loadSite(supabase, siteId);
      if (!site) {
        setView("missing");
        return;
      }
      const choosing = site.status === "awaiting_direction_choice";
      const chosen = site.approved_direction;
      const [events, directions, renders, quota, job, withdrawal, look, config, courtesy] =
        await Promise.all([
          loadEvents(supabase, siteId),
          choosing ? loadDirections(supabase, siteId, site.round) : Promise.resolve([]),
          choosing || chosen ? renderUrls(siteId) : Promise.resolve({}),
          choosing ? loadDirectionsQuota(supabase, siteId) : Promise.resolve(null),
          infoFor(site.status).busy ? loadLatestJob(supabase, siteId) : Promise.resolve(null),
          wasPublished(site)
            ? loadWithdrawal(supabase, siteId, pricing.guaranteeDays).catch(() => null)
            : Promise.resolve(null),
          // The picture and the site's own words help; the page works without them.
          chosen ? loadDirection(supabase, chosen).catch(() => null) : Promise.resolve(null),
          chosen ? loadBuiltConfig(supabase, siteId).catch(() => null) : Promise.resolve(null),
          wasPublished(site) ? loadCourtesy(supabase, siteId) : Promise.resolve(false),
        ]);
      if (mine !== reading.current) return;
      const shot = look?.screenshots.find((path) => path.endsWith("-1280.png"));
      setView((current) => {
        const before = typeof current === "object" && current ? current : null;
        return {
          site,
          events,
          directions,
          quota,
          job,
          withdrawal,
          config,
          courtesy,
          // An address already signed stays, so the image does not flash on each refresh.
          thumb:
            before?.site.approved_direction === chosen && before?.thumb
              ? before.thumb
              : shot && (renders as Record<string, string>)[shot],
          renders: { ...before?.renders, ...renders },
        };
      });
    } catch {
      setView((current) => (typeof current === "object" && current ? current : "failed"));
    }
  }, [siteId]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = typeof view === "object" && view !== null ? view : null;
  const busy = open !== null && infoFor(open.site.status).busy;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [busy, load]);

  const goTo = useCallback((hash: string) => {
    const place = placeOf(hash);
    if (place) {
      setArea(place.area);
      if (place.edit) setEditing(place.edit);
    }
    // After the area shows, or the element would have no place on the page yet.
    requestAnimationFrame(() =>
      (
        document.getElementById(hash.replace("#", "")) ??
        (place && document.getElementById(`area-${place.area}`))
      )?.scrollIntoView({ block: "start" }),
    );
  }, []);
  const ready = open !== null;
  useEffect(() => {
    if (!ready) return;
    const follow = () => window.location.hash && goTo(window.location.hash);
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [ready, goTo]);

  async function act(name: string, run: () => Promise<void>) {
    setActing(name);
    setError(null);
    setDone(null);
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

  if (view === null || account.status !== "signed-in") return <Loading />;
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

  const { site, directions, events, renders, quota, job, withdrawal, config, thumb } = view;
  // E67: the team's own site, or a courtesy: no payment, no plan and no deadline.
  const free = team || view.courtesy;
  // Nothing was paid here: no plan, no renewal, no domain of a plan and nothing to withdraw.
  const unpaid = free && !withdrawal?.paidAt;
  const supabase = getBrowserSupabase();
  const name = site.draft.business?.name || "Site sem nome";
  const published = wasPublished(site);
  const pending = site.draft.edits?.pending ?? [];
  // a site waiting for the account's AI ceiling is not stuck, and its card says so.
  const waiting = isAiCeilingMessage(site.status_message);
  const stuck = busy && isStuck(job && waiting ? { ...job, error: AI_CEILING_ERROR } : job);
  const finishing = isFinishing(site.status, site.status_message);
  const editable =
    Boolean(site.approved_direction) &&
    !finishing &&
    ["awaiting_approval", "needs_attention", "live"].includes(site.status);
  const top = topOf({
    site,
    completed: site.completed,
    pending: pending.length,
    paid: published && !withdrawal?.request,
    canRenew: canRenew && !unpaid,
    free,
  });
  const address = top.address?.replace("https://", "") ?? null;

  const rebuild = () =>
    act("rebuild", async () => {
      if (supabase) await requestRebuild(supabase, site.id);
    });
  const download = () =>
    act("export", async () => {
      const response = await fetch(`/api/sites/${site.id}/export`);
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        throw new SiteActionError(body.error ?? "O download não está disponível agora.");
      }
      window.location.assign(body.url);
    });
  function onAct(kind: Exclude<TopAction["kind"], "link">) {
    if (kind === "rebuild") return void rebuild();
    if (kind === "online") {
      return void act("online", async () => {
        await manageSite(site.id, "online");
        setDone("O site voltou ao ar.");
      });
    }
    void act("approve", async () => {
      const result = await approveSite(site.id, withdrawal?.plan ?? chosenPlan());
      if (result.paymentId) router.push(`/meus-sites/${site.id}/pagamento?p=${result.paymentId}`);
    });
  }

  const history = (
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
  );

  const areas: Area[] = [
    {
      id: "editar",
      name: "Editar",
      icon: Pencil,
      content: editable ? (
        <div className="grid gap-5">
          {!editing && (
            <EditNotes
              site={site}
              plan={withdrawal?.plan}
              paidAt={withdrawal?.paidAt}
              published={published && !free}
              onOpen={setEditing}
            />
          )}
          <EditCards
            site={site}
            account={{ userId: account.userId, email: account.email }}
            config={config}
            open={editing}
            onOpen={setEditing}
            onSaved={(draft) => {
              // Shown before the reading below, which may fail: no later panel saves over it.
              setView((current) =>
                typeof current === "object" && current
                  ? { ...current, site: { ...current.site, draft } }
                  : current,
              );
              void load();
            }}
          />
        </div>
      ) : (
        <p className="text-[0.9375rem] text-ink-soft">{whyClosed(site.status, finishing)}</p>
      ),
    },
    {
      id: "dominio",
      name: "Domínio",
      icon: Globe,
      content: published ? (
        unpaid ? (
          <p className="text-[0.9375rem]">
            {address ? (
              <>
                O site fica em <strong className="break-all">{address}</strong>.
              </>
            ) : (
              "O endereço aparece aqui quando o site estiver no ar."
            )}
          </p>
        ) : (
          <DomainSection siteId={site.id} siteAddress={address} />
        )
      ) : (
        <Later siteId={site.id} status={site.status} free={unpaid}>
          {site.subdomain && !unpaid
            ? "O endereço já está escolhido. O domínio do plano aparece aqui depois de publicar."
            : site.subdomain
              ? "O endereço já está escolhido."
              : "Você escolhe o endereço ao publicar."}
        </Later>
      ),
    },
    {
      id: "plano",
      name: unpaid ? "Cópia do site" : "Plano e renovação",
      icon: unpaid ? Download : CreditCard,
      content: published ? (
        <div className="grid gap-5">
          {withdrawal && !withdrawal.request && !unpaid && (
            // E54: the yearly renewal; in grace it comes before the copy, which is the way out.
            // Offline by the owner or the team, or suspended, only withdrawing from the last
            // renewal stays (E55): the right does not depend on the site being online.
            <Suspense>
              <RenewalSection
                siteId={site.id}
                siteStatus={site.status}
                onRenewed={load}
                onCanRenew={setCanRenew}
                withdrawalOnly={
                  site.status === "suspended" ||
                  (site.status === "offline" && site.offline_by !== "system")
                }
              />
            </Suspense>
          )}
          {withdrawal && !withdrawal.request && site.status !== "suspended" && (
            <Ownership
              withdrawal={withdrawal}
              free={free}
              disabled={acting !== null}
              onDownload={download}
            />
          )}
          {(!withdrawal || withdrawal.request) && (
            <p className="text-[0.9375rem] text-ink-soft">Nenhum plano ativo neste site.</p>
          )}
        </div>
      ) : (
        <Later siteId={site.id} status={site.status} free={unpaid}>
          {unpaid
            ? "A cópia do site aparece aqui depois de publicar."
            : "Você escolhe o plano e paga uma vez só, ao publicar."}
        </Later>
      ),
    },
    { id: "historico", name: "Histórico", icon: History, content: history },
  ];

  return (
    <div className="grid gap-8">
      <SiteTop
        name={name}
        top={top}
        thumb={thumb}
        preview={
          ["awaiting_approval", "publishing"].includes(site.status) ? previewUrl(site) : null
        }
        acting={acting}
        disabled={acting !== null}
        onAct={onAct}
        onGo={goTo}
      />

      <ActionError text={error} className="text-[0.9375rem] font-semibold" />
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
            size="lg"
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

      {site.status === "awaiting_direction_choice" && (
        <Directions
          site={site}
          directions={directions}
          renders={renders}
          quota={quota}
          acting={acting}
          act={act}
        />
      )}

      {site.approved_direction ? (
        <Areas areas={areas} open={area} onOpen={setArea} />
      ) : (
        events.length > 0 && (
          <Fold title="Histórico" open>
            {history}
          </Fold>
        )
      )}

      {(site.status === "suspended"
        ? // Only the withdrawal stays: the right does not depend on the team's measures.
          canWithdraw(withdrawal) || withdrawal?.request
        : PUBLISHED.includes(site.status)) &&
        site.subdomain && (
          <Fold
            title={
              site.status === "suspended"
                ? "Desistir da compra"
                : unpaid
                  ? "Tirar do ar ou excluir"
                  : "Tirar do ar, desistir ou excluir"
            }
            open={Boolean(
              site.delete_after ||
                withdrawal?.request ||
                (site.status === "offline" && site.offline_by === "admin"),
            )}
          >
            <ManageSite
              site={site}
              withdrawal={withdrawal}
              free={free}
              address={address ?? site.subdomain}
              busy={acting !== null}
              onDownload={download}
              onChanged={async (message) => {
                setDone(message);
                await load();
              }}
            />
          </Fold>
        )}
      {published && !PUBLISHED.includes(site.status) && (
        <Fold title={unpaid ? "Tirar do ar ou excluir" : "Tirar do ar, desistir ou excluir"}>
          <p className="text-[0.9375rem] text-ink-soft">
            Isso volta a aparecer aqui quando você publicar a nova versão.
            {!unpaid &&
              CONTACT_EMAIL &&
              ` Se quiser desistir da compra antes, escreva para ${CONTACT_EMAIL}.`}
          </p>
        </Fold>
      )}
      {canDiscard(site.status) && !published && (
        <Fold title="Descartar este site">
          <DiscardSite siteId={site.id} siteName={name} busy={acting !== null} working={busy} />
        </Fold>
      )}

      {editable && !editing && pending.length > 0 && site.status !== "needs_attention" && (
        <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border bg-paper px-5 py-4 sm:-mx-8 sm:px-8">
          <p role="status" className="font-semibold">
            {pendingLabel(pending.length)}
          </p>
          <Button
            type="button"
            size="lg"
            aria-busy={acting === "rebuild" || undefined}
            disabled={acting !== null}
            onClick={() => void rebuild()}
          >
            {acting === "rebuild" ? "Pedindo…" : "Atualizar meu site"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Why there is nothing to change now, and when there will be. */
function whyClosed(status: string, finishing: boolean): string {
  if (finishing)
    return "Nossa equipe está finalizando o site. Você pode mudar assim que ele voltar.";
  if (status === "publishing")
    return "Estamos publicando. Você pode mudar assim que o site entrar no ar.";
  if (infoFor(status).busy)
    return "Estamos montando o site. Você pode mudar assim que ele ficar pronto.";
  if (status === "grace") return "Renove a hospedagem para voltar a mudar o site.";
  return "Dá para mudar o site quando ele estiver no ar.";
}

/** Until when changes are included, and what would make the site better (E41). */
function EditNotes({
  site,
  plan,
  paidAt,
  published,
  onOpen,
}: {
  site: SiteWithDraft;
  paidAt: string | null | undefined;
  plan: WithdrawalInfo["plan"] | undefined;
  published: boolean;
  onOpen: (area: EditArea) => void;
}) {
  const included = published
    ? // From the payment: publishing a change does not start the period again.
      includedWindow(paidAt ?? site.published_at ?? null, plan ?? pricing.defaultPlan)
    : null;
  const few = fewFacts(site.draft.business ?? {});
  const noPhotos = (site.draft.content?.photos ?? []).length === 0;
  const link = (text: string, area: EditArea) => (
    <button
      type="button"
      onClick={() => onOpen(area)}
      className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
    >
      {text}
    </button>
  );
  return (
    <>
      {included && (
        <p className="text-[0.9375rem] text-ink-soft">
          {included.adjustmentDaysLeft > 0
            ? `Mudanças incluídas no plano ${planOf(plan ?? pricing.defaultPlan).name} até ${included.adjustmentsUntil}.`
            : `As mudanças incluídas no plano ${planOf(plan ?? pricing.defaultPlan).name} foram até ${included.adjustmentsUntil}.`}
        </p>
      )}
      {site.status === "awaiting_approval" && !published && (few || noPhotos) && (
        <Tip>
          <p>
            O site fica melhor com {few && link("mais detalhes do negócio", "textos")}
            {few && noPhotos && " e "}
            {noPhotos && link("fotos suas", "fotos")}.
          </p>
        </Tip>
      )}
    </>
  );
}

/** An area that only starts after publishing. */
function Later({
  siteId,
  status,
  free,
  children,
}: {
  siteId: string;
  status: string;
  free: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid justify-items-start gap-3 text-[0.9375rem]">
      <p className="text-ink-soft">{children}</p>
      {status === "awaiting_approval" && (
        <Link
          href={`/meus-sites/${siteId}/publicar`}
          className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
        >
          {free ? "Ver endereço" : "Ver endereço e planos"}
        </Link>
      )}
    </div>
  );
}

/** What is rarely needed or final, closed at the end of the page. */
function Fold({
  title,
  open = false,
  children,
}: {
  title: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="border-t border-line pt-2">
      <summary className="min-h-11 cursor-pointer py-2.5 text-[0.9375rem] font-semibold text-ink-soft">
        {title}
      </summary>
      <div className="pt-4 pb-2">{children}</div>
    </details>
  );
}
