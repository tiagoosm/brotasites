import { schedules } from "@trigger.dev/sdk";
import { pingStripeReconcile } from "../stripe-reconcile.js";

// E53 PR 4: once a day, asks the platform to compare the payments with Stripe. It runs before
// the service-usage schedule (09:41 UTC), whose alert email then carries what it found.
export const stripeReconcile = schedules.task({
  id: "stripe-reconcile",
  cron: "13 9 * * *",
  maxDuration: 240,
  retry: { maxAttempts: 2 },
  run: async () => pingStripeReconcile(process.env),
});
