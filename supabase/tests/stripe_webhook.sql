-- Checks the Stripe webhook's database side (migration 20261211000000_stripe_webhook.sql): each
-- event once, a payment paid once (one publish job), amounts checked, old sessions ignored,
-- refunds and disputes recorded, and nothing of it reachable by a client.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  a uuid := '77777777-7777-4777-8777-777777777777';
  site_a uuid;
  dir_a uuid;
  payment uuid;
  result jsonb;
  claimed boolean;
  row_ public.payments%rowtype;
  n int;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at)
    values (a, 'a-webhook@brotasites.test', 'authenticated', 'authenticated', now());
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;

  -- Clients reach none of it.
  begin
    perform public.server_stripe_event_claim('evt_test_x', 'checkout.session.completed');
    raise exception 'FAIL: client claimed an event';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.server_stripe_settle(gen_random_uuid(), 'cs_test_x', 'paid', 1, 'brl', false,
      'pi_x', 'card', null, null, null, null);
    raise exception 'FAIL: client settled a payment';
  exception when insufficient_privilege then null;
  end;
  begin
    perform disputed_at from public.payments where site_id = site_a;
    raise exception 'FAIL: client read disputed_at';
  exception when insufficient_privilege then null;
  end;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (site_a, 0, 'fiel-a-marca', '{}', '{}', 'ai') returning id into dir_a;
  update public.sites
    set status = 'awaiting_approval', approved_direction = dir_a, subdomain = 'padaria-webhook'
    where id = site_a;
  payment := (public.server_approve(site_a, 'completo', 29700, 'stripe') ->> 'paymentId')::uuid;
  perform public.server_record_checkout(payment, 'cs_test_cur', now() + interval '1 hour', false);

  -- Each event once: a processed event is not claimed again; a failed one is.
  if not public.server_stripe_event_claim('evt_test_1', 'checkout.session.completed') then
    raise exception 'FAIL: a new event was not claimed';
  end if;
  perform public.server_stripe_event_done('evt_test_1', false, 'processing_failed');
  if not public.server_stripe_event_claim('evt_test_1', 'checkout.session.completed') then
    raise exception 'FAIL: a failed event was not claimed again';
  end if;
  perform public.server_stripe_event_done('evt_test_1', true, null);
  if public.server_stripe_event_claim('evt_test_1', 'checkout.session.completed') then
    raise exception 'FAIL: a processed event was claimed again';
  end if;

  -- A Pix waiting: method and the code's expiry kept, still pending.
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'awaiting', 29700, 'brl', false,
    'pi_test_1', 'pix', null, null, now() + interval '1 hour', null);
  select * into row_ from public.payments where id = payment;
  if row_.status <> 'pending' or row_.method <> 'pix' or row_.stripe_payment_intent_id <> 'pi_test_1' then
    raise exception 'FAIL: awaiting Pix not recorded (%)', result;
  end if;

  -- The amount or the currency differs from the row: never paid.
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'paid', 100, 'brl', false,
    'pi_test_1', 'pix', null, null, null, null);
  if result ->> 'problem' <> 'amount_mismatch' then raise exception 'FAIL: amount not checked (%)', result; end if;
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'paid', 29700, 'usd', false,
    'pi_test_1', 'pix', null, null, null, null);
  if result ->> 'problem' <> 'amount_mismatch' then raise exception 'FAIL: currency not checked'; end if;
  if (select status from public.payments where id = payment) <> 'pending' then
    raise exception 'FAIL: a mismatch paid the payment';
  end if;

  -- An old session's expiry leaves the current one alone.
  result := public.server_stripe_settle(payment, 'cs_test_old', 'unpaid', null, null, false,
    null, null, null, null, null, 'session_expired');
  if result ->> 'result' <> 'ignored' then raise exception 'FAIL: an old session reset the payment'; end if;

  -- Paid: once, with one publish job, fee and net kept.
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'paid', 29700, 'brl', false,
    'pi_test_1', 'pix', 119, 29581, null, null);
  if result ->> 'result' <> 'paid' or result ->> 'jobId' is null then
    raise exception 'FAIL: not paid (%)', result;
  end if;
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'paid', 29700, 'brl', false,
    'pi_test_1', 'pix', 119, 29581, null, null);
  if result ->> 'result' <> 'already_paid' or result ->> 'jobId' is not null then
    raise exception 'FAIL: paid twice (%)', result;
  end if;
  select count(*) into n from public.jobs where site_id = site_a and kind = 'publish';
  if n <> 1 then raise exception 'FAIL: % publish jobs', n; end if;
  select * into row_ from public.payments where id = payment;
  if row_.status <> 'paid' or row_.fee_cents <> 119 or row_.net_cents <> 29581
     or row_.external_id <> 'pi_test_1' or row_.method <> 'pix' then
    raise exception 'FAIL: the paid row is wrong';
  end if;
  -- An expiry arriving after the payment changes nothing.
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'unpaid', null, null, false,
    null, null, null, null, null, 'session_expired');
  if (select status from public.payments where id = payment) <> 'paid' then
    raise exception 'FAIL: an expiry undid a payment';
  end if;

  -- A dispute is recorded once; an unknown charge is a problem, not an error.
  result := public.server_stripe_disputed('pi_test_1', 'dp_test_1');
  if (select disputed_at from public.payments where id = payment) is null then
    raise exception 'FAIL: dispute not recorded';
  end if;
  result := public.server_stripe_disputed('pi_unknown', 'dp_test_2');
  if result ->> 'problem' <> 'unknown_payment' then raise exception 'FAIL: unknown dispute (%)', result; end if;

  -- Refunds: a partial one is a problem; the full one refunds and closes the request.
  insert into public.refund_requests (site_id, payment_id, owner_id, amount_cents)
    values (site_a, payment, a, 29700);
  result := public.server_stripe_refunded('pi_test_1', 1000);
  if result ->> 'problem' <> 'partial_refund' then raise exception 'FAIL: partial refund (%)', result; end if;
  result := public.server_stripe_refunded('pi_test_1', 29700);
  if (select status from public.payments where id = payment) <> 'refunded'
     or (select status from public.refund_requests where payment_id = payment) <> 'refunded' then
    raise exception 'FAIL: full refund not applied (%)', result;
  end if;
  -- Money arriving on a refunded payment is a problem for the team.
  result := public.server_stripe_settle(payment, 'cs_test_cur', 'paid', 29700, 'brl', false,
    'pi_test_1', 'pix', null, null, null, null);
  if result ->> 'problem' <> 'not_pending' then raise exception 'FAIL: paid a refunded payment (%)', result; end if;

  -- Pix expired: the payment stays pending and opens to a new session.
  insert into public.payments (site_id, purpose, provider, plan, amount_cents)
    values (site_a, 'publish', 'stripe', 'premium', 49700) returning id into payment;
  perform public.server_record_checkout(payment, 'cs_test_pix', now() + interval '1 hour', false);
  perform public.server_stripe_settle(payment, 'cs_test_pix', 'awaiting', 49700, 'brl', false,
    'pi_test_2', 'pix', null, null, now() + interval '1 hour', null);
  result := public.server_stripe_settle(payment, 'cs_test_pix', 'unpaid', null, null, false,
    null, null, null, null, null, 'pix_expired');
  select * into row_ from public.payments where id = payment;
  if row_.status <> 'pending' or row_.stripe_session_id is not null or row_.method is not null
     or row_.failure_reason <> 'pix_expired' then
    raise exception 'FAIL: an expired Pix did not reopen the payment (%)', result;
  end if;

  -- A failure reported after the event was processed never reopens it.
  perform public.server_stripe_event_done('evt_test_1', false, 'processing_failed');
  if public.server_stripe_event_claim('evt_test_1', 'checkout.session.completed') then
    raise exception 'FAIL: a late failure reopened a processed event';
  end if;

  -- Money twice for one site (the old plan's tab paid after the new plan): recorded, flagged.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (site_a, 0, 'fiel-a-marca', '{}', '{}', 'ai') returning id into dir_a;
  update public.sites
    set status = 'awaiting_approval', approved_direction = dir_a, subdomain = 'padaria-dobro'
    where id = site_a;
  payment := (public.server_approve(site_a, 'completo', 29700, 'stripe') ->> 'paymentId')::uuid;
  perform public.server_record_checkout(payment, 'cs_test_first', now() + interval '1 hour', false);
  result := public.server_stripe_settle(payment, 'cs_test_first', 'paid', 29700, 'brl', false,
    'pi_test_first', 'card', null, null, null, null);
  if result ->> 'jobId' is null then raise exception 'FAIL: first plan not paid (%)', result; end if;
  insert into public.payments (site_id, purpose, provider, plan, amount_cents)
    values (site_a, 'publish', 'stripe', 'premium', 49700) returning id into payment;
  perform public.server_record_checkout(payment, 'cs_test_dup', now() + interval '1 hour', false);
  result := public.server_stripe_settle(payment, 'cs_test_dup', 'paid', 49700, 'brl', false,
    'pi_test_dup', 'card', 1500, 48200, null, null);
  if result ->> 'problem' <> 'duplicate_payment' or (select status from public.payments where id = payment) <> 'paid' then
    raise exception 'FAIL: a second payment of the site was not flagged (%)', result;
  end if;
  -- Another PaymentIntent paying a payment already paid: flagged, its fee not copied.
  result := public.server_stripe_settle(payment, 'cs_test_dup2', 'paid', 49700, 'brl', false,
    'pi_test_other', 'card', 9, 9, null, null);
  if result ->> 'problem' <> 'duplicate_payment' or (select fee_cents from public.payments where id = payment) <> 1500 then
    raise exception 'FAIL: another PaymentIntent was not flagged (%)', result;
  end if;

  -- Paid while the site cannot publish (never approved): recorded, flagged for the team.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.payments (site_id, purpose, provider, plan, amount_cents)
    values (site_a, 'publish', 'stripe', 'completo', 29700) returning id into payment;
  perform public.server_record_checkout(payment, 'cs_test_late', now() + interval '1 hour', false);
  result := public.server_stripe_settle(payment, 'cs_test_late', 'paid', 29700, 'brl', false,
    'pi_test_late', 'pix', null, null, null, null);
  if result ->> 'problem' <> 'paid_not_publishing' or (select status from public.payments where id = payment) <> 'paid' then
    raise exception 'FAIL: a paid site that cannot publish was not flagged (%)', result;
  end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
