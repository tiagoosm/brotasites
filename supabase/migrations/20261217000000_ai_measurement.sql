-- E56 PR 1, measurement and a model per task (docs/ai-and-reviewer.md).

-- The cost log takes the per-task names. "review" and "rewrite" stay valid for the rows written
-- before E56; new code writes "critic_final" and "repair" instead.
alter table public.ai_calls drop constraint ai_calls_task_check;
alter table public.ai_calls add constraint ai_calls_task_check check (task in (
  'brief', 'directions', 'copy', 'assets', 'classify', 'critic_first', 'critic_final',
  'compliance', 'repair', 'review', 'rewrite'
));

-- The per-site ceiling (AI_MAX_COST_PER_SITE_USD): the site's total AI cost so far, summed in the
-- database so a long-lived site is never cut by a page of rows. Only the jobs call it.
create function public.ai_site_spend(p_site uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(cost_usd), 0) from public.ai_calls where site_id = p_site;
$$;
revoke execute on function public.ai_site_spend(uuid) from public, anon, authenticated;
grant execute on function public.ai_site_spend(uuid) to service_role;

-- The real-model evaluator's runs (the manual Trigger.dev task "ai-eval"): the report and its
-- Markdown, copied by the team to docs/ai-evals/. Service role only; never a prompt or a key.
create table public.ai_eval_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  report jsonb not null,
  markdown text not null,
  spent_usd numeric(10, 4) not null check (spent_usd >= 0 and spent_usd <= 15),
  stopped boolean not null
);
alter table public.ai_eval_runs enable row level security;
revoke all on table public.ai_eval_runs from anon, authenticated;
