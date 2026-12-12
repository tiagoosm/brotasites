-- Checks the E56 measurement (migration 20261217000000_ai_measurement.sql): the cost log takes
-- the per-task names and keeps the old ones valid. Run in the SQL editor, or locally with
-- supabase/tests/local/run.sh. It ends with "ALL CHECKS PASSED" on purpose, so everything
-- rolls back.
do $$
declare
  task text;
  owner uuid := 'a5611111-1111-4111-8111-111111111111';
  site uuid;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at)
    values (owner, 'ai-measure@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.sites (owner_id, subdomain, status) values (owner, 'medida', 'draft')
    returning id into site;
  foreach task in array array['brief', 'directions', 'copy', 'assets', 'classify', 'critic_first',
    'critic_final', 'compliance', 'repair', 'logo_style', 'review', 'rewrite'] loop
    insert into public.ai_calls (task, model, cost_usd) values (task, 'claude-opus-5-5', 0.01);
  end loop;
  begin
    insert into public.ai_calls (task, model, cost_usd) values ('bogus', 'claude-opus-5-5', 0);
    raise exception 'an unknown task was accepted';
  exception when check_violation then null;
  end;
  -- The per-site total.
  if public.ai_site_spend(site) <> 0 then raise exception 'a new site has spent something'; end if;
  insert into public.ai_calls (site_id, task, model, cost_usd) values
    (site, 'directions', 'claude-opus-5-5', 0.4), (site, 'copy', 'claude-sonnet-5-5', 0.25);
  if public.ai_site_spend(site) <> 0.65 then raise exception 'wrong site total'; end if;
  if has_function_privilege('authenticated', 'public.ai_site_spend(uuid)', 'execute')
    or has_function_privilege('anon', 'public.ai_site_spend(uuid)', 'execute') then
    raise exception 'clients can read the AI cost of a site';
  end if;

  -- The evaluator's runs: the service role only.
  insert into public.ai_eval_runs (report, markdown, spent_usd, stopped)
    values ('{"rows": []}', '# Real-model evaluation', 1.25, false);
  if not (select relrowsecurity from pg_class where oid = 'public.ai_eval_runs'::regclass) then
    raise exception 'ai_eval_runs has no RLS';
  end if;
  if has_table_privilege('authenticated', 'public.ai_eval_runs', 'select')
    or has_table_privilege('anon', 'public.ai_eval_runs', 'select')
    or has_table_privilege('authenticated', 'public.ai_eval_runs', 'insert')
    or has_table_privilege('anon', 'public.ai_eval_runs', 'insert')
    or has_table_privilege('authenticated', 'public.ai_eval_runs', 'update') then
    raise exception 'clients can read the evaluation runs';
  end if;
  begin
    insert into public.ai_eval_runs (report, markdown, spent_usd, stopped)
      values ('{}', 'x', -1, false);
    raise exception 'a negative spend was accepted';
  exception when check_violation then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end $$;
