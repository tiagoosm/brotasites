-- Checks the periodic routines' lock (migration 20261215000000_routine_runs.sql): one run at a
-- time, a run stuck past its lock is taken over, the last good run is recorded, and nothing is
-- reachable by a client. Ends with the exception "ALL CHECKS PASSED" on purpose (rolls back).
do $$
declare
  took boolean;
  n int;
begin
  perform set_config('role', 'authenticated', true);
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

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  took := public.server_routine_start('domain_orders', 10);
  if not took then raise exception 'FAIL: first run did not take the lock'; end if;
  -- A second run while the first is going: refused.
  took := public.server_routine_start('domain_orders', 10);
  if took then raise exception 'FAIL: two runs at once'; end if;
  -- The first finishes well: the next one may start, and the good run is recorded.
  perform public.server_routine_finish('domain_orders', true, null);
  if (select last_ok_at from public.routine_runs where name = 'domain_orders') is null then
    raise exception 'FAIL: good run not recorded';
  end if;
  took := public.server_routine_start('domain_orders', 10);
  if not took then raise exception 'FAIL: lock not released'; end if;
  -- A run that died without finishing: taken over once its lock is older than the limit.
  update public.routine_runs set started_at = now() - interval '11 minutes' where name = 'domain_orders';
  took := public.server_routine_start('domain_orders', 10);
  if not took then raise exception 'FAIL: a dead run kept the lock'; end if;
  -- A failed run keeps the last good time and records the error code.
  update public.routine_runs set last_ok_at = now() - interval '2 hours' where name = 'domain_orders';
  perform public.server_routine_finish('domain_orders', false, 'routine_failed');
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
