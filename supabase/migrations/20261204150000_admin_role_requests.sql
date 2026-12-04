-- Easter egg at the bottom of /privacy: a member may ask to become an
-- Administrator. This only records the request; the Creator keeps the sole
-- power to change roles. No ordinary /privacy visits are logged.

create table public.admin_role_requests (
  requester_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  status text not null default 'pending' check (status in ('pending', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_role_requests_note_length check (note is null or char_length(note) <= 200)
);

create index admin_role_requests_pending_idx
  on public.admin_role_requests (requester_id)
  where status = 'pending';

alter table public.admin_role_requests enable row level security;
revoke all on table public.admin_role_requests from anon, authenticated;
grant select on table public.admin_role_requests to authenticated;

create policy admin_role_requests_admin_select on public.admin_role_requests
  for select to authenticated
  using ((select private.is_admin()));

create trigger admin_role_requests_set_updated_at
  before update on public.admin_role_requests
  for each row execute function private.set_updated_at();

create or replace function public.submit_admin_role_request(p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Solo i membri attivi possono inviare una richiesta';
  end if;

  if p_note is not null and char_length(btrim(p_note)) > 200 then
    raise exception 'La richiesta è troppo lunga';
  end if;

  insert into public.admin_role_requests (requester_id, note, status)
  values ((select auth.uid()), nullif(btrim(p_note), ''), 'pending')
  on conflict (requester_id) do update
    set note = excluded.note,
        status = 'pending',
        updated_at = now();
end;
$$;

revoke all on function public.submit_admin_role_request(text) from public, anon;
grant execute on function public.submit_admin_role_request(text) to authenticated;

create or replace function public.dismiss_admin_role_request(p_requester_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono gestire le richieste';
  end if;

  update public.admin_role_requests
     set status = 'dismissed'
   where requester_id = p_requester_id;
end;
$$;

revoke all on function public.dismiss_admin_role_request(uuid) from public, anon;
grant execute on function public.dismiss_admin_role_request(uuid) to authenticated;
