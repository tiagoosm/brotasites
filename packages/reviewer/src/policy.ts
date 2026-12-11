import { type RiskLevel, riskOf } from "@brotasites/schema/v1.2";

// E56 PR 3, who waits for a person before the client sees the site (docs/ai-and-reviewer.md,
// "Review policy"). REVIEW_POLICY picks a row; the risk of the category picks the column. The
// automatic gates run whatever the policy: no variable turns them off.

export const reviewPolicies = ["automatic", "hybrid", "human"] as const;
export type ReviewPolicy = (typeof reviewPolicies)[number];

export const reviewPolicyTable: Record<ReviewPolicy, Record<RiskLevel, boolean>> = {
  automatic: { low: false, medium: false, high: false },
  hybrid: { low: false, medium: false, high: true },
  human: { low: true, medium: true, high: true },
};

/** REVIEW_POLICY, "automatic" when unset; an unknown value is an error, never a guess. */
export function parseReviewPolicy(value: string | undefined): ReviewPolicy {
  const policy = value?.trim() || "automatic";
  if (!(reviewPolicies as readonly string[]).includes(policy)) {
    throw new Error(`REVIEW_POLICY must be one of ${reviewPolicies.join(", ")}.`);
  }
  return policy as ReviewPolicy;
}

/** Whether a site of this category waits for a person (status in_review) under the policy. */
export function waitsForPerson(policy: ReviewPolicy, category: string | undefined): boolean {
  return reviewPolicyTable[policy][riskOf(category ?? "outro")];
}
