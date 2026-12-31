import {
  isAiCeilingMessage,
  isClientFix,
  REVIEW_INCIDENT_MESSAGE,
} from "@brotasites/schema/job-error";
import { formSteps12, knownSteps } from "@brotasites/schema/v1.2";
import { limits } from "@/config/limits";
import { type PlanId, planOf, pricing } from "@/config/pricing";
import { ownership } from "@/lib/ownership";
import { infoFor, statusText } from "./site-status";
import { SITES_DOMAIN } from "./site-url";

// "Meus sites" (/meus-sites; the dashboard of E16, renamed in E26): the person's sites, each
// card with its status, what it needs and its one action, the account's own notices, and the
// in-site notices. Pure functions over what the server reads with the person's session; the
// page only renders them.

export interface DashboardSite {
  id: string;
  name: string;
  status: string;
  subdomain: string | null;
  statusMessage: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  publishedAt: string | null;
  /** The form steps already answered (drafts). */
  completed: string[];
  /** The first time the 3 directions were ready and the site was built (site_events). */
  directionsReadyAt: string | null;
  builtAt: string | null;
  /** The person's last action on the site and a later date the team set (E24 cleanup). */
  lastActivityAt?: string | null;
  keepUntil?: string | null;
  /** E50: the plan of the paid publication (null before paying). */
  plan?: PlanId | null;
  /** E50: when the publication was paid (the site is the client's 7 days later). */
  paidAt?: string | null;
  /** E67: the team's own site, or a courtesy: no payment, no deadline and no deletion. */
  free?: boolean;
}

const ZONE = "America/Sao_Paulo";

/** The calendar day of an instant in Brazil (São Paulo), as [year, month 1-12, day]. */
export function brazilDay(instant: Date): [number, number, number] {
  const text = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
  const [year, month, day] = text.split("-").map(Number) as [number, number, number];
  return [year, month, day];
}

const dayNumber = ([year, month, day]: [number, number, number]) =>
  Math.round(Date.UTC(year, month - 1, day) / 86_400_000);

/** "05/11/2027". */
export function formatDay([year, month, day]: [number, number, number]): string {
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/** The day a number of months later; the 31st becomes the month's last day when it is shorter. */
export function addMonths(
  [year, month, day]: [number, number, number],
  months: number,
): [number, number, number] {
  const index = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  return [nextYear, nextMonth, Math.min(day, lastDay)];
}

export interface Included {
  /** Hosting included until this day (the plan's hostingMonths after publishing), "dd/mm/aaaa". */
  hostingUntil: string;
  hostingEnded: boolean;
  /** Days left of the changes included after publishing (the plan's adjustments). */
  adjustmentDaysLeft: number;
  /** The last of those days, "dd/mm/aaaa". */
  adjustmentsUntil: string;
}

/**
 * What publishing included with the site's plan (E50), counted in Brazil's calendar days; null
 * before publishing. Changes run for the plan's days (Essencial 7, Completo 30) or months
 * (Premium 12), from the publishing day.
 */
export function includedWindow(
  publishedAt: string | null,
  plan: PlanId = pricing.defaultPlan,
  now: Date = new Date(),
): Included | null {
  if (!publishedAt) return null;
  const published = new Date(publishedAt);
  if (Number.isNaN(published.getTime())) return null;
  const terms = planOf(plan);
  const start = brazilDay(published);
  const today = dayNumber(brazilDay(now));
  const until = addMonths(start, terms.hostingMonths);
  const { days, months } = terms.adjustments;
  const changesUntil = months
    ? dayNumber(addMonths(start, months))
    : dayNumber(start) + (days ?? 0);
  return {
    hostingUntil: formatDay(until),
    hostingEnded: today > dayNumber(until),
    adjustmentsUntil: formatDay(brazilDay(new Date(changesUntil * 86_400_000 + 43_200_000))),
    adjustmentDaysLeft: Math.max(0, changesUntil - Math.max(today, dayNumber(start))),
  };
}

/** The public address of a published site ("padaria-do-ze.<BASE_DOMAIN>"). */
export function liveAddress(subdomain: string | null): string | null {
  return subdomain ? `${subdomain}.${SITES_DOMAIN}` : null;
}

/**
 * The first form step still unanswered: where "Continuar" opens a draft. With the 5 steps
 * answered but not sent yet, the last one, where the answers are sent. Old slugs of the former
 * 7-step form ("direcao", "endereco") are ignored.
 */
export function resumeStep(completed: readonly string[]): {
  slug: string;
  title: string;
  number: number;
} {
  const known = knownSteps(completed);
  const index = formSteps12.findIndex((item) => !known.includes(item.slug));
  const at = index === -1 ? formSteps12.length - 1 : index;
  const step = formSteps12[at] ?? formSteps12[0];
  return { slug: step.slug, title: step.title, number: at + 1 };
}

/** "passo 2 de 5 (Marca e sensação)". */
export function resumeLabel(completed: readonly string[]): string {
  const step = resumeStep(completed);
  return `passo ${step.number} de ${formSteps12.length} (${step.title})`;
}

const siteHref = (id: string) => `/meus-sites/${id}`;

/** The one button for the site's moment. */
export function siteAction(site: DashboardSite): { label: string; href: string } {
  switch (site.status) {
    case "draft":
      return { label: "Continuar", href: `/criar/${site.id}/${resumeStep(site.completed).slug}` };
    case "awaiting_direction_choice":
      return { label: "Escolher direção", href: siteHref(site.id) };
    case "awaiting_approval":
      return { label: "Publicar", href: `${siteHref(site.id)}/publicar` };
    case "grace":
      // E54: the hosting ended; renewing keeps the site online.
      return { label: "Renovar", href: `${siteHref(site.id)}#renovacao` };
    case "live":
      // E50: the copy only once the site is the client's, in a plan with a copy.
      return ownership(site.plan, site.paidAt, undefined, site.free).kind === "ready"
        ? { label: "Baixar o site", href: `${siteHref(site.id)}#baixar` }
        : { label: "Abrir", href: siteHref(site.id) };
    default:
      // One label for "the site's page" (E29), when there is nothing more specific to do.
      return { label: "Abrir", href: siteHref(site.id) };
  }
}

// The idle cleanup (E24) -----------------------------------------------------------------------

/**
 * Statuses where an unpaid site waits on the person: only these are ever deleted for being idle.
 * Generating, building and in review wait on us; paid, live, suspended and grace never go.
 */
export const IDLE_STATUSES = [
  "draft",
  "awaiting_direction_choice",
  "awaiting_approval",
  "needs_attention",
] as const;

/**
 * When an idle site would be deleted: idleDays after the person's last action, or later if the
 * team extended it. Null when the rule does not apply (wrong status, no date: in doubt, never).
 * The database applies the same rule (private.idle_deadline, private.idle_candidate).
 */
export function idleDeadline(
  site: Pick<DashboardSite, "status" | "lastActivityAt" | "keepUntil" | "free">,
  idleDays: number = limits.idleDaysBeforeDeletion,
): Date | null {
  if (site.free) return null;
  if (!(IDLE_STATUSES as readonly string[]).includes(site.status) || !site.lastActivityAt) {
    return null;
  }
  const last = new Date(site.lastActivityAt);
  if (Number.isNaN(last.getTime())) return null;
  const deadline = new Date(last.getTime() + idleDays * 86_400_000);
  const keep = site.keepUntil ? new Date(site.keepUntil) : null;
  return keep && !Number.isNaN(keep.getTime()) && keep > deadline ? keep : deadline;
}

/** Whole days left before the deletion, counted in Brazil's calendar (0 = today). */
export function daysUntil(deadline: Date, now: Date = new Date()): number {
  return Math.max(0, dayNumber(brazilDay(deadline)) - dayNumber(brazilDay(now)));
}

export interface Milestone {
  label: string;
  at: string;
}

/** The milestones that already happened, oldest first. */
export function milestones(site: DashboardSite): Milestone[] {
  const all: [string, string | null][] = [
    ["Criado", site.createdAt],
    ["Direções prontas", site.directionsReadyAt],
    ["Em revisão", site.builtAt],
    ["Aprovado", site.approvedAt],
    ["Publicado", site.publishedAt],
  ];
  return all
    .filter((item): item is [string, string] => Boolean(item[1]))
    .map(([label, at]) => ({ label, at }));
}

/** "29/10/2026", in Brazil's calendar. */
export function formatDate(at: string): string {
  return formatDay(brazilDay(new Date(at)));
}

// Each site's card (E26: what needs the person lives in its site's card) ----------------------

/** Lower comes first: sites waiting on the person go up, most urgent first. */
const urgency: Record<string, number> = {
  needs_attention: 1,
  failed: 1,
  grace: 2,
  awaiting_direction_choice: 3,
  awaiting_approval: 4,
  draft: 5,
};

export type BadgeTone = "your-turn" | "working" | "live" | "problem" | "quiet";

export interface SiteCard {
  /** The status as a badge: a coloured dot and a short label (the colour is never alone). */
  badge: { label: string; tone: BadgeTone };
  /** What is missing or what is happening, in one sentence. */
  sentence: string;
  /** The card's one main action. */
  action: { label: string; href: string };
  /** Waiting on the person: the card is highlighted (a side border and the badge). */
  yourTurn: boolean;
}

/** E56 PR 3: the review cascade's incident: the team finishes the site, nothing for the client. */
export function isFinishing(status: string, statusMessage: string | null | undefined): boolean {
  return status === "needs_attention" && statusMessage === REVIEW_INCIDENT_MESSAGE;
}

function badgeFor(status: string, statusMessage?: string | null): SiteCard["badge"] {
  const info = infoFor(status);
  if (isFinishing(status, statusMessage)) return { label: "Finalizando", tone: "working" };
  // E64: something in the client's own answers; only they can change it.
  if (status === "needs_attention" && isClientFix(statusMessage))
    return { label: "Sua vez", tone: "your-turn" };
  if (status === "needs_attention" || status === "failed") {
    return { label: "Precisa de atenção", tone: "problem" };
  }
  if (info.yourTurn) return { label: "Sua vez", tone: "your-turn" };
  if (status === "publishing") return { label: "Publicando", tone: "working" };
  if (info.busy && isAiCeilingMessage(statusMessage)) return { label: "Na fila", tone: "quiet" };
  if (info.busy) return { label: "Gerando", tone: "working" };
  if (status === "live") return { label: "No ar", tone: "live" };
  if (status === "suspended") return { label: "Suspenso", tone: "problem" };
  return { label: info.label, tone: "quiet" };
}

/** Everything a site's card shows above its details. Texts come from lib/site-status.ts. */
export function siteCard(site: DashboardSite): SiteCard {
  const info = infoFor(site.status);
  const badge = badgeFor(site.status, site.statusMessage);
  const sentence =
    site.status === "draft"
      ? `Continue de onde parou: ${resumeLabel(site.completed)}.`
      : site.status === "awaiting_direction_choice"
        ? "Escolha uma das 3 direções."
        : (site.status === "needs_attention" ||
              site.status === "failed" ||
              isAiCeilingMessage(site.statusMessage)) &&
            site.statusMessage
          ? site.statusMessage
          : statusText(site.status, site.free);
  const action =
    site.status === "needs_attention" || site.status === "failed"
      ? { label: "Abrir", href: siteHref(site.id) }
      : siteAction(site);
  return {
    badge,
    sentence,
    action,
    yourTurn: info.yourTurn || badge.tone === "problem" || badge.tone === "your-turn",
  };
}

/** The sites, waiting on the person first (most urgent first), then the newest changes. */
export function sortSites(sites: readonly DashboardSite[]): DashboardSite[] {
  return [...sites].sort(
    (a, b) =>
      (urgency[a.status] ?? 99) - (urgency[b.status] ?? 99) ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
}

export interface AccountNotice {
  key: "email" | "profile";
  title: string;
  text: string;
  href?: string;
  cta?: string;
}

/**
 * The account's own notices, shown as a quiet band above the list only when there is one
 * (no "Tudo em dia"): confirming the email and completing the profile.
 */
export function accountNotices(input: {
  emailConfirmed: boolean;
  fullName: string;
}): AccountNotice[] {
  const notices: AccountNotice[] = [];
  if (!input.emailConfirmed) {
    notices.push({
      key: "email",
      title: "Confirme o seu e-mail",
      text: "Para ver as 3 direções e para pagar, toque no link que enviamos.",
    });
  }
  if (!input.fullName.trim()) {
    notices.push({
      key: "profile",
      title: "Complete o seu perfil",
      text: "Diga como podemos chamar você. O WhatsApp é opcional.",
      href: "/conta#dados",
      cta: "Completar perfil",
    });
  }
  return notices;
}

// Notices ------------------------------------------------------------------------------------------

export type NoticeKind =
  | "directions_ready"
  | "site_ready_for_approval"
  | "changes_requested"
  | "site_published"
  | "site_suspended"
  | "site_suspension_lifted"
  | "email_confirmed"
  | "site_deletion_warning"
  | "domain_active"
  | "domain_failed"
  // E42
  | "site_taken_offline"
  | "site_back_online"
  | "site_deletion_scheduled"
  | "site_deletion_cancelled"
  | "site_deleted"
  | "team_owner_took_offline"
  | "team_owner_requested_deletion"
  // E51 part 4
  | "domain_renewal_due"
  | "domain_expired"
  // E43
  | "withdrawal_received"
  | "refund_done"
  | "team_withdrawal_requested"
  // E53 PR 4
  | "team_payment_refunded"
  | "team_payment_disputed"
  | "team_dispute_closed"
  // E54
  | "renewal_due"
  | "site_in_grace"
  | "site_offline_unpaid"
  | "site_renewed"
  // E55
  | "renewal_withdrawal_received"
  | "team_renewal_withdrawal_requested";

export interface Notice {
  id: string;
  kind: NoticeKind;
  siteId: string | null;
  createdAt: string;
  readAt: string | null;
  /** For a deletion warning: the days left when it was made. */
  daysLeft?: number | null;
}

const noticeTexts: Record<NoticeKind, (site: string, daysLeft?: number | null) => string> = {
  directions_ready: (site) => `As 3 direções de ${site} estão prontas.`,
  site_ready_for_approval: (site) => `${site} está pronto para você conferir.`,
  changes_requested: (site) => `Nossa equipe pediu ajustes em ${site}. Estamos montando de novo.`,
  site_published: (site) => `${site} está no ar.`,
  site_suspended: (site) => `${site} foi suspenso. Veja os motivos na página do site.`,
  site_suspension_lifted: (site) => `A suspensão de ${site} foi retirada.`,
  email_confirmed: () => "Seu e-mail foi confirmado.",
  site_deletion_warning: (site, daysLeft) =>
    (daysLeft ?? 0) <= 1
      ? `${site} será apagado amanhã se não houver novidades.`
      : `${site} será apagado em ${daysLeft} dias se não houver novidades.`,
  domain_active: (site) => `O domínio de ${site} está no ar.`,
  domain_failed: (site) =>
    `O domínio de ${site} não pôde ser ligado. Escolha outro nome na página do site.`,
  site_taken_offline: (site) => `${site} saiu do ar.`,
  site_back_online: (site) => `${site} voltou ao ar.`,
  site_deletion_scheduled: (site) =>
    `${site} saiu do ar e será excluído no prazo. Dá para cancelar até lá.`,
  site_deletion_cancelled: (site) =>
    `A exclusão de ${site} foi cancelada. Ele continua fora do ar.`,
  // The site is gone with its name: the notice keeps no site.
  site_deleted: () => "Um site seu foi excluído, como pedido. As cobranças ficam guardadas.",
  team_owner_took_offline: (site) => `Equipe: o cliente tirou ${site} do ar.`,
  team_owner_requested_deletion: (site) => `Equipe: o cliente pediu para excluir ${site}.`,
  // E51 part 4: the client has to act (renew the hosting) or the domain goes.
  domain_renewal_due: (site, daysLeft) =>
    `O domínio de ${site} vence em ${daysLeft ?? 0} dias. Renove a hospedagem do site para mantê-lo.`,
  domain_expired: (site) =>
    `O domínio de ${site} não foi renovado e foi liberado. O site segue no endereço do BrotaSites.`,
  withdrawal_received: (site) =>
    `Recebemos sua desistência de ${site}. O site saiu do ar e o valor pago será devolvido.`,
  refund_done: (site) => `Devolvemos o valor pago por ${site}.`,
  team_withdrawal_requested: (site) =>
    `Equipe: o cliente desistiu de ${site}. Devolva o valor agora.`,
  team_payment_refunded: (site) =>
    `Equipe: o pagamento de ${site} foi reembolsado no painel da Stripe. O site segue como estava.`,
  team_payment_disputed: (site) => `Equipe: o pagamento de ${site} foi contestado na Stripe.`,
  team_dispute_closed: (site) => `Equipe: a contestação do pagamento de ${site} terminou.`,
  // E54: the yearly renewal, on the dashboard only (no email, owner's rule of 2026-12-01).
  renewal_due: (site, daysLeft) =>
    `A hospedagem de ${site} termina ${(daysLeft ?? 0) <= 1 ? "amanhã" : `em ${daysLeft} dias`}. Renove para o site continuar no ar.`,
  site_in_grace: (site) =>
    `A hospedagem de ${site} terminou. O site fica no ar por mais ${limits.renewal.graceDays} dias para você renovar ou baixar uma cópia.`,
  site_offline_unpaid: (site) =>
    `${site} saiu do ar porque a hospedagem não foi renovada. Veja na página do site o que ainda dá para fazer.`,
  site_renewed: (site) => `A renovação de ${site} foi confirmada. O site está no ar.`,
  // E55: withdrawing from a renewal; the site stays online.
  renewal_withdrawal_received: (site) =>
    `Recebemos sua desistência da renovação de ${site}. O valor pago será devolvido.`,
  team_renewal_withdrawal_requested: (site) =>
    `Equipe: o cliente desistiu da renovação de ${site}. Devolva o valor agora.`,
};

/** The pt-BR sentence of a notice; the site's name is plain text (rendered escaped). */
export function noticeText(
  kind: NoticeKind,
  siteName: string | undefined,
  daysLeft?: number | null,
): string {
  return (noticeTexts[kind] ?? (() => "Novidade na sua conta."))(siteName || "Seu site", daysLeft);
}

/** Where a notice leads. */
export function noticeHref(notice: Pick<Notice, "kind" | "siteId">): string {
  if (
    notice.siteId &&
    ["domain_active", "domain_failed", "domain_renewal_due", "domain_expired"].includes(notice.kind)
  ) {
    return `${siteHref(notice.siteId)}#dominio`;
  }
  if (
    notice.siteId &&
    [
      "renewal_due",
      "site_in_grace",
      "site_offline_unpaid",
      "site_renewed",
      "renewal_withdrawal_received",
    ].includes(notice.kind)
  ) {
    return `${siteHref(notice.siteId)}#renovacao`;
  }
  return notice.siteId ? siteHref(notice.siteId) : "/meus-sites";
}
