-- The team panel's "Análises" (owner's request of 2026-12-28): visits without cookies, without IP
-- and without personal data. The platform keeps daily totals only. A visitor is a code of the day
-- made by the server from a random secret; the secret and the codes are deleted when the day ends,
-- so nobody can be followed from one day to the next. Client sites are counted by the Worker.

-- 1. Tables -------------------------------------------------------------------------------

create table public.visit_daily (
  day date not null,
  kind text not null check (kind in ('total', 'page', 'source', 'campaign', 'device')),
  label text not null check (char_length(label) between 1 and 60),
  views integer not null default 0 check (views >= 0),
  visitors integer not null default 0 check (visitors >= 0),
  primary key (day, kind, label)
);

-- Today's codes, only to count each visitor once.
create table public.visit_seen (
  day date not null,
  code text not null check (code ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('visitor', 'address', 'page')),
  label text not null default '',
  hits integer not null default 1,
  primary key (day, code, kind, label)
);

create table public.visit_salts (
  day date primary key,
  salt text not null
);

create table public.site_visits_daily (
  site_id uuid not null references public.sites (id) on delete cascade,
  day date not null,
  visits integer not null check (visits >= 0),
  views integer not null check (views >= 0),
  primary key (site_id, day)
);
create index site_visits_daily_day_idx on public.site_visits_daily (day);

do $$
declare
  name text;
begin
  foreach name in array array['visit_daily', 'visit_seen', 'visit_salts', 'site_visits_daily'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
  end loop;
end;
$$;

-- 2. Counting (server only) ---------------------------------------------------------------

-- The day's secret, made on first use; what is left of earlier days is deleted here.
create function public.server_visit_salt()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := private.br_day(now());
  answer text;
begin
  delete from public.visit_salts where day < today;
  delete from public.visit_seen where day < today;
  insert into public.visit_salts (day, salt)
    values (today, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
    on conflict (day) do nothing;
  select salt into answer from public.visit_salts where day = today;
  return jsonb_build_object('day', today, 'salt', answer);
end;
$$;

-- One more view (and visitor) for a label. Past 200 labels of a kind in a day, "outros".
create function private.count_label(
  p_day date, p_kind text, p_label text, p_views integer, p_visitors integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  final text := p_label;
begin
  if not exists (select 1 from public.visit_daily
      where day = p_day and kind = p_kind and label = p_label)
    and (select count(*) from public.visit_daily where day = p_day and kind = p_kind) >= 200 then
    final := 'outros';
  end if;
  insert into public.visit_daily as v (day, kind, label, views, visitors)
    values (p_day, p_kind, final, p_views, p_visitors)
    on conflict (day, kind, label) do update
      set views = v.views + excluded.views, visitors = v.visitors + excluded.visitors;
end;
$$;
revoke execute on function private.count_label(date, text, text, integer, integer)
  from public, anon, authenticated;

-- One page opened. The origin, the campaign and the device are the visitor's first of the day.
create function public.server_count_visit(
  p_day date, p_visitor text, p_address text, p_page text, p_source text, p_campaign text,
  p_device text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  seen integer;
  new_on_page boolean;
begin
  -- A code made with yesterday's secret, sent just after midnight, is dropped.
  if p_day is distinct from private.br_day(now()) then return false; end if;
  insert into public.visit_seen as s (day, code, kind) values (p_day, p_address, 'address')
    on conflict (day, code, kind, label) do update set hits = s.hits + 1
    returning hits into seen;
  if seen > 3000 then return false; end if;
  insert into public.visit_seen as s (day, code, kind) values (p_day, p_visitor, 'visitor')
    on conflict (day, code, kind, label) do update set hits = s.hits + 1
    returning hits into seen;
  if seen > 500 then return false; end if;
  insert into public.visit_seen (day, code, kind, label) values (p_day, p_visitor, 'page', p_page)
    on conflict do nothing;
  new_on_page := found;
  perform private.count_label(p_day, 'total', 'todas', 1, (seen = 1)::integer);
  perform private.count_label(p_day, 'page', p_page, 1, new_on_page::integer);
  if seen = 1 then
    perform private.count_label(p_day, 'source', p_source, 1, 1);
    perform private.count_label(p_day, 'device', p_device, 1, 1);
    if p_campaign is not null then
      perform private.count_label(p_day, 'campaign', p_campaign, 1, 1);
    end if;
  end if;
  return true;
end;
$$;

-- The Worker's daily totals: [{"subdomain", "day", "visits", "views"}]. An address with no site
-- (deleted since) is left out.
create function public.server_save_site_visits(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved integer;
begin
  insert into public.site_visits_daily as v (site_id, day, visits, views)
    select s.id, (r ->> 'day')::date, (r ->> 'visits')::integer, (r ->> 'views')::integer
    from jsonb_array_elements(p_rows) r
    join public.sites s on s.subdomain = r ->> 'subdomain'
    on conflict (site_id, day) do update set visits = excluded.visits, views = excluded.views;
  get diagnostics saved = row_count;
  return saved;
end;
$$;

-- 3. The panel's reading ------------------------------------------------------------------

create function private.admin_analytics(p_first date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since timestamptz := p_first::timestamp at time zone 'America/Sao_Paulo';
begin
  perform private.require_admin();
  if p_first is null or p_first < private.br_day(now()) - 400 then
    raise exception 'bad_request';
  end if;
  return jsonb_build_object(
    'visitsSince', (select min(day) from public.visit_daily),
    'visits', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'views', views,
        'visitors', visitors) order by day), '[]'::jsonb)
      from public.visit_daily where kind = 'total' and day >= p_first
    ),
    'labels', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'views', views,
        'visitors', visitors) order by kind, visitors desc, views desc, label), '[]'::jsonb)
      from (
        select kind, label, sum(views) as views, sum(visitors) as visitors,
          row_number() over (partition by kind order by sum(visitors) desc, sum(views) desc, label)
            as place
        from public.visit_daily where kind <> 'total' and day >= p_first
        group by kind, label
      ) l where place <= 10
    ),
    'signUpVisitors', (
      select coalesce(sum(visitors), 0) from public.visit_daily
      where kind = 'page' and label = '/cadastro' and day >= p_first
    ),
    'accounts', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'count', n) order by day),
        '[]'::jsonb)
      from (select private.br_day(created_at) as day, count(*) as n
            from auth.users where created_at >= since group by 1) a
    ),
    'sites', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'count', n) order by day),
        '[]'::jsonb)
      from (
        select private.br_day(at) as day, count(*) as n from (
          select created_at as at from public.sites where created_at >= since
          union all
          select site_created_at from public.site_removals where site_created_at >= since
        ) every_site group by 1
      ) c
    ),
    -- The sites started in the period, by the furthest point each one reached until now.
    'funnel', (
      with reached as (
        select private.site_stage(s) as stage, coalesce(c.completed, '{}'::text[]) as completed
        from public.sites s left join public.site_configs c on c.site_id = s.id
        where s.created_at >= since
        union all
        select stage, '{}'::text[] from public.site_removals where site_created_at >= since
      )
      select jsonb_build_object(
        'started', count(*),
        'negocio', count(*) filter (where stage >= 1 or completed @> '{negocio}'),
        'marca', count(*) filter (where stage >= 1 or completed @> '{negocio,marca}'),
        'secoes', count(*) filter (where stage >= 1 or completed @> '{negocio,marca,secoes}'),
        'conteudo', count(*) filter (
          where stage >= 1 or completed @> '{negocio,marca,secoes,conteudo}'),
        'contato', count(*) filter (
          where stage >= 1 or completed @> '{negocio,marca,secoes,conteudo,contato}'),
        'directions', count(*) filter (where stage >= 1),
        'chosen', count(*) filter (where stage >= 2),
        'built', count(*) filter (where stage >= 3),
        'paid', count(*) filter (where stage >= 5),
        'live', count(*) filter (where stage >= 6)
      ) from reached
    ),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', n)
        order by n desc, label), '[]'::jsonb)
      from (
        select min(btrim(c.draft #>> '{business,category}')) as label, count(*) as n
        from public.sites s join public.site_configs c on c.site_id = s.id
        where s.created_at >= since and btrim(c.draft #>> '{business,category}') <> ''
        group by lower(btrim(c.draft #>> '{business,category}'))
        order by n desc, label limit 10
      ) t
    ),
    'cities', (
      select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', n)
        order by n desc, label), '[]'::jsonb)
      from (
        select min(btrim(c.draft #>> '{business,city}')) as label, count(*) as n
        from public.sites s join public.site_configs c on c.site_id = s.id
        where s.created_at >= since and btrim(c.draft #>> '{business,city}') <> ''
        group by lower(btrim(c.draft #>> '{business,city}'))
        order by n desc, label limit 10
      ) t
    ),
    -- Real money only (Stripe's live mode), refunds taken out.
    'plans', (
      select coalesce(jsonb_agg(jsonb_build_object('plan', plan, 'purpose', purpose, 'count', n,
        'cents', cents) order by purpose, plan), '[]'::jsonb)
      from (
        select plan, purpose, count(*) as n, sum(amount_cents) as cents
        from public.payments
        where provider = 'stripe' and livemode and status = 'paid' and paid_at >= since
          and purpose in ('publish', 'renewal')
        group by plan, purpose
      ) p
    ),
    'siteVisitsSince', (select min(day) from public.site_visits_daily),
    'siteVisits', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'visits', visits, 'views', views)
        order by day), '[]'::jsonb)
      from (select day, sum(visits) as visits, sum(views) as views
            from public.site_visits_daily where day >= p_first group by day) d
    ),
    'topSites', (
      select coalesce(jsonb_agg(jsonb_build_object('siteId', site_id, 'name', name,
        'visits', visits, 'views', views) order by visits desc, views desc, name), '[]'::jsonb)
      from (
        select v.site_id, coalesce(nullif(btrim(c.draft #>> '{business,name}'), ''), s.subdomain)
            as name, sum(v.visits) as visits, sum(v.views) as views
        from public.site_visits_daily v
        join public.sites s on s.id = v.site_id
        left join public.site_configs c on c.site_id = v.site_id
        where v.day >= p_first
        group by v.site_id, 2
        order by visits desc, views desc limit 20
      ) t
    )
  );
end;
$$;

create function public.admin_analytics(p_first date)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_analytics(p_first); $$;

-- 4. Who may run what ---------------------------------------------------------------------

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'server_visit_salt()',
    'server_count_visit(date, text, text, text, text, text, text)',
    'server_save_site_visits(jsonb)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', fn);
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
  foreach fn in array array['private.admin_analytics(date)', 'public.admin_analytics(date)'] loop
    execute format('revoke execute on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;
