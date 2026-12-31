import { clientFixText, isAiCeilingMessage, isClientFix } from "@brotasites/schema/job-error";
import { isFinishing, resumeStep } from "./dashboard";
import { infoFor, statusText } from "./site-status";
import { SITES_DOMAIN } from "./site-url";
import type { SiteRow } from "./sites";

// E59 PR 5: the top of a site's page. Where the site is, in plain words, its address, and the
// one main action of the moment (docs/product.md, "The site's page").

export type TopAction =
  | { kind: "link"; label: string; href: string }
  /** Buttons that ask the server for something. */
  | { kind: "approve" | "rebuild" | "online"; label: string };

/** The team's button (E67). */
export const COURTESY_LABEL = "Publicar (cortesia da equipe)";

export interface TopInput {
  site: Pick<
    SiteRow,
    | "id"
    | "status"
    | "status_message"
    | "subdomain"
    | "preview_token"
    | "approved_direction"
    | "offline_by"
    | "delete_after"
  >;
  completed: readonly string[];
  /** Saved changes that are not in a built version yet. */
  pending: number;
  /** The publication was paid and not given back: this is not the first version. */
  paid: boolean;
  /** E67: the team's own site, or a courtesy: no payment. */
  free?: boolean;
  /** The yearly renewal is open. */
  canRenew: boolean;
}

export interface Top {
  label: string;
  text: string;
  busy: boolean;
  /** The public address, only while it opens the site. */
  address: string | null;
  action: TopAction | null;
}

function actionOf({ site, completed, pending, paid, free, canRenew }: TopInput): TopAction | null {
  const link = (label: string, href: string): TopAction => ({ kind: "link", label, href });
  switch (site.status) {
    case "draft":
      return link("Continuar respondendo", `/criar/${site.id}/${resumeStep(completed).slug}`);
    case "awaiting_direction_choice":
      return link("Escolher o visual", "#direcoes");
    case "needs_attention":
      if (isFinishing(site.status, site.status_message)) return null;
      return site.approved_direction
        ? { kind: "rebuild", label: "Tentar de novo" }
        : link("Revisar as respostas", `/criar/${site.id}/contato`);
    case "awaiting_approval":
      // Publishing now would leave the waiting changes out: "Atualizar meu site" comes first.
      if (pending > 0) return null;
      if (!site.subdomain) return link("Publicar", `/meus-sites/${site.id}/publicar`);
      if (paid) return { kind: "approve", label: "Publicar as mudanças" };
      return { kind: "approve", label: free ? COURTESY_LABEL : "Aprovar e publicar" };
    case "live":
    case "grace":
      return canRenew ? link("Renovar", "#renovacao") : null;
    case "offline":
      return site.offline_by === "owner" && !site.delete_after
        ? { kind: "online", label: "Recolocar no ar" }
        : null;
    default:
      return null;
  }
}

export function topOf(input: TopInput): Top {
  const { site, pending, paid } = input;
  const info = infoFor(site.status);
  // A new version is made and checked while the published one stays online.
  const online =
    ["live", "grace"].includes(site.status) ||
    (paid && !["offline", "suspended"].includes(site.status));
  const waiting = site.status === "awaiting_approval" && pending > 0;
  const clientFix =
    site.status === "needs_attention" && isClientFix(site.status_message)
      ? clientFixText(site.status_message as string)
      : null;
  const newVersion = site.status === "awaiting_approval" && paid;
  // Nothing is running: the site waits for the account's AI ceiling.
  const queued = info.busy && isAiCeilingMessage(site.status_message);
  return {
    label: queued
      ? "Na fila"
      : isFinishing(site.status, site.status_message)
        ? "Finalizando o seu site"
        : clientFix
          ? "Falta um ajuste seu"
          : newVersion
            ? "Nova versão pronta"
            : info.label,
    text: waiting
      ? "Você mudou algo depois desta versão. Atualize o site antes de publicar."
      : newVersion
        ? "Confira e publique. Até lá, o site no ar continua como está."
        : clientFix || site.status_message || statusText(site.status, input.free),
    busy: info.busy && !queued,
    address: online && site.subdomain ? `https://${site.subdomain}.${SITES_DOMAIN}` : null,
    action: actionOf(input),
  };
}
