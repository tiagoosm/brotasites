-- Withdrawing from a renewal on the site's page (E55, owner's decision of 2026-12-08).
--
-- A renewal is a new purchase, so the 7-day withdrawal applies to it too (CDC art. 49), and
-- Decreto 7.962/2013 art. 5 § 1 lets the consumer withdraw through the same tool used to buy:
-- the renewal is bought on the site's page, so it is withdrawn there too. Within
-- `withdrawal_days` (7) of paying a renewal, the owner asks; a refund request of kind 'renewal'
-- for the full amount is recorded and the team is told to refund it (the same "Reembolsar na
-- Stripe" button as a withdrawal). The site is not touched: once refunded, the renewal stops
-- counting (it is no longer 'paid'), so the hosting ends where it ended before it, and the
-- daily renewal routine takes it from there. A domain already renewed at the registrar is not
-- undone (the Terms say so).

-- 1. The new kind of request and its notices ---------------------------------------------------

alter table public.refund_requests drop constraint refund_requests_kind_check;
alter table public.refund_requests
  add constraint refund_requests_kind_check check (kind in ('withdrawal', 'team', 'renewal'));

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'directions_ready', 'site_ready_for_approval', 'changes_requested', 'site_published',
  'site_suspended', 'site_suspension_lifted', 'email_confirmed', 'site_deletion_warning',
  'domain_active', 'domain_failed',
  'site_taken_offline', 'site_back_online', 'site_deletion_scheduled',
  'site_deletion_cancelled', 'site_deleted',
  'team_owner_took_offline', 'team_owner_requested_deletion',
  'withdrawal_received', 'refund_done', 'team_withdrawal_requested',
  'domain_renewal_due', 'domain_expired',
  'team_payment_refunded', 'team_payment_disputed', 'team_dispute_closed',
  'renewal_due', 'site_in_grace', 'site_offline_unpaid', 'site_renewed',
  -- E55.
  'renewal_withdrawal_received', 'team_renewal_withdrawal_requested'
));

-- 2. Withdrawing (the owner, from the site's page) ---------------------------------------------

-- Answers {requestId, requestedAt, amountCents, status, changed}; raises 'site_not_found' for
-- someone else's site and 'withdrawal_expired' when no renewal was paid in the last 7 days.
create function public.server_withdraw_renewal(p_site_id uuid, p_owner_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  payment public.payments%rowtype;
  request public.refund_requests%rowtype;
begin
  site := private.takedown_site(p_site_id, 'owner', p_owner_id);
  -- The newest renewal paid within the window (refunded since counts too: it answers below).
  select p.* into payment from public.payments p
    where p.site_id = site.id and p.purpose = 'renewal' and p.status in ('paid', 'refunded')
      and p.paid_at is not null
      and p.paid_at > now() - make_interval(days => private.withdrawal_days())
    order by p.paid_at desc
    limit 1;
  if payment.id is null then raise exception 'withdrawal_expired'; end if;

  -- Asked twice (or refunded by the team already): the first request stands.
  select * into request from public.refund_requests where payment_id = payment.id;
  if found then
    return jsonb_build_object('requestId', request.id, 'requestedAt', request.requested_at,
      'amountCents', request.amount_cents, 'status', request.status, 'changed', false);
  end if;
  if payment.status <> 'paid' then raise exception 'withdrawal_expired'; end if;

  insert into public.refund_requests (site_id, payment_id, owner_id, kind, amount_cents)
    values (site.id, payment.id, site.owner_id, 'renewal', payment.amount_cents)
    returning * into request;
  perform private.add_event(site.id, 'renewal_withdrawal_received',
    'Recebemos sua desistência da renovação. O valor pago será devolvido.');
  perform private.notify(site.owner_id, site.id, 'renewal_withdrawal_received');
  perform private.notify_team(site.id, 'team_renewal_withdrawal_requested');
  return jsonb_build_object('requestId', request.id, 'requestedAt', request.requested_at,
    'amountCents', request.amount_cents, 'status', request.status, 'changed', true);
end;
$$;

revoke execute on function public.server_withdraw_renewal(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.server_withdraw_renewal(uuid, uuid) to service_role;

-- 3. The team's list of refunds to make says which kind each is ------------------------------

drop function public.server_open_refunds(integer);
create function public.server_open_refunds(p_limit integer)
returns table (id uuid, site_id uuid, subdomain text, amount_cents integer,
               requested_at timestamptz, kind text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.site_id, coalesce(s.subdomain, p.retained_customer ->> 'subdomain'),
         r.amount_cents, r.requested_at, r.kind
  from public.refund_requests r
  left join public.sites s on s.id = r.site_id
  left join public.payments p on p.id = r.payment_id
  where r.status = 'requested'
  order by r.requested_at
  limit least(greatest(p_limit, 1), 100);
$$;
revoke execute on function public.server_open_refunds(integer) from public, anon, authenticated;
grant execute on function public.server_open_refunds(integer) to service_role;
