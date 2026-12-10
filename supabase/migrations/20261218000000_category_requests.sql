-- E56 PR 2, "Não achei o meu" (docs/categories.md): the client's own words for their trade, the
-- classification the jobs wrote for it (the rules and the "classify" model task), and what the
-- client confirmed. The team reads the queue grouped by text ("Categorias pedidas") and adds a
-- category to the catalog by hand, in a pull request; nothing here changes the catalog.

create table public.category_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  account_id uuid not null references auth.users (id) on delete cascade,
  site_id uuid references public.sites (id) on delete set null,
  text text not null check (char_length(text) between 3 and 120),
  -- Lowercase, no accents, single spaces: the queue groups by it.
  normalized text not null check (char_length(normalized) between 1 and 120),
  status text not null default 'pending' check (status in ('pending', 'done')),
  -- The Classification of packages/ai/src/classify.ts: found, blocked or unknown.
  result jsonb,
  finished_at timestamptz,
  -- The category the client accepted (theirs or another one they picked).
  confirmed_category text check (confirmed_category ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create index category_requests_account_idx on public.category_requests (account_id, created_at);
create index category_requests_normalized_idx on public.category_requests (normalized);

alter table public.category_requests enable row level security;
revoke all on table public.category_requests from anon, authenticated;
grant select on table public.category_requests to authenticated;
create policy category_requests_own on public.category_requests
  for select to authenticated using (account_id = (select auth.uid()));

-- A request on the client's own site, within the daily limit per account (the platform passes
-- the limit from config/limits.ts). Returns {ok, id} or {ok: false, reason: "rate_limited"}.
create function public.server_request_category(
  p_site_id uuid,
  p_user_id uuid,
  p_text text,
  p_normalized text,
  p_daily_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today integer;
  new_id uuid;
begin
  if not exists (select 1 from public.sites where id = p_site_id and owner_id = p_user_id) then
    raise exception 'site_not_found';
  end if;
  -- One request at a time per account, so two tabs cannot pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended('category_requests:' || p_user_id::text, 0));
  select count(*) into today from public.category_requests
    where account_id = p_user_id and created_at >= now() - interval '1 day';
  if today >= p_daily_limit then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  insert into public.category_requests (account_id, site_id, text, normalized)
    values (p_user_id, p_site_id, p_text, p_normalized)
    returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end;
$$;

-- The answer, written once: whoever answers first (the jobs, or the platform's fallback when the
-- jobs are late) wins, and a late answer is dropped. True when this call wrote it.
create function public.server_finish_category_request(p_id uuid, p_result jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.category_requests
    set status = 'done', result = p_result, finished_at = now()
    where id = p_id and status = 'pending';
  return found;
end;
$$;

-- What the client accepted, for the team's queue.
create function public.server_confirm_category(p_id uuid, p_user_id uuid, p_category text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.category_requests set confirmed_category = p_category
    where id = p_id and account_id = p_user_id;
  if not found then raise exception 'not_found'; end if;
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'server_request_category(uuid, uuid, text, text, integer)',
    'server_finish_category_request(uuid, jsonb)',
    'server_confirm_category(uuid, uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', fn);
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
end;
$$;

-- "Categorias pedidas": the requests of the last p_days, one row per normalized text, most asked
-- first: an example of the text, how many asked, the latest classification and how many accepted.
create function private.admin_category_requests(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_days not between 1 and 365 then raise exception 'bad_request'; end if;
  return (
    select coalesce(jsonb_agg(row_to_json(g)::jsonb order by g.count desc, g.last_at desc), '[]'::jsonb)
    from (
      select
        r.normalized,
        (array_agg(r.text order by r.created_at desc))[1] as text,
        count(*)::int as count,
        count(r.confirmed_category)::int as confirmed,
        (array_agg(r.confirmed_category order by r.created_at desc)
          filter (where r.confirmed_category is not null))[1] as confirmed_category,
        (array_agg(r.result order by r.finished_at desc nulls last))[1] as result,
        max(r.created_at) as last_at
      from public.category_requests r
      where r.created_at >= now() - make_interval(days => p_days)
      group by r.normalized
      order by count(*) desc, max(r.created_at) desc
      limit 200
    ) g
  );
end;
$$;
create function public.admin_category_requests(p_days integer)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_category_requests(p_days); $$;
revoke execute on function private.admin_category_requests(integer) from public, anon;
revoke execute on function public.admin_category_requests(integer) from public, anon;
grant execute on function private.admin_category_requests(integer) to authenticated;
grant execute on function public.admin_category_requests(integer) to authenticated;
