-- E52 PR 4: one email per team alert per São Paulo day. The daily crons claim each alert of
-- "Hoje" here before sending the digest (insert ... on conflict do nothing returning alert_id):
-- an alert already claimed today is not sent again. A failed send deletes its claims, so the next
-- run retries. Only the server (service role) reads or writes it.

create table public.admin_alert_emails (
  alert_id text not null check (alert_id ~ '^[a-z0-9_-]{1,120}$'),
  day date not null,
  sent_at timestamptz not null default now(),
  primary key (alert_id, day)
);

alter table public.admin_alert_emails enable row level security;
revoke all on table public.admin_alert_emails from anon, authenticated;
