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
`tests/daily_activities.test.sql` covers the pool draw cycle, one vote per member,
vote changes without duplicate awards, early close, the plurality bonus, tie
behaviour, poll submission limits, and denial for removed members and outsiders.
`tests/timezone.test.sql` covers the `Europe/Zurich` day, week, and season
boundaries, including the 23- and 25-hour daylight-saving days.
`tests/daily_photos.test.sql` covers photo submission guards, the hidden answer,
one immutable guess, no early close, 50 Birre per correct guess at close,
idempotent re-close, and the 30-day image retention rule.
`tests/daily_challenges.test.sql` covers challenge validation, one completion
per member, resubmission after rejection, Administrator-only review, the
idempotent reward, and proof retention.
`tests/team_challenges.test.sql` covers the weekly pool draw, team-derived
submissions, reviewer-only access, mandatory photo proof with optional notes,
immediate within-team points, head-to-head scoring with a missing result and a
tie, idempotent weekly distribution, and proof retention.
`tests/special_games.test.sql` covers invitation response and expiry gating,
stake escrow and changes, proportional payouts, automatic refunds, wheel draws,
hidden Impostor roles, the vote tally and split, and administrator-only voiding.
`tests/team_progress.test.sql` covers repeated head-to-head contributions with
mandatory photo proof and optional notes, team assignment as the source of
truth, administrator review, live totals from approved values only, and the
winner calculation after the week closes.
`tests/intesa_vincente.test.sql` covers the three-player minimum, hidden words,
guesser-only scoring, the single payout for the top scorer, timeout advancement,
and cancellation moving no Birre.
`tests/birropoly.test.sql` covers the 40-space board and card configuration,
hidden deck order, outsider denial, lobby and start gating, server-generated
dice, idempotency keys, purchase and rent calculation, bankruptcy, exactly-once
Birre conversion, team capital and majority-approved building.
`tests/birre_up_solo.test.sql` covers Solo run validation, idempotency by client
run id, the 25 🍺 daily zone cap, the single daily record bonus, the one-minute
minimum for rewards, server-derived zones, the leaderboard and owner-only run
reads. `tests/birre_up_teams.test.sql` covers weekly-team sourcing, join-code
lobby and start gating, portal winner determination, capped win/loss/conversion
rewards and participant-only reads.
`scheduled_maintenance.test.sql` checks the maintenance function, the
Realtime publication, and the three scheduled cron jobs.
`tests/push_notifications.test.sql` checks preference and subscription privacy,
the owner-only RLS boundaries, idempotent event and time-based enqueueing, and
the service-role claim/acknowledge queue.
`tests/recap_views.test.sql` checks that a member can store their own cold-start
weekly and season recap markers, cannot write or read another member's markers,
and that removed members and anonymous users are denied.

`tests/pool_management.test.sql` covers creator edits and withdrawals before
first draw, locked entries, administrator removal, and the last-entry guard.
`tests/invitation_pruning.test.sql` checks that redeemed and revoked invitations
lose their email and live token while keeping the metadata.
`tests/profile_view.test.sql` checks that the inspectable profile exposes only
group-visible fields and denies outsiders and removed members.
`tests/daily_streaks.test.sql` covers derived current/best streaks across all
four daily formats, skipped days, a broken run, the 50 Birre bonus on every
fifth day, idempotent close, no retroactive award, and group visibility.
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
`20261119120000_tighten_profiles_select`, `20261119130000_events`,
`20261119140000_fix_events_returning`, `20261120120000_scoring_core`,
`20261123120000_daily_activities`, `20261123160000_zurich_timezone`,
`20261123170000_daily_photos`, `20261123180000_daily_challenges`,
`20261123190000_fix_challenge_review_status`,
`20261123200000_team_challenges`,
`20261123210000_no_award_without_results`,
`20261123220000_missing_result_loses`,
`20261123240000_admin_game_list`,
`20261123250000_creator_bet_and_odds_fix`,
`20261123260000_team_contributions`,
`20261123300000_prune_invitations`, `20261123310000_profile_editing`, and
`20261124000000_fast_game_reads`. Later versions are listed by
`supabase migration list`; the Intesa vincente pair is
`20261128120000_intesa_kind` and `20261128130000_intesa_vincente`, applied to the
hosted project on 28 November 2026 after CI was green.

1. Create the project in **Zurich, Switzerland (`eu-central-2`)**.
2. Link the repository: `supabase link --project-ref <project-ref>`.
3. Keep **Deploy to production** off in the Supabase GitHub integration so a
   push cannot change the production schema before CI runs. Coding agents own
   this step: after CI is green, check pending work with `supabase migration
   list`, apply it with `supabase db push`, then run `supabase migration list`
   again to confirm the remote ledger. Never leave a pending migration for the
   product owner. Never run migration SQL through the SQL editor: the remote
   ledger (`supabase_migrations.schema_migrations`) would not record it and the
   next push would fail.
4. In **Authentication → URL Configuration**, set the Site URL to the canonical
   app origin and add `<origin>/**` to the redirect allow list. The app appends
   `/auth/confirm?next=…`, and a single `*` stops at the first slash.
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

Magic links and signup confirmations do not use Supabase's default PKCE `code`
flow. The Magic Link template
([`templates/magic_link.html`](templates/magic_link.html)) appends
`&token_hash=…&type=magiclink` to the `RedirectTo` URL, which points at
`/auth/confirm?next=…`. The Confirm signup template
([`templates/confirm_signup.html`](templates/confirm_signup.html)) does the same
with `type=signup`; Supabase sends it instead of the Magic Link one when
`signInWithOtp` creates a new user while email confirmations are enabled. The
confirmation page shows a button and only exchanges the hash for a session after
the user presses it. This keeps the link working when the email opens in a
different browser or an installed PWA, which loses the PKCE code verifier, and
stops mail scanners that prefetch links from spending the one-time token.

Both templates are declared in `config.toml` under
`[auth.email.template.magic_link]` and `[auth.email.template.confirmation]` so
local development matches production. Email confirmations are enabled in both
environments (`enable_confirmations = true`), which is why a brand-new address
gets the Confirm signup email instead of the Magic Link one. `config.toml` also holds
local-development values such as `site_url = "http://localhost:3000"`, so do
not push it directly to the hosted project. To update the hosted templates, use a
throwaway workdir containing only the template declarations and run
`supabase config push --workdir <dir> --remote <project-ref>`. `config push`
leaves undeclared remote properties unchanged.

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
- All timestamps and future scheduling decisions use the `Europe/Zurich` group
  timezone stored in `group_settings`.
- `authenticated` receives only `SELECT` on scoring tables. The Birre ledger is
  readable only by its owner, and every scoring policy also requires an active
  membership. Awards and finalization run through `SECURITY DEFINER` functions
  keyed for idempotency; clients cannot submit points.

Do not grant `authenticated` or `anon` write access to the membership and
invitation tables. If a new workflow needs such a write, add a function with
explicit authorization checks and a policy test.
