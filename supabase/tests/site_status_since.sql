-- Checks migration 20261205000000_site_status_since.sql: a new site records when its status was
-- set, a status change moves the time, and any other update leaves it alone.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  u uuid := '75555555-5555-4555-8555-555555555555';
  s uuid;
  first_at timestamptz;
  later_at timestamptz;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (u, 'etapa@brotasites.test', 'authenticated', 'authenticated', now());
  insert into public.sites (owner_id) values (u) returning id into s;
  select status_changed_at into first_at from public.sites where id = s;
  if first_at is null then raise exception 'a new site has no status time'; end if;

  -- Backdate it, then touch another column: the time stays.
  update public.sites set status_changed_at = now() - interval '2 hours' where id = s;
  update public.sites set status_message = 'outra coisa' where id = s;
  select status_changed_at into later_at from public.sites where id = s;
  if later_at > now() - interval '1 hour' then
    raise exception 'an update without a status change moved the time';
  end if;

  -- A status change moves it.
  update public.sites set status = 'generating_directions' where id = s;
  select status_changed_at into later_at from public.sites where id = s;
  if later_at < now() - interval '1 minute' then
    raise exception 'a status change did not move the time';
  end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
