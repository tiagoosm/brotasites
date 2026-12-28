import { isAiCeilingMessage } from "@brotasites/schema/job-error";
import { cn } from "@/lib/utils";

/** Why an action did not go through. The AI ceiling is a limit with a date, not a failure. */
export function ActionError({ text, className }: { text: string | null; className?: string }) {
  if (!text) return null;
  const notice = isAiCeilingMessage(text);
  return (
    <p
      role={notice ? "status" : "alert"}
      className={cn(
        className,
        notice ? "rounded-lg border border-pollen/60 bg-pollen/10 p-3" : "text-destructive",
      )}
    >
      {text}
    </p>
  );
}
