-- Managed domains, their life after the air (E51 part 4): renewal tied to the site's paid
-- hosting, notices to the client before an unpaid domain lapses, the end after a withdrawal, a
-- deletion or the grace period, and the team's list, actions and costs.

-- 1. Orders: the routine also looks at the domains on the air (renewal, notices), and remembers
--    a renewal asked of a registrar that answers later (Cloudflare: auto-renew).
alter table public.domain_orders
  add column renewal_requested_at timestamptz,
  add column renewed_at timestamptz;

create or replace function public.server_claim_domain_orders(p_limit integer)
returns setof public.domain_orders
language sql
security definer
set search_path = ''
as $$
  update public.domain_orders o
    set next_attempt_at = now() + interval '10 minutes'
  where o.id in (
    select id from public.domain_orders
    where state in (
        'requested', 'registering', 'registry_pending', 'registered', 'dns_pending', 'activating',
        -- E51 part 4: renewal, notices and the end of a domain on the air.
        'active', 'expiring'
      )
      and next_attempt_at <= now()
    order by next_attempt_at
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update skip locked
  )
  returning o.*;
$$;

drop index public.domain_orders_due;
create index domain_orders_due on public.domain_orders (next_attempt_at)
  where state in ('requested', 'registering', 'registry_pending', 'registered', 'dns_pending',
    'activating', 'active', 'expiring');

-- 2. The client's notices: the domain's renewal is due and the hosting is not paid (60, 30 and
--    7 days before it lapses: the client has to act), and the domain lapsed.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'directions_ready', 'site_ready_for_approval', 'changes_requested', 'site_published',
  'site_suspended', 'site_suspension_lifted', 'email_confirmed', 'site_deletion_warning',
  'domain_active', 'domain_failed',
  'site_taken_offline', 'site_back_online', 'site_deletion_scheduled',
  'site_deletion_cancelled', 'site_deleted',
  'team_owner_took_offline', 'team_owner_requested_deletion',
  'withdrawal_received', 'refund_done', 'team_withdrawal_requested',
  -- E51 part 4.
  'domain_renewal_due', 'domain_expired'
));
create unique index notifications_domain_once on public.notifications (site_id, kind, days_left, deadline)
  where kind in ('domain_renewal_due', 'domain_expired');

create function public.server_domain_notice(
  p_site_id uuid,
  p_kind text,
  p_days_left integer,
  p_deadline date
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  added integer;
begin
  if p_kind not in ('domain_renewal_due', 'domain_expired') then raise exception 'bad_request'; end if;
  select owner_id into owner from public.sites where id = p_site_id;
  if owner is null then return false; end if;
  insert into public.notifications (user_id, site_id, kind, days_left, deadline)
    values (owner, p_site_id, p_kind, p_days_left, p_deadline)
    on conflict do nothing;
  get diagnostics added = row_count;
  return added > 0;
end;
$$;

-- 3. The team: every order with its site, alert and cost, and the few actions a person takes.
create function private.admin_domain_orders()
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
    'costs', jsonb_build_object(
      'registeredLast30', (select count(*) from public.domain_orders where registered_at > now() - interval '30 days'),
      'costLast30Usd', (select coalesce(sum(price_usd), 0) from public.domain_orders where registered_at > now() - interval '30 days'),
      'renewedLast30', (select count(*) from public.domain_orders where renewed_at > now() - interval '30 days'),
      'active', (select count(*) from public.domain_orders where state in ('active', 'expiring')),
      'yearlyRenewalUsd', (select coalesce(sum(renewal_usd), 0) from public.domain_orders where state in ('active', 'expiring')),
      'alerts', (select count(*) from public.domain_orders where alert is not null)
    )
  );
end;
$$;
create function public.admin_domain_orders()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_domain_orders(); $$;

-- retry: try again now (clears the alert and the attempts); resolve: the team handled the
-- alert; verified: the holder confirmed the ICANN email; cancel: only before anything was paid.
create function private.admin_domain_order_act(p_id uuid, p_action text)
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
    if not (o.state = 'requested' or (o.state = 'registering' and o.register_called_at is null)) then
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
create function public.admin_domain_order_act(p_id uuid, p_action text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.admin_domain_order_act(p_id, p_action); $$;

revoke execute on function public.server_domain_notice(uuid, text, integer, date) from public, anon, authenticated;
grant execute on function public.server_domain_notice(uuid, text, integer, date) to service_role;
revoke execute on function private.admin_domain_orders() from public, anon;
revoke execute on function public.admin_domain_orders() from public, anon;
grant execute on function private.admin_domain_orders() to authenticated;
grant execute on function public.admin_domain_orders() to authenticated;
revoke execute on function private.admin_domain_order_act(uuid, text) from public, anon;
revoke execute on function public.admin_domain_order_act(uuid, text) from public, anon;
grant execute on function private.admin_domain_order_act(uuid, text) to authenticated;
grant execute on function public.admin_domain_order_act(uuid, text) to authenticated;
