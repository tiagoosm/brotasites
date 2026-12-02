-- Checks a managed domain's life (migration 20261203000000_domain_lifecycle.sql): the routine
-- also takes the domains on the air, the client's notices once per threshold, and the team's
-- list and actions (only the team, only the moves allowed). Run in the SQL editor, or locally
-- with supabase/tests/local/run.sh. It ends with "ALL CHECKS PASSED" on purpose, so it rolls back.
do $$
declare
  a uuid := '91111111-1111-4111-8111-111111111111';
  t uuid := '93333333-3333-4333-8333-333333333333';
  site_a uuid;
  o uuid;
  n int;
  result jsonb;
  added boolean;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (a, 'a-life@brotasites.test', 'authenticated', 'authenticated', now()),
    (t, 't-life@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (t);
  insert into public.sites (owner_id, subdomain, status) values (a, 'padaria-vida', 'live') returning id into site_a;
  insert into public.payments (site_id, purpose, provider, status, plan, amount_cents, paid_at) values
    (site_a, 'publish', 'stub', 'paid', 'completo', 29700, now());

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  result := public.server_create_domain_order(site_a, a, 'padariavida.com.br', 'padariavida.com.br', '.com.br', 'simulated', 8, 8, array['completo', 'premium'], 5, 20);
  o := (result ->> 'id')::uuid;

  -- 1. The routine takes a domain on the air, and an expiring one -----------------------------
  update public.domain_orders set state = 'active', next_attempt_at = now() where id = o;
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 1 then raise exception 'FAIL: an active domain was not claimed'; end if;
  update public.domain_orders set state = 'expiring', next_attempt_at = now() where id = o;
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 1 then raise exception 'FAIL: an expiring domain was not claimed'; end if;
  update public.domain_orders set state = 'expired', next_attempt_at = now() where id = o;
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 0 then raise exception 'FAIL: an expired domain was claimed'; end if;

  -- 2. Notices once per threshold and expiry --------------------------------------------------
  added := public.server_domain_notice(site_a, 'domain_renewal_due', 60, '2027-12-01');
  if not added then raise exception 'FAIL: the 60-day notice was not added'; end if;
  added := public.server_domain_notice(site_a, 'domain_renewal_due', 60, '2027-12-01');
  if added then raise exception 'FAIL: the 60-day notice was added twice'; end if;
  added := public.server_domain_notice(site_a, 'domain_renewal_due', 30, '2027-12-01');
  if not added then raise exception 'FAIL: the 30-day notice was not added'; end if;
  select count(*) into n from public.notifications where site_id = site_a and kind = 'domain_renewal_due' and user_id = a;
  if n <> 2 then raise exception 'FAIL: % renewal notices', n; end if;
  begin
    perform public.server_domain_notice(site_a, 'site_published', 0, '2027-12-01');
    raise exception 'FAIL: another kind of notice went through';
  exception when raise_exception then
    if sqlerrm <> 'bad_request' then raise; end if;
  end;

  -- 3. A client: no list, no actions, no notices of their own making --------------------------
  update public.domain_orders set state = 'requested' where id = o;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  begin
    perform public.admin_domain_orders();
    raise exception 'FAIL: a client read the domain orders';
  exception when raise_exception then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  begin
    perform public.admin_domain_order_act(o, 'cancel');
    raise exception 'FAIL: a client acted on an order';
  exception when raise_exception then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  begin
    perform public.server_domain_notice(site_a, 'domain_expired', 0, '2027-12-01');
    raise exception 'FAIL: a client made a notice';
  exception when insufficient_privilege then null;
  end;

  -- 4. The team: the list, the costs and the allowed moves -------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  result := public.admin_domain_orders();
  if jsonb_array_length(result -> 'orders') < 1 or (result -> 'costs') is null then
    raise exception 'FAIL: the team list: %', result;
  end if;
  begin
    perform public.admin_domain_order_act(o, 'verified');
    raise exception 'FAIL: verified an order not waiting for it';
  exception when raise_exception then
    if sqlerrm <> 'bad_transition' then raise; end if;
  end;
  result := public.admin_domain_order_act(o, 'retry');
  result := public.admin_domain_order_act(o, 'cancel');
  if result ->> 'state' <> 'cancelled' then raise exception 'FAIL: cancel: %', result; end if;
  begin
    perform public.admin_domain_order_act(o, 'cancel');
    raise exception 'FAIL: cancelled twice';
  exception when raise_exception then
    if sqlerrm <> 'bad_transition' then raise; end if;
  end;
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  select count(*) into n from public.domain_order_events where order_id = o and action in ('team_retry', 'team_cancel');
  if n <> 2 then raise exception 'FAIL: the team actions left % events', n; end if;

  -- 5. A test order (sandbox): cancelled by the team even once registered, out of the costs ---
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  result := public.server_create_domain_order(site_a, a, 'padariateste.com', 'padariateste.com', '.com', 'cloudflare_sandbox', 10.46, 10.46, array['completo', 'premium'], 5, 20);
  o := (result ->> 'id')::uuid;
  update public.domain_orders set state = 'registered', register_called_at = now(), registered_at = now() where id = o;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  result := public.admin_domain_orders();
  if (result -> 'costs' ->> 'registeredLast30')::int <> 0 then
    raise exception 'FAIL: a test registration counted in the costs: %', result -> 'costs';
  end if;
  result := public.admin_domain_order_act(o, 'cancel');
  if result ->> 'state' <> 'cancelled' then raise exception 'FAIL: test order cancel: %', result; end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
