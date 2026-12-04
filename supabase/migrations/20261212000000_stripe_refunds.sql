-- E53 PR 4: refunds, disputes and the daily reconciliation with Stripe.
--
-- A refund made in Stripe's dashboard (no withdrawal asked) is recorded as a refund request of
-- kind 'team', already refunded, so revenue subtracts it and the site's page lists it; the team
-- is told and decides about the site (it is never taken offline here). A dispute tells the team
-- and records how it ended. Revenue and the services page read Stripe as 'stripe' (Asaas is
-- gone). The reconciliation keeps what it found in stripe_reconciliation; it changes no payment.

-- 1. Refunds outside a withdrawal ---------------------------------------------------------------

alter table public.refund_requests drop constraint refund_requests_kind_check;
alter table public.refund_requests
  add constraint refund_requests_kind_check check (kind in ('withdrawal', 'team'));

-- 2. Disputes: how they ended -------------------------------------------------------------------

alter table public.payments
  add column dispute_status text check (dispute_status in ('won', 'lost', 'warning_closed')),
  add column dispute_closed_at timestamptz;

-- 3. The team's notices -------------------------------------------------------------------------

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
  -- E53 PR 4.
  'team_payment_refunded', 'team_payment_disputed', 'team_dispute_closed'
));

-- 4. A refund confirmed by Stripe ---------------------------------------------------------------

create or replace function public.server_stripe_refunded(p_payment_intent text, p_amount_refunded integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
  owner uuid;
  open_request uuid;
begin
  select * into payment from public.payments
    where stripe_payment_intent_id = p_payment_intent for update;
  if not found then return jsonb_build_object('result', 'problem', 'problem', 'unknown_payment'); end if;
  if payment.status = 'refunded' then return jsonb_build_object('result', 'already_refunded'); end if;
  if p_amount_refunded < payment.amount_cents then
    return jsonb_build_object('result', 'problem', 'problem', 'partial_refund');
  end if;
  update public.payments set status = 'refunded' where id = payment.id;
  select owner_id into owner from public.sites where id = payment.site_id;
  update public.refund_requests
    set status = 'refunded', resolved_at = now(),
        note = coalesce(note, 'Reembolso confirmado pela Stripe.')
    where payment_id = payment.id and status = 'requested'
    returning id into open_request;
  if open_request is null
     and not exists (select 1 from public.refund_requests where payment_id = payment.id) then
    -- Refunded in Stripe's dashboard, with no withdrawal: recorded, and the team decides.
    insert into public.refund_requests
      (site_id, payment_id, owner_id, kind, amount_cents, status, resolved_at, note)
      values (payment.site_id, payment.id, owner, 'team', payment.amount_cents, 'refunded', now(),
              'Reembolso feito no painel da Stripe.');
    if payment.site_id is not null then
      perform private.notify_team(payment.site_id, 'team_payment_refunded');
    end if;
  end if;
  if owner is not null then perform private.notify(owner, payment.site_id, 'refund_done'); end if;
  return jsonb_build_object('result', 'refunded');
end;
$$;

-- 5. Disputes -----------------------------------------------------------------------------------

-- Now security definer (as server_stripe_refunded): it tells the team through private.notify_team.
drop function public.server_stripe_disputed(text, text);
create function public.server_stripe_disputed(p_payment_intent text, p_dispute_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
begin
  select * into payment from public.payments
    where stripe_payment_intent_id = p_payment_intent for update;
  if not found then return jsonb_build_object('result', 'problem', 'problem', 'unknown_payment'); end if;
  update public.payments
    set disputed_at = coalesce(disputed_at, now()), stripe_dispute_id = p_dispute_id
    where id = payment.id;
  if payment.disputed_at is null and payment.site_id is not null then
    perform private.notify_team(payment.site_id, 'team_payment_disputed');
  end if;
  return jsonb_build_object('result', 'disputed');
end;
$$;

create function public.server_stripe_dispute_closed(
  p_payment_intent text,
  p_dispute_id text,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
begin
  if p_status not in ('won', 'lost', 'warning_closed') then
    return jsonb_build_object('result', 'problem', 'problem', 'dispute_not_closed');
  end if;
  select * into payment from public.payments
    where stripe_payment_intent_id = p_payment_intent for update;
  if not found then return jsonb_build_object('result', 'problem', 'problem', 'unknown_payment'); end if;
  if payment.dispute_closed_at is not null and payment.dispute_status = p_status then
    return jsonb_build_object('result', 'already_closed');
  end if;
  update public.payments
    set disputed_at = coalesce(disputed_at, now()),
        stripe_dispute_id = coalesce(stripe_dispute_id, p_dispute_id),
        dispute_status = p_status,
        dispute_closed_at = now()
    where id = payment.id;
  if payment.site_id is not null then
    perform private.notify_team(payment.site_id, 'team_dispute_closed');
  end if;
  return jsonb_build_object('result', 'closed', 'status', p_status);
end;
$$;

revoke execute on function public.server_stripe_disputed(text, text) from public, anon, authenticated;
revoke execute on function public.server_stripe_dispute_closed(text, text, text) from public, anon, authenticated;
grant execute on function public.server_stripe_disputed(text, text) to service_role;
grant execute on function public.server_stripe_dispute_closed(text, text, text) to service_role;

-- 6. The services page reads Stripe (the one 'asaas' row was a "not configured" gap) ----------

delete from public.service_usage_snapshots where service = 'asaas';
alter table public.service_usage_snapshots drop constraint service_usage_snapshots_service_check;
alter table public.service_usage_snapshots add constraint service_usage_snapshots_service_check
  check (service in ('ai', 'supabase', 'cloudflare', 'trigger', 'resend', 'vercel', 'domains', 'stripe'));

-- 7. The daily reconciliation's findings ----------------------------------------------------------

create table public.stripe_reconciliation (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  problem text not null check (problem in (
    'paid_not_recorded', 'refund_not_recorded', 'refund_missing', 'amount_mismatch'
  )),
  found_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Set by the first run that no longer finds it.
  resolved_at timestamptz
);
-- One open finding per payment and problem.
create unique index stripe_reconciliation_open_idx
  on public.stripe_reconciliation (payment_id, problem) where resolved_at is null;
alter table public.stripe_reconciliation enable row level security;
revoke all on public.stripe_reconciliation from public, anon, authenticated;
grant all on public.stripe_reconciliation to service_role;

-- Saves one run: p_found is [{payment_id, problem}] for the payments in p_checked. A finding no
-- longer seen for a checked payment is resolved; findings of payments not checked stay as they
-- are (a run that read fewer payments never closes what it did not look at).
create function public.server_stripe_reconcile_save(p_checked uuid[], p_found jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  item jsonb;
  opened integer := 0;
  closed integer := 0;
begin
  for item in select * from jsonb_array_elements(coalesce(p_found, '[]'::jsonb)) loop
    update public.stripe_reconciliation
      set last_seen_at = now()
      where payment_id = (item ->> 'payment_id')::uuid and problem = item ->> 'problem'
        and resolved_at is null;
    if not found then
      insert into public.stripe_reconciliation (payment_id, problem)
        values ((item ->> 'payment_id')::uuid, item ->> 'problem');
      opened := opened + 1;
    end if;
  end loop;
  update public.stripe_reconciliation r
    set resolved_at = now()
    where r.resolved_at is null
      and r.payment_id = any (coalesce(p_checked, '{}'::uuid[]))
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_found, '[]'::jsonb)) f
        where (f ->> 'payment_id')::uuid = r.payment_id and f ->> 'problem' = r.problem
      );
  get diagnostics closed = row_count;
  return jsonb_build_object('opened', opened, 'resolved', closed);
end;
$$;

revoke execute on function public.server_stripe_reconcile_save(uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.server_stripe_reconcile_save(uuid[], jsonb) to service_role;
