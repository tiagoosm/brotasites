# E64 step 2: no human review

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** no site ever waits for a person's approval; the system fixes problems alone, the client fixes what came from their answers, and the team only gets what nothing else solved.

**Architecture:** the review policy module and `REVIEW_POLICY` go away. Gate findings caused by the client's own answers carry `clientFix` (a pt-BR sentence); after the cascade they become `needs_attention` with a message that starts with `CLIENT_FIX_PREFIX`, which the platform shows as "Sua vez" and keeps out of the team's lists. Failed jobs run again with growing waits.

**Tech Stack:** TypeScript, Trigger.dev, Supabase (one migration), Next.js.

**Spec:** the owner's E64 brief, section 5 (summary in `PLAN.md`, E64).

## Global Constraints

- The enum value `in_review` stays in the database, unused. Production had no site in it on 2026-12-28.
- Never publish a site that failed a gate. A blocked category stays refused in the form.
- The reviewer agent's opinion never holds a site (already so since E56).
- Product copy in pt-BR; everything else in English.

## Review Focus

- A blocked topic in the client's own product: the client is told, the team is not.
- A model or network failure for ten minutes: the site still finishes, without paying again for cached answers.
- Answers missing or payment not confirmed: fail at once, no repeated runs.
- A job waiting for its next attempt: not shown as stuck to the client or the team.
- Unsuspending a site suspended while `in_review`: it goes to the client, never back to a queue.

### Task 1: Review and jobs

**Files:** `packages/schema/src/job-error.ts`, `packages/reviewer/src/{findings,gates,review}.ts` (delete `policy.ts`), `apps/jobs/src/{cascade,pipeline,env,store,local}.ts`, `apps/jobs/src/trigger/site-job.ts`, and their tests.

**Produces:** `CLIENT_FIX_PREFIX`, `isClientFix(message)`, `clientFixMessage(texts)` (at most 300 characters); `Finding.clientFix?: string`; `CascadeResult.clientFix: string[]` and `stages[].checks`; `retryDelaySeconds(attempts): number | null` with waits of 30, 120, 600 and 1800 seconds (5 attempts); `FinalJobError` (never repeated).

- [ ] Tests first: gates mark `clientFix`; cascade sends a non-client security finding to the safety composition and stops at once on a client one; the pipeline sets the client message; retries stop after 5; `FinalJobError` fails at once.
- [ ] Implement; `releasable` is false when a gate blocks.

### Task 2: Database and platform

**Files:** `supabase/migrations/20261228000000_no_human_review.sql`, `supabase/tests/{admin,notifications}.sql`, the admin queue, site page, "Hoje", pipeline, "IA e gosto", `lib/{dashboard,site-top,site-status,stuck-job}.ts`, e2e.

- [ ] `server_admin_decide` without `approve`; `unsuspend` from `in_review` gives `awaiting_approval`; sites still in `in_review` with a preview are released.
- [ ] Queue tabs: Incidentes, Com o cliente, Suspensos, Amostragem. Client fixes stay out of "Hoje" and the alert email.
- [ ] "IA e gosto" counts sites per cascade step and why.

### Task 3: Docs

- [ ] `CLAUDE.md`, `PLAN.md`, `docs/`, `.env.example`, `scripts/launch/requirements.mjs`.
