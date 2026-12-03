-- E52 (team panel, Sites): when a site's status last changed, so "Em produção" can say how long
-- a site has been in its stage and whether it is stuck. No backfill: sites from before this
-- migration keep null, and the panel shows their time as an estimate from updated_at.
-- Also the per-site facts the Sites tabs show, computed here so no row limit of the API can cut
-- a sum short: AI cost, the newest failed job, and finished publications.

alter table public.sites add column status_changed_at timestamptz;

-- Always the server's clock, also on insert (a seed or restore does not keep its own value).
create function private.touch_status_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function private.touch_status_changed() from public, anon, authenticated;

create trigger sites_touch_status_changed before insert or update of status on public.sites
  for each row execute function private.touch_status_changed();

create index sites_status_changed_idx on public.sites (status, status_changed_at);

-- The facts of "Em produção" and "Precisam de atenção" for up to 200 sites: the AI cost summed
-- here and each site's newest failed job (its error is masked by the platform before it leaves).
create function public.server_site_pipeline_facts(p_site_ids uuid[])
returns table (
  site_id uuid,
  ai_cost_usd numeric,
  job_id uuid,
  job_kind text,
  job_status text,
  job_attempts integer,
  job_error text,
  job_payload jsonb,
  job_created_at timestamptz,
  job_started_at timestamptz,
  job_finished_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    s.id,
    coalesce((select sum(c.cost_usd) from public.ai_calls c where c.site_id = s.id), 0),
    j.id, j.kind, j.status, j.attempts, j.error, j.payload, j.created_at, j.started_at, j.finished_at
  from unnest(p_site_ids[1:200]) as s(id)
  left join lateral (
    select * from public.jobs f
    where f.site_id = s.id and f.status = 'failed'
    order by f.created_at desc
    limit 1
  ) j on true;
$$;
revoke execute on function public.server_site_pipeline_facts(uuid[]) from public, anon, authenticated;
grant execute on function public.server_site_pipeline_facts(uuid[]) to service_role;

-- "No ar": each site's finished publications (its version) and the newest one (its last deploy).
create function public.server_site_publish_facts(p_site_ids uuid[])
returns table (site_id uuid, versions integer, last_deploy_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select j.site_id, count(*)::integer, max(j.finished_at)
  from public.jobs j
  where j.site_id = any (p_site_ids[1:200]) and j.kind = 'publish' and j.status = 'done'
  group by j.site_id;
$$;
revoke execute on function public.server_site_publish_facts(uuid[]) from public, anon, authenticated;
grant execute on function public.server_site_publish_facts(uuid[]) to service_role;
