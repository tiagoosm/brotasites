-- The Cloudflare Registrar's test mirror (DOMAINS_REGISTRAR_MODE=sandbox, E51): its orders are
-- kept apart from the real ones. An order keeps the registrar it was made with
-- (lib/server/domain-orders.ts never sends it to another one), its registration costs nothing,
-- it stops once registered, it stays out of the team's costs, and the team can cancel it at any
-- point to clean up after a test.

-- 1. The test registrar.
alter table public.domain_orders drop constraint domain_orders_registrar_check;
alter table public.domain_orders add constraint domain_orders_registrar_check
  check (registrar in ('simulated', 'opensrs', 'cloudflare', 'cloudflare_sandbox'));

-- 2. The team's list: the costs count only real registrations.
create or replace function private.admin_domain_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'orders', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'siteId', o.site_id, 'subdomain', o.subdomain, 'domain', o.domain,
        'registrar', o.registrar, 'state', o.state, 'verification', o.verification,
        'priceUsd', o.price_usd, 'renewalUsd', o.renewal_usd, 'expiresAt', o.expires_at,
        'registeredAt', o.registered_at, 'activeAt', o.active_at, 'attempts', o.attempts,
        'lastError', o.last_error, 'alert', o.alert, 'alertedAt', o.alerted_at,
        'createdAt', o.created_at, 'updatedAt', o.updated_at
      ) order by (o.alert is null), o.updated_at desc), '[]'::jsonb)
      from (select * from public.domain_orders order by updated_at desc limit 500) o
    ),
    'costs', (
      select jsonb_build_object(
        'registeredLast30', count(*) filter (where registered_at > now() - interval '30 days'),
        'costLast30Usd', coalesce(sum(price_usd) filter (where registered_at > now() - interval '30 days'), 0),
        'renewedLast30', count(*) filter (where renewed_at > now() - interval '30 days'),
        'active', count(*) filter (where state in ('active', 'expiring')),
        'yearlyRenewalUsd', coalesce(sum(renewal_usd) filter (where state in ('active', 'expiring')), 0),
        'alerts', count(*) filter (where alert is not null)
      )
      from public.domain_orders
      where registrar <> 'cloudflare_sandbox'
    )
  );
end;
$$;

-- 3. The team's actions: a test order can be cancelled whatever its state (nothing was paid).
create or replace function private.admin_domain_order_act(p_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.domain_orders%rowtype;
begin
  perform private.require_admin();
  select * into o from public.domain_orders where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_action = 'retry' then
    if o.state not in ('requested', 'registering', 'registry_pending', 'registered', 'dns_pending', 'activating', 'active', 'expiring') then
      raise exception 'bad_transition';
    end if;
    update public.domain_orders set next_attempt_at = now(), attempts = 0, alert = null, updated_at = now() where id = p_id;
  elsif p_action = 'resolve' then
    update public.domain_orders set alert = null, updated_at = now() where id = p_id;
  elsif p_action = 'verified' then
    if o.verification <> 'pending' then raise exception 'bad_transition'; end if;
    update public.domain_orders set verification = 'verified', alert = case when alert = 'verification' then null else alert end, updated_at = now() where id = p_id;
  elsif p_action = 'cancel' then
    if not (
      o.state = 'requested'
      or (o.state = 'registering' and o.register_called_at is null)
      or (o.registrar = 'cloudflare_sandbox' and o.state not in ('cancelled', 'expired'))
    ) then
      raise exception 'bad_transition';
    end if;
    update public.domain_orders set state = 'cancelled', last_error = 'cancelled_by_team', alert = null, updated_at = now() where id = p_id;
  else
    raise exception 'bad_request';
  end if;
  insert into public.domain_order_events (order_id, kind, action, outcome, detail)
    values (p_id, 'state', 'team_' || p_action, 'ok', jsonb_build_object('by', (select auth.uid())));
  select * into o from public.domain_orders where id = p_id;
  return jsonb_build_object('id', o.id, 'state', o.state, 'alert', o.alert, 'verification', o.verification);
end;
$$;
