-- E52 PR 3 (review): a collection that could not read a metric records it, so the panel shows
-- "não foi possível ler" with the date of the last good value instead of an old value as if it
-- were current. A gap row has no value and a reason; a value row has no reason. The server writes
-- gaps with "do nothing" on conflict, so a gap never replaces a value read earlier the same day,
-- and values overwrite gaps.

alter table public.service_usage_snapshots
  alter column value drop not null,
  alter column quality drop not null,
  add column missing_reason text
    check (missing_reason is null or missing_reason in ('not_configured', 'unreadable')),
  add constraint service_usage_value_or_gap
    check ((value is null) = (missing_reason is not null)),
  add constraint service_usage_value_has_quality
    check (value is null or quality is not null);
