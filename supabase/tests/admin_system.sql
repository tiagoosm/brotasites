-- Checks E52 PR 6 (migration 20261209000000_admin_system.sql): the generation pause holds the
-- AI jobs in both claim functions and refuses a client's round; publishing still runs; the
-- team's audit log is closed to clients and append-only for the server.
-- Run in the SQL editor: it ends with an exception on purpose, so everything rolls back.
do $$
declare
  a uuid := gen_random_uuid();
  site_a uuid;
  build_job uuid;
  publish_job uuid;
  claimed uuid;
  n int;
begin
  insert into auth.users (id, email, aud, role) values
    (a, 'a-pausa@exemplo.com', 'authenticated', 'authenticated');
  insert into public.sites (owner_id) values (a) returning id into site_a;
  insert into public.jobs (site_id, kind, payload) values (site_a, 'build', '{}')
    returning id into build_job;
  insert into public.jobs (site_id, kind, payload) values (site_a, 'publish', '{}')
    returning id into publish_job;

  update public.team_settings set generation_paused = true;

  -- While paused: the AI job waits, in both claim functions; publishing still runs.
  select id into claimed from public.claim_job(array['build', 'publish', 'directions', 'generate'], build_job);
  if claimed is not null then raise exception 'FAIL: build claimed during the pause'; end if;
  select id into claimed from public.claim_next_job();
  if claimed is distinct from publish_job then raise exception 'FAIL: old worker ignored the pause'; end if;
  select id into claimed from public.claim_next_job();
  if claimed is not null then raise exception 'FAIL: old worker took the build job'; end if;

  -- A client asking for a round through the API is refused before anything is counted.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin
    perform public.request_directions(site_a);
    raise exception 'FAIL: round started during the pause';
  exception when raise_exception then
    if sqlerrm <> 'generation_paused' then raise; end if;
  end;
  -- Clients never read the log nor the switch.
  begin
    perform 1 from public.admin_audit;
    raise exception 'FAIL: client read the audit log';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.team_settings;
    raise exception 'FAIL: client read the team settings';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', 'postgres', true);

  -- Lifted: the build job is claimed.
  update public.team_settings set generation_paused = false;
  select id into claimed from public.claim_job(array['build'], build_job);
  if claimed is distinct from build_job then raise exception 'FAIL: build not claimed after the pause'; end if;

  -- The server writes the log but never rewrites it.
  perform set_config('role', 'service_role', true);
  insert into public.admin_audit (admin_id, action, target_kind, target_id)
    values (a, 'generation_pause', 'system', null);
  begin
    update public.admin_audit set action = 'site_retry';
    raise exception 'FAIL: server rewrote the log';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.admin_audit;
    raise exception 'FAIL: server deleted the log';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', 'postgres', true);
  select count(*) into n from public.admin_audit where admin_id = a;
  if n <> 1 then raise exception 'FAIL: audit row missing'; end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
