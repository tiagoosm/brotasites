-- Checks the visits and "Análises" (migration 20270101000000_analytics.sql): only the server
-- counts and only the team reads; a visitor is counted once a day; the day's secret and codes go
-- away; limits hold; the funnel, the business and the client sites' visits add up. It ends with
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  team uuid := 'b7511111-1111-4111-8111-111111111111';
  client uuid := 'b7522222-2222-4222-8222-222222222222';
  site uuid := 'b7533333-3333-4333-8333-333333333333';
  today date := private.br_day(now());
  a text := repeat('a', 64);
  b text := repeat('b', 64);
  ip text := repeat('c', 64);
  salt jsonb;
  answer jsonb;
  probe text;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (team, 'equipe-analises@brotasites.test', 'authenticated', 'authenticated', now()),
    (client, 'cliente-analises@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (team);

  -- The secret lasts one day, and so do the codes.
  insert into public.visit_salts values (today - 1, 'velho');
  insert into public.visit_seen (day, code, kind) values (today - 1, a, 'visitor');
  salt := public.server_visit_salt();
  if (salt ->> 'day')::date <> today or char_length(salt ->> 'salt') <> 64
    or salt <> public.server_visit_salt() then raise exception 'salt: %', salt; end if;
  if exists (select 1 from public.visit_salts where day < today)
    or exists (select 1 from public.visit_seen where day < today) then
    raise exception 'yesterday was kept';
  end if;

  -- Two people, three pages; the second page of the same person is not another visitor.
  perform public.server_count_visit(today, a, ip, '/', 'google', 'natal', 'celular');
  perform public.server_count_visit(today, a, ip, '/', 'direto', null, 'celular');
  perform public.server_count_visit(today, a, ip, '/cadastro', 'direto', null, 'celular');
  perform public.server_count_visit(today, b, ip, '/', 'direto', null, 'computador');
  if public.server_count_visit(today - 1, b, ip, '/', 'direto', null, 'computador') then
    raise exception 'an old code counted';
  end if;
  if (select (views, visitors) from public.visit_daily where day = today and kind = 'total')
    is distinct from (4, 2) then raise exception 'total'; end if;
  if (select (views, visitors) from public.visit_daily
    where day = today and kind = 'page' and label = '/') is distinct from (3, 2) then
    raise exception 'page';
  end if;
  if (select sum(visitors) from public.visit_daily where day = today and kind = 'source') <> 2 then
    raise exception 'the origin is the first of the day';
  end if;

  -- Past the limits nothing is counted, and strange labels share one line.
  update public.visit_seen set hits = 500 where code = a and kind = 'visitor';
  if public.server_count_visit(today, a, ip, '/', 'direto', null, 'celular') then
    raise exception 'visitor limit';
  end if;
  update public.visit_seen set hits = 3000 where code = ip;
  if public.server_count_visit(today, b, ip, '/', 'direto', null, 'celular') then
    raise exception 'address limit';
  end if;
  perform private.count_label(today, 'campaign', 'c' || n, 1, 1) from generate_series(1, 210) n;
  if (select count(*) from public.visit_daily where kind = 'campaign') > 201
    or not exists (select 1 from public.visit_daily where kind = 'campaign' and label = 'outros')
  then raise exception 'label limit'; end if;

  insert into public.sites (id, owner_id, subdomain) values (site, client, 'analises-teste');
  insert into public.site_configs (site_id, draft, completed) values (site,
    '{"business":{"name":"Padaria","category":" padaria ","city":"Santos"}}', '{negocio,marca}')
    on conflict (site_id) do update set draft = excluded.draft, completed = excluded.completed;
  if public.server_save_site_visits(jsonb_build_array(
    jsonb_build_object('subdomain', 'analises-teste', 'day', today, 'visits', 3, 'views', 5),
    jsonb_build_object('subdomain', 'nao-existe', 'day', today, 'visits', 9, 'views', 9))) <> 1
  then raise exception 'site visits'; end if;
  perform public.server_save_site_visits(jsonb_build_array(
    jsonb_build_object('subdomain', 'analises-teste', 'day', today, 'visits', 4, 'views', 7)));

  -- A client reads nothing and counts nothing.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', client)::text, true);
  set local role authenticated;
  foreach probe in array array[
    'select public.admin_analytics(current_date - 5)', 'select public.server_visit_salt()',
    'select public.server_save_site_visits(''[]'')', 'select * from public.visit_daily',
    'select * from public.visit_seen', 'select * from public.visit_salts',
    'select * from public.site_visits_daily',
    'select public.server_count_visit(current_date, '''', '''', '''', '''', '''', '''')'
  ] loop
    begin
      execute probe;
      raise exception 'a client could run: %', probe;
    exception
      when insufficient_privilege then null;
      when others then
        if sqlerrm <> 'forbidden' then raise; end if;
    end;
  end loop;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', team)::text, true);
  answer := public.admin_analytics(today - 29);
  reset role;
  if (answer ->> 'visitsSince')::date <> today or (answer ->> 'signUpVisitors')::integer <> 1
    or answer #>> '{visits,0,visitors}' <> '2' then raise exception 'visits: %', answer; end if;
  if (answer #>> '{funnel,marca}')::integer < 1
    or (answer #>> '{funnel,started}')::integer < (answer #>> '{funnel,negocio}')::integer
    or (answer #>> '{funnel,secoes}')::integer > (answer #>> '{funnel,marca}')::integer then
    raise exception 'funnel: %', answer -> 'funnel';
  end if;
  if not answer -> 'categories' @> '[{"label":"padaria"}]'
    or not answer -> 'cities' @> '[{"label":"Santos"}]' then raise exception 'business'; end if;
  if answer #>> '{topSites,0,visits}' <> '4' or answer #>> '{siteVisits,0,views}' <> '7' then
    raise exception 'client sites: %', answer -> 'topSites';
  end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
