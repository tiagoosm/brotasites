-- Checks the yearly renewal (migration 20261213000000_renewals.sql): one pending renewal per
-- period, refusals (owner, status, plan, stale period), a paid renewal never read as a duplicate
-- of the year before, a site in grace back to live, and nothing of it reachable by a client.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  a uuid := '88888888-8888-4888-8888-888888888881';
  b uuid := '88888888-8888-4888-8888-888888888882';
  site_a uuid;
  dir_a uuid;
  publish uuid;
  renewal uuid;
  second uuid;
  result jsonb;
  row_ public.payments%rowtype;
  n int;
  published int;
  end_1 timestamptz := '2027-01-10 12:00:00+00';
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (a, 'a-renewal@brotasites.test', 'authenticated', 'authenticated', now()),
    (b, 'b-renewal@brotasites.test', 'authenticated', 'authenticated', now());
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;

  -- Clients reach none of it, but read their renewal's period.
  begin
    perform public.server_renewal_open(site_a, a, 'completo', 14900, end_1);
    raise exception 'FAIL: client opened a renewal';
  exception when insufficient_privilege then null;
  end;
  perform covers_from, covers_until from public.payments where site_id = site_a;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- Not published yet: refused.
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1);
  if result ->> 'reason' <> 'wrong_status' then raise exception 'FAIL: unpublished site (%)', result; end if;

  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (site_a, 0, 'fiel-a-marca', '{}', '{}', 'ai') returning id into dir_a;
  update public.sites
    set status = 'awaiting_approval', approved_direction = dir_a, subdomain = 'padaria-renova'
    where id = site_a;
  publish := (public.server_approve(site_a, 'completo', 29700, 'stripe') ->> 'paymentId')::uuid;
  perform public.server_record_checkout(publish, 'cs_test_pub', now() + interval '1 hour', false);
  perform public.server_stripe_settle(publish, 'cs_test_pub', 'paid', 29700, 'brl', false,
    'pi_test_pub', 'card', null, null, null, null);
  update public.sites set status = 'live' where id = site_a;

  -- Someone else's site, another plan, a broken period: refused.
  result := public.server_renewal_open(site_a, b, 'completo', 14900, end_1);
  if result ->> 'reason' <> 'not_yours' then raise exception 'FAIL: not the owner (%)', result; end if;
  result := public.server_renewal_open(site_a, a, 'premium', 24900, end_1);
  if result ->> 'reason' <> 'plan_mismatch' then raise exception 'FAIL: plan (%)', result; end if;
  result := public.server_renewal_open(site_a, a, 'completo', 0, end_1);
  if result ->> 'reason' <> 'bad_request' then raise exception 'FAIL: zero amount (%)', result; end if;
  result := public.server_renewal_open(gen_random_uuid(), a, 'completo', 14900, end_1);
  if result ->> 'reason' <> 'not_found' then raise exception 'FAIL: unknown site (%)', result; end if;

  -- Opened once; asked again for the same period, the same payment.
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1);
  if result ->> 'result' <> 'opened' then raise exception 'FAIL: not opened (%)', result; end if;
  renewal := (result ->> 'paymentId')::uuid;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1);
  if result ->> 'result' <> 'existing' or (result ->> 'paymentId')::uuid <> renewal then
    raise exception 'FAIL: a second pending renewal (%)', result;
  end if;
  select * into row_ from public.payments where id = renewal;
  if row_.purpose <> 'renewal' or row_.provider <> 'stripe' or row_.status <> 'pending'
     or row_.plan <> 'completo' or row_.amount_cents <> 14900
     or row_.covers_from <> end_1 or row_.covers_until <> end_1 + interval '12 months' then
    raise exception 'FAIL: the renewal row is wrong';
  end if;
  -- The database itself refuses a second renewal for the period.
  begin
    insert into public.payments (site_id, purpose, provider, plan, amount_cents, covers_from, covers_until)
      values (site_a, 'renewal', 'stripe', 'completo', 14900, end_1, end_1 + interval '12 months');
    raise exception 'FAIL: two renewals for one period';
  exception when unique_violation then null;
  end;
  -- A period with its end before its start is refused.
  begin
    update public.payments set covers_until = covers_from where id = renewal;
    raise exception 'FAIL: an empty period';
  exception when check_violation then null;
  end;

  -- In grace, paid: the site is back to live, with an event; paid once.
  update public.sites set status = 'grace' where id = site_a;
  select count(*) into published from public.notifications where site_id = site_a and kind = 'site_published';
  perform public.server_record_checkout(renewal, 'cs_test_ren1', now() + interval '1 hour', false);
  result := public.server_stripe_settle(renewal, 'cs_test_ren1', 'paid', 14900, 'brl', false,
    'pi_test_ren1', 'pix', null, null, null, null);
  if result ->> 'result' <> 'paid' or result ? 'problem' then
    raise exception 'FAIL: renewal not paid cleanly (%)', result;
  end if;
  if (select status from public.sites where id = site_a) <> 'live' then
    raise exception 'FAIL: grace not lifted';
  end if;
  select count(*) into n from public.site_events where site_id = site_a and kind = 'renewal_paid';
  if n <> 1 then raise exception 'FAIL: % renewal events', n; end if;
  select count(*) into n from public.jobs where site_id = site_a and kind = 'publish';
  if n <> 1 then raise exception 'FAIL: a renewal queued a publish job'; end if;
  -- The notice is the renewal's, never "site published" again.
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_renewed';
  if n <> 1 then raise exception 'FAIL: % renewed notices after grace', n; end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_published';
  if n <> published then raise exception 'FAIL: a renewal from grace said "published"'; end if;

  -- A stale request for the period already paid: refused, nothing new.
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1);
  if result ->> 'reason' <> 'already_paid' then raise exception 'FAIL: stale period (%)', result; end if;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 - interval '1 day');
  if result ->> 'reason' <> 'stale' then raise exception 'FAIL: older period (%)', result; end if;

  -- The next year: a second renewal paid is not a duplicate of the first.
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '12 months');
  second := (result ->> 'paymentId')::uuid;
  perform public.server_record_checkout(second, 'cs_test_ren2', now() + interval '1 hour', false);
  result := public.server_stripe_settle(second, 'cs_test_ren2', 'paid', 14900, 'brl', false,
    'pi_test_ren2', 'card', null, null, null, null);
  if result ->> 'result' <> 'paid' or result ? 'problem' then
    raise exception 'FAIL: the second year read as a duplicate (%)', result;
  end if;
  -- A live site stays live (no event of a lifted grace is needed, but the payment is recorded).
  if (select status from public.sites where id = site_a) <> 'live' then
    raise exception 'FAIL: a live site changed status';
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_renewed';
  if n <> 1 then raise exception 'FAIL: a renewal of a live site sent a notice'; end if;

  -- Refunded: the renewal no longer covers its period, which can be opened again.
  perform public.server_stripe_refunded('pi_test_ren2', 14900);
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '12 months');
  if result ->> 'result' <> 'opened' then raise exception 'FAIL: refunded period not reopened (%)', result; end if;

  -- Taken offline by the team: refused; by the owner: allowed.
  update public.sites set status = 'offline', offline_from = 'live', offline_by = 'admin' where id = site_a;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '12 months');
  if result ->> 'reason' <> 'wrong_status' then raise exception 'FAIL: team offline (%)', result; end if;
  update public.sites set offline_by = 'owner', offline_from = 'grace' where id = site_a;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '12 months');
  if result ->> 'result' <> 'existing' then raise exception 'FAIL: owner offline (%)', result; end if;
  renewal := (result ->> 'paymentId')::uuid;

  -- Paid while the owner keeps it offline: it stays offline, but comes back live, not in grace.
  perform public.server_record_checkout(renewal, 'cs_test_ren3', now() + interval '1 hour', false);
  result := public.server_stripe_settle(renewal, 'cs_test_ren3', 'paid', 14900, 'brl', false,
    'pi_test_ren3', 'card', null, null, null, null);
  if result ->> 'result' <> 'paid' or result ? 'problem' then raise exception 'FAIL: owner offline paid (%)', result; end if;
  if (select status from public.sites where id = site_a) <> 'offline'
     or (select offline_from from public.sites where id = site_a) <> 'live' then
    raise exception 'FAIL: owner-offline site after a renewal';
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_renewed';
  if n <> 1 then raise exception 'FAIL: a site kept offline by its owner was told it is back'; end if;

  -- Offline for want of renewal (the system), then paid: back online.
  update public.sites set offline_by = 'system', offline_from = 'grace' where id = site_a;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '24 months');
  renewal := (result ->> 'paymentId')::uuid;
  perform public.server_record_checkout(renewal, 'cs_test_ren4', now() + interval '1 hour', false);
  result := public.server_stripe_settle(renewal, 'cs_test_ren4', 'paid', 14900, 'brl', false,
    'pi_test_ren4', 'pix', null, null, null, null);
  if result ->> 'result' <> 'paid' or result ? 'problem' then raise exception 'FAIL: system offline paid (%)', result; end if;
  if (select status from public.sites where id = site_a) <> 'live'
     or (select offline_by from public.sites where id = site_a) is not null then
    raise exception 'FAIL: a renewal did not bring the site back online';
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_renewed';
  if n <> 2 then raise exception 'FAIL: % renewed notices after system offline', n; end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_published';
  if n <> published then raise exception 'FAIL: a renewal from system offline said "published"'; end if;

  -- A pending renewal paid after the team took the site offline: recorded, and the team is told.
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '36 months');
  renewal := (result ->> 'paymentId')::uuid;
  update public.sites set status = 'offline', offline_from = 'live', offline_by = 'admin' where id = site_a;
  perform public.server_record_checkout(renewal, 'cs_test_ren5', now() + interval '1 hour', false);
  result := public.server_stripe_settle(renewal, 'cs_test_ren5', 'paid', 14900, 'brl', false,
    'pi_test_ren5', 'card', null, null, null, null);
  if result ->> 'result' <> 'paid' or result ->> 'problem' <> 'renewal_site_unavailable' then
    raise exception 'FAIL: renewal on a team-offline site not flagged (%)', result;
  end if;
  if (select status from public.sites where id = site_a) <> 'offline' then
    raise exception 'FAIL: a renewal undid the team''s decision';
  end if;

  -- A pending renewal without a session follows a price change; one with a session keeps it.
  update public.sites set status = 'live', offline_from = null, offline_by = null where id = site_a;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '48 months');
  renewal := (result ->> 'paymentId')::uuid;
  result := public.server_renewal_open(site_a, a, 'completo', 15900, end_1 + interval '48 months');
  if (select amount_cents from public.payments where id = renewal) <> 15900 then
    raise exception 'FAIL: the pending renewal kept an old price';
  end if;
  perform public.server_record_checkout(renewal, 'cs_test_ren6', now() + interval '1 hour', false);
  result := public.server_renewal_open(site_a, a, 'completo', 16900, end_1 + interval '48 months');
  if (select amount_cents from public.payments where id = renewal) <> 15900 then
    raise exception 'FAIL: a price changed under an open session';
  end if;

  -- The period is 12 calendar months in UTC: 29 February ends on 28 February.
  if (select covers_until from public.payments where id = renewal)
     <> end_1 + interval '60 months' then
    raise exception 'FAIL: the period is not 12 months';
  end if;

  -- A deletion scheduled: no new renewal, and a pending one paid later never brings it back.
  update public.sites
    set status = 'offline', offline_by = 'system', offline_from = 'grace',
        delete_after = now() + interval '7 days', deletion_by = 'owner'
    where id = site_a;
  result := public.server_stripe_settle(renewal, 'cs_test_ren6', 'paid', 15900, 'brl', false,
    'pi_test_ren6', 'card', null, null, null, null);
  if (select status from public.sites where id = site_a) <> 'offline' then
    raise exception 'FAIL: a renewal brought back a site scheduled for deletion (%)', result;
  end if;
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '60 months');
  if result ->> 'reason' <> 'deletion_scheduled' then
    raise exception 'FAIL: renewal opened on a site scheduled for deletion (%)', result;
  end if;
  update public.sites
    set status = 'live', offline_by = null, offline_from = null, delete_after = null, deletion_by = null
    where id = site_a;

  -- Publishing refunded (withdrawal): no renewal.
  perform public.server_stripe_refunded('pi_test_pub', 29700);
  result := public.server_renewal_open(site_a, a, 'completo', 14900, end_1 + interval '60 months');
  if result ->> 'reason' <> 'not_paid' then raise exception 'FAIL: refunded publishing (%)', result; end if;

  perform set_config('role', 'none', true);
  perform set_config('timezone', 'America/Sao_Paulo', true);
  if private.renewal_period_end('2028-02-29 12:00:00+00') <> '2029-02-28 12:00:00+00' then
    raise exception 'FAIL: leap day period end';
  end if;
  if private.renewal_period_end('2027-01-31 02:00:00+00') <> '2028-01-31 02:00:00+00' then
    raise exception 'FAIL: the period depends on the session time zone';
  end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
