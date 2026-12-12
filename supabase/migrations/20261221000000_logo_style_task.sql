-- E57 PR 2, the logo_style task (docs/ai-and-reviewer.md, "Logo style"): the cost log accepts it.
alter table public.ai_calls drop constraint ai_calls_task_check;
alter table public.ai_calls add constraint ai_calls_task_check check (task in (
  'brief', 'directions', 'copy', 'assets', 'classify', 'critic_first', 'critic_final',
  'compliance', 'repair', 'logo_style', 'review', 'rewrite'
));
