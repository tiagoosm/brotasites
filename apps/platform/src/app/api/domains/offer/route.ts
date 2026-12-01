import { NextResponse } from "next/server";
import { domainRegistrationAutomated } from "@/lib/domains/automated";

// Whether the plans with a domain include one that BrotaSites registers (E51), for the pages
// rendered in the browser (the checkout). Only a yes or no: nothing about how it is set up.

export function GET() {
  return NextResponse.json(
    { automated: domainRegistrationAutomated() },
    { headers: { "cache-control": "no-store" } },
  );
}
