-- Birre Calde — prune invitation personal data when it is no longer needed
--
-- A redeemed or revoked invitation no longer needs the invitee's email address
-- or a live token hash. Keep the non-identifying redemption/revocation metadata
-- for the group's audit trail, but clear the email and replace the token hash
-- with a value derived from the invitation id. That keeps the existing format
-- and unique constraints intact while making the old link unusable.

alter table public.invitations drop constraint invitations_kind_email;

alter table public.invitations
  add constraint invitations_kind_email check (
    (
      kind = 'individual'
      and (
        (email is not null and email = lower(email))
        or redeemed_at is not null
        or revoked_at is not null
      )
    )
    or (kind = 'shared' and email is null)
  );

create or replace function private.prune_closed_invitation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.redeemed_at is not null or new.revoked_at is not null then
    new.email := null;
    new.token_hash := encode(
      extensions.digest(new.id::text, 'sha256'),
      'hex'
    );
  end if;

  return new;
end;
$$;

revoke all on function private.prune_closed_invitation() from public;
grant execute on function private.prune_closed_invitation() to service_role;

create trigger invitations_prune_on_close
  before update of redeemed_at, revoked_at on public.invitations
  for each row execute function private.prune_closed_invitation();

update public.invitations
set email = null,
    token_hash = encode(extensions.digest(id::text, 'sha256'), 'hex')
where redeemed_at is not null or revoked_at is not null;
