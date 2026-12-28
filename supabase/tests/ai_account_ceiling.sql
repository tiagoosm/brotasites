-- Checks the AI ceiling per account (migration 20261230000000_ai_account_ceiling.sql): US$ 10 per
-- 30 days in the example, a balance more per paid site, a paid site never held, the date it opens,
-- and an account made again with the same email. It ends with "ALL CHECKS PASSED" on purpose, so
-- everything rolls back.
do $$
declare
  owner uuid := 'a6511111-1111-4111-8111-111111111111';
  again uuid := 'a6522222-2222-4222-8222-222222222222';
  other uuid := 'a6533333-3333-4333-8333-333333333333';
  site uuid;
  second uuid;
  answer jsonb;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner, 'Teto@brotasites.test', 'authenticated', 'authenticated', now()),
    (other, 'outra@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.sites (owner_id, subdomain, status) values (owner, 'teto-um', 'draft')
    returning id into site;

  answer := public.ai_account_balance(owner, site, 10);
  if not (answer ->> 'open')::boolean or (answer ->> 'spentUsd')::numeric <> 0
    or (answer ->> 'limitUsd')::numeric <> 10 then
    raise exception 'a new account does not start open: %', answer;
  end if;

  -- Calls out of the window do not count; a call of a deleted site does (no site_id).
  insert into public.ai_calls (site_id, account_id, task, model, cost_usd, created_at) values
    (site, owner, 'copy', 'm', 50, now() - interval '31 days'),
    (null, owner, 'copy', 'm', 6, now() - interval '20 days'),
    (site, owner, 'copy', 'm', 3, now() - interval '5 days');
  answer := public.ai_account_balance(owner, site, 10);
  if not (answer ->> 'open')::boolean or (answer ->> 'spentUsd')::numeric <> 9 then
    raise exception 'wrong window: %', answer;
  end if;

  -- At the ceiling: closed, and it opens when the oldest call leaves the window.
  insert into public.ai_calls (site_id, account_id, task, model, cost_usd, created_at)
    values (site, owner, 'copy', 'm', 1, now() - interval '1 day');
  answer := public.ai_account_balance(owner, site, 10);
  if (answer ->> 'open')::boolean then raise exception 'open at the ceiling: %', answer; end if;
  if (answer ->> 'opensAt')::timestamptz <> now() + interval '10 days' then
    raise exception 'wrong date: %', answer;
  end if;
  if not (public.ai_account_balance(other, null, 10) ->> 'open')::boolean then
    raise exception 'one account closed another';
  end if;

  -- A paid site is never held, and gives the account's other site a balance more.
  insert into public.payments (site_id, purpose, provider, status, plan, amount_cents, paid_at)
    values (site, 'publish', 'stub', 'paid', 'essencial', 19700, now() - interval '2 days');
  insert into public.sites (owner_id, subdomain, status) values (owner, 'teto-dois', 'draft')
    returning id into second;
  answer := public.ai_account_balance(owner, second, 10);
  if not (answer ->> 'open')::boolean or (answer ->> 'limitUsd')::numeric <> 20 then
    raise exception 'the paid site gave no balance: %', answer;
  end if;
  insert into public.ai_calls (site_id, account_id, task, model, cost_usd)
    values (second, owner, 'copy', 'm', 10);
  if (public.ai_account_balance(owner, second, 10) ->> 'open')::boolean then
    raise exception 'open past the two balances';
  end if;
  if not (public.ai_account_balance(owner, site, 10) ->> 'open')::boolean then
    raise exception 'a paid site was held';
  end if;

  -- The same email again: what the unpaid sites spent still counts, the paid site's does not.
  perform public.server_delete_account(owner);
  delete from auth.users where id = owner;
  if exists (select 1 from public.ai_calls where owner_key ilike '%teto%') then
    raise exception 'the email itself was kept';
  end if;
  insert into auth.users (id, email, aud, role, email_confirmed_at)
    values (again, 'teto@brotasites.test', 'authenticated', 'authenticated', now());
  answer := public.ai_account_balance(again, null, 10);
  if (answer ->> 'open')::boolean or (answer ->> 'spentUsd')::numeric <> 16 then
    raise exception 'the same email started over: %', answer;
  end if;

  -- The code goes away with the window.
  update public.ai_calls set created_at = created_at - interval '31 days' where owner_key is not null;
  perform public.server_purge_expired_records();
  if exists (select 1 from public.ai_calls where owner_key is not null) then
    raise exception 'an old code was kept';
  end if;

  if has_function_privilege('authenticated', 'public.ai_account_balance(uuid, uuid, numeric)', 'execute')
    or has_function_privilege('anon', 'public.ai_account_balance(uuid, uuid, numeric)', 'execute') then
    raise exception 'clients can read the balance in dollars';
  end if;
  raise exception 'ALL CHECKS PASSED';
end;
$$;
