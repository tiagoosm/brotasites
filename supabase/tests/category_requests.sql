-- Checks the E56 category requests (migration 20261218000000_category_requests.sql): a client
-- asks for their own trade, the database counts the daily limit, the client reads only their own
-- requests, the jobs write the result once, and the team sees the queue grouped by text.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  t uuid := 'c7111111-1111-4111-8111-111111111111';  -- team
  a uuid := 'c7222222-2222-4222-8222-222222222222';
  b uuid := 'c7333333-3333-4333-8333-333333333333';
  s_a uuid;
  s_b uuid;
  answer jsonb;
  first_id uuid;
  n int;
  i int;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (t, 'equipe-categorias@brotasites.test', 'authenticated', 'authenticated', now()),
    (a, 'a-categorias@brotasites.test', 'authenticated', 'authenticated', now()),
    (b, 'b-categorias@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (t);
  insert into public.sites (owner_id, status) values (a, 'draft') returning id into s_a;
  insert into public.sites (owner_id, status) values (b, 'draft') returning id into s_b;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- A request on one's own site.
  answer := public.server_request_category(s_a, a, 'Muay Thai feminino', 'muay thai feminino', 3);
  if not (answer ->> 'ok')::boolean then raise exception 'FAIL: request refused %', answer; end if;
  first_id := (answer ->> 'id')::uuid;
  if (select status from public.category_requests where id = first_id) <> 'pending' then
    raise exception 'FAIL: a new request is not pending';
  end if;

  -- Never on someone else's site.
  begin
    perform public.server_request_category(s_b, a, 'Crossfit', 'crossfit', 3);
    raise exception 'FAIL: asked on another account''s site';
  exception when others then
    if sqlerrm not like '%site_not_found%' then raise; end if;
  end;

  -- The daily limit, per account.
  for i in 1..2 loop
    answer := public.server_request_category(s_a, a, 'Muay thai', 'muay thai', 3);
  end loop;
  answer := public.server_request_category(s_a, a, 'Muay thai', 'muay thai', 3);
  if (answer ->> 'ok')::boolean or answer ->> 'reason' <> 'rate_limited' then
    raise exception 'FAIL: the daily limit did not hold %', answer;
  end if;

  -- The text's bounds.
  begin
    insert into public.category_requests (account_id, site_id, text, normalized)
      values (a, s_a, 'ab', 'ab');
    raise exception 'FAIL: a 2-character text was accepted';
  exception when check_violation then null;
  end;

  -- The result is written once: a late answer never overwrites one already given.
  if not public.server_finish_category_request(first_id,
    '{"status":"found","categoryId":"muay-thai","family":"education","risk":"low","source":"ai"}') then
    raise exception 'FAIL: the first answer was not written';
  end if;
  if public.server_finish_category_request(first_id, '{"status":"unknown"}') then
    raise exception 'FAIL: a second answer overwrote the first';
  end if;
  if (select result ->> 'categoryId' from public.category_requests where id = first_id) <> 'muay-thai' then
    raise exception 'FAIL: wrong stored result';
  end if;
  perform public.server_confirm_category(first_id, a, 'muay-thai');
  if (select confirmed_category from public.category_requests where id = first_id) <> 'muay-thai' then
    raise exception 'FAIL: the confirmation was not kept';
  end if;
  -- B cannot confirm A's request.
  begin
    perform public.server_confirm_category(first_id, b, 'crossfit');
    raise exception 'FAIL: confirmed another account''s request';
  exception when others then
    if sqlerrm not like '%not_found%' then raise; end if;
  end;

  -- Clients: their own rows only, read only; the functions are the service role's.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.category_requests;
  if n <> 0 then raise exception 'FAIL: B reads A''s requests (%)', n; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.category_requests;
  if n <> 3 then raise exception 'FAIL: A reads % of their 3 requests', n; end if;
  if has_table_privilege('authenticated', 'public.category_requests', 'insert')
    or has_table_privilege('authenticated', 'public.category_requests', 'update')
    or has_table_privilege('anon', 'public.category_requests', 'select') then
    raise exception 'FAIL: clients can write requests, or anon can read them';
  end if;
  if has_function_privilege('authenticated', 'public.server_request_category(uuid, uuid, text, text, integer)', 'execute')
    or has_function_privilege('authenticated', 'public.server_finish_category_request(uuid, jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.server_confirm_category(uuid, uuid, text)', 'execute') then
    raise exception 'FAIL: clients can call the service functions';
  end if;
  begin
    perform public.admin_category_requests(30);
    raise exception 'FAIL: a client read the team queue';
  exception when others then
    if sqlerrm not like '%forbidden%' and sqlstate <> '42501' then raise; end if;
  end;

  -- The team (aal2): the queue grouped by normalized text, most asked first.
  perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  answer := public.admin_category_requests(30);
  if jsonb_array_length(answer) <> 2 then raise exception 'FAIL: groups %', answer; end if;
  if answer -> 0 ->> 'normalized' <> 'muay thai' or (answer -> 0 ->> 'count')::int <> 2 then
    raise exception 'FAIL: most asked first %', answer -> 0;
  end if;
  if answer -> 1 -> 'result' ->> 'categoryId' <> 'muay-thai'
    or (answer -> 1 ->> 'confirmed')::int <> 1
    or answer -> 1 ->> 'confirmed_category' is null then
    raise exception 'FAIL: the AI''s answer or the confirmations are missing %', answer -> 1;
  end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
