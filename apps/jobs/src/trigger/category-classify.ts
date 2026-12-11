import { task } from "@trigger.dev/sdk";
import { classifyDepsFromEnv, runCategoryClassify } from "../category-classify.js";

// E56: answers one "Não achei o meu" request (category_requests). The platform triggers it and
// polls the row; one quick model call on the default small machine. One retry: the answer is
// written once, so a retry after a written answer does nothing.
export const categoryClassify = task({
  id: "category-classify",
  maxDuration: 120,
  retry: { maxAttempts: 2 },
  run: async (payload: { requestId: string }) => {
    const result = await runCategoryClassify(classifyDepsFromEnv(process.env), payload.requestId);
    return { status: result?.status ?? "skipped" };
  },
});
