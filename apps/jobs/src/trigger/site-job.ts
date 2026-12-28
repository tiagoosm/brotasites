import { task, tasks } from "@trigger.dev/sdk";
import { depsFromEnv } from "../env.js";
import { ceilingWaitSeconds } from "../freeform/flow.js";
import { JOB_KINDS, retryDelaySeconds, runJob } from "../pipeline.js";

// The Trigger.dev task (docs/hosting.md). The platform queues a job row with the database
// functions (request_directions, choose_direction, ...) and then triggers this task with its id;
// the row stays the source of truth, so a task that never runs leaves the job queued for the
// local runner or a later trigger.

/**
 * The machine (E37). The default (small-1x: 0.5 vCPU, 0.5 GB) was killed for running out of
 * memory on the first real run: a job runs `astro build` (Vite, Tailwind, sharp) and Chromium
 * for the screenshots and the review. medium-2x: 2 vCPU, 4 GB. A run killed for memory gets one
 * more attempt on large-1x (4 vCPU, 8 GB); nothing else is retried by Trigger.dev.
 */
export const SITE_JOB_MACHINE = "medium-2x" as const;
export const SITE_JOB_OOM_MACHINE = "large-1x" as const;
/** Builds, the review in Chromium and the uploads take minutes, not hours. */
export const SITE_JOB_MAX_DURATION = 1800;

export const siteJob = task({
  id: "site-job",
  machine: SITE_JOB_MACHINE,
  maxDuration: SITE_JOB_MAX_DURATION,
  // Two attempts only so an out-of-memory kill can run again on the bigger machine. Errors the
  // run throws are never retried here (catchError below): runJob decides what runs again,
  // and a new run is asked for below after a growing wait.
  retry: { maxAttempts: 2, outOfMemory: { machine: SITE_JOB_OOM_MACHINE } },
  catchError: () => ({ skipRetrying: true }),
  queue: { concurrencyLimit: 4 },
  run: async (payload: { jobId: string }, { ctx }) => {
    const deps = depsFromEnv(process.env);
    try {
      // A second attempt only follows a process killed for memory: its job is still "running"
      // with no one working on it. Put it back in the queue so this attempt can take it.
      if (ctx.attempt.number > 1) {
        await deps.store.requeueIfRunning(
          payload.jobId,
          "O processo parou por falta de memória; nova tentativa numa máquina maior.",
        );
      }
      const job = await deps.store.claimJob(JOB_KINDS, payload.jobId);
      if (!job) return { status: "skipped" as const };
      // E39: the admin links the job to this run (Trigger.dev > Runs).
      await deps.store.recordRun(job.id, ctx.run.id).catch(() => undefined);
      let current = job;
      let outcome = await runJob(deps, current);
      while (outcome === "retry") {
        // E64: a run of its own after the wait: a fresh duration limit, and this machine and its
        // place in the queue are free meanwhile.
        const delay = retryDelaySeconds(current.attempts) ?? 0;
        const later = await tasks
          .trigger<typeof siteJob>("site-job", payload, { delay: `${delay}s` })
          .catch(() => null);
        if (later) break;
        // The queue did not answer: run again here rather than leave the job waiting.
        const again = await deps.store.claimJob(JOB_KINDS, job.id);
        if (!again) break;
        current = again;
        outcome = await runJob(deps, current);
      }
      if (outcome === "wait") {
        // The account's AI ceiling is reached. A run that is not asked for leaves the job queued,
        // where the person's "Tentar de novo" and the team's panel find it.
        await tasks
          .trigger<typeof siteJob>("site-job", payload, { delay: `${ceilingWaitSeconds()}s` })
          .catch(() => console.error("The run for tomorrow could not be scheduled."));
      }
      return { status: outcome };
    } finally {
      await deps.close();
    }
  },
});
