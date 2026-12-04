-- E53: real payments with Stripe (owner's decision of 2026-12-04: Stripe replaces Asaas).
-- Hosted Checkout (card and Pix), confirmed only by Stripe's signed webhook. This migration adds
-- what a Stripe payment needs to keep, the ledger of Stripe events (so the same event is never
-- processed twice), and the server-only function that records a Checkout Session. Clients keep
-- reading their own payments, but only the columns the payment screen shows: Stripe's ids, the
-- fees and the net amount stay with the server.

-- 1. Stripe is the provider; Asaas never charged anyone and goes. --------------------------

alter table public.payments drop constraint payments_provider_check;
alter table public.payments
  add constraint payments_provider_check check (provider in ('stub', 'stripe'));

alter table public.payments
  -- The Checkout Session that charges this payment (one session belongs to one payment).
  add column stripe_session_id text unique,
  add column stripe_payment_intent_id text,
  -- How the client paid, once Stripe says.
  add column method text check (method in ('card', 'pix', 'boleto')),
  -- Whether Stripe charged real money. Test payments never count as revenue.
  add column livemode boolean not null default false,
  -- Why the last attempt did not go through (expired, declined), in Stripe's words.
  add column failure_reason text,
  -- Stripe's fee and what is left, from its balance transaction; null until Stripe says.
  add column fee_cents integer check (fee_cents is null or fee_cents >= 0),
  add column net_cents integer,
  -- When the open Checkout Session (or the Pix code) stops accepting payment.
  add column expires_at timestamptz,
  -- How many sessions were created for this payment: part of Stripe's idempotency key.
  add column checkout_attempt integer not null default 0 check (checkout_attempt >= 0);

-- 2. Clients read only the public columns of their payments (RLS still limits the rows). ---

revoke select on public.payments from authenticated;
grant select (
  id, site_id, purpose, provider, status, plan, amount_cents, created_at, paid_at,
  method, expires_at, failure_reason
) on public.payments to authenticated;

-- 3. Every Stripe event, once. The webhook inserts the event id first; a repeat is a no-op. -

create table public.stripe_events (
  event_id text primary key check (event_id ~ '^evt_'),
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  -- What went wrong the last time it was processed (no secrets, no payer data).
  error text
);
alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from public, anon, authenticated;
grant all on public.stripe_events to service_role;

-- 4. The server records a Checkout Session for a pending Stripe payment. -------------------

create function public.server_record_checkout(
  p_payment_id uuid,
  p_session_id text,
  p_expires_at timestamptz,
  p_livemode boolean
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  payment public.payments%rowtype;
begin
  if p_session_id is null or p_session_id !~ '^cs_' then raise exception 'invalid_session'; end if;
  select * into payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment_not_found'; end if;
  if payment.provider <> 'stripe' or payment.status <> 'pending' then
    raise exception 'wrong_status';
  end if;
  update public.payments
    set stripe_session_id = p_session_id,
        expires_at = p_expires_at,
        livemode = coalesce(p_livemode, false),
        failure_reason = null,
        checkout_attempt = payment.checkout_attempt + 1
    where id = p_payment_id;
  return payment.checkout_attempt + 1;
end;
$$;
revoke execute on function public.server_record_checkout(uuid, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.server_record_checkout(uuid, text, timestamptz, boolean)
  to service_role;
