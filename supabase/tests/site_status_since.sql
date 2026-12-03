-- Checks migration 20261205000000_site_status_since.sql: a new site records when its status was
-- set, a status change moves the time, and any other update leaves it alone.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  u uuid := '75555555-5555-4555-8555-555555555555';
  s uuid;
  first_at timestamptz;
  later_at timestamptz;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (u, 'etapa@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.sites (owner_id) values (u) returning id into s;
  select status_changed_at into first_at from public.sites where id = s;
  if first_at is null then raise exception 'a new site has no status time'; end if;

  -- Backdate it, then touch another column: the time stays.
  update public.sites set status_changed_at = now() - interval '2 hours' where id = s;
  update public.sites set status_message = 'outra coisa' where id = s;
  select status_changed_at into later_at from public.sites where id = s;
  if later_at > now() - interval '1 hour' then
    raise exception 'an update without a status change moved the time';
  end if;

  -- A status change moves it.
  update public.sites set status = 'generating_directions' where id = s;
  select status_changed_at into later_at from public.sites where id = s;
  if later_at < now() - interval '1 minute' then
    raise exception 'a status change did not move the time';
  end if;

  -- The facts: 1001 calls sum in full (more than an API page), the newest failure wins, and
  -- only finished publications count as versions.
  insert into public.ai_calls (site_id, task, model, cost_usd)
    select s, 'copy', 'modelo-teste', 0.001 from generate_series(1, 1001);
  insert into public.jobs (site_id, kind, status, error, created_at) values
    (s, 'build', 'failed', 'antiga', now() - interval '2 hours'),
    (s, 'build', 'failed', 'nova', now() - interval '1 hour'),
    (s, 'publish', 'done', null, now()),
    (s, 'publish', 'done', null, now()),
    (s, 'publish', 'failed', 'x', now() - interval '3 hours');
  update public.jobs set finished_at = now() where site_id = s and kind = 'publish' and status = 'done';
  if (select ai_cost_usd from public.server_site_pipeline_facts(array[s])) <> 1.001 then
    raise exception 'the AI cost was not summed in full';
  end if;
  if (select job_error from public.server_site_pipeline_facts(array[s])) <> 'nova' then
    raise exception 'the newest failure is not the one returned';
  end if;
  if (select versions from public.server_site_publish_facts(array[s])) <> 2 then
    raise exception 'versions count other jobs than finished publications';
  end if;
  if has_function_privilege('authenticated', 'public.server_site_pipeline_facts(uuid[])', 'execute') then
    raise exception 'a client can read the pipeline facts';
  end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
