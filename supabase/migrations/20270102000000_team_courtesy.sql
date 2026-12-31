-- E67: the team's accounts create, redo, edit and publish their own sites without limits and
-- without paying (docs/product.md, "Team accounts"). Everyone else stays as they were.
--
--   1. One rule: private.is_team_account, always asked with the site's owner. Someone on the team
--      working on a client's site does not free the client, and leaving the team brings the
--      normal limits back.
--   2. A courtesy is its own record, never a payment: no revenue, no funnel, no balance.
--   3. The limits kept in the database, lifted for the team's own sites.
--   4. Publishing by courtesy.
--
-- Safe to run before the code that uses it: the functions keep their names and arguments, and the
-- new fields are additions.

-- 1. Who is on the team ----------------------------------------------------------------------

create function private.is_team_account(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = p_user_id);
$$;
revoke execute on function private.is_team_account(uuid) from public, anon, authenticated;
grant execute on function private.is_team_account(uuid) to service_role;

create function public.server_is_team_account(p_user_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_team_account(p_user_id); $$;
revoke execute on function public.server_is_team_account(uuid) from public, anon, authenticated;
grant execute on function public.server_is_team_account(uuid) to service_role;

create or replace function private.is_admin_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_team_account((select auth.uid()));
$$;

-- 2. The courtesy ----------------------------------------------------------------------------

create table public.site_courtesies (
  site_id uuid primary key references public.sites (id) on delete cascade,
  -- Kept without the person when their account goes.
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now()
);
create index site_courtesies_granted_by_idx on public.site_courtesies (granted_by);
alter table public.site_courtesies enable row level security;
revoke all on public.site_courtesies from anon, authenticated;
grant select (site_id, granted_at) on public.site_courtesies to authenticated;
-- Read only: it is written by server_publish_courtesy alone.
revoke all on public.site_courtesies from service_role;
grant select on public.site_courtesies to service_role;
create policy "Owners read their courtesy" on public.site_courtesies
  for select to authenticated
  using (exists (
    select 1 from public.sites s where s.id = site_id and s.owner_id = (select auth.uid())
  ));

-- Paid, or published by courtesy: what decides everything technical (pages drawn, publishing,
-- never cleaned up). private.site_paid stays what it was, real payments only, and is the one
-- behind money, domains and the AI balance.
create function private.site_released(p_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.site_paid(p_site_id)
    or exists (select 1 from public.site_courtesies where site_id = p_site_id);
$$;
revoke execute on function private.site_released(uuid) from public, anon, authenticated;
grant execute on function private.site_released(uuid) to service_role;

create or replace function private.open_sites(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.sites s
  where s.owner_id = p_user_id
    and s.status = any(private.open_statuses())
    and not private.site_released(s.id);
$$;

create or replace function private.remove_unpaid_site(p_site_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  queued boolean := false;
begin
  select * into site from public.sites where id = p_site_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if private.site_released(site.id) or not (site.status = any(private.open_statuses())) then
    raise exception 'not_removable';
  end if;
  insert into public.site_removals
    (site_id, owner_id, reason, last_status, stage, direction_rounds, site_created_at)
    values (site.id, site.owner_id, p_reason, site.status, private.site_stage(site),
            site.direction_rounds, site.created_at);
  delete from public.payments where site_id = site.id and status in ('pending', 'failed');
  if site.subdomain is not null or site.status <> 'draft' then
    insert into public.site_purges (site_id, subdomain) values (site.id, site.subdomain);
    queued := true;
  end if;
  delete from public.sites where id = site.id;
  return jsonb_build_object('siteId', site.id, 'ownerId', site.owner_id,
    'subdomain', site.subdomain, 'queued', queued, 'removed', true);
end;
$$;

-- The funnel is about people who may pay: a courtesy stops at "approved", never paid or live.
create or replace function private.site_stage(s public.sites)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not private.site_paid(s.id)
      and exists (select 1 from public.site_courtesies c where c.site_id = s.id) then 4
    when s.published_at is not null then 6
    when private.site_paid(s.id) then 5
    when s.approved_at is not null then 4
    when s.status in ('in_review', 'awaiting_approval', 'publishing', 'live', 'grace', 'suspended')
      or exists (select 1 from public.review_reports r where r.site_id = s.id) then 3
    when s.approved_direction is not null then 2
    when exists (select 1 from public.site_directions d where d.site_id = s.id) then 1
    else 0
  end;
$$;

-- 3. The limits ------------------------------------------------------------------------------

create or replace function private.allowed_open_sites(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  -- For the team, a number nobody reaches.
  select case when private.is_team_account(p_user_id) then 1000000 else (select open_sites_per_account from private.platform_limits)
       + coalesce((select extra from public.account_site_slots where user_id = p_user_id), 0) end;
$$;

create or replace function private.my_site_slots()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'open', private.open_sites((select auth.uid())),
    'allowed', private.allowed_open_sites((select auth.uid())),
    'openSiteId', (
      select s.id from public.sites s
      where s.owner_id = (select auth.uid())
        and s.status = any(private.open_statuses()) and not private.site_released(s.id)
      order by s.updated_at desc limit 1
    )
  );
$$;

create or replace function private.start_directions(p_site_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  lim private.platform_limits%rowtype;
  job_id uuid;
  next_round integer;
  free_rounds integer;
  available timestamptz;
  team boolean := private.is_team_account(p_user_id);
begin
  if p_user_id is null or not private.email_confirmed(p_user_id) then
    raise exception 'email_not_confirmed';
  end if;
  select * into site from public.sites
    where id = p_site_id and owner_id = p_user_id
    for update;
  if not found then raise exception 'site_not_found'; end if;
  if site.schema_version <> '1.2' then raise exception 'needs_v12'; end if;
  if site.status not in ('draft', 'awaiting_direction_choice', 'needs_attention') then
    raise exception 'wrong_status';
  end if;

  select * into lim from private.platform_limits;
  free_rounds := lim.free_direction_rounds + site.extra_direction_rounds;
  if not team and site.direction_rounds >= free_rounds and site.last_directions_at is not null then
    available := site.last_directions_at + make_interval(secs => lim.extra_round_wait_seconds);
    if available > now() then
      return jsonb_build_object('ok', false, 'reason', 'wait', 'availableAt', available,
        'used', site.direction_rounds, 'free', free_rounds);
    end if;
  end if;
  -- The AI's own daily limits per site and per account (packages/ai) stay as they were.
  if not team then
    perform private.hit_rate_limit('directions:site:' || p_site_id, 20, interval '1 day');
    perform private.hit_rate_limit('directions:user:' || p_user_id, 40, interval '1 day');
  end if;

  next_round := case
    when exists (select 1 from public.site_directions d where d.site_id = p_site_id) then site.round + 1
    else site.round
  end;
  update public.sites
    set status = 'generating_directions', round = next_round, status_message = null,
        direction_rounds = direction_rounds + 1, last_directions_at = now(), last_activity_at = now()
    where id = p_site_id;
  insert into public.jobs (site_id, kind, payload)
    values (p_site_id, 'directions', jsonb_build_object('round', next_round))
    returning id into job_id;
  perform private.add_event(p_site_id, 'directions_requested',
    case when next_round = 0 then 'Recebemos suas respostas. Estamos criando as 3 direções.'
         else 'Pedido de novas direções recebido.' end);
  return jsonb_build_object('ok', true, 'jobId', job_id, 'used', site.direction_rounds + 1,
    'free', free_rounds);
end;
$$;

create or replace function private.directions_quota(p_site_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  lim private.platform_limits%rowtype;
  free_rounds integer;
  available timestamptz;
  team boolean;
begin
  select * into site from public.sites where id = p_site_id and owner_id = (select auth.uid());
  if not found then raise exception 'site_not_found'; end if;
  team := private.is_team_account(site.owner_id);
  select * into lim from private.platform_limits;
  free_rounds := lim.free_direction_rounds + site.extra_direction_rounds;
  if not team and site.direction_rounds >= free_rounds and site.last_directions_at is not null then
    available := site.last_directions_at + make_interval(secs => lim.extra_round_wait_seconds);
    if available <= now() then available := null; end if;
  end if;
  return jsonb_build_object('used', site.direction_rounds, 'free', free_rounds,
    'availableAt', available, 'unlimited', team);
end;
$$;

create or replace function private.request_rebuild(p_site_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  job_id uuid;
begin
  select * into site from public.sites
    where id = p_site_id and owner_id = (select auth.uid())
    for update;
  if not found then raise exception 'site_not_found'; end if;
  if site.approved_direction is null or site.status not in ('awaiting_approval', 'needs_attention', 'live') then
    raise exception 'wrong_status';
  end if;
  if not private.is_team_account(site.owner_id) then
    perform private.hit_rate_limit('rebuild:site:' || p_site_id, 30, interval '1 day');
  end if;

  update public.sites set status = 'building', status_message = null where id = p_site_id;
  insert into public.jobs (site_id, kind, payload)
    values (p_site_id, 'build', jsonb_build_object('rebuild', true, 'wasLive', site.status = 'live'))
    returning id into job_id;
  perform private.add_event(p_site_id, 'rebuild_requested', 'Alterações recebidas. Estamos montando o site de novo.');
  return job_id;
end;
$$;

create or replace function public.server_request_category(
  p_site_id uuid,
  p_user_id uuid,
  p_text text,
  p_normalized text,
  p_daily_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today integer;
  new_id uuid;
begin
  if not exists (select 1 from public.sites where id = p_site_id and owner_id = p_user_id) then
    raise exception 'site_not_found';
  end if;
  -- One request at a time per account, so two tabs cannot pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended('category_requests:' || p_user_id::text, 0));
  select count(*) into today from public.category_requests
    where account_id = p_user_id and created_at >= now() - interval '1 day';
  if today >= p_daily_limit and not private.is_team_account(p_user_id) then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  insert into public.category_requests (account_id, site_id, text, normalized)
    values (p_user_id, p_site_id, p_text, p_normalized)
    returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end;
$$;

create or replace function private.idle_candidate(s public.sites)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Generating, building and in review wait on us, not on the person: never removed.
  select s.status in ('draft', 'awaiting_direction_choice', 'awaiting_approval', 'needs_attention')
    and s.schema_version = '1.2'
    and not private.site_released(s.id)
    and not private.is_team_account(s.owner_id)
    and not exists (select 1 from public.jobs j where j.site_id = s.id and j.status in ('queued', 'running'));
$$;

-- What the team spends is still counted and shown; only the ceiling does not hold it.
create or replace function public.ai_account_balance(p_account uuid, p_site uuid, p_limit numeric)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with calls as (
    select created_at, cost_usd from public.ai_calls
    where created_at > now() - interval '30 days'
      and (account_id = p_account or owner_key = (
        select private.ai_owner_key(email) from auth.users where id = p_account
      ))
  ),
  credits as (
    select p.paid_at from public.payments p
    join public.sites s on s.id = p.site_id
    where s.owner_id = p_account and p.purpose = 'publish' and p.status = 'paid'
      and p.paid_at > now() - interval '30 days'
  ),
  standing as (
    select coalesce((select sum(cost_usd) from calls), 0) as spent,
      p_limit * (1 + (select count(*) from credits)) as cap,
      private.is_team_account(p_account) as team
  )
  select jsonb_build_object(
    'open', team or spent < cap or private.site_paid(p_site),
    'unlimited', team,
    'spentUsd', spent,
    'limitUsd', cap,
    -- When enough old calls leave the window (a paid site's balance leaves it too).
    'opensAt', case when team or spent < cap then null else (
      select min(c.created_at) + interval '30 days' from calls c
      where (select coalesce(sum(l.cost_usd), 0) from calls l where l.created_at > c.created_at)
        < p_limit * (1 + (select count(*) from credits k where k.paid_at > c.created_at))
    ) end
  )
  from standing;
$$;

-- 4. Publishing ------------------------------------------------------------------------------

create or replace function public.server_approve(
  p_site_id uuid,
  p_plan text,
  p_amount_cents integer,
  p_provider text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  payment_id uuid;
  job_id uuid;
begin
  if p_plan is null or p_plan not in ('essencial', 'completo', 'premium') then
    raise exception 'invalid_plan';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid_amount'; end if;
  select * into site from public.sites where id = p_site_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if not private.email_confirmed(site.owner_id) then raise exception 'email_not_confirmed'; end if;
  if site.status <> 'awaiting_approval' or site.approved_direction is null then
    raise exception 'wrong_status';
  end if;
  if site.subdomain is null then raise exception 'no_subdomain'; end if;

  update public.sites set approved_at = coalesce(approved_at, now()) where id = p_site_id;

  -- Already paid, or a courtesy (a change after publishing): publish again, whatever plan is asked.
  if private.site_released(p_site_id) then
    update public.sites set status = 'publishing', status_message = null where id = p_site_id;
    insert into public.jobs (site_id, kind) values (p_site_id, 'publish') returning id into job_id;
    perform private.add_event(p_site_id, 'approved', 'Site aprovado. Estamos colocando no ar.');
    return jsonb_build_object('jobId', job_id);
  end if;

  -- The same plan asked twice: the same pending payment. Another plan: a new one.
  select id into payment_id from public.payments
    where site_id = p_site_id and purpose = 'publish' and status = 'pending'
      and provider = p_provider and plan = p_plan and amount_cents = p_amount_cents
    order by created_at desc
    limit 1;
  if payment_id is null then
    insert into public.payments (site_id, purpose, provider, plan, amount_cents)
      values (p_site_id, 'publish', p_provider, p_plan, p_amount_cents)
      returning id into payment_id;
    perform private.add_event(p_site_id, 'approved', 'Site aprovado. Falta o pagamento para colocar no ar.');
  end if;
  return jsonb_build_object('paymentId', payment_id);
end;
$$;

-- "Publicar (cortesia da equipe)": the person's own site, and only while they are on the team.
-- Service role only; the route also refuses a password-reset session. The row lock and the status
-- make a second click fail with wrong_status.
create function public.server_publish_courtesy(p_site_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  job_id uuid;
  given boolean := false;
begin
  select * into site from public.sites where id = p_site_id and owner_id = p_user_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if not private.is_team_account(site.owner_id) then raise exception 'not_team'; end if;
  if not private.email_confirmed(site.owner_id) then raise exception 'email_not_confirmed'; end if;
  if site.status <> 'awaiting_approval' or site.approved_direction is null then
    raise exception 'wrong_status';
  end if;
  if site.subdomain is null then raise exception 'no_subdomain'; end if;

  if not private.site_released(site.id) then
    insert into public.site_courtesies (site_id, granted_by) values (site.id, p_user_id);
    given := true;
  end if;
  update public.sites
    set approved_at = coalesce(approved_at, now()), status = 'publishing', status_message = null
    where id = site.id;
  insert into public.jobs (site_id, kind) values (site.id, 'publish') returning id into job_id;
  perform private.add_event(site.id, 'approved', 'Site aprovado. Estamos colocando no ar.');
  -- Whether this call is the one that gave it: a site already paid for, or published before, is not.
  return jsonb_build_object('jobId', job_id, 'courtesy', given);
end;
$$;
revoke execute on function public.server_publish_courtesy(uuid, uuid) from public, anon, authenticated;
grant execute on function public.server_publish_courtesy(uuid, uuid) to service_role;

-- The panel: a courtesy is neither open nor abandoned, and the team reaches no limit of rounds.
create or replace function private.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb := '{}'::jsonb;
  period text;
  since timestamptz;
  funnel jsonb;
  cost numeric;
  created integer;
  paid integer;
begin
  perform private.require_admin();
  foreach period in array array['7', '30', 'all'] loop
    since := case when period = 'all' then '-infinity'::timestamptz
                  else now() - make_interval(days => period::integer) end;
    with all_sites as (
      select private.site_stage(s) as stage from public.sites s where s.created_at >= since
      union all
      select r.stage from public.site_removals r where r.site_created_at >= since
    )
    select jsonb_build_object(
      'created', count(*),
      'directions', count(*) filter (where stage >= 1),
      'chosen', count(*) filter (where stage >= 2),
      'built', count(*) filter (where stage >= 3),
      'approved', count(*) filter (where stage >= 4),
      'paid', count(*) filter (where stage >= 5),
      'live', count(*) filter (where stage >= 6)
    ) into funnel from all_sites;
    created := (funnel ->> 'created')::integer;
    select coalesce(sum(cost_usd), 0) into cost from public.ai_calls where created_at >= since;
    select count(*) into paid from public.payments
      where purpose = 'publish' and status = 'paid' and paid_at >= since;
    result := result || jsonb_build_object(period, jsonb_build_object(
      'accounts', (select count(*) from auth.users where created_at >= since),
      'confirmed', (select count(*) from auth.users where created_at >= since and email_confirmed_at is not null),
      'funnel', funnel,
      'costUsd', cost,
      'aiCalls', (select count(*) from public.ai_calls where created_at >= since),
      'paidSites', paid,
      'costPerSite', case when created > 0 then round(cost / created, 6) end,
      'costPerPaidSite', case when paid > 0 then round(cost / paid, 6) end
    ));
  end loop;
  return result || jsonb_build_object(
    'abandoned', (
      select coalesce(jsonb_object_agg(stage::text, n), '{}'::jsonb) from (
        select private.site_stage(s) as stage, count(*) as n from public.sites s
        where s.status = any(private.open_statuses()) and not private.site_released(s.id)
          and s.last_activity_at < now() - interval '7 days'
        group by 1
      ) a
    ),
    'today', jsonb_build_object(
      'day', private.br_day(now()),
      'spentUsd', coalesce((select usd from public.ai_spend where day = private.br_day(now())), 0)
    )
  );
end;
$$;

create or replace function private.admin_accounts(
  p_query text,
  p_filter text,
  p_sort text,
  p_limit integer,
  p_offset integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text;
  page_rows jsonb;
  total integer;
begin
  perform private.require_admin();
  if p_limit not between 1 and 50 or p_offset not between 0 and 100000
     or coalesce(p_filter, '') not in ('', 'confirmed', 'open', 'paid', 'limit')
     or coalesce(p_sort, '') not in ('', 'recent', 'oldest', 'cost', 'email')
     or char_length(coalesce(p_query, '')) > 120 then
    raise exception 'bad_request';
  end if;
  -- The search is literal: % and _ typed by the team are not wildcards.
  pattern := '%' || replace(replace(replace(coalesce(p_query, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with accounts as (
    select u.id, u.email, u.created_at, u.email_confirmed_at, p.full_name,
      (select count(*) from public.sites s where s.owner_id = u.id
         and s.status = any(private.open_statuses()) and not private.site_released(s.id)) as open_sites,
      (select count(*) from public.sites s where s.owner_id = u.id and private.site_paid(s.id)) as paid_sites,
      not private.is_team_account(u.id)
        and exists (select 1 from public.sites s, private.platform_limits l
              where s.owner_id = u.id
                and s.direction_rounds >= l.free_direction_rounds + s.extra_direction_rounds) as at_limit,
      (select coalesce(sum(a.cost_usd), 0) from public.ai_calls a where a.account_id = u.id) as cost_usd
    from auth.users u
    left join public.profiles p on p.id = u.id
    where coalesce(p_query, '') = ''
       or u.email ilike pattern escape '\'
       or p.full_name ilike pattern escape '\'
  ),
  filtered as (
    select * from accounts
    where case coalesce(p_filter, '')
      when 'confirmed' then email_confirmed_at is not null
      when 'open' then open_sites > 0
      when 'paid' then paid_sites > 0
      when 'limit' then at_limit
      else true end
  )
  select (select count(*) from filtered),
    coalesce(jsonb_agg(jsonb_build_object(
      'userId', id, 'email', email, 'name', full_name, 'createdAt', created_at,
      'confirmed', email_confirmed_at is not null, 'openSites', open_sites,
      'paidSites', paid_sites, 'atLimit', at_limit, 'costUsd', cost_usd)), '[]'::jsonb)
    into total, page_rows
  from (
    select * from filtered
    order by
      case when coalesce(p_sort, '') in ('', 'recent') then created_at end desc,
      case when p_sort = 'oldest' then created_at end asc,
      case when p_sort = 'cost' then cost_usd end desc,
      case when p_sort = 'email' then email end asc,
      id
    limit p_limit offset p_offset
  ) page;
  return jsonb_build_object('total', total, 'rows', page_rows);
end;
$$;

create or replace function private.admin_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account jsonb;
  lim private.platform_limits%rowtype;
begin
  perform private.require_admin();
  select jsonb_build_object('userId', u.id, 'email', u.email, 'name', p.full_name,
    'createdAt', u.created_at, 'lastSignInAt', u.last_sign_in_at,
    'confirmed', u.email_confirmed_at is not null)
    into account
    from auth.users u left join public.profiles p on p.id = u.id
    where u.id = p_user_id;
  if account is null then raise exception 'not_found'; end if;
  select * into lim from private.platform_limits;
  insert into public.admin_decisions (admin_id, action, target_user_id)
    values ((select auth.uid()), 'view_account', p_user_id);
  return account || jsonb_build_object(
    'slotGrant', (select jsonb_build_object('extra', extra, 'reason', reason, 'grantedAt', granted_at)
                  from public.account_site_slots where user_id = p_user_id),
    'openSites', private.open_sites(p_user_id),
    'allowedOpenSites', private.allowed_open_sites(p_user_id),
    'sites', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'siteId', s.id, 'name', sc.draft #>> '{business,name}', 'status', s.status,
        'subdomain', s.subdomain, 'paid', private.site_paid(s.id),
        'costUsd', (select coalesce(sum(cost_usd), 0) from public.ai_calls a where a.site_id = s.id),
        'rounds', s.direction_rounds,
        'freeRounds', lim.free_direction_rounds + s.extra_direction_rounds,
        'nextRoundAt', case
          when not private.is_team_account(p_user_id)
               and s.direction_rounds >= lim.free_direction_rounds + s.extra_direction_rounds
               and s.last_directions_at + make_interval(secs => lim.extra_round_wait_seconds) > now()
          then s.last_directions_at + make_interval(secs => lim.extra_round_wait_seconds) end,
        'lastActivityAt', s.last_activity_at,
        'deletesAt', case when private.idle_candidate(s) then private.idle_deadline(s, lim.idle_days) end,
        'createdAt', s.created_at) order by s.created_at desc), '[]'::jsonb)
      from public.sites s left join public.site_configs sc on sc.site_id = s.id
      where s.owner_id = p_user_id
    ),
    'events', (
      select coalesce(jsonb_agg(jsonb_build_object('siteId', e.site_id, 'kind', e.kind,
        'message', e.message, 'at', e.created_at) order by e.created_at desc), '[]'::jsonb)
      from (
        select e.* from public.site_events e join public.sites s on s.id = e.site_id
        where s.owner_id = p_user_id order by e.created_at desc limit 20
      ) e
    )
  );
end;
$$;
