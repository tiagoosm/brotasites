-- Managed domains (E51 part 2): for the plans that include a domain, BrotaSites registers it as
-- the holder and takes it all the way to the air (zone, nameservers, certificate, site served).
-- One row per order; every state change and every real call to a registrar is recorded in
-- domain_order_events. The platform's server (lib/server/domain-orders.ts) moves the orders; the
-- client only reads their own.
--
-- States:
--   requested         the client confirmed the exact name; nothing paid to anyone yet
--   registering       the registration is being asked (or was asked and the answer was lost:
--                     the next attempt reads it back first, never registers twice)
--   registry_pending  the registrar accepted; the registry answers later (.com.br)
--   registered        the domain is BrotaSites' (expires_at set)
--   dns_pending       the zone waits for the registry's nameservers
--   activating        the Worker, the certificate and KV are being set up
--   active            the site answers on the domain
--   failed            stopped, with a stable code for the team (nothing was charged, or the team
--                     has to look: alert)
--   cancelled         stopped before registering (by the team or the client)
--   expiring          renewal due and not paid (E51 part 4)
--   expired           not renewed (E51 part 4)
-- Error codes raised here: site_not_found, not_paid, plan_without_domain, order_exists,
-- domain_taken, name_mismatch, daily_limit, price_limit, bad_request.

create table public.domain_orders (
  id uuid primary key default gen_random_uuid(),
  -- Kept when the site goes (a registered domain is BrotaSites' and costs money): the history
  -- stays, and the routine takes the domain off the air (E51 part 4).
  site_id uuid references public.sites (id) on delete set null,
  subdomain text not null check (subdomain ~ '^[a-z0-9-]{1,63}$'),
  domain text not null check (domain ~ '^[a-z0-9.-]{4,253}$' and domain = lower(domain)),
  tld text not null check (tld in ('.com.br', '.com')),
  registrar text not null check (registrar in ('simulated', 'opensrs', 'cloudflare')),
  state text not null default 'requested' check (state in (
    'requested', 'registering', 'registry_pending', 'registered', 'dns_pending', 'activating',
    'active', 'failed', 'cancelled', 'expiring', 'expired'
  )),
  -- The order's key: the same order never registers twice.
  idempotency_key uuid not null unique default gen_random_uuid(),
  -- The exact name the client confirmed, and when (the explicit confirmation).
  confirmed_name text not null,
  confirmed_at timestamptz not null default now(),
  price_usd numeric(10, 2) check (price_usd is null or price_usd >= 0),
  renewal_usd numeric(10, 2) check (renewal_usd is null or renewal_usd >= 0),
  -- The registrar's reference (OpenSRS order id; the domain at Cloudflare).
  registrar_ref text check (registrar_ref is null or char_length(registrar_ref) <= 100),
  -- Set just before the billable call: from then on, a retry reads the registration back first.
  register_called_at timestamptz,
  registered_at timestamptz,
  expires_at timestamptz,
  -- ICANN registrant verification (gTLDs): not_required, pending, verified.
  verification text not null default 'not_required'
    check (verification in ('not_required', 'pending', 'verified')),
  -- The hosting's steps (lib/server/managed-domain.ts: zone, nameservers, Worker, certificate).
  managed jsonb not null default '{}'::jsonb check (jsonb_typeof(managed) = 'object'),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  -- A stable code for the team (never a registrar's raw text, never the holder's data).
  last_error text check (last_error is null or last_error ~ '^[a-z0-9_]{1,60}$'),
  -- Why the team was told, once per reason: stuck, verification, registry_slow, failed,
  -- registrar_missing, registrant_invalid, price_limit, zone_limit.
  alert text check (alert is null or alert ~ '^[a-z_]{1,40}$'),
  alerted_at timestamptz,
  active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- A domain in one order at a time, and one order in course or done per site.
create unique index domain_orders_domain_once on public.domain_orders (domain)
  where state not in ('failed', 'cancelled', 'expired');
create unique index domain_orders_one_per_site on public.domain_orders (site_id)
  where state not in ('failed', 'cancelled', 'expired') and site_id is not null;
create index domain_orders_due on public.domain_orders (next_attempt_at)
  where state in ('requested', 'registering', 'registry_pending', 'registered', 'dns_pending', 'activating')
    or (state = 'active' and verification = 'pending');
create index domain_orders_registered_today on public.domain_orders (register_called_at)
  where register_called_at is not null;

alter table public.domain_orders enable row level security;
revoke all on public.domain_orders from anon, authenticated;
-- The client sees their order's progress, never the keys, prices paid or the team's notes.
grant select (id, site_id, domain, state, confirmed_at, registered_at, expires_at, active_at, created_at)
  on public.domain_orders to authenticated;
create policy "Owners read the domain orders of their sites" on public.domain_orders
  for select to authenticated
  using (exists (
    select 1 from public.sites s where s.id = site_id and s.owner_id = (select auth.uid())
  ));

-- One row per state change and per real call to a registrar or the hosting (the audit of what
-- cost money). `detail` holds codes and references only, never the holder's data.
create table public.domain_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.domain_orders (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('call', 'state', 'alert')),
  action text not null check (action ~ '^[a-z_]{1,40}$'),
  outcome text not null check (outcome in ('ok', 'error', 'unknown')),
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object')
);
create index domain_order_events_order on public.domain_order_events (order_id, at);
alter table public.domain_order_events enable row level security;
revoke all on public.domain_order_events from anon, authenticated;

-- The client confirmed the exact name. Every money lock that the database can hold, at once:
-- the site is theirs, paid, on a plan with a domain (the plans come from config/pricing.ts),
-- without another order or a connected domain; the name confirmed is the name ordered; the
-- price is under the top; and fewer than p_max_per_day registrations started in 24 hours.
create function public.server_create_domain_order(
  p_site_id uuid,
  p_user_id uuid,
  p_domain text,
  p_confirmed_name text,
  p_tld text,
  p_registrar text,
  p_price_usd numeric,
  p_renewal_usd numeric,
  p_plans_with_domain text[],
  p_max_per_day integer,
  p_max_price_usd numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  plan text;
  o public.domain_orders%rowtype;
begin
  if p_domain is null or p_domain !~ '^[a-z0-9.-]{4,253}$' or p_tld is null
    or p_registrar is null or p_max_per_day is null or p_max_price_usd is null then
    raise exception 'bad_request';
  end if;
  if p_confirmed_name is distinct from p_domain then raise exception 'name_mismatch'; end if;
  select * into site from public.sites where id = p_site_id and owner_id = p_user_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if site.subdomain is null or not private.site_paid(site.id)
    or site.status not in ('publishing', 'live', 'grace') then
    raise exception 'not_paid';
  end if;
  select p.plan into plan from public.payments p
    where p.site_id = site.id and p.purpose = 'publish' and p.status = 'paid'
    order by p.paid_at desc nulls last limit 1;
  if plan is null or not (plan = any (coalesce(p_plans_with_domain, '{}'))) then
    raise exception 'plan_without_domain';
  end if;
  if exists (
    select 1 from public.domain_orders
    where site_id = site.id and state not in ('failed', 'cancelled', 'expired')
  ) or exists (
    select 1 from public.site_domains where site_id = site.id and status <> 'removed'
  ) then
    raise exception 'order_exists';
  end if;
  if exists (
    select 1 from public.domain_orders
    where domain = p_domain and state not in ('failed', 'cancelled', 'expired')
  ) or exists (
    select 1 from public.site_domains
    where status <> 'removed'
      and (host in (p_domain, 'www.' || p_domain) or alias_host in (p_domain, 'www.' || p_domain))
  ) then
    raise exception 'domain_taken';
  end if;
  if p_price_usd is null or p_price_usd > p_max_price_usd then raise exception 'price_limit'; end if;
  -- The daily cap counts orders in course or registered in the last 24 hours; one lock for
  -- every new order, so two at the same time cannot both pass.
  perform pg_advisory_xact_lock(hashtext('domain_orders_daily'));
  if (
    select count(*) from public.domain_orders
    where created_at > now() - interval '24 hours' and state not in ('failed', 'cancelled')
  ) >= p_max_per_day then
    raise exception 'daily_limit';
  end if;
  insert into public.domain_orders (
    site_id, subdomain, domain, tld, registrar, confirmed_name, price_usd, renewal_usd
  ) values (
    site.id, site.subdomain, p_domain, p_tld, p_registrar, p_confirmed_name, p_price_usd, p_renewal_usd
  ) returning * into o;
  insert into public.domain_order_events (order_id, kind, action, outcome, detail)
    values (o.id, 'state', 'requested', 'ok', jsonb_build_object('registrar', p_registrar));
  perform private.add_event(site.id, 'domain_requested', 'Pedido de domínio: ' || p_domain || '.');
  return jsonb_build_object('id', o.id, 'domain', o.domain, 'state', o.state);
end;
$$;

-- The routine takes the orders due, each for 10 minutes (two runs never move the same order).
create function public.server_claim_domain_orders(p_limit integer)
returns setof public.domain_orders
language sql
security definer
set search_path = ''
as $$
  update public.domain_orders o
    set next_attempt_at = now() + interval '10 minutes'
  where o.id in (
    select id from public.domain_orders
    where (
        state in ('requested', 'registering', 'registry_pending', 'registered', 'dns_pending', 'activating')
        -- An active .com whose holder has not confirmed the ICANN email yet.
        or (state = 'active' and verification = 'pending')
      )
      and next_attempt_at <= now()
    order by next_attempt_at
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update skip locked
  )
  returning o.*;
$$;

-- The client's own domain (E25) and a managed domain never on the same site, nor the same name.
create or replace function public.server_domain_request(
  p_site_id uuid,
  p_user_id uuid,
  p_host text,
  p_alias text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  d_row public.site_domains%rowtype;
begin
  if p_host is null or p_host !~ '^[a-z0-9.-]{4,253}$' or (p_alias is not null and p_alias !~ '^[a-z0-9.-]{4,253}$') then
    raise exception 'bad_request';
  end if;
  select * into site from public.sites where id = p_site_id and owner_id = p_user_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if not private.site_paid(site.id) or site.status not in ('publishing', 'live', 'grace', 'suspended') then
    raise exception 'not_paid';
  end if;
  if exists (select 1 from public.site_domains where site_id = site.id and status <> 'removed')
    or exists (
      select 1 from public.domain_orders
      where site_id = site.id and state not in ('failed', 'cancelled', 'expired')
    ) then
    raise exception 'domain_exists';
  end if;
  if exists (
    select 1 from public.site_domains
    where status <> 'removed'
      and (host in (p_host, coalesce(p_alias, p_host)) or alias_host in (p_host, coalesce(p_alias, p_host)))
  ) or exists (
    select 1 from public.domain_orders
    where state not in ('failed', 'cancelled', 'expired')
      and (domain in (p_host, coalesce(p_alias, p_host)) or 'www.' || domain in (p_host, coalesce(p_alias, p_host)))
  ) then
    raise exception 'domain_taken';
  end if;
  insert into public.site_domains (site_id, host, alias_host)
    values (site.id, p_host, p_alias)
    returning * into d_row;
  perform private.add_event(site.id, 'domain_requested', 'Pedido de domínio próprio: ' || p_host || '.');
  return private.domain_json(d_row);
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'server_create_domain_order(uuid, uuid, text, text, text, text, numeric, numeric, text[], integer, numeric)',
    'server_claim_domain_orders(integer)',
    'server_domain_request(uuid, uuid, text, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', fn);
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
end;
$$;
