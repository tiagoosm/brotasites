import {
  blockedTopic,
  type FormDraft,
  priceProblem,
  readDraft,
  redoFeedbackSchema,
} from "@brotasites/schema/v1.2";
import { z } from "zod";
import { extraRoundWaitSeconds, limits } from "@/config/limits";
import { nextRoundAt } from "@/lib/limits-copy";
import { aiCeilingNotice } from "@/lib/server/ai-ceiling";
import { generationClosed, generationReady } from "@/lib/server/generation";
import { generationPaused, readPause } from "@/lib/server/generation-pause";
import { clientIp, guardErrors, json, limitKey, readBody, refuse } from "@/lib/server/guard";
import { triggerJob } from "@/lib/server/jobs";
import { rulesFor, withinLimits } from "@/lib/server/rate-limit";
import { accountErrors, errors, ownSite } from "@/lib/server/session";
import { getAdminSupabase } from "@/lib/supabase/admin";

// A round of directions (E24): free rounds, then one per wait, decided by the database under a
// row lock (server_request_directions) with the values from config/limits.ts. In production,
// only once generation is set up (E34, lib/server/generation.ts).

const known: Record<string, [number, string]> = {
  wrong_status: [409, "Este passo não está disponível agora. Atualize a página."],
  site_not_found: [404, errors.notFound],
  email_not_confirmed: [403, accountErrors.emailNotConfirmed],
  needs_v12: [409, "Este site foi criado na versão antiga. Crie um novo site."],
  rate_limited: [429, "Você chegou ao limite de pedidos de hoje. Tente de novo amanhã."],
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // E41: what the client did not like about the last round (optional chips and a short note).
  const body = await readBody(
    request,
    z.object({ feedback: redoFeedbackSchema.optional() }).strict(),
  );
  if ("error" in body) return body.error;
  const feedback = body.data.feedback;
  const topic = blockedTopic(feedback?.note);
  if (topic) return refuse(400, `Esse assunto não pode aparecer nos sites: ${topic}.`);
  const { id } = await params;
  const owned = await ownSite(id);
  if ("error" in owned) return owned.error;
  // E34: no job that cannot start. The answers stay saved in the draft for when it opens.
  if (!generationReady()) {
    return json({ error: generationClosed.text, code: generationClosed.code }, 503);
  }
  if (!(await withinLimits(rulesFor("sites", clientIp(request), owned.user.id, limitKey)))) {
    return refuse(429, guardErrors.rateLimited);
  }
  const admin = getAdminSupabase();
  if (!admin) return refuse(503, guardErrors.unavailable);
  // E52: the team paused generation. Refused before the round is counted; the answers stay.
  // A pause that cannot be read does not block: claim_job holds the job anyway.
  if ((await readPause(admin))?.paused) {
    return json({ error: generationPaused.text, code: generationPaused.code }, 503);
  }
  // E64: a price left blank is asked for here, before the round is counted.
  const { data: answers } = await admin
    .from("site_configs")
    .select("draft")
    .eq("site_id", id)
    .maybeSingle();
  const problem = priceProblem(readDraft((answers?.draft ?? {}) as FormDraft));
  if (problem) return refuse(400, problem);
  const ceiling = await aiCeilingNotice(admin, owned.user.id, id);
  if (ceiling) return json({ error: ceiling, code: "ai_ceiling" }, 429);
  const { data, error } = await admin.rpc("server_request_directions", {
    p_site_id: id,
    p_user_id: owned.user.id,
    p_free_rounds: limits.freeDirectionRounds,
    p_wait_seconds: extraRoundWaitSeconds,
  });
  if (error) {
    const code = Object.keys(known).find((key) => error.message?.includes(key));
    const [status, message] = code ? (known[code] as [number, string]) : [503, errors.unavailable];
    return refuse(status, message);
  }
  const result = data as {
    ok: boolean;
    jobId?: string;
    used: number;
    free: number;
    availableAt?: string;
  };
  if (!result.ok) {
    const availableAt = result.availableAt ? new Date(result.availableAt) : new Date();
    return json(
      {
        error: nextRoundAt(availableAt),
        availableAt: availableAt.toISOString(),
        used: result.used,
        free: result.free,
      },
      429,
    );
  }
  // The chips travel with the round's job, before it starts; the job validates them again.
  if (result.jobId && feedback && (feedback.reasons.length > 0 || feedback.note)) {
    const { data: job } = await admin
      .from("jobs")
      .select("payload")
      .eq("id", result.jobId)
      .maybeSingle();
    await admin
      .from("jobs")
      .update({ payload: { ...((job?.payload as object) ?? {}), feedback } })
      .eq("id", result.jobId);
  }
  if (result.jobId) await triggerJob(result.jobId);
  return json({ used: result.used, free: result.free });
}
