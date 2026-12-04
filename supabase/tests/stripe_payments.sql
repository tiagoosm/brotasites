-- Checks the Stripe payment columns and ledger (migration 20261210000000_stripe_payments.sql):
-- clients read only their payment's public columns, never Stripe's ids, fees or events; only
-- the server records a Checkout Session, and only on a pending payment.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  a uuid := '66666666-6666-4666-8666-666666666666';
  site_a uuid;
  dir_a uuid;
  payment uuid;
  attempt int;
  started timestamptz;
  t0 timestamptz := '2026-12-04 12:00:00+00';
  row_ public.payments%rowtype;
  n int;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at)
    values (a, 'a-stripe@brotasites.test', 'authenticated', 'authenticated', now());
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (site_a, 0, 'fiel-a-marca', '{}', '{}', 'ai') returning id into dir_a;
  update public.sites
    set status = 'awaiting_approval', approved_direction = dir_a, subdomain = 'padaria-stripe'
    where id = site_a;

  -- Stripe is a provider now; Asaas is not.
  payment := (public.server_approve(site_a, 'completo', 29700, 'stripe') ->> 'paymentId')::uuid;
  if payment is null then raise exception 'FAIL: no Stripe payment'; end if;
  begin
    insert into public.payments (site_id, purpose, provider, plan, amount_cents)
      values (site_a, 'publish', 'asaas', 'completo', 29700);
    raise exception 'FAIL: an Asaas payment was accepted';
  exception when check_violation then null;
  end;
  select * into row_ from public.payments where id = payment;
  if row_.livemode is distinct from false or row_.checkout_attempt <> 0 then
    raise exception 'FAIL: a new payment is not test mode with no attempt';
  end if;

  -- Clients cannot record a session, read the event ledger, or see fees and Stripe's ids.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin
    perform public.server_record_checkout(payment, 'cs_test_x', now() + interval '1 hour', false);
    raise exception 'FAIL: client recorded a checkout';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.stripe_events;
    raise exception 'FAIL: client read stripe_events';
  exception when insufficient_privilege then null;
  end;
  begin
    perform fee_cents from public.payments where id = payment;
    raise exception 'FAIL: client read fee_cents';
  exception when insufficient_privilege then null;
  end;
  begin
    perform stripe_session_id from public.payments where id = payment;
    raise exception 'FAIL: client read stripe_session_id';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.payments
    where id = payment and status = 'pending' and plan = 'completo' and amount_cents = 29700
      and method is null and expires_at is null and failure_reason is null;
  if n <> 1 then raise exception 'FAIL: client cannot read its payment''s public columns'; end if;

  begin
    perform public.server_begin_checkout(payment, t0, null);
    raise exception 'FAIL: client began a checkout';
  exception when insufficient_privilege then null;
  end;

  -- The server claims an attempt before asking Stripe. Until a session is recorded, a retry or
  -- a second click gets the same attempt and the same start (so Stripe sees the same request).
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  select b.attempt, b.started_at into attempt, started from public.server_begin_checkout(payment, t0, null) b;
  if attempt <> 1 or started <> t0 then raise exception 'FAIL: first claim is % at %', attempt, started; end if;
  select b.attempt, b.started_at into attempt, started
    from public.server_begin_checkout(payment, t0 + interval '5 seconds', null) b;
  if attempt <> 1 or started <> t0 then raise exception 'FAIL: a retry got a new claim (%)', attempt; end if;
  -- A claim left for 10 minutes is stale: the next one takes a new attempt.
  select b.attempt, b.started_at into attempt, started
    from public.server_begin_checkout(payment, t0 + interval '11 minutes', null) b;
  if attempt <> 2 or started <> t0 + interval '11 minutes' then
    raise exception 'FAIL: a stale claim was reused';
  end if;
  t0 := t0 + interval '11 minutes';

  perform public.server_record_checkout(payment, 'cs_test_one', t0 + interval '1 hour', false);
  -- Recording the same session again (two clicks, one Stripe session) changes nothing.
  perform public.server_record_checkout(payment, 'cs_test_one', t0 + interval '1 hour', false);
  select * into row_ from public.payments where id = payment;
  if row_.stripe_session_id <> 'cs_test_one' or row_.checkout_attempt <> 2
     or row_.checkout_started_at is not null or row_.livemode then
    raise exception 'FAIL: the session was not recorded once';
  end if;
  -- A click that read the row before the session was recorded must start over.
  begin
    perform public.server_begin_checkout(payment, t0, null);
    raise exception 'FAIL: a stale reader began a checkout';
  exception when raise_exception then
    if sqlerrm <> 'checkout_changed' then raise; end if;
  end;
  -- After that session expires, the next claim is a new attempt.
  select b.attempt into attempt from public.server_begin_checkout(payment, t0 + interval '2 hours', 'cs_test_one') b;
  if attempt <> 3 then raise exception 'FAIL: the next claim is %', attempt; end if;
  perform public.server_record_checkout(payment, 'cs_test_two', t0 + interval '3 hours', false);
  begin
    perform public.server_record_checkout(payment, 'cs_test_x', t0, null);
    raise exception 'FAIL: a session without a mode was recorded';
  exception when raise_exception then
    if sqlerrm <> 'invalid_livemode' then raise; end if;
  end;

  -- One session belongs to one payment.
  insert into public.payments (site_id, purpose, provider, plan, amount_cents)
    values (site_a, 'publish', 'stripe', 'premium', 49700);
  begin
    update public.payments set stripe_session_id = 'cs_test_two'
      where site_id = site_a and plan = 'premium';
    raise exception 'FAIL: a session was shared by two payments';
  exception when unique_violation then null;
  end;

  -- Only a pending payment takes a session.
  perform public.server_confirm_payment(payment, 'pi_test_one');
  begin
    perform public.server_begin_checkout(payment, t0, 'cs_test_two');
    raise exception 'FAIL: a paid payment began a checkout';
  exception when raise_exception then
    if sqlerrm <> 'wrong_status' then raise; end if;
  end;
  begin
    perform public.server_record_checkout(payment, 'cs_test_three', now() + interval '1 hour', false);
    raise exception 'FAIL: a paid payment took a new session';
  exception when raise_exception then
    if sqlerrm <> 'wrong_status' then raise; end if;
  end;

  -- The method is one of Stripe's three for Brazil.
  begin
    update public.payments set method = 'cheque' where id = payment;
    raise exception 'FAIL: an unknown method was accepted';
  exception when check_violation then null;
  end;

  -- The event ledger takes one row per Stripe event.
  insert into public.stripe_events (event_id, type) values ('evt_test_1', 'checkout.session.completed');
  begin
    insert into public.stripe_events (event_id, type) values ('evt_test_1', 'checkout.session.completed');
    raise exception 'FAIL: an event was stored twice';
  exception when unique_violation then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
