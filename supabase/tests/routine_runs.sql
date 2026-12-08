-- Checks the periodic routines' lock (migration 20261215000000_routine_runs.sql): one run at a
-- time, a run stuck past its lock is taken over, a late run's finish never frees the lock of the
-- run that took over, the last good run is recorded, and nothing is reachable by a client. Ends
-- with the exception "ALL CHECKS PASSED" on purpose (rolls back).
do $$
declare
  run_a uuid;
  run_b uuid;
  run_c uuid;
  n int;
begin
  foreach n in array array[1, 2] loop
    perform set_config('role', case n when 1 then 'authenticated' else 'anon' end, true);
    begin
      perform public.server_routine_start('domain_orders', 10);
      raise exception 'FAIL: client took the lock';
    exception when insufficient_privilege then null;
    end;
    begin
      select count(*) into n from public.routine_runs;
      raise exception 'FAIL: client read the routine runs';
    exception when insufficient_privilege then null;
    end;
  end loop;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  -- Seeded at the migration as a good run, so "Hoje" does not cry "stopped" before the first run.
  if (select last_ok_at from public.routine_runs where name = 'domain_orders') is null then
    raise exception 'FAIL: routine row not seeded';
  end if;
  run_a := public.server_routine_start('domain_orders', 10);
  if run_a is null then raise exception 'FAIL: first run did not take the lock'; end if;
  -- A second run while the first is going: refused.
  if public.server_routine_start('domain_orders', 10) is not null then
    raise exception 'FAIL: two runs at once';
  end if;
  -- Nine minutes in: still held.
  update public.routine_runs set started_at = now() - interval '9 minutes' where name = 'domain_orders';
  if public.server_routine_start('domain_orders', 10) is not null then
    raise exception 'FAIL: a live run lost the lock';
  end if;
  -- The first finishes well: the next one may start, and the good run is recorded.
  update public.routine_runs set last_ok_at = null, last_error = 'routine_failed' where name = 'domain_orders';
  perform public.server_routine_finish('domain_orders', run_a, true, null);
  if (select last_ok_at is null or last_error is not null from public.routine_runs where name = 'domain_orders') then
    raise exception 'FAIL: good run not recorded';
  end if;
  run_b := public.server_routine_start('domain_orders', 10);
  if run_b is null then raise exception 'FAIL: lock not released'; end if;
  -- A run that died without finishing: taken over once its lock is older than the limit.
  update public.routine_runs set started_at = now() - interval '11 minutes' where name = 'domain_orders';
  run_c := public.server_routine_start('domain_orders', 10);
  if run_c is null then raise exception 'FAIL: a dead run kept the lock'; end if;
  -- The late run (b) finishes after c took over: nothing changes, c keeps the lock.
  update public.routine_runs set last_ok_at = now() - interval '2 hours' where name = 'domain_orders';
  perform public.server_routine_finish('domain_orders', run_b, true, null);
  if public.server_routine_start('domain_orders', 10) is not null then
    raise exception 'FAIL: a late finish freed the lock of the run that took over';
  end if;
  if (select last_ok_at from public.routine_runs where name = 'domain_orders') > now() - interval '1 hour' then
    raise exception 'FAIL: a late finish recorded a good run';
  end if;
  -- c fails: it keeps the last good time and records the error code.
  perform public.server_routine_finish('domain_orders', run_c, false, 'routine_failed');
  if (select last_ok_at from public.routine_runs where name = 'domain_orders') > now() - interval '1 hour'
     or (select last_error from public.routine_runs where name = 'domain_orders') <> 'routine_failed' then
    raise exception 'FAIL: failed run recorded as good';
  end if;
  -- Unknown names are refused (only the routines the platform knows).
  begin
    perform public.server_routine_start('anything', 10);
    raise exception 'FAIL: unknown routine accepted';
  exception when check_violation then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
