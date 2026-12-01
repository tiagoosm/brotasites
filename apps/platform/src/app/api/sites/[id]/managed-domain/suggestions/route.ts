import { z } from "zod";
import { domainRegistrationAutomated } from "@/lib/domains/automated";
import { suggestionsFor } from "@/lib/server/domain-order-client";
import { domainContext, json } from "@/lib/server/domain-route";
import { currentDomain } from "@/lib/server/domains";
import { guardErrors, readBody, refuse } from "@/lib/server/guard";

// Names the site can have now (E51 part 3): from the business name, the city and what the
// client typed, each checked with its registrar. Counted in the site's daily tries.

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await readBody(request, z.object({ q: z.string().max(100).optional() }).strict());
  if ("error" in body) return body.error;
  const { id } = await params;
  const context = await domainContext(request, id);
  if ("error" in context) return context.error;
  if (!domainRegistrationAutomated()) {
    return refuse(
      503,
      "O registro de domínios está indisponível agora. Tente de novo em instantes.",
    );
  }
  try {
    const { included } = await currentDomain(context.db, id, context.owned.user.id);
    if (!included) return json({ suggestions: [] });
    return json({ suggestions: await suggestionsFor(context.db, id, body.data.q) });
  } catch {
    return refuse(503, guardErrors.unavailable);
  }
}
