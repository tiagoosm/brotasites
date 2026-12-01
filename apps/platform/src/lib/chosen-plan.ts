import { isPlanId, type PlanId, pricing } from "@/config/pricing";

// The plan the visitor chose on the home page (E50): "/criar?plano=premium" keeps it in this
// browser until the payment, through signing up and the 5 steps. Only a known plan is kept; an
// unknown value is ignored. It is only a preselection: the client confirms the plan on the
// payment page, and the server computes the amount from it.

const KEY = "brotasites:plano";

export function rememberPlan(value: unknown): PlanId | null {
  if (!isPlanId(value)) return null;
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Private mode or storage off: the default plan is preselected instead.
  }
  return value;
}

/** The plan to preselect: the one chosen on the home page, else the default (Completo). */
export function chosenPlan(): PlanId {
  try {
    const value = window.localStorage.getItem(KEY);
    if (isPlanId(value)) return value;
  } catch {
    // Storage off.
  }
  return pricing.defaultPlan;
}
