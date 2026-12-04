-- E53 PR 2: the Stripe webhook's database side. Every event is processed once; each outcome
-- (paid, a Pix waiting, a session that ended unpaid, a refund, a dispute) is applied under the
-- payment's row lock by a service-only function. Mismatches come back as a "problem" code, never
-- as a payment: the webhook records the code on the event and "Hoje" shows it to the team.

alter table public.payments
  -- Stripe opened a dispute (chargeback) on this payment.
  add column disputed_at timestamptz,
  add column stripe_dispute_id text;

-- 1. Each event once. -----------------------------------------------------------------------
-- The claim lets a delivery in while the event is unprocessed (so two concurrent deliveries can
-- both run); what makes the outcome happen once is the payment's row lock in each function below.

-- True when the caller should process the event: new, or not yet processed.
create function public.server_stripe_event_claim(p_event_id text, p_type text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  claimed text;
begin
  insert into public.stripe_events (event_id, type) values (p_event_id, p_type)
    on conflict (event_id) do update set type = excluded.type
      where public.stripe_events.processed_at is null
    returning event_id into claimed;
  return claimed is not null;
end;
$$;

-- Closes an event: processed (with a problem code, or none), or failed (to be retried). A
-- failure reported after another delivery processed it changes nothing.
create function public.server_stripe_event_done(p_event_id text, p_processed boolean, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.stripe_events
    set processed_at = case when p_processed then now() end,
        error = left(p_error, 200)
    where event_id = p_event_id and (p_processed or processed_at is null);
$$;

-- 2. A Checkout Session's outcome. --------------------------------------------------------

-- p_outcome: 'paid' (money arrived), 'awaiting' (a Pix or boleto waits), 'unpaid' (the session
-- expired or its async payment failed). Returns {result, jobId?, problem?}.
create function public.server_stripe_settle(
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

-- 3. Refunds and disputes, found by the PaymentIntent. ------------------------------------

-- Security definer, as server_refund_done: the owner's notice (private.notify) is not callable
-- by service_role directly. Execute stays with service_role only (below).
create function public.server_stripe_refunded(p_payment_intent text, p_amount_refunded integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
  owner uuid;
begin
  select * into payment from public.payments
    where stripe_payment_intent_id = p_payment_intent for update;
  if not found then return jsonb_build_object('result', 'problem', 'problem', 'unknown_payment'); end if;
  if payment.status = 'refunded' then return jsonb_build_object('result', 'already_refunded'); end if;
  if p_amount_refunded < payment.amount_cents then
    return jsonb_build_object('result', 'problem', 'problem', 'partial_refund');
  end if;
  update public.payments set status = 'refunded' where id = payment.id;
  update public.refund_requests
    set status = 'refunded', resolved_at = now(),
        note = coalesce(note, 'Reembolso confirmado pela Stripe.')
    where payment_id = payment.id and status = 'requested';
  select owner_id into owner from public.sites where id = payment.site_id;
  if owner is not null then perform private.notify(owner, payment.site_id, 'refund_done'); end if;
  return jsonb_build_object('result', 'refunded');
end;
$$;

create function public.server_stripe_disputed(p_payment_intent text, p_dispute_id text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  found_id uuid;
begin
  update public.payments
    set disputed_at = coalesce(disputed_at, now()), stripe_dispute_id = p_dispute_id
    where stripe_payment_intent_id = p_payment_intent
    returning id into found_id;
  if found_id is null then return jsonb_build_object('result', 'problem', 'problem', 'unknown_payment'); end if;
  return jsonb_build_object('result', 'disputed');
end;
$$;

revoke execute on function public.server_stripe_event_claim(text, text) from public, anon, authenticated;
revoke execute on function public.server_stripe_event_done(text, boolean, text) from public, anon, authenticated;
revoke execute on function public.server_stripe_settle(uuid, text, text, integer, text, boolean, text, text, integer, integer, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.server_stripe_refunded(text, integer) from public, anon, authenticated;
revoke execute on function public.server_stripe_disputed(text, text) from public, anon, authenticated;
grant execute on function public.server_stripe_event_claim(text, text) to service_role;
grant execute on function public.server_stripe_event_done(text, boolean, text) to service_role;
grant execute on function public.server_stripe_settle(uuid, text, text, integer, text, boolean, text, text, integer, integer, timestamptz, text) to service_role;
grant execute on function public.server_stripe_refunded(text, integer) to service_role;
grant execute on function public.server_stripe_disputed(text, text) to service_role;
