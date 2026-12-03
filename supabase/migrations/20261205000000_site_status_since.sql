-- E52 (team panel, Sites): when a site's status last changed, so "Em produção" can say how long
-- a site has been in its stage and whether it is stuck. No backfill: sites from before this
-- migration keep null, and the panel shows their time as an estimate from updated_at.

alter table public.sites add column status_changed_at timestamptz;

create function private.touch_status_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function private.touch_status_changed() from public, anon, authenticated;

create trigger sites_touch_status_changed before insert or update of status on public.sites
  for each row execute function private.touch_status_changed();

create index sites_status_changed_idx on public.sites (status, status_changed_at);
