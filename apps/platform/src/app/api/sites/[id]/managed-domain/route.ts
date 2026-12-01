import { z } from "zod";
import {
  managedDomainView,
  orderManagedDomain,
  orderRefusal,
} from "@/lib/server/domain-order-client";
import { domainContext, json } from "@/lib/server/domain-route";
import { guardErrors, readBody, refuse } from "@/lib/server/guard";

// The domain BrotaSites registers for the site (E51 part 3). GET: whether it is offered and
// how the order is going. POST: the client confirms a name, typed again letter by letter; the
// order is registered by the routine (lib/server/domain-orders.ts), never in this request.

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await domainContext(request, id, false);
  if ("error" in context) return context.error;
  try {
    return json(await managedDomainView(context.db, id, context.owned.user.id));
  } catch (error) {
    const refusal = orderRefusal(error);
    return refuse(refusal?.[0] ?? 503, refusal?.[1] ?? guardErrors.unavailable);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await readBody(
    request,
    z
      .object({
        domain: z.string().max(253),
        confirmedName: z.string().max(253),
        confirm: z.literal(true),
      })
      .strict(),
  );
  if ("error" in body) return body.error;
  const { id } = await params;
  const context = await domainContext(request, id);
  if ("error" in context) return context.error;
  try {
    const order = await orderManagedDomain(context.db, {
      siteId: id,
      userId: context.owned.user.id,
      domain: body.data.domain,
      confirmedName: body.data.confirmedName.trim().toLowerCase(),
      confirm: body.data.confirm,
    });
    return json({ order }, 201);
  } catch (error) {
    const refusal = orderRefusal(error);
    return refuse(refusal?.[0] ?? 503, refusal?.[1] ?? guardErrors.unavailable);
  }
}
