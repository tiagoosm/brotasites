// Starts a queued job on Trigger.dev (docs/hosting.md). The job row is the source of truth:
// without TRIGGER_SECRET_KEY (development), or if triggering fails, the job stays queued for the
// local runner (pnpm --filter @brotasites/jobs dev:local) or the next trigger.

export async function triggerJob(jobId: string): Promise<boolean> {
  if (!process.env.TRIGGER_SECRET_KEY) return false;
  try {
    const { tasks } = await import("@trigger.dev/sdk");
    await tasks.trigger("site-job", { jobId });
    return true;
  } catch {
    return false;
  }
}

/** Starts the hosting cleanup of deleted sites (R2 files); otherwise the local runner takes it. */
export async function triggerPurge(): Promise<boolean> {
  if (!process.env.TRIGGER_SECRET_KEY) return false;
  try {
    const { tasks } = await import("@trigger.dev/sdk");
    await tasks.trigger("site-purge", {});
    return true;
  } catch {
    return false;
  }
}

/** E56: classifies one "Não achei o meu" request; without Trigger.dev the search answers. */
export async function triggerCategoryClassify(requestId: string): Promise<boolean> {
  if (!process.env.TRIGGER_SECRET_KEY) return false;
  try {
    const { tasks } = await import("@trigger.dev/sdk");
    await tasks.trigger("category-classify", { requestId });
    return true;
  } catch {
    return false;
  }
}
