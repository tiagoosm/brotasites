-- E54 PR 1: the yearly renewal, paid from the dashboard through Stripe's hosted Checkout (the
-- same flow as the publishing, E53). Each renewal row carries the period it covers, from the end
-- of the hosting already paid, for 12 months: renewing early never loses days, a refunded renewal
-- stops counting on its own, and the database refuses two renewals for one period. The server
-- (lib/renewal.ts) decides when the window is open and sends the plan's price; this function
-- checks the site, its owner and its plan, and opens one pending payment per period.

-- 1. The period a renewal covers ---------------------------------------------------------------

alter table public.payments
  add column covers_from timestamptz,
  add column covers_until timestamptz,
  add constraint payments_covers_check check (
    (covers_from is null and covers_until is null)
    or (covers_from is not null and covers_until is not null and covers_until > covers_from)
  ),
  -- Only a renewal has a period (the publishing's comes from its plan's hosting months).
  add constraint payments_covers_purpose_check check (
    purpose = 'renewal' or covers_from is null
  );

-- One renewal waiting or paid per site and period.
create unique index payments_renewal_period_idx on public.payments (site_id, covers_from)
  where purpose = 'renewal' and status in ('pending', 'paid');

-- The client sees the period on the site's page.
grant select (covers_from, covers_until) on public.payments to authenticated;

-- The end of a renewal's period: 12 calendar months later in UTC, whatever the session's time
-- zone (29 February ends on 28 February, as the server's lib/renewal.ts computes it).
create function private.renewal_period_end(p_from timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select ((p_from at time zone 'UTC') + interval '12 months') at time zone 'UTC';
$$;

-- 2. Opening a renewal --------------------------------------------------------------------------

-- p_covers_from is the end of the hosting already paid (lib/renewal.ts); the period is 12 months
-- from it. Answers {result: 'opened'|'existing', paymentId} or {result: 'refused', reason}.
create function public.server_renewal_open(
  p_site_id uuid,
  p_owner_id uuid,
  p_plan text,
  p_amount_cents integer,
  p_covers_from timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  publish_plan text;
  found_id uuid;
  found_status text;
begin
  if p_amount_cents is null or p_amount_cents <= 0 or p_covers_from is null or p_plan is null then
    return jsonb_build_object('result', 'refused', 'reason', 'bad_request');
  end if;
  select * into site from public.sites where id = p_site_id for update;
  if not found then return jsonb_build_object('result', 'refused', 'reason', 'not_found'); end if;
  if site.owner_id is distinct from p_owner_id then
    return jsonb_build_object('result', 'refused', 'reason', 'not_yours');
  end if;
  -- Online, in grace, or offline by the owner's choice or for want of renewal; never the team's.
  if not (site.status in ('live', 'grace')
          or (site.status = 'offline' and site.offline_by in ('owner', 'system'))) then
    return jsonb_build_object('result', 'refused', 'reason', 'wrong_status');
  end if;
  -- A deletion is scheduled (by the owner or the team): never charge for a site about to go.
  if site.delete_after is not null then
    return jsonb_build_object('result', 'refused', 'reason', 'deletion_scheduled');
  end if;
  select plan into publish_plan from public.payments
    where site_id = p_site_id and purpose = 'publish' and status = 'paid'
    order by paid_at desc limit 1;
  if publish_plan is null then
    return jsonb_build_object('result', 'refused', 'reason', 'not_paid');
  end if;
  if publish_plan <> p_plan then
    return jsonb_build_object('result', 'refused', 'reason', 'plan_mismatch');
  end if;

  select id, status into found_id, found_status from public.payments
    where site_id = p_site_id and purpose = 'renewal' and covers_from = p_covers_from
      and status in ('pending', 'paid');
  if found_status = 'paid' then
    return jsonb_build_object('result', 'refused', 'reason', 'already_paid');
  end if;
  -- The caller read the hosting's end before a renewal was paid: its period is behind.
  if exists (
    select 1 from public.payments
    where site_id = p_site_id and purpose = 'renewal' and status = 'paid'
      and covers_until > p_covers_from
  ) then
    return jsonb_build_object('result', 'refused', 'reason', 'stale');
  end if;
  if found_id is not null then
    -- A price changed since it was opened: follow it while no Checkout Session holds the old one.
    update public.payments set amount_cents = p_amount_cents
      where id = found_id and stripe_session_id is null and amount_cents <> p_amount_cents;
    return jsonb_build_object('result', 'existing', 'paymentId', found_id);
  end if;
  insert into public.payments
    (site_id, purpose, provider, plan, amount_cents, covers_from, covers_until)
    values (p_site_id, 'renewal', 'stripe', p_plan, p_amount_cents, p_covers_from,
            private.renewal_period_end(p_covers_from))
    returning id into found_id;
  return jsonb_build_object('result', 'opened', 'paymentId', found_id);
end;
$$;

revoke execute on function public.server_renewal_open(uuid, uuid, text, integer, timestamptz)
  from public, anon, authenticated;
grant execute on function public.server_renewal_open(uuid, uuid, text, integer, timestamptz)
  to service_role;

-- 3. A paid renewal lifts the grace period ---------------------------------------------------

create or replace function public.server_confirm_payment(p_payment_id uuid, p_external_id text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
  site public.sites%rowtype;
  job_id uuid;
begin
  select * into payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment_not_found'; end if;
  if payment.status = 'pending' then
    update public.payments
      set status = 'paid', paid_at = now(), external_id = p_external_id
      where id = p_payment_id;
    perform private.add_event(payment.site_id, 'payment_confirmed', 'Pagamento confirmado.');
  elsif payment.status <> 'paid' then
    raise exception 'wrong_status';
  end if;

  select * into site from public.sites where id = payment.site_id for update;
  if payment.purpose = 'publish' and site.status = 'awaiting_approval' and site.approved_at is not null then
    update public.sites set status = 'publishing', status_message = null where id = site.id;
    insert into public.jobs (site_id, kind) values (site.id, 'publish') returning id into job_id;
    perform private.add_event(site.id, 'publishing', 'Estamos colocando o seu site no ar.');
  elsif payment.purpose = 'renewal' and payment.status = 'pending' then
    -- The Worker's state follows from the webhook (lib/server/stripe-webhook.ts).
    -- Never a site whose deletion is scheduled: the deletion stays the owner's or the team's call.
    if site.delete_after is null and (site.status = 'grace'
       or (site.status = 'offline' and site.offline_by = 'system')) then
      -- In grace, or offline for want of renewal: back online.
      update public.sites
        set status = 'live', status_message = null, offline_from = null, offline_by = null,
            offline_public_reason = null
        where id = site.id;
    elsif site.status = 'offline' and site.offline_by = 'owner' and site.offline_from = 'grace' then
      -- The owner keeps it offline; when they bring it back, it is paid.
      update public.sites set offline_from = 'live' where id = site.id;
    end if;
    perform private.add_event(site.id, 'renewal_paid',
      'Renovação confirmada. O seu site continua no ar por mais 12 meses.');
  end if;
  return job_id;
end;
$$;

-- 4. Two years of renewal are not a duplicate payment ------------------------------------------

create or replace function public.server_stripe_settle(
  p_payment_id uuid,
  p_session_id text,
  p_outcome text,
  p_amount_cents integer,
  p_currency text,
  p_livemode boolean,
  p_payment_intent text,
  p_method text,
  p_fee_cents integer,
  p_net_cents integer,
  p_expires_at timestamptz,
  p_reason text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
  job_id uuid;
  site_paid boolean;
begin
  select * into payment from public.payments where id = p_payment_id for update;
  if not found then return jsonb_build_object('result', 'problem', 'problem', 'unknown_payment'); end if;
  if payment.provider <> 'stripe' then
    return jsonb_build_object('result', 'problem', 'problem', 'not_stripe');
  end if;

  if p_outcome = 'paid' then
    if p_amount_cents is distinct from payment.amount_cents or lower(coalesce(p_currency, '')) <> 'brl' then
      return jsonb_build_object('result', 'problem', 'problem', 'amount_mismatch');
    end if;
    if payment.status = 'paid' then
      -- Money from another PaymentIntent on a paid payment: charged twice, the team refunds one.
      if p_payment_intent is distinct from payment.stripe_payment_intent_id then
        return jsonb_build_object('result', 'problem', 'problem', 'duplicate_payment');
      end if;
      -- The same payment again (async success after completed) may bring the fee it lacked.
      update public.payments
        set fee_cents = coalesce(fee_cents, p_fee_cents), net_cents = coalesce(net_cents, p_net_cents)
        where id = p_payment_id;
      return jsonb_build_object('result', 'already_paid');
    end if;
    if payment.status <> 'pending' then
      return jsonb_build_object('result', 'problem', 'problem', 'not_pending');
    end if;
    -- Another payment of the site already paid (the old plan's tab, after a plan switch).
    select exists (
      select 1 from public.payments other
      where other.site_id = payment.site_id and other.purpose = payment.purpose
        and other.status = 'paid' and other.id <> payment.id
        -- A renewal is a duplicate only of another one for the same period (E54).
        and other.covers_from is not distinct from payment.covers_from
    ) into site_paid;
    update public.payments
      set stripe_session_id = p_session_id,
          stripe_payment_intent_id = p_payment_intent,
          method = p_method,
          livemode = p_livemode,
          fee_cents = p_fee_cents,
          net_cents = p_net_cents,
          failure_reason = null,
          expires_at = null,
          checkout_started_at = null
      where id = p_payment_id;
    job_id := public.server_confirm_payment(p_payment_id, p_payment_intent);
    -- The money is recorded either way; the team hears when it cannot do what it paid for.
    if site_paid then
      return jsonb_build_object('result', 'paid', 'problem', 'duplicate_payment');
    elsif payment.purpose = 'renewal' and not exists (
      select 1 from public.sites s
      where s.id = payment.site_id
        and (s.status in ('live', 'grace')
             or (s.status = 'offline' and s.offline_by in ('owner', 'system')))
    ) then
      -- Paid through a session opened before the team took the site offline (or deleted it):
      -- the money is recorded and the team decides (refund, or keep it for when it returns).
      return jsonb_build_object('result', 'paid', 'problem', 'renewal_site_unavailable');
    elsif job_id is null and payment.purpose = 'publish' then
      return jsonb_build_object('result', 'paid', 'problem', 'paid_not_publishing');
    end if;
    return jsonb_build_object('result', 'paid', 'jobId', job_id);
  end if;

  -- The other outcomes touch only a pending payment and only its recorded session.
  if payment.status <> 'pending' or payment.stripe_session_id is distinct from p_session_id then
    return jsonb_build_object('result', 'ignored');
  end if;
  if p_outcome = 'awaiting' then
    update public.payments
      set stripe_payment_intent_id = p_payment_intent, method = p_method, expires_at = p_expires_at
      where id = p_payment_id;
    return jsonb_build_object('result', 'awaiting');
  elsif p_outcome = 'unpaid' then
    update public.payments
      set stripe_session_id = null, method = null, expires_at = null, checkout_started_at = null,
          failure_reason = p_reason
      where id = p_payment_id;
    return jsonb_build_object('result', 'reopened');
  end if;
  raise exception 'invalid_outcome';
end;
$$;
