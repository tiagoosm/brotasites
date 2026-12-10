# E56 PR 3: preview without human review (design)

Owner's brief: `REVIEW_POLICY` replaces `REVIEW_SKIP_HUMAN`; mandatory automatic gates that no variable can turn off; a cascade when a gate fails (repair, another composition, the safety composition, then an incident); the visual agent's opinion never holds a site on its own. The owner set a standing rule to proceed without asking, so the calls below are mine.

## Calls

- **Policy table** (`packages/reviewer/src/policy.ts`, shared by the jobs and the panel). `REVIEW_POLICY` = `automatic` (default) | `hybrid` | `human`. Who waits for a person, by risk (PR 2's `riskOf`):

  | Policy | low | medium | high |
  |---|---|---|---|
  | automatic | no | no | no |
  | hybrid | no | no | yes |
  | human | yes | yes | yes |

  An unknown value stops the jobs at start (`env.ts`), like any invalid setting. `REVIEW_SKIP_HUMAN` is gone; if it is still set, the jobs log that it is ignored.
- **Gates** (`packages/reviewer/src/gates.ts`), deterministic, run every round, no switch:
  - blocked topics in the final text (`blockedTopic`);
  - invented facts and claims (`checkFacts` against the client's answers: numbers, seals, awards, "o melhor");
  - promises by family:
    - health: cura, curar, resultado garantido, "o melhor", comparisons;
    - beauty: "antes e depois" and promised results;
    - food: "sem glúten", "vegano", "natural", "sem açúcar", "sem lactose", "orgânico", "integral";
    - a word the client wrote is allowed, except the health promises, which councils forbid whoever writes them;
  - minors: a photo marked as showing a minor without the consent;
  - psychology: the testimonials section on;
  - registration: in families that require it, the council and number must be in the built footer.

  Gate findings are measured: they are non-agent findings with a `rewrite-copy` fix where text can fix them.
- **Compliance task** (`packages/reviewer/src/compliance.ts`, model task `compliance`). It reads the final text against the family's rules and answers with findings (`compliance:<rule>`). Its rules are the same list as the gates plus the family's playbook bans.
  - A **high** finding is a rule violation, so it goes into the cascade.
  - Medium and low findings are notes.
  - If the model fails or the cost ceiling stops it, the deterministic gates still decide, and the report records "compliance não rodou".
  - The simulated version returns nothing beyond the gates.
- **Agent score.** The agent's answer gains `score` (0–100). Below `AGENT_SCORE_THRESHOLD = 60`, or with a high note, the site counts as "opinion below the bar". That triggers the cascade's step 2 (another composition) once, and the better-scored result is kept. Opinion never holds a site: it goes on with `sampled: true` and the score on the report, for sampling in the panel. Prompt `reviewer-2026-12-10.1`.
- **Cascade** (`apps/jobs/src/cascade.ts`):
  1. The existing review loop: targeted repair of the text (`repair`), variant swaps, colors.
  2. Another composition: every section gets another allowed variant, picked by a new seed. The identity (palette, fonts, personality) stays locked.
  3. The safety composition: the client's own text, without AI copy, and the base variants (E5, one per section, tested for every family). No generated pieces.
  4. Incident: `needs_attention`, the client reads "Estamos finalizando o seu site…" in Meus sites, "Hoje" shows it, and the existing alert email goes out.

  A security finding skips the cascade and goes straight to the incident (security never fixes itself).
- **Status.** `in_review` only when the policy table says a person waits. The team's "Liberar" (release) follows the table too.
- **Sampling** in the panel: the review queue lists sites released automatically with notes or a low score, last 30 days. It never blocks.

## Non-goals

The blocks system (PR 4) and multipage (PR 5). The safety composition uses today's base variants. PR 4 turns recipes into the safety composition.
