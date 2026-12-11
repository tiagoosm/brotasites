import { pieceSchema } from "@brotasites/schema/v1.2";
import { NextResponse } from "next/server";
import { adminErrors, requireAdmin } from "@/lib/server/admin";
import { recordAdminAction } from "@/lib/server/audit";
import { fail } from "@/lib/server/session";

// E56 PR 6b, generated pieces (docs/catalog-promotion.md): the bank the art director's "assets"
// task fills. The team sees each piece and retires it (it is never drawn again, not even when
// the model draws it a second time) or reactivates it. Nothing here creates or edits a drawing.

export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) return admin.error;
  const { data, error } = await admin.db
    .from("generated_assets")
    .select("fingerprint, motif, personality, model, prompt_version, status, created_at, piece")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) return fail(500, error.message);
  const pieces = ((data ?? []) as Record<string, unknown>[]).map((row) => {
    // The drawing goes to the page only when it still passes the path grammar.
    const parsed = pieceSchema.safeParse(row.piece);
    return {
      fingerprint: row.fingerprint,
      motif: row.motif,
      personality: row.personality,
      model: row.model,
      promptVersion: row.prompt_version,
      status: row.status,
      createdAt: row.created_at,
      piece: parsed.success ? parsed.data : null,
    };
  });
  return NextResponse.json({ pieces }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if ("error" in admin) return admin.error;
  const body = (await request.json().catch(() => null)) as {
    fingerprint?: unknown;
    status?: unknown;
  } | null;
  const fingerprint = typeof body?.fingerprint === "string" ? body.fingerprint : "";
  const status = body?.status === "retired" || body?.status === "active" ? body.status : null;
  if (!/^[0-9a-f]{16}$/.test(fingerprint) || !status) return fail(400, adminErrors.badRequest);
  const { data, error } = await admin.db
    .from("generated_assets")
    .update({
      status,
      status_changed_by: admin.userId,
      status_changed_at: new Date().toISOString(),
    })
    .eq("fingerprint", fingerprint)
    .select("fingerprint");
  if (error) return fail(500, error.message);
  if (!data || data.length === 0) return fail(404, "Não encontramos essa peça.");
  await recordAdminAction(admin.db, admin.userId, {
    action: "catalog_piece",
    targetKind: "catalog",
    targetId: fingerprint,
    detail: { state: status === "retired" ? "retired" : "reactivated" },
  });
  return NextResponse.json({ ok: true });
}
