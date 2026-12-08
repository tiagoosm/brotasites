-- E54 PR 2: the renewal's daily routine. A published site whose paid hosting ended goes into the
-- grace period (still online, with a notice and the copy to download), and after the grace days
-- offline, taken by the system (nothing is deleted). A renewal paid at any point brings it back.
-- The server computes the end of the paid hosting (lib/renewal.ts, siteTermsOf) and the days
-- from config/limits.ts; this function applies one step to one site under its lock, and the
-- notices follow (on the dashboard only: no email, owner's rule of 2026-12-01).

-- 1. The notices ----------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'directions_ready', 'site_ready_for_approval', 'changes_requested', 'site_published',
  'site_suspended', 'site_suspension_lifted', 'email_confirmed', 'site_deletion_warning',
  'domain_active', 'domain_failed',
  'site_taken_offline', 'site_back_online', 'site_deletion_scheduled',
  'site_deletion_cancelled', 'site_deleted',
  'team_owner_took_offline', 'team_owner_requested_deletion',
  'withdrawal_received', 'refund_done', 'team_withdrawal_requested',
  'domain_renewal_due', 'domain_expired',
  'team_payment_refunded', 'team_payment_disputed', 'team_dispute_closed',
  -- E54.
  'renewal_due', 'site_in_grace', 'site_offline_unpaid', 'site_renewed'
));
-- One "renewal due" per threshold and end date: a new end (after a renewal) warns again.
create unique index notifications_renewal_once on public.notifications (site_id, kind, days_left, deadline)
  where kind = 'renewal_due';

-- The status changes of the renewal speak for themselves: grace, and back from grace or from
-- the system's offline. Everything else is as before (20261113000000_takedown.sql).
create or replace function private.notify_site_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'live' and (old.status = 'grace'
       or (old.status = 'offline' and old.offline_by = 'system')) then
    perform private.notify(new.owner_id, new.id, 'site_renewed');
    return new;
  elsif new.status = 'grace' and old.status = 'live' then
    perform private.notify(new.owner_id, new.id, 'site_in_grace');
    return new;
  end if;
  if old.status = 'offline' or new.status = 'offline' then
    return new;
  elsif old.status = 'suspended' then
    perform private.notify(new.owner_id, new.id, 'site_suspension_lifted');
  elsif new.status = 'suspended' then
    perform private.notify(new.owner_id, new.id, 'site_suspended');
  elsif new.status = 'awaiting_direction_choice' then
    perform private.notify(new.owner_id, new.id, 'directions_ready', new.round);
  elsif new.status = 'awaiting_approval' then
    perform private.notify(new.owner_id, new.id, 'site_ready_for_approval');
  elsif new.status = 'live' then
    perform private.notify(new.owner_id, new.id, 'site_published');
  end if;
  return new;
end;
$$;

-- 2. One step of the routine for one site ----------------------------------------------------

-- p_covered_until: the end of the paid hosting; p_notice_days: the thresholds before it (60, 30,
-- 7). Answers {action: 'none'|'notice'|'grace'|'offline'|'live'} with the site's status after.
create function public.server_renewal_tick(
  p_site_id uuid,
  p_covered_until timestamptz,
  p_grace_days integer,
  p_notice_days integer[],
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  days_left integer;
  threshold integer;
  added integer;
begin
  if p_covered_until is null or p_grace_days is null or p_grace_days < 0 or p_now is null then
    raise exception 'bad_request';
  end if;
  select * into site from public.sites where id = p_site_id for update;
  if not found then return jsonb_build_object('action', 'none', 'status', null); end if;
  -- The caller read the payments before this lock: a renewal confirmed since then moved the end.
  -- Read the paid periods again here, so a renewed site is never sent back to grace.
  select greatest(p_covered_until, max(covers_until)) into p_covered_until from public.payments
    where site_id = site.id and purpose = 'renewal' and status = 'paid';

  if site.status = 'live' then
    if p_now >= p_covered_until then
      update public.sites set status = 'grace' where id = site.id;
      perform private.add_event(site.id, 'hosting_ended',
        'A hospedagem paga terminou. Renove para manter o site no ar.');
      return jsonb_build_object('action', 'grace', 'status', 'grace');
    end if;
    days_left := ceil(extract(epoch from (p_covered_until - p_now)) / 86400)::integer;
    -- The smallest threshold reached: a day the routine missed still warns at the next one
    -- (days_left is 0 to 60 in the table: a larger threshold in config/limits.ts is not stored).
    select min(t) into threshold from unnest(coalesce(p_notice_days, '{}')) t where t >= days_left;
    if threshold is not null and threshold <= 60 then
      insert into public.notifications (user_id, site_id, kind, days_left, deadline)
        values (site.owner_id, site.id, 'renewal_due', threshold, (p_covered_until at time zone 'America/Sao_Paulo')::date)
        on conflict do nothing;
      get diagnostics added = row_count;
      if added > 0 then return jsonb_build_object('action', 'notice', 'status', 'live'); end if;
    end if;
    return jsonb_build_object('action', 'none', 'status', 'live');
  end if;

  if site.status = 'grace' then
    if p_covered_until > p_now and site.delete_after is null then
      update public.sites set status = 'live', status_message = null where id = site.id;
      return jsonb_build_object('action', 'live', 'status', 'live');
    end if;
    if p_now >= p_covered_until + make_interval(days => p_grace_days) then
      update public.sites
        set status = 'offline', offline_from = 'grace', offline_by = 'system',
            offline_public_reason = null
        where id = site.id;
      perform private.add_event(site.id, 'offline_unpaid',
        'O site saiu do ar porque a hospedagem não foi renovada no prazo.');
      perform private.notify(site.owner_id, site.id, 'site_offline_unpaid');
      return jsonb_build_object('action', 'offline', 'status', 'offline');
    end if;
    return jsonb_build_object('action', 'none', 'status', 'grace');
  end if;

  -- A scheduled deletion stays the owner's or the team's call: never brought back.
  if site.status = 'offline' and site.offline_by = 'system' and site.delete_after is null
     and p_covered_until > p_now then
    update public.sites
      set status = 'live', status_message = null, offline_from = null, offline_by = null
      where id = site.id;
    return jsonb_build_object('action', 'live', 'status', 'live');
  end if;
  return jsonb_build_object('action', 'none', 'status', site.status);
end;
$$;

revoke execute on function public.server_renewal_tick(uuid, timestamptz, integer, integer[], timestamptz)
  from public, anon, authenticated;
grant execute on function public.server_renewal_tick(uuid, timestamptz, integer, integer[], timestamptz)
  to service_role;
