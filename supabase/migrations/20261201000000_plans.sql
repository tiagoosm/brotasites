-- E50: three plans (Essencial, Completo, Premium). The plan is recorded on the publishing
-- payment, with the amount the server computed from it (apps/platform/src/config/pricing.ts);
-- the amount is never taken from the browser. Payments made before the plans existed were the
-- single price, which is the Completo plan now.

alter table public.payments
  add column plan text not null default 'completo'
    check (plan in ('essencial', 'completo', 'premium'));

-- server_approve takes the plan. The old signature goes, so no caller can approve without one.
drop function public.server_approve(uuid, integer, text);

create function public.server_approve(
  p_site_id uuid,
  p_plan text,
  p_amount_cents integer,
  p_provider text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  payment_id uuid;
  job_id uuid;
begin
  if p_plan is null or p_plan not in ('essencial', 'completo', 'premium') then
    raise exception 'invalid_plan';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid_amount'; end if;
  select * into site from public.sites where id = p_site_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if not private.email_confirmed(site.owner_id) then raise exception 'email_not_confirmed'; end if;
  if site.status <> 'awaiting_approval' or site.approved_direction is null then
    raise exception 'wrong_status';
  end if;
  if site.subdomain is null then raise exception 'no_subdomain'; end if;

  update public.sites set approved_at = coalesce(approved_at, now()) where id = p_site_id;

  -- Already paid (a change after publishing): publish again, whatever plan is asked now.
  if exists (
    select 1 from public.payments
    where site_id = p_site_id and purpose = 'publish' and status = 'paid'
  ) then
    update public.sites set status = 'publishing', status_message = null where id = p_site_id;
    insert into public.jobs (site_id, kind) values (p_site_id, 'publish') returning id into job_id;
    perform private.add_event(p_site_id, 'approved', 'Site aprovado. Estamos colocando no ar.');
    return jsonb_build_object('jobId', job_id);
  end if;

  -- The same plan asked twice: the same pending payment. Another plan: a new one.
  select id into payment_id from public.payments
    where site_id = p_site_id and purpose = 'publish' and status = 'pending'
      and provider = p_provider and plan = p_plan and amount_cents = p_amount_cents
    order by created_at desc
    limit 1;
  if payment_id is null then
    insert into public.payments (site_id, purpose, provider, plan, amount_cents)
      values (p_site_id, 'publish', p_provider, p_plan, p_amount_cents)
      returning id into payment_id;
    perform private.add_event(p_site_id, 'approved', 'Site aprovado. Falta o pagamento para colocar no ar.');
  end if;
  return jsonb_build_object('paymentId', payment_id);
end;
$$;
revoke execute on function public.server_approve(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.server_approve(uuid, text, integer, text) to service_role;
