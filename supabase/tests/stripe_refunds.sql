-- Checks refunds, disputes and the reconciliation's database side (migration
-- 20261212000000_stripe_refunds.sql): a refund made in Stripe's dashboard is recorded and tells
-- the team without touching the site, a dispute tells the team and records how it ended, the
-- reconciliation opens and closes findings, the services page takes 'stripe', and none of it is
-- reachable by a client.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  a uuid := '78787878-7878-4878-8878-787878787878';
  team uuid := '79797979-7979-4979-8979-797979797979';
  site_a uuid;
  dir_a uuid;
  payment uuid;
  other uuid;
  result jsonb;
  n int;
  site_status text;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (a, 'a-refunds@brotasites.test', 'authenticated', 'authenticated', now()),
    (team, 'team-refunds@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (team);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;

  -- Clients reach none of it.
  begin
    perform public.server_stripe_dispute_closed('pi_x', 'dp_x', 'lost');
    raise exception 'FAIL: client closed a dispute';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.server_stripe_reconcile_save('{}', '[]');
    raise exception 'FAIL: client saved a reconciliation';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.stripe_reconciliation;
    raise exception 'FAIL: client read the reconciliation';
  exception when insufficient_privilege then null;
  end;
  begin
    perform dispute_status from public.payments where site_id = site_a;
    raise exception 'FAIL: client read dispute_status';
  exception when insufficient_privilege then null;
  end;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (site_a, 0, 'fiel-a-marca', '{}', '{}', 'ai') returning id into dir_a;
  update public.sites
    set status = 'awaiting_approval', approved_direction = dir_a, subdomain = 'padaria-refunds'
    where id = site_a;
  payment := (public.server_approve(site_a, 'completo', 29700, 'stripe') ->> 'paymentId')::uuid;
  perform public.server_record_checkout(payment, 'cs_test_r', now() + interval '1 hour', false);
  result := public.server_stripe_settle(payment, 'cs_test_r', 'paid', 29700, 'brl', false,
    'pi_test_r', 'card', 1000, 28700, null, null);
  if result ->> 'result' <> 'paid' then raise exception 'FAIL: not paid (%)', result; end if;
  update public.sites set status = 'live' where id = site_a;

  -- A dispute tells the team once; its end is recorded and told; a status that is not an end
  -- is a problem.
  perform public.server_stripe_disputed('pi_test_r', 'dp_test_r');
  perform public.server_stripe_disputed('pi_test_r', 'dp_test_r');
  select count(*) into n from public.notifications where user_id = team and kind = 'team_payment_disputed';
  if n <> 1 then raise exception 'FAIL: % dispute notices', n; end if;
  result := public.server_stripe_dispute_closed('pi_test_r', 'dp_test_r', 'needs_response');
  if result ->> 'problem' <> 'dispute_not_closed' then raise exception 'FAIL: open status closed (%)', result; end if;
  result := public.server_stripe_dispute_closed('pi_test_r', 'dp_test_r', 'won');
  if result ->> 'result' <> 'closed'
     or (select dispute_status from public.payments where id = payment) <> 'won'
     or (select dispute_closed_at from public.payments where id = payment) is null then
    raise exception 'FAIL: dispute end not recorded (%)', result;
  end if;
  result := public.server_stripe_dispute_closed('pi_test_r', 'dp_test_r', 'won');
  if result ->> 'result' <> 'already_closed' then raise exception 'FAIL: closed twice (%)', result; end if;
  select count(*) into n from public.notifications where user_id = team and kind = 'team_dispute_closed';
  if n <> 1 then raise exception 'FAIL: % dispute end notices', n; end if;
  result := public.server_stripe_dispute_closed('pi_unknown', 'dp_x', 'lost');
  if result ->> 'problem' <> 'unknown_payment' then raise exception 'FAIL: unknown dispute end (%)', result; end if;

  -- Refunded in Stripe's dashboard, no withdrawal: recorded as the team's refund, the team and
  -- the client told, the site left as it was.
  result := public.server_stripe_refunded('pi_test_r', 29700);
  if result ->> 'result' <> 'refunded' then raise exception 'FAIL: refund not applied (%)', result; end if;
  if (select status from public.payments where id = payment) <> 'refunded' then
    raise exception 'FAIL: payment not refunded';
  end if;
  select count(*) into n from public.refund_requests
    where payment_id = payment and kind = 'team' and status = 'refunded' and amount_cents = 29700
      and resolved_at is not null and owner_id = a;
  if n <> 1 then raise exception 'FAIL: dashboard refund not recorded (% rows)', n; end if;
  select count(*) into n from public.notifications where user_id = team and kind = 'team_payment_refunded';
  if n <> 1 then raise exception 'FAIL: team not told of the dashboard refund'; end if;
  select count(*) into n from public.notifications where user_id = a and kind = 'refund_done';
  if n <> 1 then raise exception 'FAIL: client not told of the refund'; end if;
  select status into site_status from public.sites where id = site_a;
  if site_status <> 'live' then raise exception 'FAIL: the refund changed the site (%)', site_status; end if;
  -- The same event again changes nothing.
  result := public.server_stripe_refunded('pi_test_r', 29700);
  if result ->> 'result' <> 'already_refunded' then raise exception 'FAIL: refunded twice (%)', result; end if;
  select count(*) into n from public.refund_requests where payment_id = payment;
  if n <> 1 then raise exception 'FAIL: % refund rows', n; end if;

  -- The team records the refund Stripe's webhook closed first: its decision and note are kept,
  -- the client is not told twice, and how it went back stays 'stripe'.
  other := gen_random_uuid();
  insert into public.payments (id, site_id, purpose, provider, status, plan, amount_cents)
    select other, site_a, purpose, 'stripe', 'refunded', plan, amount_cents
    from public.payments where id = payment;
  insert into public.refund_requests (site_id, payment_id, owner_id, amount_cents, status, resolved_at, via)
    values (site_a, other, a, 29700, 'refunded', now(), 'stripe')
    returning id into other;
  result := public.server_refund_done(other, team, 'Reembolso na Stripe: re_test_x', 'stripe');
  if (result ->> 'changed')::boolean then raise exception 'FAIL: a webhook-closed refund changed again'; end if;
  if (select resolved_by from public.refund_requests where id = other) <> team
     or (select note from public.refund_requests where id = other) <> 'Reembolso na Stripe: re_test_x' then
    raise exception 'FAIL: the team''s record not kept on a webhook-closed refund';
  end if;
  select count(*) into n from public.admin_decisions where admin_id = team and action = 'refund_done';
  if n <> 1 then raise exception 'FAIL: % refund decisions', n; end if;
  select count(*) into n from public.notifications where user_id = a and kind = 'refund_done';
  if n <> 1 then raise exception 'FAIL: client told twice (% notices)', n; end if;
  result := public.server_refund_done(other, team, null, 'manual');
  if (select via from public.refund_requests where id = other) <> 'stripe' then
    raise exception 'FAIL: how it went back was overwritten';
  end if;
  select count(*) into n from public.admin_decisions where admin_id = team and action = 'refund_done';
  if n <> 1 then raise exception 'FAIL: a repeat wrote another decision'; end if;
  begin
    perform public.server_refund_done(other, team, null, 'cash');
    raise exception 'FAIL: an unknown via was accepted';
  exception when raise_exception then
    if sqlerrm <> 'bad_via' then raise; end if;
  end;
  if (select via from public.refund_requests where payment_id = payment) <> 'stripe' then
    raise exception 'FAIL: the dashboard refund is not marked as through Stripe';
  end if;

  -- The reconciliation: a finding opens once, stays open while seen, closes when a run that
  -- checked its payment no longer finds it, and a run that did not check it leaves it alone.
  other := gen_random_uuid();
  insert into public.payments (id, site_id, purpose, provider, status, plan, amount_cents)
    select other, site_a, purpose, 'stripe', 'pending', plan, amount_cents
    from public.payments where id = payment;
  result := public.server_stripe_reconcile_save(array[payment, other],
    jsonb_build_array(jsonb_build_object('payment_id', payment, 'problem', 'refund_missing'),
                      jsonb_build_object('payment_id', other, 'problem', 'paid_not_recorded')));
  if (result ->> 'opened')::int <> 2 then raise exception 'FAIL: findings not opened (%)', result; end if;
  result := public.server_stripe_reconcile_save(array[payment],
    jsonb_build_array(jsonb_build_object('payment_id', payment, 'problem', 'refund_missing')));
  if (result ->> 'opened')::int <> 0 then raise exception 'FAIL: a seen finding opened again'; end if;
  select count(*) into n from public.stripe_reconciliation where resolved_at is null;
  if n <> 2 then raise exception 'FAIL: % open findings after a partial run', n; end if;
  result := public.server_stripe_reconcile_save(array[payment, other], '[]'::jsonb);
  if (result ->> 'resolved')::int <> 2 then raise exception 'FAIL: findings not resolved (%)', result; end if;
  -- A finding not seen for a week (its payment no longer checked) closes too.
  result := public.server_stripe_reconcile_save(array[payment],
    jsonb_build_array(jsonb_build_object('payment_id', payment, 'problem', 'partial_refund')));
  update public.stripe_reconciliation set last_seen_at = now() - interval '8 days'
    where payment_id = payment and resolved_at is null;
  perform public.server_stripe_reconcile_save('{}', '[]'::jsonb);
  select count(*) into n from public.stripe_reconciliation where resolved_at is null;
  if n <> 0 then raise exception 'FAIL: a stale finding stayed open'; end if;
  begin
    insert into public.stripe_reconciliation (payment_id, problem) values (payment, 'whatever');
    raise exception 'FAIL: an unknown problem was accepted';
  exception when check_violation then null;
  end;

  -- The services page takes 'stripe' and no longer 'asaas'.
  insert into public.service_usage_snapshots (service, metric, day, value, quality)
    values ('stripe', 'payments_received', current_date, 0, 'real');
  begin
    insert into public.service_usage_snapshots (service, metric, day, value, quality)
      values ('asaas', 'payments_received', current_date, 0, 'real');
    raise exception 'FAIL: asaas still accepted';
  exception when check_violation then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
