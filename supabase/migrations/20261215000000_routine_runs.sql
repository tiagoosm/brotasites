-- E54 PR 3: the periodic routines' lock and last run. The managed domains' routine now runs every
-- 15 minutes from Trigger.dev (and still once a day from the keep-alive): two runs must never
-- move the same orders at once, and the team is told when the routine stops running.
-- One row per routine. A run takes the lock when no other run holds it, or when the one holding
-- it started longer ago than its limit (it died without finishing).

create table public.routine_runs (
  name text primary key check (name in ('domain_orders')),
  started_at timestamptz,
  finished_at timestamptz,
  last_ok_at timestamptz,
  last_error text check (last_error is null or length(last_error) <= 60)
);
alter table public.routine_runs enable row level security;
-- The server only (service role); no policy, and no grant to clients.
revoke all on public.routine_runs from public, anon, authenticated;

create function public.server_routine_start(p_name text, p_lock_minutes integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  took integer;
begin
  insert into public.routine_runs (name) values (p_name) on conflict (name) do nothing;
  update public.routine_runs
    set started_at = now(), finished_at = null
    where name = p_name
      and (started_at is null
           or finished_at is not null
           or started_at < now() - make_interval(mins => greatest(p_lock_minutes, 1)));
  get diagnostics took = row_count;
  return took > 0;
end;
$$;

create function public.server_routine_finish(p_name text, p_ok boolean, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.routine_runs
    set finished_at = now(),
        last_ok_at = case when p_ok then now() else last_ok_at end,
        last_error = case when p_ok then null else left(p_error, 60) end
    where name = p_name;
end;
$$;

revoke execute on function public.server_routine_start(text, integer) from public, anon, authenticated;
revoke execute on function public.server_routine_finish(text, boolean, text) from public, anon, authenticated;
grant execute on function public.server_routine_start(text, integer) to service_role;
grant execute on function public.server_routine_finish(text, boolean, text) to service_role;
grant select on public.routine_runs to service_role;
