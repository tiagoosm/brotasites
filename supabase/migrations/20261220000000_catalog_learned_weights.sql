-- E56 PR 7, learned catalog weights (docs/catalog-promotion.md, "Learned weights"). Once a day
-- the jobs count, per variant and per composition, how often clients were shown it, chose it,
-- asked for other directions after seeing it and approved the finished site, and store the
-- weight the engine's draw uses for that variant (0.5 to 2, 1 until it was shown 5 times). The
-- admin's states in catalog_weights always win. Only the server reads or writes it.

create table public.catalog_learned_weights (
  kind text not null check (kind in ('variant', 'composition')),
  ref text not null check (char_length(ref) between 1 and 80),
  weight numeric(4, 2) not null check (weight between 0.5 and 2),
  suggested integer not null default 0 check (suggested >= 0),
  chosen integer not null default 0 check (chosen >= 0),
  redone integer not null default 0 check (redone >= 0),
  approved integer not null default 0 check (approved >= 0),
  updated_at timestamptz not null default now(),
  primary key (kind, ref)
);

alter table public.catalog_learned_weights enable row level security;
revoke all on table public.catalog_learned_weights from anon, authenticated;
