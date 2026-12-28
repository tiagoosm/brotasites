-- The AI ceiling per account (owner's choice of 2026-12-28): US$ 10 per 30 days
-- (AI_MAX_COST_PER_ACCOUNT_USD), counting every call of the account, deleted sites included. It
-- replaces the global daily budget. Each site paid in the last 30 days adds one more balance, and
-- a paid site is never held.

-- 1. The same email does not start over -------------------------------------------------------------

-- A random secret that never leaves the database: without it the code below cannot be turned back
-- into an email, nor made from a list of emails.
create table private.ai_owner_secret (
  id boolean primary key default true check (id),
  secret text not null
);
alter table private.ai_owner_secret enable row level security;
revoke all on private.ai_owner_secret from public, anon, authenticated, service_role;
insert into private.ai_owner_secret (secret)
  values (gen_random_uuid()::text || gen_random_uuid()::text);

create function private.ai_owner_key(p_email text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(sha256(convert_to(secret || '|' || lower(btrim(p_email)), 'UTF8')), 'hex')
  from private.ai_owner_secret;
$$;
revoke execute on function private.ai_owner_key(text) from public, anon, authenticated;

-- Written only when an account is deleted, and cleared after 30 days (4).
alter table public.ai_calls add column owner_key text;
create index ai_calls_owner_key_idx on public.ai_calls (owner_key) where owner_key is not null;

-- 2. The balance ------------------------------------------------------------------------------------

create function public.ai_account_balance(p_account uuid, p_site uuid, p_limit numeric)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with calls as (
    select created_at, cost_usd from public.ai_calls
    where created_at > now() - interval '30 days'
      and (account_id = p_account or owner_key = (
        select private.ai_owner_key(email) from auth.users where id = p_account
      ))
  ),
  credits as (
    select p.paid_at from public.payments p
    join public.sites s on s.id = p.site_id
    where s.owner_id = p_account and p.purpose = 'publish' and p.status = 'paid'
      and p.paid_at > now() - interval '30 days'
  ),
  standing as (
    select coalesce((select sum(cost_usd) from calls), 0) as spent,
      p_limit * (1 + (select count(*) from credits)) as cap
  )
  select jsonb_build_object(
    'open', spent < cap or private.site_paid(p_site),
    'spentUsd', spent,
    'limitUsd', cap,
    -- When enough old calls leave the window (a paid site's balance leaves it too).
    'opensAt', case when spent < cap then null else (
      select min(c.created_at) + interval '30 days' from calls c
      where (select coalesce(sum(l.cost_usd), 0) from calls l where l.created_at > c.created_at)
        < p_limit * (1 + (select count(*) from credits k where k.paid_at > c.created_at))
    ) end
  )
  from standing;
$$;
revoke execute on function public.ai_account_balance(uuid, uuid, numeric)
  from public, anon, authenticated;
grant execute on function public.ai_account_balance(uuid, uuid, numeric) to service_role;

-- 3. Deleting the account (the same function as in 20261030000000_accounts.sql, one step added) -----

create or replace function public.server_delete_account(p_user_id uuid)
returns jsonb
language plpgsql
-- Definer: it reads the email in auth.users, which the API roles cannot.
security definer
set search_path = ''
as $$
declare
  retained integer;
  purges jsonb;
  removed integer;
begin
  if exists (select 1 from public.admins where user_id = p_user_id) then
    raise exception 'is_admin';
  end if;

  -- The unpaid sites' AI spend keeps counting for 30 days if the same email signs up again; what a
  -- paid site spent was covered by its own balance.
  update public.ai_calls c
    set owner_key = private.ai_owner_key(u.email)
    from auth.users u
    where u.id = p_user_id and c.account_id = u.id and c.created_at > now() - interval '30 days'
      and (c.site_id is null or not private.site_paid(c.site_id));

  update public.payments p
    set retained_customer = jsonb_build_object(
      'user_id', p_user_id,
      'email', u.email,
      'full_name', pr.full_name,
      'document_type', pr.document_type,
      'document_number', pr.document_number,
      'billing_address', pr.billing_address,
      'subdomain', s.subdomain,
      'retained_at', now()
    )
    from public.sites s
    join auth.users u on u.id = s.owner_id
    left join public.profiles pr on pr.id = s.owner_id
    where p.site_id = s.id and s.owner_id = p_user_id and p.status in ('paid', 'refunded');
  get diagnostics retained = row_count;

  delete from public.payments p
    using public.sites s
    where p.site_id = s.id and s.owner_id = p_user_id and p.status in ('pending', 'failed');

  with queued as (
    insert into public.site_purges (site_id, subdomain)
      select id, subdomain from public.sites
      where owner_id = p_user_id and (subdomain is not null or status <> 'draft')
      returning site_id, subdomain
  )
  select coalesce(jsonb_agg(jsonb_build_object('siteId', site_id, 'subdomain', subdomain)), '[]'::jsonb)
    into purges from queued;

  delete from public.sites where owner_id = p_user_id;
  get diagnostics removed = row_count;

  return jsonb_build_object('sites', removed, 'retainedPayments', retained, 'purges', purges);
end;
$$;

-- 4. The daily routine clears old codes (as in 20261114000000_withdrawal.sql, one step added) -------

create or replace function public.server_purge_expired_records()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  audits integer;
  holds integer;
  keys integer;
begin
  -- The audit's own owner may delete; nobody else can (E42 revoked it from service_role).
  delete from public.site_takedowns where created_at < now() - interval '5 years';
  get diagnostics audits = row_count;
  delete from public.subdomain_holds where until < now();
  get diagnostics holds = row_count;
  -- The code of a deleted account's email, once out of the AI ceiling's 30 days.
  update public.ai_calls set owner_key = null
    where owner_key is not null and created_at < now() - interval '30 days';
  get diagnostics keys = row_count;
  return jsonb_build_object('audits', audits, 'holds', holds, 'aiKeys', keys);
end;
$$;
