-- E52 PR 4 (review): a claim is confirmed once its email went out. A claim never confirmed (the
-- function died between the claim and the send) is claimed again after 15 minutes
-- (lib/server/alert-email.ts), so a cut-off send never drops an alert for the whole day. The
-- panel counts only confirmed sends.
alter table public.admin_alert_emails add column sent boolean not null default false;
