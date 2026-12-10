-- Checks the E56 measurement (migration 20261217000000_ai_measurement.sql): the cost log takes
-- the per-task names and keeps the old ones valid. Run in the SQL editor, or locally with
-- supabase/tests/local/run.sh. It ends with "ALL CHECKS PASSED" on purpose, so everything
-- rolls back.
do $$
declare
  task text;
begin
  foreach task in array array['brief', 'directions', 'copy', 'assets', 'classify', 'critic_first',
    'critic_final', 'compliance', 'repair', 'review', 'rewrite'] loop
    insert into public.ai_calls (task, model, cost_usd) values (task, 'claude-opus-5-5', 0.01);
  end loop;
  begin
    insert into public.ai_calls (task, model, cost_usd) values ('bogus', 'claude-opus-5-5', 0);
    raise exception 'an unknown task was accepted';
  exception when check_violation then null;
  end;
  raise exception 'ALL CHECKS PASSED';
end $$;
