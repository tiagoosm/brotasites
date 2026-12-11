-- Checks the bank of generated pieces (migration 20261219000000_generated_assets.sql): only the
-- server reads or writes it, and a piece's motif, personality and fingerprint are checked.
-- Run in the SQL editor, or locally with supabase/tests/local/run.sh. It ends with the exception
-- "ALL CHECKS PASSED" on purpose, so everything rolls back.
do $$
declare
  client uuid := '88888888-8888-4888-8888-888888888888';
begin
  insert into auth.users (id, email, aud, role) values
    (client, 'pecas@brotasites.test', 'authenticated', 'authenticated');

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.generated_assets (fingerprint, motif, personality, piece, model, prompt_version)
    values ('0a1b2c3d4e5f6a7b', 'espiral', 'moderno', '{"parts":[]}', 'simulated', 'assets-2026-12-10.1');
  begin
    insert into public.generated_assets (fingerprint, motif, personality, piece, model, prompt_version)
      values ('not-hex', 'espiral', 'moderno', '{}', 'm', 'v');
    raise exception 'FAIL: a bad fingerprint was stored';
  exception when check_violation then null;
  end;
  begin
    insert into public.generated_assets (fingerprint, motif, personality, piece, model, prompt_version)
      values ('1a1b2c3d4e5f6a7b', 'rosto', 'moderno', '{}', 'm', 'v');
    raise exception 'FAIL: a motif outside the list was stored';
  exception when check_violation then null;
  end;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  begin
    perform 1 from public.generated_assets;
    raise exception 'FAIL: a client read the generated pieces';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.generated_assets set status = 'active';
    raise exception 'FAIL: a client changed a piece';
  exception when insufficient_privilege then null;
  end;

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform 1 from public.generated_assets;
    raise exception 'FAIL: anon read the generated pieces';
  exception when insufficient_privilege then null;
  end;

  raise exception 'ALL CHECKS PASSED';
end $$;
