-- E56 PR 1, measurement and a model per task (docs/ai-and-reviewer.md).

-- The cost log takes the per-task names. "review" and "rewrite" stay valid for the rows written
-- before E56; new code writes "critic_final" and "repair" instead.
alter table public.ai_calls drop constraint ai_calls_task_check;
alter table public.ai_calls add constraint ai_calls_task_check check (task in (
  'brief', 'directions', 'copy', 'assets', 'classify', 'critic_first', 'critic_final',
  'compliance', 'repair', 'review', 'rewrite'
));
