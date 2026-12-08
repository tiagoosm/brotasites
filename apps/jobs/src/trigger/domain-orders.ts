import { schedules } from "@trigger.dev/sdk";
import { pingDomainOrders } from "../domain-orders.js";

// E54 PR 3: every 15 minutes (domainsConfig.routineEveryMinutes in the platform), asks the
// platform to move the managed domains' orders. One run at a time here too; the platform's lock
// (routine_runs) also covers the daily keep-alive's run.
export const domainOrders = schedules.task({
  id: "domain-orders",
  cron: "*/15 * * * *",
  maxDuration: 300,
  queue: { concurrencyLimit: 1 },
  retry: { maxAttempts: 2 },
  run: async () => pingDomainOrders(process.env),
});
