import { NextResponse } from "next/server";
import { domainRegistrationAutomated } from "@/lib/domains/automated";
import { currentUser } from "@/lib/server/session";

// Whether the plans with a domain include one that BrotaSites registers (E51), for the pages
// rendered in the browser (the checkout, which needs a session anyway). Only a yes or no:
// nothing about how it is set up. Signed-in people only, like every other API route.

export async function GET() {
  const session = await currentUser();
  if ("error" in session) return session.error;
  return NextResponse.json(
    { automated: domainRegistrationAutomated() },
    { headers: { "cache-control": "no-store" } },
  );
}
