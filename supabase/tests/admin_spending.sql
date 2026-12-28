-- Checks the team panel's spending (migration 20261231000000_admin_spending.sql): only the team
-- reads and writes it, the month against the month before, the days by task, the accounts with
-- their ceiling and the typed monthly costs. It ends with "ALL CHECKS PASSED" on purpose, so
-- everything rolls back.
do $$
declare
  team uuid := 'b6511111-1111-4111-8111-111111111111';
  client uuid := 'b6522222-2222-4222-8222-222222222222';
  first timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo')
    at time zone 'America/Sao_Paulo';
  answer jsonb;
  probe text;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (team, 'equipe-gastos@brotasites.test', 'authenticated', 'authenticated', now()),
    (client, 'cliente-gastos@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.admins (user_id) values (team);
  insert into public.ai_calls (account_id, task, model, cost_usd, created_at) values
    (client, 'copy', 'm', 2, now()),
    (client, 'directions', 'm', 9, now()),
    -- The first minute of the month before, and its last: only the first is in "up to the same
    -- day" (except on a month's last day, when the whole month is).
    (null, 'copy', 'm', 5, (first - interval '1 minute') - interval '40 days'),
    (null, 'copy', 'm', 3, date_trunc('month', (first - interval '1 day') at time zone
      'America/Sao_Paulo') at time zone 'America/Sao_Paulo' + interval '1 minute');

  -- A client neither reads nor writes.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', client)::text, true);
  set local role authenticated;
  foreach probe in array array[
    'select public.admin_spending(10)', 'select public.admin_set_fixed_cost(''vercel'', 1, ''usd'')',
    'select * from public.service_fixed_costs'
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
  perform public.admin_set_fixed_cost('vercel', 20, 'usd');
  perform public.admin_set_fixed_cost('vercel', 25.5, 'brl');
  perform public.admin_set_fixed_cost('supabase', null, 'usd');
  begin
    perform public.admin_set_fixed_cost('ai', 1, 'usd');
    raise exception 'the AI took a typed cost';
  exception when others then
    if sqlerrm <> 'bad_request' then raise; end if;
  end;
  begin
    perform public.admin_set_fixed_cost('vercel', -1, 'usd');
    raise exception 'a negative cost was taken';
  exception when others then
    if sqlerrm <> 'bad_request' then raise; end if;
  end;

  answer := public.admin_spending(10);
  reset role;
  if (answer #>> '{ai,monthUsd}')::numeric <> 11 then raise exception 'wrong month: %', answer; end if;
  if (answer #>> '{ai,previousUsd}')::numeric <> 3 then
    raise exception 'wrong month before: %', answer;
  end if;
  if jsonb_array_length(answer -> 'byDayTask') < 2 then raise exception 'no days: %', answer; end if;
  if (answer #>> '{accounts,0,email}') <> 'cliente-gastos@brotasites.test'
    or (answer #>> '{accounts,0,open}')::boolean or (answer #>> '{accounts,0,opensAt}') is null then
    raise exception 'the account at the ceiling is missing: %', answer -> 'accounts';
  end if;
  if jsonb_array_length(answer -> 'fixedCosts') <> 2
    or (answer #>> '{fixedCosts,1,amount}')::numeric <> 25.5
    or (answer #>> '{fixedCosts,1,currency}') <> 'brl'
    or (answer #> '{fixedCosts,0,amount}') <> 'null'::jsonb then
    raise exception 'wrong typed costs: %', answer -> 'fixedCosts';
  end if;
  raise exception 'ALL CHECKS PASSED';
end;
$$;
