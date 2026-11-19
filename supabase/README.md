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
Inbucket at `http://localhost:54324`.

## Hosted project

1. Create the project in **Zurich, Switzerland (`eu-central-2`)**.
2. Link the repository: `supabase link --project-ref <project-ref>`.
3. Apply the migration: `supabase db push`.
4. In **Authentication → URL Configuration**, set the Site URL to the canonical
   app origin and add `<origin>/auth/callback` to the redirect allow list.
5. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `CREATOR_EMAIL`, and `NEXT_PUBLIC_SITE_URL` to the
   local and Vercel environments.
6. Sign in once with `CREATOR_EMAIL`. The server verifies the authenticated
   email and bootstraps the single Creator.

Supabase's built-in email delivery is acceptable during development. Configure a
production SMTP provider before inviting the group.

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
- All timestamps and future scheduling decisions use the `Europe/Rome` group
  timezone stored in `group_settings`.

Do not grant `authenticated` or `anon` write access to the membership and
invitation tables. If a new workflow needs such a write, add a function with
explicit authorization checks and a policy test.
