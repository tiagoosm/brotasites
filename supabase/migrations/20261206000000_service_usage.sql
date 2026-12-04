-- E52 PR 3: daily usage of the services the platform runs on (AI, Supabase, Cloudflare; more in
-- PR 4), for the team panel's "Serviços" page. One row per (service, metric, day): a second
-- collection on the same day replaces the values. Written only by the server (service role);
-- read by the team. No client data: counts, sizes and dollars.

create table public.service_usage_snapshots (
  service text not null
    check (service in ('ai', 'supabase', 'cloudflare', 'trigger', 'resend', 'vercel', 'domains', 'asaas')),
  metric text not null check (metric ~ '^[a-z0-9_]{1,40}$'),
  day date not null,
  value numeric not null check (value >= 0),
  limit_value numeric check (limit_value is null or limit_value >= 0),
  cost_usd numeric check (cost_usd is null or cost_usd >= 0),
  quality text not null check (quality in ('real', 'estimado')),
  collected_at timestamptz not null default now(),
  primary key (service, metric, day)
);

create index service_usage_snapshots_day_idx on public.service_usage_snapshots (day);

alter table public.service_usage_snapshots enable row level security;
revoke all on public.service_usage_snapshots from anon, authenticated;
grant select on public.service_usage_snapshots to authenticated;
grant all on public.service_usage_snapshots to service_role;

create policy "Team reads service usage" on public.service_usage_snapshots
  for select to authenticated
  using ((select private.is_admin()));

-- The project's own usage, read by the server's collector: database size, stored files and the
-- people who signed in this month (an estimate of Supabase's MAU, which counts differently).
create function public.server_supabase_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'dbBytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'storageBytes', coalesce(
      (select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0),
    'mau', (select count(*) from auth.users u
            where u.last_sign_in_at >= date_trunc('month', now()))
  );
$$;

revoke execute on function public.server_supabase_usage() from public, anon, authenticated;
grant execute on function public.server_supabase_usage() to service_role;
