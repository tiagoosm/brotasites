-- Checks the renewal's daily routine (migration 20261214000000_renewal_lifecycle.sql): notices
-- before the end (once per threshold), live → grace at the end, grace → offline after the grace
-- days, back to live when paid, the right notice for each, and nothing reachable by a client.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  a uuid := '99999999-9999-4999-8999-999999999991';
  site_a uuid;
  result jsonb;
  n int;
  covered timestamptz := '2027-01-10 12:00:00+00';
  notices int[] := array[60, 30, 7];
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at)
    values (a, 'a-lifecycle@brotasites.test', 'authenticated', 'authenticated', now());
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.sites default values returning id into site_a;
  begin
    perform public.server_renewal_tick(site_a, covered, 30, notices, now());
    raise exception 'FAIL: client ran the routine';
  exception when insufficient_privilege then null;
  end;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.sites set status = 'live', subdomain = 'padaria-ciclo' where id = site_a;
  delete from public.notifications where site_id = site_a;

  -- Far from the end: nothing.
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered - interval '90 days');
  if result ->> 'action' <> 'none' then raise exception 'FAIL: early action (%)', result; end if;

  -- 60 days before: one notice, not repeated the next day; 45 days: still the 60-day one.
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered - interval '60 days');
  if result ->> 'action' <> 'notice' then raise exception 'FAIL: no 60-day notice (%)', result; end if;
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered - interval '59 days');
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered - interval '45 days');
  select count(*) into n from public.notifications where site_id = site_a and kind = 'renewal_due';
  if n <> 1 then raise exception 'FAIL: % renewal notices after day 60', n; end if;
  -- A day missed by the routine still warns at the next threshold (6 days left → the 7-day one).
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered - interval '6 days');
  select count(*) into n from public.notifications
    where site_id = site_a and kind = 'renewal_due' and days_left = 7;
  if n <> 1 then raise exception 'FAIL: the 7-day notice'; end if;

  -- At the end: grace, with its notice (and never "site published").
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered);
  if result ->> 'action' <> 'grace' or (select status from public.sites where id = site_a) <> 'grace' then
    raise exception 'FAIL: not in grace (%)', result;
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_in_grace';
  if n <> 1 then raise exception 'FAIL: % grace notices', n; end if;

  -- Paid meanwhile (a later end): back to live, with the renewal's notice.
  result := public.server_renewal_tick(site_a, covered + interval '12 months', 30, notices, covered + interval '1 day');
  if result ->> 'action' <> 'live' or (select status from public.sites where id = site_a) <> 'live' then
    raise exception 'FAIL: not back live (%)', result;
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_renewed';
  if n <> 1 then raise exception 'FAIL: % renewed notices', n; end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_published';
  if n <> 0 then raise exception 'FAIL: a renewal said "published"'; end if;

  -- Not paid: grace, then offline by the system after the grace days.
  perform public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '1 day');
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '29 days');
  if result ->> 'action' <> 'none' then raise exception 'FAIL: offline too soon (%)', result; end if;
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '30 days');
  if result ->> 'action' <> 'offline' then raise exception 'FAIL: not offline (%)', result; end if;
  if (select status from public.sites where id = site_a) <> 'offline'
     or (select offline_by from public.sites where id = site_a) <> 'system'
     or (select offline_from from public.sites where id = site_a) <> 'grace' then
    raise exception 'FAIL: the offline site is wrong';
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_offline_unpaid';
  if n <> 1 then raise exception 'FAIL: % offline notices', n; end if;
  -- Nothing is deleted.
  if (select delete_after from public.sites where id = site_a) is not null then
    raise exception 'FAIL: an unpaid site was scheduled for deletion';
  end if;
  -- Offline stays offline.
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '90 days');
  if result ->> 'action' <> 'none' then raise exception 'FAIL: offline moved (%)', result; end if;

  -- Paid after going offline (the period now covers today): back online, with its notice.
  result := public.server_renewal_tick(site_a, covered + interval '12 months', 30, notices, covered + interval '40 days');
  if result ->> 'action' <> 'live' or (select offline_by from public.sites where id = site_a) is not null then
    raise exception 'FAIL: system offline not lifted (%)', result;
  end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'site_renewed';
  if n <> 2 then raise exception 'FAIL: % renewed notices after offline', n; end if;

  -- A renewal paid after the routine read the payments (a stale end passed in): the routine
  -- reads the paid periods again under the lock and never sends a renewed site back to grace.
  insert into public.payments (site_id, purpose, provider, status, amount_cents, paid_at, covers_from, covers_until)
    values (site_a, 'renewal', 'stripe', 'paid', 14900, now(), covered + interval '12 months', covered + interval '24 months');
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '13 months');
  if result ->> 'action' <> 'none' or (select status from public.sites where id = site_a) <> 'live' then
    raise exception 'FAIL: a stale end sent a renewed site to grace (%)', result;
  end if;
  delete from public.payments where site_id = site_a and purpose = 'renewal';

  -- A site whose deletion is scheduled is never brought back.
  perform public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '1 day');
  perform public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '31 days');
  update public.sites set delete_after = now() + interval '7 days', deletion_by = 'owner' where id = site_a;
  result := public.server_renewal_tick(site_a, covered + interval '12 months', 30, notices, covered + interval '40 days');
  if result ->> 'action' <> 'none' or (select status from public.sites where id = site_a) <> 'offline' then
    raise exception 'FAIL: brought back a site scheduled for deletion (%)', result;
  end if;
  update public.sites set delete_after = null, deletion_by = null where id = site_a;

  -- Never touches a site offline by its owner or the team, nor a suspended one.
  update public.sites set status = 'offline', offline_by = 'owner', offline_from = 'live' where id = site_a;
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '90 days');
  if result ->> 'action' <> 'none' then raise exception 'FAIL: moved an owner-offline site'; end if;
  update public.sites set status = 'suspended', offline_by = null, offline_from = null where id = site_a;
  result := public.server_renewal_tick(site_a, covered, 30, notices, covered + interval '90 days');
  if result ->> 'action' <> 'none' then raise exception 'FAIL: moved a suspended site'; end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
