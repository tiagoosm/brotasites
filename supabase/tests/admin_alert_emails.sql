-- Checks migrations 20261208000000_admin_alert_emails.sql and 20261208000001 (sent): an alert is claimed once per day, and
-- nobody but the server reads or writes the claims.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  client uuid := '78888888-8888-4888-8888-888888888888';
  claimed int;
  seen int;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (client, 'cliente-alerta@brotasites.test', 'authenticated', 'authenticated', now());

  -- The second claim of the same alert the same day claims nothing; another day does.
  insert into public.admin_alert_emails (alert_id, day) values ('service-supabase-db_bytes', current_date);
  with rows as (
    insert into public.admin_alert_emails (alert_id, day)
      values ('service-supabase-db_bytes', current_date)
      on conflict do nothing returning alert_id
  ) select count(*) into claimed from rows;
  if claimed <> 0 then raise exception 'FAIL: the same alert was claimed twice in a day'; end if;
  with rows as (
    insert into public.admin_alert_emails (alert_id, day)
      values ('service-supabase-db_bytes', current_date + 1)
      on conflict do nothing returning alert_id
  ) select count(*) into claimed from rows;
  if claimed <> 1 then raise exception 'FAIL: the next day did not claim the alert'; end if;

  -- A new claim is not confirmed until its email goes out.
  if (select sent from public.admin_alert_emails
      where alert_id = 'service-supabase-db_bytes' and day = current_date) then
    raise exception 'FAIL: a claim started as sent';
  end if;

  begin
    insert into public.admin_alert_emails (alert_id, day) values ('Não vale!', current_date);
    raise exception 'FAIL: a malformed alert id was accepted';
  exception when check_violation then null;
  end;

  -- anon and a signed-in client (even with the second factor) neither read nor write.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    select count(*) into seen from public.admin_alert_emails;
    raise exception 'FAIL: anon read the alert claims';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', client, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  begin
    select count(*) into seen from public.admin_alert_emails;
    raise exception 'FAIL: a client read the alert claims';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.admin_alert_emails (alert_id, day) values ('x', current_date);
    raise exception 'FAIL: a client claimed an alert';
  exception when insufficient_privilege then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end $$;
