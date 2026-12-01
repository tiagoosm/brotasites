"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { rememberPlan } from "@/lib/chosen-plan";

// E50: "/criar?plano=premium" keeps the plan chosen on the home page for the payment, whatever
// "/criar" shows next (signing in, the form, or creation closed). An unknown value is ignored.
export function RememberPlan() {
  const params = useSearchParams();
  useEffect(() => {
    rememberPlan(params.get("plano"));
  }, [params]);
  return null;
}
