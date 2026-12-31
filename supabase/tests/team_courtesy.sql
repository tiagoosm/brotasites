-- Checks the team's accounts (migration 20270102000000_team_courtesy.sql): each limit lifted for a
-- site whose owner is in public.admins and kept for everyone else, publishing by courtesy, who may
-- do it, and that no courtesy counts as money. It ends with "ALL CHECKS PASSED" on purpose, so
-- everything rolls back.
do $$
declare
  boss uuid := 'c6711111-1111-4111-8111-111111111111';
  client uuid := 'c6722222-2222-4222-8222-222222222222';
  site uuid;
  other uuid;
  theirs uuid;
  direction uuid;
  their_direction uuid;
  answer jsonb;
  before_funnel jsonb;
  after_funnel jsonb;
  n int;
  code text;
  service text := '{"role":"service_role"}';
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (boss, 'equipe@brotasites.test', 'authenticated', 'authenticated', now()),
    (client, 'cliente@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (boss);

  -- 1. One rule -----------------------------------------------------------------------------
  if not public.server_is_team_account(boss) or public.server_is_team_account(client)
    or public.server_is_team_account(null) then
    raise exception 'FAIL: who is on the team';
  end if;

  -- 2. Sites in progress ----------------------------------------------------------------------
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', service, true);
  site := public.server_create_site(boss, 1, '{}');
  other := public.server_create_site(boss, 1, '{}');
  theirs := public.server_create_site(client, 1, '{}');
  begin
    perform public.server_create_site(client, 1, '{}');
    raise exception 'FAIL: a client has two sites in progress';
  exception when raise_exception then
    if sqlerrm <> 'site_in_progress' then raise; end if;
  end;

  -- 3. Rounds of directions: 45 for the team in one day, 3 for the client -----------------------
  for i in 1..45 loop
    answer := public.server_request_directions(site, boss, 3, 3600);
    if not (answer ->> 'ok')::boolean then raise exception 'FAIL: round % refused: %', i, answer; end if;
    perform set_config('role', 'postgres', true);
    update public.sites set status = 'awaiting_direction_choice' where id = site;
    update public.jobs set status = 'done' where site_id = site;
    perform set_config('role', 'service_role', true);
  end loop;
  for i in 1..4 loop
    answer := public.server_request_directions(theirs, client, 3, 3600);
    if (answer ->> 'ok')::boolean <> (i <= 3) then raise exception 'FAIL: client round %: %', i, answer; end if;
    perform set_config('role', 'postgres', true);
    update public.sites set status = 'awaiting_direction_choice' where id = theirs;
    update public.jobs set status = 'done' where site_id = theirs;
    perform set_config('role', 'service_role', true);
  end loop;

  -- What each one reads about it.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  answer := public.directions_quota(site);
  if (answer ->> 'unlimited')::boolean is not true or answer ->> 'availableAt' is not null then
    raise exception 'FAIL: the team waits for a round: %', answer;
  end if;
  answer := public.my_site_slots();
  if (answer ->> 'open')::int >= (answer ->> 'allowed')::int then
    raise exception 'FAIL: the team sees no place for a site: %', answer;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  answer := public.directions_quota(theirs);
  if (answer ->> 'unlimited')::boolean or answer ->> 'availableAt' is null then
    raise exception 'FAIL: the client does not wait: %', answer;
  end if;
  answer := public.my_site_slots();
  if answer ->> 'allowed' <> '1' or answer ->> 'open' <> '1' then
    raise exception 'FAIL: the client''s places: %', answer;
  end if;

  -- 4. Changes: 30 rebuilds a day -------------------------------------------------------------
  perform set_config('role', 'postgres', true);
  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (site, 0, 'evolucao', '{}', '{}', 'ai') returning id into direction;
  insert into public.site_directions (site_id, round, direction, identity, features, source)
    values (theirs, 0, 'evolucao', '{}', '{}', 'ai') returning id into their_direction;
  update public.sites set approved_direction = direction, subdomain = 'cortesia-um' where id = site;
  update public.sites set approved_direction = their_direction, subdomain = 'cliente-um' where id = theirs;
  for i in 1..31 loop
    update public.sites set status = 'awaiting_approval' where id in (site, theirs);
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
    perform public.request_rebuild(site);
    perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
    code := null;
    begin
      perform public.request_rebuild(theirs);
    exception when raise_exception then code := sqlerrm;
    end;
    if (i <= 30 and code is not null) or (i = 31 and code is distinct from 'rate_limited') then
      raise exception 'FAIL: client rebuild %: %', i, code;
    end if;
    perform set_config('role', 'postgres', true);
  end loop;
  update public.jobs set status = 'done' where site_id in (site, theirs);
  update public.sites set status = 'awaiting_approval' where id in (site, theirs);

  -- 5. Category requests ----------------------------------------------------------------------
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', service, true);
  for i in 1..3 loop
    answer := public.server_request_category(site, boss, 'Ramo ' || i, 'ramo ' || i, 2);
    if not (answer ->> 'ok')::boolean then raise exception 'FAIL: team category %', i; end if;
    answer := public.server_request_category(theirs, client, 'Ramo ' || i, 'ramo ' || i, 2);
    if (answer ->> 'ok')::boolean <> (i <= 2) then raise exception 'FAIL: client category %', i; end if;
  end loop;

  -- 6. The AI ceiling -------------------------------------------------------------------------
  insert into public.ai_calls (site_id, account_id, task, model, cost_usd) values
    (site, boss, 'copy', 'm', 50), (theirs, client, 'copy', 'm', 50);
  answer := public.ai_account_balance(boss, site, 10);
  if not (answer ->> 'open')::boolean or not (answer ->> 'unlimited')::boolean
    or answer ->> 'opensAt' is not null or (answer ->> 'spentUsd')::numeric <> 50 then
    raise exception 'FAIL: the team''s balance: %', answer;
  end if;
  answer := public.ai_account_balance(client, theirs, 10);
  if (answer ->> 'open')::boolean or (answer ->> 'unlimited')::boolean then
    raise exception 'FAIL: the client''s balance: %', answer;
  end if;

  -- 7. The idle cleanup and its warnings -------------------------------------------------------
  perform set_config('role', 'postgres', true);
  update public.sites set last_activity_at = now() - interval '24 days' where id in (site, other, theirs);
  perform set_config('role', 'service_role', true);
  perform public.server_warn_idle_sites(30, array[7, 1]);
  if exists (select 1 from public.notifications where user_id = boss and kind = 'site_deletion_warning')
    or not exists (select 1 from public.notifications where user_id = client and kind = 'site_deletion_warning') then
    raise exception 'FAIL: the deletion warnings';
  end if;
  perform set_config('role', 'postgres', true);
  update public.sites set last_activity_at = now() - interval '40 days' where id in (site, other, theirs);
  perform set_config('role', 'service_role', true);
  if exists (select 1 from public.server_idle_sites(30, 0, 100) i where i.owner_id = boss)
    or not exists (select 1 from public.server_idle_sites(30, 0, 100) i where i.site_id = theirs) then
    raise exception 'FAIL: the idle list';
  end if;
  if (public.server_remove_idle_site(site, 30) ->> 'removed')::boolean then
    raise exception 'FAIL: a team site was removed';
  end if;

  -- 8. Who may publish by courtesy --------------------------------------------------------------
  -- A client on their own site, a client on the team's, the team on a client's.
  begin
    perform public.server_publish_courtesy(theirs, client);
    raise exception 'FAIL: a client published without paying';
  exception when raise_exception then
    if sqlerrm <> 'not_team' then raise; end if;
  end;
  begin
    perform public.server_publish_courtesy(site, client);
    raise exception 'FAIL: a client published the team''s site';
  exception when raise_exception then
    if sqlerrm <> 'site_not_found' then raise; end if;
  end;
  begin
    perform public.server_publish_courtesy(theirs, boss);
    raise exception 'FAIL: the team freed a client''s site';
  exception when raise_exception then
    if sqlerrm <> 'site_not_found' then raise; end if;
  end;
  -- From the browser nothing of this can be called or written.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  begin
    perform public.server_publish_courtesy(theirs, client);
    raise exception 'FAIL: a client called server_publish_courtesy';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.server_is_team_account(client);
    raise exception 'FAIL: a client called server_is_team_account';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.site_courtesies (site_id, granted_by) values (theirs, client);
    raise exception 'FAIL: a client wrote a courtesy';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.admins (user_id) values (client);
    raise exception 'FAIL: a client joined the team';
  exception when insufficient_privilege then null;
  end;

  -- 9. The courtesy itself -----------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  before_funnel := public.admin_overview() -> 'all';
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', service, true);
  answer := public.server_publish_courtesy(site, boss);
  if answer ->> 'jobId' is null then raise exception 'FAIL: no publish job: %', answer; end if;
  if (answer ->> 'courtesy')::boolean is not true then raise exception 'FAIL: the courtesy is not told'; end if;
  -- A new version of it: published again, and not a second courtesy.
  update public.jobs set status = 'done' where id = (answer ->> 'jobId')::uuid;
  update public.sites set status = 'awaiting_approval', direction_rounds = 50,
    last_activity_at = now() - interval '8 days' where id = site;
  -- In the panel it is neither open nor abandoned, and the team reaches no limit.
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select r into answer from jsonb_array_elements(public.admin_accounts('', '', '', 50, 0) -> 'rows') r
    where (r ->> 'userId')::uuid = boss;
  if (answer ->> 'atLimit')::boolean then raise exception 'FAIL: the team at the limit'; end if;
  if (answer ->> 'openSites')::integer <> (public.admin_account(boss) ->> 'openSites')::integer then
    raise exception 'FAIL: the list and the account disagree: %', answer;
  end if;
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', service, true);
  answer := public.server_publish_courtesy(site, boss);
  if (answer ->> 'courtesy')::boolean then raise exception 'FAIL: a second courtesy'; end if;
  delete from public.jobs where site_id = site and kind = 'publish' and id <> (answer ->> 'jobId')::uuid;
  begin
    perform public.server_publish_courtesy(site, boss);
    raise exception 'FAIL: published twice';
  exception when raise_exception then
    if sqlerrm <> 'wrong_status' then raise; end if;
  end;
  select count(*) into n from public.jobs where site_id = site and kind = 'publish';
  if n <> 1 then raise exception 'FAIL: % publish jobs', n; end if;
  if exists (select 1 from public.payments where site_id = site) then
    raise exception 'FAIL: a courtesy made a payment';
  end if;
  perform set_config('role', 'postgres', true);
  if private.site_paid(site) or not private.site_released(site) or private.site_released(theirs) then
    raise exception 'FAIL: paid and released are mixed up';
  end if;
  update public.sites set status = 'live', published_at = now() where id = site;

  -- The owner reads their own courtesy; nobody else's.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  if (select count(*) from public.site_courtesies) <> 1 then raise exception 'FAIL: the owner cannot read it'; end if;
  -- No money anywhere: the panel's numbers and funnel are the same as before.
  after_funnel := public.admin_overview() -> 'all';
  if after_funnel ->> 'paidSites' <> before_funnel ->> 'paidSites'
    or after_funnel #>> '{funnel,paid}' <> before_funnel #>> '{funnel,paid}'
    or after_funnel #>> '{funnel,live}' <> before_funnel #>> '{funnel,live}' then
    raise exception 'FAIL: the courtesy is in the funnel: % / %', before_funnel, after_funnel;
  end if;
  answer := public.admin_analytics(private.br_day(now())) -> 'funnel';
  if (answer ->> 'paid')::int <> 0 or (answer ->> 'live')::int <> 0 then
    raise exception 'FAIL: the courtesy is in the analysis: %', answer;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.site_courtesies) then raise exception 'FAIL: a client reads the courtesies'; end if;

  -- No own domain and no renewal without a payment.
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', service, true);
  begin
    perform public.server_domain_request(site, boss, 'cortesia.com');
    raise exception 'FAIL: a courtesy asked for a domain';
  exception when raise_exception then
    if sqlerrm <> 'not_paid' then raise; end if;
  end;

  -- 10. After it: a change waiting for approval publishes again, without a payment -----------------
  perform set_config('role', 'postgres', true);
  update public.jobs set status = 'done' where site_id = site;
  update public.sites set status = 'awaiting_approval' where id = site;
  perform set_config('role', 'service_role', true);
  answer := public.server_approve(site, 'completo', 29700, 'stripe');
  if answer ->> 'jobId' is null then raise exception 'FAIL: the courtesy was charged: %', answer; end if;
  -- A client still pays.
  answer := public.server_approve(theirs, 'completo', 29700, 'stripe');
  if answer ->> 'paymentId' is null then raise exception 'FAIL: the client was not charged: %', answer; end if;

  -- 11. Off the team: the normal limits are back, the published site stays ------------------------
  perform set_config('role', 'postgres', true);
  delete from public.admins where user_id = boss;
  if private.is_team_account(boss) or not private.site_released(site)
    or (public.ai_account_balance(boss, other, 10) ->> 'open')::boolean
    or private.allowed_open_sites(boss) <> 1 then
    raise exception 'FAIL: the limits did not come back';
  end if;

  raise exception 'ALL CHECKS PASSED';
end $$;
