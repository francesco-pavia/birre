-- Supabase's default grants give `authenticated` broad table privileges.
-- Cronache writes must go through the trusted RPCs only, so revoke the direct
-- INSERT/UPDATE/DELETE rights and keep the member-facing SELECT.

revoke all on public.cronache from anon, authenticated;
grant select on public.cronache to authenticated;
grant all on public.cronache to service_role;
