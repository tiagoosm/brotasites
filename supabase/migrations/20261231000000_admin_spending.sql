-- The team panel's spending page (owner's request of 2026-12-28): the AI's month against the month
-- before, its days by task, each account against its ceiling, and the monthly cost of the services
-- that have no API to read it, typed by the team. Read and written only by the team.

create table public.service_fixed_costs (
  service text not null check (service in ('supabase', 'cloudflare', 'trigger', 'resend', 'vercel')),
  -- It applies from this month until a newer row.
  from_month date not null check (extract(day from from_month) = 1),
  -- Null: cleared by the team, so the panel says "sem dados" again.
  amount numeric(10, 2) check (amount between 0 and 100000),
  currency text not null check (currency in ('usd', 'brl')),
  set_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (service, from_month)
);
alter table public.service_fixed_costs enable row level security;
revoke all on public.service_fixed_costs from public, anon, authenticated;
create index service_fixed_costs_set_by_idx on public.service_fixed_costs (set_by);

create function private.admin_spending(p_limit numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := private.br_day(now());
  first date := date_trunc('month', private.br_day(now()))::date;
  previous date := (date_trunc('month', private.br_day(now())) - interval '1 month')::date;
  -- The same day of the month before, or its last day when it is shorter.
  same_day date := (private.br_day(now()) - interval '1 month')::date;
begin
  perform private.require_admin();
  if p_limit is null or p_limit <= 0 then raise exception 'bad_request'; end if;
  return jsonb_build_object(
    'today', today,
    'ai', (
      select jsonb_build_object(
        'monthUsd', coalesce(sum(cost_usd) filter (where private.br_day(created_at) >= first), 0),
        'previousUsd', coalesce(sum(cost_usd) filter (
          where private.br_day(created_at) between previous and same_day), 0),
        'last7Usd', coalesce(sum(cost_usd) filter (
          where created_at >= now() - interval '7 days'), 0),
        'firstDay', (select private.br_day(min(created_at)) from public.ai_calls))
      from public.ai_calls
      where created_at >= least(previous::timestamptz, now() - interval '7 days') - interval '1 day'
    ),
    'byDayTask', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'task', task, 'usd', usd)
        order by day, task), '[]'::jsonb)
      from (
        select private.br_day(created_at) as day, task, sum(cost_usd) as usd
        from public.ai_calls
        where created_at >= now() - interval '31 days' and private.br_day(created_at) > today - 30
        group by 1, 2
      ) d
    ),
    -- The accounts that spent the most in the ceiling's 30 days, each with its own balance.
    'accounts', (
      select coalesce(jsonb_agg(jsonb_build_object('userId', a.id, 'email', a.email)
        || public.ai_account_balance(a.id, null, p_limit) order by a.usd desc, a.email), '[]'::jsonb)
      from (
        select u.id, u.email, sum(c.cost_usd) as usd
        from public.ai_calls c join auth.users u on u.id = c.account_id
        where c.created_at > now() - interval '30 days'
        group by u.id, u.email
        order by usd desc, u.email limit 20
      ) a
    ),
    'fixedCosts', (
      select coalesce(jsonb_agg(jsonb_build_object('service', service, 'fromMonth', from_month,
        'amount', amount, 'currency', currency) order by service, from_month), '[]'::jsonb)
      from public.service_fixed_costs
    )
  );
end;
$$;

-- From this month on; earlier months keep what they had.
create function private.admin_set_fixed_cost(p_service text, p_amount numeric, p_currency text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  month date := date_trunc('month', private.br_day(now()))::date;
begin
  perform private.require_admin();
  if p_service is null or p_currency is null
    or p_service not in ('supabase', 'cloudflare', 'trigger', 'resend', 'vercel')
    or p_currency not in ('usd', 'brl')
    or (p_amount is not null and p_amount not between 0 and 100000) then
    raise exception 'bad_request';
  end if;
  insert into public.service_fixed_costs (service, from_month, amount, currency, set_by)
    values (p_service, month, p_amount, p_currency, (select auth.uid()))
    on conflict (service, from_month) do update
      set amount = excluded.amount, currency = excluded.currency, set_by = excluded.set_by,
          updated_at = now();
  return jsonb_build_object('service', p_service, 'fromMonth', month, 'amount', p_amount,
    'currency', p_currency);
end;
$$;

create function public.admin_spending(p_limit numeric)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_spending(p_limit); $$;
create function public.admin_set_fixed_cost(p_service text, p_amount numeric, p_currency text)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.admin_set_fixed_cost(p_service, p_amount, p_currency); $$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'admin_spending(numeric)', 'admin_set_fixed_cost(text, numeric, text)'
  ] loop
    execute format('revoke execute on function private.%s from public, anon', fn);
    execute format('revoke execute on function public.%s from public, anon', fn);
    execute format('grant execute on function private.%s to authenticated', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end;
$$;
