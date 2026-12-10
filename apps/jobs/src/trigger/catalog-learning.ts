import { schedules } from "@trigger.dev/sdk";
import { runCatalogLearning } from "../catalog-learning.js";
import { depsFromEnv } from "../env.js";

// E56 PR 7: once a day, at night in Brazil, recounts what clients did with every direction and
// saves the learned variant weights the directions job reads (docs/catalog-promotion.md).
// No machine set: it only reads and writes the database.
export const catalogLearning = schedules.task({
  id: "catalog-learning",
  cron: "27 6 * * *",
  maxDuration: 300,
  retry: { maxAttempts: 2 },
  run: async () => {
    const deps = depsFromEnv(process.env);
    try {
      return { saved: await runCatalogLearning(deps.store, deps.log) };
    } finally {
      await deps.close();
    }
  },
});
