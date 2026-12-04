-- E52 PR 6: the team panel's "Sistema" section. Two things:
--
-- 1. admin_audit: one row per team action (approve, retry, change a limit, pause generation...).
--    Append-only: not even the server (service_role) updates or deletes it. It keeps the action,
--    the target and a few enumerations; never a note, an e-mail or anything a client wrote.
--    Read and written only by the server (secret key) after the team check of the route.
--
-- 2. The generation pause, on the team's settings row. While on, claim_job does not hand out the
--    jobs that spend AI (directions, build, generate): they wait in the queue and start when the
--    pause is lifted. Publishing keeps running, so a client who paid still goes live. The pause
--    is in the database so it holds whatever starts a job (the platform, the local runner, a
--    retry on Trigger.dev).

-- 1. The audit log ------------------------------------------------------------------------------

create table public.admin_audit (
  id bigint generated always as identity primary key,
  -- Kept when the member's account is deleted: the action happened.
  admin_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_]{2,60}$'),
  target_kind text check (target_kind ~ '^[a-z_]{2,30}$'),
  target_id text check (char_length(target_id) <= 200),
  detail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) <= 2000),
  created_at timestamptz not null default now()
);
create index admin_audit_created_at_idx on public.admin_audit (created_at desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;
revoke update, delete, truncate on public.admin_audit from service_role;

-- 2. The generation pause -----------------------------------------------------------------------

alter table public.team_settings
  add column generation_paused boolean not null default false,
  add column generation_paused_at timestamptz,
  add column generation_paused_by uuid references auth.users (id) on delete set null,
  add column generation_pause_reason text check (char_length(generation_pause_reason) <= 300);

-- Whether the team paused generation; readable by signed-in people only through this function.
create function private.generation_paused()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select generation_paused from public.team_settings where id), false);
$$;
revoke execute on function private.generation_paused() from public, anon;
grant execute on function private.generation_paused() to authenticated, service_role;

-- The jobs that spend AI wait while the pause is on; publish never does.
create or replace function public.claim_job(p_kinds text[], p_job_id uuid default null)
returns setof public.jobs
language sql
set search_path = ''
as $$
  update public.jobs set status = 'running', started_at = now(), attempts = attempts + 1
  where id = (
    select id from public.jobs
    where status = 'queued' and kind = any (p_kinds) and (p_job_id is null or id = p_job_id)
      and (
        kind = 'publish'
        or not private.generation_paused()
      )
    order by created_at
    for update skip locked
    limit 1
  )
  returning *;
$$;

revoke execute on function public.claim_job(text[], uuid) from public, anon, authenticated;
grant execute on function public.claim_job(text[], uuid) to service_role;

-- The first worker's claim (E3, packages/generator/src/worker.ts) obeys the same pause.
create or replace function public.claim_next_job()
returns setof public.jobs
language sql
set search_path = ''
as $$
  update public.jobs set status = 'running', started_at = now()
  where id = (
    select id from public.jobs where status = 'queued'
      and (kind = 'publish' or not private.generation_paused())
    order by created_at
    for update skip locked
    limit 1
  )
  returning *;
$$;
revoke execute on function public.claim_next_job() from public, anon, authenticated;
grant execute on function public.claim_next_job() to service_role;

-- A client asking for a round straight through the API during a pause is refused before the
-- round is counted, as the platform's route does (the platform no longer calls this function).
create or replace function public.request_directions(p_site_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if private.generation_paused() then
    raise exception 'generation_paused';
  end if;
  return private.request_directions(p_site_id);
end;
$$;
revoke execute on function public.request_directions(uuid) from public, anon;
grant execute on function public.request_directions(uuid) to authenticated;
