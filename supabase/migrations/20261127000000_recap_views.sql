-- Per-member viewed markers for the cold-start weekly and season recaps.
-- Unlike section_reads, each row is keyed by the period as well as the kind, so
-- a new week or season produces a new marker instead of silencing future recaps.

create table public.recap_views (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('week', 'season')),
  period_key text not null check (period_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  viewed_at timestamptz not null default now(),
  primary key (user_id, kind, period_key)
);

alter table public.recap_views enable row level security;
revoke all on table public.recap_views from anon, authenticated;
-- Insert only: a marker is immutable once written, and the server uses
-- ON CONFLICT DO NOTHING so a repeated Continua cannot duplicate it.
grant select, insert on table public.recap_views to authenticated;

create policy recap_views_owner on public.recap_views
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_member()))
  with check (user_id = (select auth.uid()) and (select private.is_active_member()));
