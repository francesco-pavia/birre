-- Per-member read markers for in-app section notifications. Only event reads
-- are tracked; game invitations are counted from pending rows and disappear
-- when the member answers the invitation.

create table public.section_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  section text not null check (section in ('events')),
  read_at timestamptz not null default now(),
  primary key (user_id, section)
);

alter table public.section_reads enable row level security;
revoke all on table public.section_reads from anon, authenticated;
grant select, insert, update on table public.section_reads to authenticated;

create policy section_reads_owner on public.section_reads
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_member()))
  with check (user_id = (select auth.uid()) and (select private.is_active_member()));
