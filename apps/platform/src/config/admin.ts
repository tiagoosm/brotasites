// The team panel's own rules (E52). When a site counts as stuck in a stage: yellow from these
// minutes, red from URGENT_FACTOR times them. Values from the owner's brief of 2026-12-03
// (building > 20 min, in review > 24 h, waiting for the client's choice > 3 days); the other
// steps run by the jobs take the build's limit. A stage that is not listed (the client's
// approval and payment) is the client's turn and never counts as stuck.
export const stuckAfterMinutes: Partial<Record<string, number>> = {
  generating_directions: 20,
  generating: 20,
  building: 20,
  publishing: 20,
  in_review: 24 * 60,
  awaiting_direction_choice: 3 * 24 * 60,
};

export const URGENT_FACTOR = 2;
