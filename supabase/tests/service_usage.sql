-- Checks migration 20261206000000_service_usage.sql: only the team (with the second factor) reads
-- the usage snapshots, nobody but the server writes them, a second collection on the same day
-- replaces the row, and the project's usage function is the server's only.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  client uuid := '76666666-6666-4666-8666-666666666666';
  team uuid := '77777777-7777-4777-8777-777777777777';
  seen int;
  usage jsonb;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at, last_sign_in_at) values
    (client, 'cliente-uso@brotasites.test', 'authenticated', 'authenticated', now(), now()),
    (team, 'equipe-uso@brotasites.test', 'authenticated', 'authenticated', now(), now());
  insert into public.admins (user_id) values (team);

  -- The server writes; a second collection the same day replaces the values.
  insert into public.service_usage_snapshots (service, metric, day, value, limit_value, quality)
    values ('supabase', 'db_bytes', current_date, 10, 500, 'real');
  insert into public.service_usage_snapshots (service, metric, day, value, limit_value, quality)
    values ('supabase', 'db_bytes', current_date, 12, 500, 'real')
    on conflict (service, metric, day) do update set value = excluded.value;
  if (select value from public.service_usage_snapshots
      where service = 'supabase' and metric = 'db_bytes' and day = current_date) <> 12 then
    raise exception 'FAIL: the second collection did not replace the first';
  end if;

  usage := public.server_supabase_usage();
  if not (usage ? 'dbBytes' and usage ? 'storageBytes' and usage ? 'mau') then
    raise exception 'FAIL: the usage function misses a key: %', usage;
  end if;
  if (usage ->> 'mau')::int < 2 then
    raise exception 'FAIL: people who signed in this month were not counted';
  end if;

  -- A client reads nothing and cannot write.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', client, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into seen from public.service_usage_snapshots;
  if seen <> 0 then raise exception 'FAIL: a client read service usage'; end if;
  begin
    insert into public.service_usage_snapshots (service, metric, day, value, quality)
      values ('ai', 'spend_today', current_date, 1, 'real');
    raise exception 'FAIL: a client wrote service usage';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.server_supabase_usage();
    raise exception 'FAIL: a client ran the usage function';
  exception when insufficient_privilege then null;
  end;

  -- The team reads.
  perform set_config('request.jwt.claims',
    json_build_object('sub', team, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into seen from public.service_usage_snapshots;
  if seen <> 1 then raise exception 'FAIL: the team did not read service usage (%)', seen; end if;

  raise exception 'ALL CHECKS PASSED';
end;
$$;
