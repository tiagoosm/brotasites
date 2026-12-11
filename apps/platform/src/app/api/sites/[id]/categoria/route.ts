import { type Classification, resolveClassification } from "@brotasites/ai/classify";
import {
  blockedTopic,
  categoryInfo,
  normalizeSearch,
  OTHER_CATEGORY,
} from "@brotasites/schema/v1.2";
import { z } from "zod";
import { limits } from "@/config/limits";
import { clientIp, guardErrors, json, limitKey, readBody, refuse } from "@/lib/server/guard";
import { triggerCategoryClassify } from "@/lib/server/jobs";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { errors, ownSite } from "@/lib/server/session";
import { getAdminSupabase } from "@/lib/supabase/admin";

// E56, "Não achei o meu" (docs/categories.md). POST with `text` asks; GET ?pedido= reads the
// answer; POST with `requestId` and `categoryId` keeps what the client accepted. Blocked text
// stops here and is never stored nor sent to the AI. The jobs classify the request
// (category-classify); without them, or when they are late, the search answers, and whichever
// answer comes first stays.

type Answer =
  | { requestId?: string; state: "pending" }
  | { requestId?: string; state: "done"; result: Classification };

const askSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(3, "Escreva pelo menos 3 letras.")
    .max(120, "Use até 120 caracteres."),
});
const confirmSchema = z.strictObject({
  requestId: z.uuid(),
  categoryId: z
    .string()
    .refine(
      (id) => id !== OTHER_CATEGORY && categoryInfo(id) !== undefined,
      "Escolha um tipo da lista.",
    ),
});

const RATE_LIMITED =
  "Você chegou ao limite de buscas de hoje. Escolha o tipo mais parecido na lista ou tente amanhã.";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await readBody(request, z.union([askSchema, confirmSchema]));
  if ("error" in body) return body.error;
  const { id } = await params;
  if ("requestId" in body.data) return confirm(id, body.data);

  const text = body.data.text;
  const topic = blockedTopic(text);
  if (topic) {
    return json({
      state: "done",
      result: { status: "blocked", topic, source: "rules" },
    } satisfies Answer);
  }
  const owned = await ownSite(id);
  if ("error" in owned) return owned.error;
  if (!(await withinLimits(rulesFor("sites", clientIp(request), owned.user.id, limitKey)))) {
    return refuse(429, guardErrors.rateLimited);
  }
  const admin = getAdminSupabase();
  if (!admin) return refuse(503, guardErrors.unavailable);
  const { data, error } = await admin.rpc("server_request_category", {
    p_site_id: id,
    p_user_id: owned.user.id,
    p_text: text,
    p_normalized: normalizeSearch(text).slice(0, 120) || "-",
    p_daily_limit: limits.categoryRequestsPerDay,
  });
  if (error) {
    return error.message?.includes("site_not_found")
      ? refuse(404, errors.notFound)
      : refuse(503, errors.unavailable);
  }
  const stored = data as { ok: boolean; id?: string };
  if (!stored.ok || !stored.id) return refuse(429, RATE_LIMITED);
  if (await triggerCategoryClassify(stored.id)) {
    return json({ requestId: stored.id, state: "pending" } satisfies Answer);
  }
  // No jobs (development) or the trigger failed: the search answers now.
  const result = resolveClassification(text, undefined);
  await admin.rpc("server_finish_category_request", { p_id: stored.id, p_result: result });
  return json({ requestId: stored.id, state: "done", result } satisfies Answer);
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const requestId = new URL(request.url).searchParams.get("pedido") ?? "";
  if (!z.uuid().safeParse(requestId).success) return refuse(404, errors.notFound);
  const owned = await ownSite(id);
  if ("error" in owned) return owned.error;
  // The client's own rows only (RLS).
  const read = async () =>
    (
      await owned.supabase
        .from("category_requests")
        .select("status, result, text, created_at")
        .eq("id", requestId)
        .eq("site_id", id)
        .maybeSingle()
    ).data as {
      status: string;
      result: Classification | null;
      text: string;
      created_at: string;
    } | null;
  let row = await read();
  if (!row) return refuse(404, errors.notFound);
  if (row.status === "pending") {
    const waited = Date.now() - Date.parse(row.created_at);
    if (waited < limits.categoryClassifyWaitSeconds * 1000) {
      return json({ requestId, state: "pending" } satisfies Answer);
    }
    // The jobs are late: the search answers, unless the jobs answered meanwhile.
    const admin = getAdminSupabase();
    if (!admin) return refuse(503, guardErrors.unavailable);
    await admin.rpc("server_finish_category_request", {
      p_id: requestId,
      p_result: resolveClassification(row.text, undefined),
    });
    row = await read();
    if (!row?.result) return refuse(503, errors.unavailable);
  }
  return json({ requestId, state: "done", result: row.result as Classification } satisfies Answer);
}

async function confirm(siteId: string, data: z.output<typeof confirmSchema>) {
  const owned = await ownSite(siteId);
  if ("error" in owned) return owned.error;
  const admin = getAdminSupabase();
  if (!admin) return refuse(503, guardErrors.unavailable);
  const { error } = await admin.rpc("server_confirm_category", {
    p_id: data.requestId,
    p_user_id: owned.user.id,
    p_category: data.categoryId,
  });
  if (error) return refuse(404, errors.notFound);
  return json({ ok: true });
}
