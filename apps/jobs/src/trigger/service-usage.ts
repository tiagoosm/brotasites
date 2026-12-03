import { schedules } from "@trigger.dev/sdk";
import { pingServiceUsage } from "../service-usage.js";

// E52 PR 3: once a day, asks the platform to collect each service's usage for the team panel.
// A second schedule next to the Vercel cron (keep-alive), so one missed run does not leave a gap.
export const serviceUsage = schedules.task({
  id: "service-usage",
  cron: "41 9 * * *",
  maxDuration: 120,
  retry: { maxAttempts: 2 },
  run: async () => pingServiceUsage(process.env),
});
