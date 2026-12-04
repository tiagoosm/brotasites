import { toCsv } from "@/lib/admin/csv";
import { requireAdmin } from "@/lib/server/admin";
import { recordAdminAction } from "@/lib/server/audit";
import { NO_STORE, refuse } from "@/lib/server/guard";
import { auditRow } from "@/lib/server/health";
import { errors, fail } from "@/lib/server/session";
import { readPages } from "@/lib/server/trends";

// E52 PR 6: spreadsheets for the team. `tipo=registro` (team actions) or `tipo=sites` (name,
// address, status, dates). Never an e-mail or anything personal beyond the business's name.
// At most 10,000 rows; a cut list says so in its last line.

const SP = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});
const when = (iso: unknown) => (typeof iso === "string" ? SP.format(new Date(iso)) : "");

function nameOf(configs: unknown): string {
  const row = Array.isArray(configs) ? configs[0] : configs;
  const name = (row as { name?: unknown } | null)?.name;
  return typeof name === "string" ? name : "";
}

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const kind = new URL(request.url).searchParams.get("tipo");
  if (kind !== "registro" && kind !== "sites") return refuse(400, "Escolha o que baixar.");
  let header: string[];
  let rows: (string | number | null)[][];
  let truncated: boolean;
  try {
    if (kind === "registro") {
      const read = await readPages(
        (from, to) =>
          admin.db
            .from("admin_audit")
            .select("id, admin_id, action, target_kind, target_id, detail, created_at")
            .order("created_at", { ascending: false })
            // A tie-breaker, so a page never repeats or skips rows with the same time.
            .order("id", { ascending: false })
            .range(from, to),
        "audit",
      );
      truncated = read.truncated;
      header = ["Quando", "Quem", "Ação", "Alvo", "Identificador", "Detalhes"];
      rows = read.rows.map((raw) => {
        const row = auditRow(raw as Record<string, unknown>, admin.userId);
        return [
          when(row.at),
          row.who,
          row.label,
          row.targetKind,
          row.targetId,
          Object.entries(row.detail)
            .map(([key, value]) => `${key}: ${String(value)}`)
            .join(", "),
        ];
      });
    } else {
      const read = await readPages(
        (from, to) =>
          admin.db
            .from("sites")
            .select(
              "id, subdomain, status, created_at, published_at, site_configs(name:draft->business->>name)",
            )
            .order("created_at", { ascending: false })
            // A tie-breaker, so a page never repeats or skips rows with the same time.
            .order("id", { ascending: false })
            .range(from, to),
        "sites",
      );
      truncated = read.truncated;
      header = ["Nome", "Endereço", "Situação", "Criado em", "Publicado em", "Identificador"];
      rows = read.rows.map((raw) => {
        const row = raw as Record<string, unknown>;
        return [
          nameOf(row.site_configs),
          (row.subdomain as string | null) ?? "",
          String(row.status),
          when(row.created_at),
          when(row.published_at),
          String(row.id),
        ];
      });
    }
  } catch {
    return fail(503, errors.unavailable);
  }
  await recordAdminAction(admin.db, admin.userId, {
    action: "export_csv",
    targetKind: "system",
    detail: { tipo: kind, rows: rows.length, truncated },
  });
  if (truncated) rows.push(["Lista cortada em 10.000 linhas."]);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(header, rows), {
    headers: {
      ...NO_STORE,
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="brotasites-${kind}-${day}.csv"`,
    },
  });
}
