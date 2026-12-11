import type { AssetBank, BankPiece } from "@brotasites/ai";
import type { Personality } from "@brotasites/catalog";
import { type Motif, pieceSchema } from "@brotasites/schema/v1.2";
import type { SupabaseClient } from "@supabase/supabase-js";

// E56 PR 6b: the bank of generated pieces (migration 20261219000000_generated_assets.sql). Only
// the jobs write it, with the secret key; the team retires pieces in "Catálogo". A stored piece
// is checked again on the way out, so a row edited by hand can never reach a site's SVG.

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

export function supabasePieceBank(db: SupabaseClient): AssetBank {
  return {
    async find(motif: Motif, personality: Personality) {
      const rows = (check(
        await db
          .from("generated_assets")
          .select("piece, personality, model, prompt_version, site_id")
          .eq("status", "active")
          .eq("motif", motif)
          .eq("personality", personality)
          .order("created_at", { ascending: false })
          .limit(5),
        "piece bank",
      ) ?? []) as Record<string, unknown>[];
      for (const row of rows) {
        const parsed = pieceSchema.safeParse(row.piece);
        if (!parsed.success || parsed.data.motif !== motif) continue;
        return {
          piece: parsed.data,
          personality,
          model: String(row.model),
          promptVersion: String(row.prompt_version),
          siteId: typeof row.site_id === "string" ? row.site_id : "",
        } satisfies BankPiece;
      }
      return undefined;
    },
    async isRetired(fingerprint: string) {
      const rows = (check(
        await db.from("generated_assets").select("status").eq("fingerprint", fingerprint).limit(1),
        "piece bank",
      ) ?? []) as { status: string }[];
      return rows[0]?.status === "retired";
    },
    async add(item: BankPiece) {
      check(
        await db.from("generated_assets").upsert(
          {
            fingerprint: item.piece.fingerprint,
            motif: item.piece.motif,
            personality: item.personality,
            piece: item.piece,
            model: item.model.slice(0, 120),
            prompt_version: item.promptVersion.slice(0, 60),
            site_id: uuid.test(item.siteId) ? item.siteId : null,
          },
          // A fingerprint already there (perhaps retired) stays as it is.
          { onConflict: "fingerprint", ignoreDuplicates: true },
        ),
        "piece bank",
      );
    },
  };
}
