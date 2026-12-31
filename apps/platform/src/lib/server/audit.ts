import type { SupabaseClient } from "@supabase/supabase-js";

// The team's audit log (E52 PR 6): every admin route that changes something writes one row
// after it succeeded. Append-only in the database (not even the server deletes). It keeps the
// action, the target and short enumerations; never a note, a reason, an e-mail or anything a
// client wrote. A failed write never undoes the action: the server log gets the action's name.

/** Each action with the words the "Registro" page uses. */
export const AUDIT_LABELS = {
  site_decide: "Decisão sobre site",
  site_retry: "Nova tentativa de geração",
  site_release: "Site liberado da revisão",
  site_courtesy: "Site publicado por cortesia",
  site_takedown: "Retirada de site",
  refund_done: "Reembolso registrado",
  catalog_mark: "Catálogo: marcação",
  catalog_request: "Catálogo: pedido de variante",
  catalog_piece: "Catálogo: peça gerada",
  limit_grant_round: "Rodada extra concedida",
  limit_grant_site_slot: "Vaga extra de site concedida",
  limit_extend_cleanup: "Limpeza adiada",
  domain_order: "Pedido de domínio",
  services_refresh: "Serviços atualizados agora",
  fixed_cost_set: "Custo mensal de serviço alterado",
  generation_pause: "Geração pausada",
  generation_resume: "Geração retomada",
  export_csv: "Planilha baixada",
} as const;

export type AuditAction = keyof typeof AUDIT_LABELS;

/** The stored enumerations in the words the page and the spreadsheet use. */
const DETAIL_WORDS: Record<string, string> = {
  approve: "aprovado",
  request_changes: "pediu ajuste",
  suspend: "suspenso",
  unsuspend: "suspensão retirada",
  recommended: "recomendada",
  retired: "aposentada",
  reactivated: "reativada",
  cleared: "marcação retirada",
  composition: "composição",
  variant: "variante",
  directions: "direções",
  build: "montagem",
  generate: "geração",
  publish: "publicação",
  take_offline: "tirado do ar",
  restore_online: "de volta ao ar",
  schedule_deletion: "exclusão agendada",
  cancel_deletion: "exclusão cancelada",
  delete_now: "excluído agora",
  retry: "nova tentativa",
  resolve: "alerta resolvido",
  verified: "e-mail confirmado",
  cancel: "cancelado",
  registro: "registro",
  sites: "sites",
  stripe: "na Stripe",
  succeeded: "concluído",
  pending: "em processamento",
  requires_action: "aguardando dados do cliente",
};

/** One short line from a row's detail: "aprovado", "7 dias", "sites, 12 linhas". */
export function detailSummary(detail: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(detail)) {
    if (key === "truncated") {
      if (value === true) parts.push("lista cortada");
    } else if (key === "days") parts.push(`${value} dias`);
    else if (key === "rows") parts.push(`${value} linhas`);
    else if (key === "status") continue;
    else parts.push(DETAIL_WORDS[String(value)] ?? String(value));
  }
  return parts.join(", ");
}

export interface AuditEntry {
  action: AuditAction;
  targetKind?: "site" | "account" | "domain_order" | "catalog" | "refund" | "system";
  targetId?: string;
  detail?: Record<string, unknown>;
}

const PRIVATE = /note|reason|email|e_mail|contact|message|text|name|phone/i;

/** Only short strings, numbers and booleans, and never a field that may hold what someone wrote. */
export function auditDetail(detail: Record<string, unknown> = {}): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(detail)) {
    if (PRIVATE.test(key)) continue;
    if (typeof value === "number" || typeof value === "boolean") kept[key] = value;
    else if (typeof value === "string" && value.length <= 60 && !value.includes("@")) {
      kept[key] = value;
    }
  }
  return kept;
}

/** Writes the row; answers whether it was written. Never throws. */
export async function recordAdminAction(
  db: SupabaseClient,
  adminId: string,
  entry: AuditEntry,
): Promise<boolean> {
  try {
    const { error } = await db.from("admin_audit").insert({
      admin_id: adminId,
      action: entry.action,
      target_kind: entry.targetKind ?? null,
      target_id: entry.targetId ?? null,
      detail: auditDetail(entry.detail),
    });
    if (!error) return true;
  } catch {
    // Reported below, by name only.
  }
  console.error(`admin audit not written: ${entry.action}`);
  return false;
}
