# Supabase

The identity foundation lives in `migrations/` and its policy tests in `tests/`.

## Local development

Requirements: Docker and the Supabase CLI.

```sh
supabase start
supabase db reset
supabase test db
```

`supabase start` prints the local API URL and keys. Copy them into `.env.local`
using `.env.example` as the template. The local magic-link emails are caught by
Inbucket at `http://localhost:54324`. In `config.toml` that service is the
`[local_smtp]` section, renamed from `[inbucket]` by the CLI 3.x upgrade.

## Policy tests

`tests/identity_rls.test.sql` contains 44 pgTAP assertions covering the
outsider, member, Administrator, and Creator boundaries, invitation redemption,
the single-Creator invariant, and token storage. `tests/events_rls.test.sql`
covers the 30-day history window, hidden cancelled events, organizer-only edits,
RSVP ownership and deadline, and denial for removed members and outsiders.
`tests/scoring_rls.test.sql` covers ledger privacy and append-only rules, dense
monthly ranking, balanced and fixed team assignment, full weekly rewards,
distribution-month allocation, removed members, and season-badge idempotency.
Each file runs in one transaction and rolls back, so it never leaves data
behind.

```sh
supabase test db
```

CI runs the same command after `supabase db reset`, applying every migration to
an empty database first. Every policy change needs a migration plus a test that
proves both the allowed and the denied path. When an assertion fails, decide
which side is wrong: a test stating that a member cannot change their own role
is correct even if the policy currently allows it.

## Hosted project

The live project is `fvalacbmhcisgvcsbtoa` in Zurich, Switzerland
(`eu-central-2`). Applied migrations: `20261118090000_identity_core`,
`20261119120000_tighten_profiles_select`, `20261119130000_events`, and
`20261119140000_fix_events_returning`. The scoring foundation
(`20261120120000_scoring_core`) is pending until CI is green and
`supabase db push` runs.

1. Create the project in **Zurich, Switzerland (`eu-central-2`)**.
2. Link the repository: `supabase link --project-ref <project-ref>`.
3. Keep **Deploy to production** off in the Supabase GitHub integration so a
   push cannot change the production schema before CI runs. Check pending work
   with `supabase migration list`, then apply it with `supabase db push` once
   the policy suite is green. Never run migration SQL through the SQL editor:
   the remote ledger (`supabase_migrations.schema_migrations`) would not record
   it and the next push would fail.
4. In **Authentication → URL Configuration**, set the Site URL to the canonical
   app origin and add `<origin>/**` to the redirect allow list. The app appends
   `/auth/callback?next=…`, and a single `*` stops at the first slash.
5. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `CREATOR_EMAIL`, and `NEXT_PUBLIC_SITE_URL` to the
   local and Vercel environments.
6. Configure **Authentication → Emails → SMTP Settings** with a custom provider,
   then raise the email rate limit under **Authentication → Rate Limits**.
7. Sign in once with `CREATOR_EMAIL`. The server verifies the authenticated
   email and bootstraps the single Creator.

Supabase's built-in email delivery only reaches addresses on the Supabase
organisation and is capped at two emails per hour. It is enough to bootstrap the
Creator; a custom SMTP provider is required before inviting anyone else.

Magic links use Supabase's PKCE flow, so the link must be opened in the same
browser where the address was entered. If cross-device links become necessary,
customize the Magic Link email template to use `token_hash` and point it at
`/auth/callback` instead of relying on the default `code` exchange.

## Security model

- RLS is enabled on every application table.
- Client roles have no write access to memberships or invitations. Those
  workflows run through `SECURITY DEFINER` functions that validate the caller.
- Invitation tokens are 32 random bytes. Only their SHA-256 hash is stored.
- Direct invitations are bound to an email, single-use, and have no expiry.
  Shared links are reusable, revocable, and have no expiry or use limit.
- `bootstrap_creator` is executable only by `service_role`; the server calls it
  after verifying `CREATOR_EMAIL`.
- There is exactly one Creator, enforced by a partial unique index.
- Profiles are readable by their owner, by Administrators (including the rows of
  removed members), and by active members only for other active members.
  `20261119120000_tighten_profiles_select` corrected an earlier policy that
  checked the target's membership but never the requester's.
- All timestamps and future scheduling decisions use the `Europe/Rome` group
  timezone stored in `group_settings`.
- `authenticated` receives only `SELECT` on scoring tables. The Birre ledger is
  readable only by its owner, and every scoring policy also requires an active
  membership. Awards and finalization run through `SECURITY DEFINER` functions
  keyed for idempotency; clients cannot submit points.

Do not grant `authenticated` or `anon` write access to the membership and
invitation tables. If a new workflow needs such a write, add a function with
explicit authorization checks and a policy test.
