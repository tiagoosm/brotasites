-- Checks the managed domains' orders (migration 20261202000000_domain_orders.sql): only a paid
-- site on a plan with a domain, its owner, the exact name confirmed, the top price, the daily
-- cap, one order per site and per domain, never alongside a connected domain, who reads what,
-- and the routine's claim. Run in the SQL editor, or locally with supabase/tests/local/run.sh.
-- It ends with the exception "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  a uuid := '81111111-1111-4111-8111-111111111111';
  b uuid := '82222222-2222-4222-8222-222222222222';
  site_a uuid;
  site_b uuid;
  site_basic uuid;
  site_unpaid uuid;
  result jsonb;
  new_order uuid;
  n int;
  plans text[] := array['completo', 'premium'];
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (a, 'a-orders@brotasites.test', 'authenticated', 'authenticated', now()),
    (b, 'b-orders@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.sites (owner_id, subdomain, status) values (a, 'padaria-do-ze', 'live')
    returning id into site_a;
  insert into public.sites (owner_id, subdomain, status) values (b, 'oficina-nova', 'live')
    returning id into site_b;
  insert into public.sites (owner_id, subdomain, status) values (b, 'salao-basico', 'live')
    returning id into site_basic;
  insert into public.payments (site_id, purpose, provider, status, plan, amount_cents, paid_at) values
    (site_a, 'publish', 'stub', 'paid', 'completo', 29700, now()),
    (site_b, 'publish', 'stub', 'paid', 'premium', 49700, now()),
    (site_basic, 'publish', 'stub', 'paid', 'essencial', 19700, now());
  insert into public.sites (owner_id, status) values (a, 'awaiting_approval')
    returning id into site_unpaid;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 1. Paid, on a plan with a domain, by the owner, the exact name ---------------------------
  begin
    perform public.server_create_domain_order(site_unpaid, a, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: an unpaid site ordered a domain';
  exception when raise_exception then
    if sqlerrm <> 'not_paid' then raise; end if;
  end;
  begin
    perform public.server_create_domain_order(site_basic, b, 'salaobasico.com.br', 'salaobasico.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: the Essencial plan ordered a domain';
  exception when raise_exception then
    if sqlerrm <> 'plan_without_domain' then raise; end if;
  end;
  begin
    perform public.server_create_domain_order(site_a, b, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: another account ordered a domain for a site that is not theirs';
  exception when raise_exception then
    if sqlerrm <> 'site_not_found' then raise; end if;
  end;
  begin
    perform public.server_create_domain_order(site_a, a, 'padariadoze.com.br', 'padariadoze.com', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: a name other than the one confirmed was ordered';
  exception when raise_exception then
    if sqlerrm <> 'name_mismatch' then raise; end if;
  end;
  begin
    perform public.server_create_domain_order(site_a, a, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 21, 21, plans, 5, 20);
    raise exception 'FAIL: a domain above the top price was ordered';
  exception when raise_exception then
    if sqlerrm <> 'price_limit' then raise; end if;
  end;
  begin
    perform public.server_create_domain_order(site_a, a, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 8, 8, plans, 0, 20);
    raise exception 'FAIL: an order passed a daily cap of zero';
  exception when raise_exception then
    if sqlerrm <> 'daily_limit' then raise; end if;
  end;

  result := public.server_create_domain_order(site_a, a, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
  new_order := (result ->> 'id')::uuid;
  if result ->> 'state' <> 'requested' then raise exception 'FAIL: a new order should be requested: %', result; end if;
  select count(*) into n from public.domain_order_events where domain_order_events.order_id = new_order and action = 'requested';
  if n <> 1 then raise exception 'FAIL: the order left no event'; end if;

  -- 2. One order per site and per domain; never with a connected domain -----------------------
  begin
    perform public.server_create_domain_order(site_a, a, 'outrapadaria.com.br', 'outrapadaria.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: a second order for the same site';
  exception when raise_exception then
    if sqlerrm <> 'order_exists' then raise; end if;
  end;
  begin
    perform public.server_create_domain_order(site_b, b, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: two orders for the same domain';
  exception when raise_exception then
    if sqlerrm <> 'domain_taken' then raise; end if;
  end;
  begin
    perform public.server_domain_request(site_a, a, 'www.padaria.com.br', null);
    raise exception 'FAIL: an own domain was connected to a site with a managed one';
  exception when raise_exception then
    if sqlerrm <> 'domain_exists' then raise; end if;
  end;
  begin
    perform public.server_domain_request(site_b, b, 'www.padariadoze.com.br', null);
    raise exception 'FAIL: another site connected the www of a managed domain';
  exception when raise_exception then
    if sqlerrm <> 'domain_taken' then raise; end if;
  end;
  -- The daily cap counts the order just made.
  begin
    perform public.server_create_domain_order(site_b, b, 'oficinanova.com.br', 'oficinanova.com.br', '.com.br', 'simulated', 8, 8, plans, 1, 20);
    raise exception 'FAIL: the daily cap of 1 let a second order through';
  exception when raise_exception then
    if sqlerrm <> 'daily_limit' then raise; end if;
  end;
  -- A failed order frees the site and the name.
  update public.domain_orders set state = 'failed' where id = new_order;
  result := public.server_create_domain_order(site_a, a, 'padariadoze.com.br', 'padariadoze.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
  new_order := (result ->> 'id')::uuid;

  -- 3. The routine's claim: due orders once, then not again for 10 minutes ----------------------
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 1 then raise exception 'FAIL: % orders claimed, expected 1', n; end if;
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 0 then raise exception 'FAIL: a claimed order was claimed again'; end if;
  update public.domain_orders set state = 'active', verification = 'pending', next_attempt_at = now() where id = new_order;
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 1 then raise exception 'FAIL: an active order waiting for its ICANN email was not claimed'; end if;
  -- (Since E51 part 4 every active order is claimed daily, for renewal: domain_lifecycle.sql.)
  update public.domain_orders set state = 'cancelled', next_attempt_at = now() where id = new_order;
  select count(*) into n from public.server_claim_domain_orders(10);
  if n <> 0 then raise exception 'FAIL: a cancelled order was claimed'; end if;

  -- 4. Who reads what --------------------------------------------------------------------------
  perform public.server_create_domain_order(site_b, b, 'oficinanova.com.br', 'oficinanova.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.domain_orders;
  if n <> 2 then raise exception 'FAIL: A sees % orders (own failed and active ones expected)', n; end if;
  select count(*) into n from public.domain_orders where site_id = site_b;
  if n <> 0 then raise exception 'FAIL: A sees the order of B'; end if;
  begin
    perform idempotency_key from public.domain_orders;
    raise exception 'FAIL: a client read the order key';
  exception when insufficient_privilege then null;
  end;
  begin
    perform price_usd from public.domain_orders;
    raise exception 'FAIL: a client read the price paid';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.domain_orders set state = 'active' where site_id = site_a;
    raise exception 'FAIL: a client wrote an order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.domain_order_events;
    raise exception 'FAIL: a client read the order events';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.server_create_domain_order(site_a, a, 'x.com.br', 'x.com.br', '.com.br', 'simulated', 8, 8, plans, 5, 20);
    raise exception 'FAIL: a client called server_create_domain_order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.server_claim_domain_orders(10);
    raise exception 'FAIL: a client claimed orders';
  exception when insufficient_privilege then null;
  end;

  -- 5. A site that goes keeps its order's history ----------------------------------------------
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  delete from public.sites where id = site_b;
  select count(*) into n from public.domain_orders where domain = 'oficinanova.com.br' and site_id is null;
  if n <> 1 then raise exception 'FAIL: the order of a deleted site was lost'; end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
