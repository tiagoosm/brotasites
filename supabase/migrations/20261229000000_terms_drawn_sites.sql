-- E64: the terms say what is seen before paying and what is made after it, and that the photos and
-- the logo go to the AI. The version in force changes with the text (TERMS_VERSION,
-- apps/platform/src/lib/auth/schemas.ts); people accept again at /conta.

create or replace function private.current_terms_version()
returns text
language sql
immutable
set search_path = ''
as $$ select '2026-12-draft'; $$;
