-- E56 PR 6b, generated pieces (docs/catalog-promotion.md): ornaments the art director's "assets"
-- task drew because neither the direction's set nor this bank had the motif it asked for. Each
-- one passed the path grammar and the SVG sanitizer before it got here; the next site with the
-- same motif and personality reuses it at no cost. The team can retire one in "Catálogo": a
-- retired fingerprint is never drawn again, not even if the model draws it a second time.
-- Only the server reads or writes it (the jobs and the admin routes, with the secret key).

create table public.generated_assets (
  fingerprint text primary key check (fingerprint ~ '^[0-9a-f]{16}$'),
  created_at timestamptz not null default now(),
  motif text not null check (
    motif in ('estrela', 'flor', 'onda', 'arco', 'grade', 'circulo', 'gota',
              'espiral', 'folha', 'losango', 'raio', 'trama')
  ),
  personality text not null check (
    personality in ('acolhedor', 'elegante', 'moderno', 'robusto', 'ousado')
  ),
  -- The Piece of packages/schema/src/v1.2/svg-path.ts: structured parts, never SVG text.
  piece jsonb not null,
  model text not null check (char_length(model) between 1 and 120),
  prompt_version text not null check (char_length(prompt_version) between 1 and 60),
  -- The site whose round drew it.
  site_id uuid references public.sites (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'retired')),
  status_changed_by uuid references auth.users (id) on delete set null,
  status_changed_at timestamptz
);
create index generated_assets_lookup_idx on public.generated_assets (motif, personality, created_at)
  where status = 'active';

alter table public.generated_assets enable row level security;
revoke all on table public.generated_assets from anon, authenticated;
