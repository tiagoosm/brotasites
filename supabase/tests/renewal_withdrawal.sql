-- Checks withdrawing from a renewal (migration 20261216000000_renewal_withdrawal.sql): only the
-- owner, only within 7 days of paying the renewal, once per renewal, a refund request of kind
-- 'renewal' for the full amount, the site untouched, the notices, and the team's refund marking
-- the renewal refunded (so it stops counting). Ends with "ALL CHECKS PASSED" on purpose, so
-- everything rolls back.
do $$
declare
  a uuid := '94111111-1111-4111-8111-111111111111';
  b uuid := '94222222-2222-4222-8222-222222222222';
  team uuid := '94333333-3333-4333-8333-333333333333';
  site_a uuid;
  site_old uuid;
  site_none uuid;
  renewal_a uuid;
  result jsonb;
  again jsonb;
  n int;
  st text;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (a, 'a-renewal-withdraw@brotasites.test', 'authenticated', 'authenticated', now()),
    (b, 'b-renewal-withdraw@brotasites.test', 'authenticated', 'authenticated', now()),
    (team, 'team-renewal-withdraw@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (team);
  insert into public.sites (owner_id, subdomain, status, published_at)
    values (a, 'padaria-renova', 'live', now() - interval '13 months') returning id into site_a;
  insert into public.sites (owner_id, subdomain, status, published_at)
    values (b, 'oficina-renova', 'live', now() - interval '13 months') returning id into site_old;
  insert into public.sites (owner_id, subdomain, status, published_at)
    values (b, 'sem-renovacao', 'live', now() - interval '2 months') returning id into site_none;
  insert into public.payments (site_id, purpose, provider, plan, status, amount_cents, paid_at) values
    (site_a, 'publish', 'stripe', 'completo', 'paid', 29700, now() - interval '13 months'),
    (site_old, 'publish', 'stripe', 'completo', 'paid', 29700, now() - interval '13 months'),
    (site_none, 'publish', 'stripe', 'completo', 'paid', 29700, now() - interval '2 months');
  insert into public.payments (site_id, purpose, provider, plan, status, amount_cents, paid_at,
                               covers_from, covers_until)
    values (site_a, 'renewal', 'stripe', 'completo', 'paid', 14900, now() - interval '2 days',
            now() - interval '1 month', now() + interval '11 months')
    returning id into renewal_a;
  insert into public.payments (site_id, purpose, provider, plan, status, amount_cents, paid_at,
                               covers_from, covers_until)
    values (site_old, 'renewal', 'stripe', 'completo', 'paid', 14900, now() - interval '8 days',
            now() - interval '1 month', now() + interval '11 months');

  -- 0. Server only -----------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin
    perform public.server_withdraw_renewal(site_a, a);
    raise exception 'FAIL: a signed-in person called server_withdraw_renewal';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 1. Someone else's site, a renewal older than 7 days, no renewal at all: refused ----------
  begin
    perform public.server_withdraw_renewal(site_a, b);
    raise exception 'FAIL: another account withdrew a renewal';
  exception when raise_exception then
    if sqlerrm <> 'site_not_found' then raise; end if;
  end;
  begin
    perform public.server_withdraw_renewal(site_old, b);
    raise exception 'FAIL: withdrew a renewal after the 7 days';
  exception when raise_exception then
    if sqlerrm <> 'withdrawal_expired' then raise; end if;
  end;
  begin
    perform public.server_withdraw_renewal(site_none, b);
    raise exception 'FAIL: withdrew a renewal that does not exist';
  exception when raise_exception then
    if sqlerrm <> 'withdrawal_expired' then raise; end if;
  end;

  -- 2. Within the window: the request, the site untouched, the notices ------------------------
  result := public.server_withdraw_renewal(site_a, a);
  if (result ->> 'changed')::boolean is not true or (result ->> 'amountCents')::int <> 14900
     or result ->> 'status' <> 'requested' then
    raise exception 'FAIL: withdraw renewal: %', result;
  end if;
  if not exists (select 1 from public.refund_requests
                 where id = (result ->> 'requestId')::uuid and payment_id = renewal_a
                   and kind = 'renewal' and owner_id = a and amount_cents = 14900) then
    raise exception 'FAIL: no renewal refund request';
  end if;
  select status into st from public.sites where id = site_a;
  if st <> 'live' then raise exception 'FAIL: the site is % after withdrawing a renewal', st; end if;
  if exists (select 1 from public.sites where id = site_a and delete_after is not null) then
    raise exception 'FAIL: a renewal withdrawal scheduled a deletion';
  end if;
  select count(*) into n from public.notifications where user_id = a and kind = 'renewal_withdrawal_received';
  if n <> 1 then raise exception 'FAIL: the owner was not told (%)', n; end if;
  select count(*) into n from public.notifications where user_id = team and kind = 'team_renewal_withdrawal_requested';
  if n <> 1 then raise exception 'FAIL: the team was not told (%)', n; end if;

  -- The team's list says it is a renewal.
  if not exists (select 1 from public.server_open_refunds(100) o
                 where o.id = (result ->> 'requestId')::uuid and o.kind = 'renewal') then
    raise exception 'FAIL: the open refunds do not say renewal';
  end if;

  -- 3. Asked twice: the first request stands, nothing new -------------------------------------
  again := public.server_withdraw_renewal(site_a, a);
  if (again ->> 'changed')::boolean is not false or again ->> 'requestId' <> result ->> 'requestId' then
    raise exception 'FAIL: a second request: %', again;
  end if;
  select count(*) into n from public.refund_requests where payment_id = renewal_a;
  if n <> 1 then raise exception 'FAIL: % requests for one renewal', n; end if;

  -- 4. Not a withdrawal of the site: the publishing's withdrawal stays possible elsewhere, and
  --    the site's own withdrawal check ignores the renewal's request.
  if exists (select 1 from public.refund_requests r join public.payments p on p.id = r.payment_id
             where r.site_id = site_a and p.purpose = 'publish') then
    raise exception 'FAIL: the renewal request reads as the publishing''s';
  end if;

  -- 5. The team refunds it: the renewal is refunded and stops counting ------------------------
  result := public.server_refund_done((result ->> 'requestId')::uuid, team, null, 'stripe');
  select status into st from public.payments where id = renewal_a;
  if st <> 'refunded' then raise exception 'FAIL: the renewal is % after the refund', st; end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
