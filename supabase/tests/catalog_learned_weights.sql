-- Checks the learned catalog weights (migration 20261220000000_catalog_learned_weights.sql):
-- only the server reads or writes them, and a weight stays between 0.5 and 2.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  client uuid := '99999999-9999-4999-8999-999999999999';
begin
  insert into auth.users (id, email, aud, role) values
    (client, 'pesos@brotasites.test', 'authenticated', 'authenticated');

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.catalog_learned_weights (kind, ref, weight, suggested, chosen)
    values ('variant', 'hero-split', 1.25, 12, 5);
  begin
    insert into public.catalog_learned_weights (kind, ref, weight) values ('variant', 'hero-x', 0);
    raise exception 'FAIL: a learned weight retired a variant';
  exception when check_violation then null;
  end;
  begin
    insert into public.catalog_learned_weights (kind, ref, weight) values ('variant', 'hero-y', 3);
    raise exception 'FAIL: a learned weight beat the admin''s cap';
  exception when check_violation then null;
  end;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  begin
    perform 1 from public.catalog_learned_weights;
    raise exception 'FAIL: a client read the learned weights';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.catalog_learned_weights (kind, ref, weight) values ('variant', 'mine', 2);
    raise exception 'FAIL: a client wrote a learned weight';
  exception when insufficient_privilege then null;
  end;

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform 1 from public.catalog_learned_weights;
    raise exception 'FAIL: anon read the learned weights';
  exception when insufficient_privilege then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end $$;
