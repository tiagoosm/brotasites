-- E64: nobody approves a site. 'in_review' stays a valid value for old rows and records, but no
-- function writes it any more, and the team's 'approve' decision is gone (the log keeps the old
-- ones). 'request_changes' is only for a site that needs the team.

-- A site waiting for a person had already passed the automatic review: it goes to the client.
update public.sites
  set status = 'awaiting_approval', status_message = null
  where status = 'in_review' and preview_token is not null and approved_direction is not null;

create or replace function public.server_admin_decide(
  p_site_id uuid,
  p_admin_id uuid,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  site public.sites%rowtype;
  note text := nullif(trim(coalesce(p_note, '')), '');
  next_status text;
  job_id uuid;
begin
  if not exists (select 1 from public.admins where user_id = p_admin_id) then
    raise exception 'not_admin';
  end if;
  select * into site from public.sites where id = p_site_id for update;
  if not found then raise exception 'site_not_found'; end if;

  if p_action = 'request_changes' then
    if site.status <> 'needs_attention' or site.approved_direction is null then
      raise exception 'wrong_status';
    end if;
    if note is null then raise exception 'note_required'; end if;
    next_status := 'building';
    update public.sites set status = next_status, status_message = null where id = p_site_id;
    insert into public.jobs (site_id, kind, payload)
      values (p_site_id, 'build', jsonb_build_object('rebuild', true, 'adminNotes', jsonb_build_array(note)))
      returning id into job_id;
    perform private.add_event(p_site_id, 'review_changes', 'Nossa equipe pediu alguns ajustes. Estamos montando o site de novo.');
  elsif p_action = 'suspend' then
    if site.status = 'suspended' then raise exception 'wrong_status'; end if;
    if note is null then raise exception 'note_required'; end if;
    next_status := 'suspended';
    update public.sites
      set status = next_status, suspended_from = site.status, status_message = left(note, 300)
      where id = p_site_id;
    perform private.add_event(p_site_id, 'suspended', 'O site foi suspenso pela nossa equipe.');
  elsif p_action = 'unsuspend' then
    if site.status <> 'suspended' then raise exception 'wrong_status'; end if;
    next_status := case site.suspended_from
      when 'in_review' then 'awaiting_approval'
      else coalesce(site.suspended_from, 'draft')
    end;
    update public.sites
      set status = next_status, suspended_from = null, status_message = null
      where id = p_site_id;
    perform private.add_event(p_site_id, 'unsuspended', 'A suspensão foi retirada.');
  else
    raise exception 'wrong_status';
  end if;

  insert into public.admin_decisions (site_id, admin_id, action, note, from_status, to_status)
    values (p_site_id, p_admin_id, p_action, note, site.status, next_status);
  return jsonb_build_object('status', next_status) ||
    case when job_id is null then '{}'::jsonb else jsonb_build_object('jobId', job_id) end;
end;
$$;

revoke execute on function public.server_admin_decide(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.server_admin_decide(uuid, uuid, text, text) to service_role;
