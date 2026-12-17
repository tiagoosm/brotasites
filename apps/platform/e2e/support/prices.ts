import { formatBRL, type PlanId, planPrice } from "../../src/config/pricing";

/** What the payment screen shows for a plan today (the test price while one is set, E58). */
export const shownPrice = (id: PlanId) => formatBRL(planPrice(id)).replace(/\s/g, " ");
