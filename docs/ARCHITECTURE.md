# Technical architecture

**Status:** Core architecture decisions approved; supporting libraries and operational details remain proposals
**Date:** 2026-11-18

## 1. Stack decisions

The following choices are approved:
- **Web application:** Next.js with the App Router.
- **Language:** TypeScript.

- **Backend platform and database:** Supabase, using managed PostgreSQL, Supabase Auth, and Supabase Storage.
- **Authentication:** Supabase Auth passwordless email magic links. Preserve invitation context through verification. The server validates and redeems the invitation before activating membership; authentication alone does not grant group access. Bootstrap the initial Creator from a server-only `CREATOR_EMAIL` allowlist on first sign-in. Use the provider's standard secure session behavior for the first release.
- **Application hosting and deployment:** Vercel, connected to the GitHub repository for Next.js deployments. Configure app compute near Zurich where available; the production plan remains subject to capacity, availability, and eligibility requirements.
- **Database region:** Supabase Zurich, Switzerland (`eu-central-2`). Regional selection sets data location but does not by itself establish legal compliance. See [Supabase region documentation](https://supabase.com/docs/guides/platform/regions).
- **Mutation pattern:** Next.js Server Actions for normal app mutations; Route Handlers for callbacks and scheduled requests. Database transactions/functions and Row Level Security remain authoritative for membership, permissions, Birre balances, scoring, and payouts.
- **Scheduled processing:** Supabase Cron runs `public.run_due_maintenance()` every 30 seconds in the database. It closes due daily activities, expires game invitations, auto-refunds overdue bets, finalizes Monday team weeks, and closes finished seasons. A second daily job prunes pg_cron run history. All operations are idempotent. The app still calls `ensure_current_team_week()` on a Play or Classifica read to create the current week and draw its challenges, but no longer runs finalization or game sweeps during a render. Image deletion needs the Storage API and therefore remains a lazy app sweep. Enforce opening/closing timestamps in the database using `Europe/Zurich`; a delayed job must not extend participation windows. See [Supabase Cron documentation](https://supabase.com/docs/guides/cron).
- **Live updates:** shared game and scoring tables are published to Supabase Realtime and filtered by RLS. Owner-scoped tables (daily participations, memes and meme votes, pool entries, team submissions, Intesa rounds) and the shared app tables (events and RSVPs, profiles, seasons and badges, memberships, invitations, group settings, recap views) are **not** published: instead, row-level triggers bump `public.group_activity_tick`, a singleton readable by every active member that carries only a version counter and a timestamp. Private push/notification plumbing and section read markers are deliberately excluded. A small client component subscribes to both the shared tables and the tick, and calls `router.refresh()` after a 400 ms debounce, so open tabs re-fetch through the normal server-rendered path instead of reading private rows from the socket. Screens also refresh on window focus and visibility change, which covers mobile when returning from another app. If Realtime is unavailable, the app continues to work normally.
- **Navigation responsiveness:** pages perform no maintenance RPCs during a render — Cron owns those transitions. Image-retention sweeps still need the Storage API, so they run at most once an hour per server process. Data loaders are wrapped in React `cache()` to deduplicate work within one request, and `(main)/loading.tsx` paints a themed skeleton while a route renders.
- **Poll closure:** Close a poll transactionally as soon as the last member active at opening casts a vote. The scheduled job finalizes polls at their deadline and recovers any due work; participation writes must reject submissions at or after the stored closing timestamp.
- **File storage:** Supabase Storage for member profile photos and private game evidence. Event photos are deferred. For photo-date challenges, members manually select/upload images from Apple Photos; remove location metadata, retain the hidden answer month/year, and delete the uploaded image 30 days after the activity closes unless it has joined the Bacheca delle Memorie, which keeps it permanently.

The following supporting technologies remain proposals until confirmed during implementation planning.
- **PWA implementation:** use a web app manifest and Serwist for the service worker, installation support, and update handling, provided its Next.js integration is compatible with the selected Next.js version. Cache only the minimum static resources needed for startup and updates; do not cache private member/group data or enable offline gameplay. When offline, show a clear reconnect message.
- **UI styling and component system:** Tailwind CSS with shadcn/ui components. Use the components as accessible, customizable primitives and adapt their visual styling to the approved Birre Calde design system rather than adopting an unmodified default theme.
- **Testing:** Vitest for unit tests, Playwright for end-to-end browser tests across key mobile and desktop flows, and Supabase integration tests for database behavior, authorization policies, and security-sensitive workflows. Critical scoring and access-control rules must have automated tests. A multi-user bot harness now exercises the games and bypasses time-based transitions on the isolated local stack; it is documented in [docs/QA_BOTS.md](QA_BOTS.md) and requires no test-only branches in production logic.
- **Git and deployment workflow:** develop changes on dedicated feature branches and open pull requests into `main`. Run automated checks and tests on pull requests and provide Vercel preview deployments for review. Protect `main` from direct agent commits; merge approved pull requests to trigger production deployment from `main`.

| Layer | Technology | Status and rationale |
|---|---|---|
| Web application | Next.js (App Router) | Approved; framework with routing and server-side capabilities |
| Language | TypeScript | Approved; safer refactoring and strict typing |
| UI | Tailwind CSS + shadcn/ui | Proposal; use accessible, customizable components adapted to the design system |
| Backend platform | Supabase | Approved; managed PostgreSQL, authentication, and storage |
| Database | PostgreSQL | Approved through Supabase; relational data and strong authorization options |
| Authentication | Supabase Auth | Approved; passwordless email magic links |
| File storage | Supabase Storage | Approved for avatars and private game evidence; Bacheca photos kept permanently in the same private bucket; event photos deferred |
| Hosting | Vercel | Approved; production plan and operational limits remain to be confirmed |
| Database region | Zurich, Switzerland (`eu-central-2`) | Approved; regional location is not a legal-compliance guarantee |
| PWA | Web manifest + service worker (Serwist proposal) | Installable web experience; confirm library compatibility during implementation |
| Scheduled work | Supabase Cron | Approved; idempotent database job runs every minute |
| Mutation entry points | Server Actions + Route Handlers | Approved; Actions for normal mutations, Handlers for callbacks/scheduled requests |

The framework, language, backend, authentication, hosting provider, database region, mutation pattern, and scheduler are approved. Supporting UI, PWA, and test libraries remain proposals. See the decision records in `docs/decisions/`.

## 2. High-level components

- **Presentation layer:** routes, layouts, accessible UI components, forms, and client-side interaction.
- **Application layer:** use cases and business rules for events, membership, challenges, team assignment, season management, and scoring.
- **Data layer:** typed database access, migrations, and server-side queries.
- **Identity and authorization:** authentication plus group membership and role checks.
- **PWA layer:** manifest, icons, service worker, caching, and update behavior.
- **External services:** email/invitation delivery and other integrations, only when selected.

Keep business rules out of presentation components. A UI component must not be the authority for permissions or score calculation.

## 3. Suggested source layout

The exact structure should be adapted to the chosen framework and generated project:

```text
src/
  app/                 # Routes, layouts, route handlers
  components/
    ui/                # Reusable primitives
    layout/            # Navigation and page structure
    features/          # Feature-specific UI
  features/
    auth/
    members/
    events/
    challenges/
    teams/
    seasons/
    leaderboard/
  lib/
    supabase/          # Supabase clients and helpers
    validation/        # Shared schemas and input validation
    permissions/       # Authorization helpers
  types/               # Shared application types
supabase/
  migrations/
  seed/
public/
  icons/
  manifest.webmanifest
tests/
  unit/
  integration/
  e2e/
```

Avoid creating empty abstractions before they are needed. This is a target organization, not a requirement to generate every directory on day one.

## 4. Initial domain model (conceptual)

Likely entities:
- `users/profiles`: public-facing member profile linked to authenticated identity.
- `group_settings` (or equivalent): configuration for the single private group, including its name and timezone. Do not introduce multi-group creation or group-switching abstractions.
- `memberships` (or equivalent): membership and role for users in the one group, using the three roles `creator`, `admin`, and `member`. The UI presents them as **Mastro Birraio**, **Salsicciaro Maggiore**, and **Bevitore Semplice**; the stored identifiers stay unchanged. The founding group has 8 members and is expected to remain stable; support correct onboarding/removal without building unnecessary complexity for frequent turnover. Enforce exactly one Creator account.
- The Creator role is a reserved singleton role. The Creator has all administrator permissions and is the only principal authorized to grant or revoke the `admin` role. Administrators cannot modify administrator assignments or the Creator role. Revoking `admin` returns the user to `member`.
- `invitations` (or equivalent): support administrator-issued invitations to specific people and administrator-created shared invitation links. Direct invitations are bound to the invitee's email, single-use, and have no expiry. Shared links are reusable, have no automatic expiry or use limit, and can be revoked by an Administrator. Invitation acceptance must create membership in the single group; validate tokens and enforce all invitation rules server-side.
- `events`: shared plans and outings, with RSVP. Every active member can create one and becomes its organizer; only the organizer can edit or cancel it. Cancelling is a soft delete that hides the event and its RSVPs from every read, and it runs through the security-definer `cancel_event` function because a direct write to `cancelled_at` would fail the hidden row's own SELECT policy. Ended events stay readable for 30 days, and an RSVP can be created or changed until the event ends. Each event has one generated check-in code, readable only by the organizer and administrators. Active members scan its QR (or type the short code) while the event is running; `check_in_to_event()` validates the code and time window, records one check-in per member, pays 25 Birre to the participant and 10 Birre to the organizer through the append-only ledger. Event photos, comments, and budgets remain deferred.
- `event_responses`: RSVP per member and event, with a composite primary key that allows one answer per member and event.
- `challenges` (or equivalent): member-created challenge definition, creator, eligibility/type (photo date, group poll, custom daily, head-to-head, within-team), completion criteria, Birre/team-point configuration, and pool status. Entries go directly into the pool; support creator edit/withdraw until first selection, then lock the selected version. Administrators can remove entries from future draws. Retain selected/played history.
- `daily_activities`: the daily selection for a group-local date, chosen randomly from eligible daily pool entries, with its opening/closing state and outcome.
- `challenge_participations`: official member/team contributions with format-specific answer or evidence data and timestamps. Enforce relevant per-member and per-team uniqueness/eligibility rules.
- `special_games`: game session, game type, creator, invite/acceptance state, participant set, lifecycle, outcome, and creator-configured prize where applicable.
- `special_game_bets` (or equivalent): member, selected option, stake in Birre, and escrow/payout state for pari-mutuel betting. Winning bettors share the full pool proportionally to winning stakes; ties, invalid results, and no winning bets refund all stakes. Bet creators wager under the same rules as other members; the minimum requires at least one other bettor (changed 26 November 2026).
- `special_game_roles` (or equivalent): server-assigned role per participant for Impostor games. Do not disclose role assignments beyond the intended game flow.
- The single group's settings include its timezone, set to the IANA identifier `Europe/Zurich`.
- `seasons`: calendar-month individual scoring periods, with start/end dates and lifecycle status.
- `season_badges` (or equivalent): immutable end-of-season records associating every member with their final ranking position and the season month/year; these records power permanent profile badges and season history. Members with equal Birre share the same final position, using dense ranking with no skipped positions (1st, 2nd, 2nd, 3rd, 4th).
- `team_weeks`: weekly competition periods running Monday through Sunday, with status and finalization metadata.
- `team_assignments`: the team to which each member is assigned for a given team week.
- `team_score_transactions` (or equivalent ledger entries): points earned by a team for a challenge during a team week.
- `point_transactions`: append-only individual Birre ledger, including individual awards and weekly team rewards distributed to members. The complete history is owner-only; the latest five movements (with notes) are group-visible on a member's profile through the bounded `get_member_ledger()` function.
- `activity_items`: optional feed records derived from relevant actions.

### Daily activity and scheduling invariants

- There is exactly one shared daily activity per group-local calendar date. First choose uniformly among the daily types that have eligible entries (photo-date, poll, custom daily), then choose uniformly from the selected type's pool. Seed at least one entry in each of these three daily pools and the two team challenge pools (head-to-head and within-team) before launch. Pause a draw if its required pool becomes empty until an eligible entry is restored.
- The group timezone is the IANA timezone `Europe/Zurich`. Use timezone-aware midnight boundaries so daylight-saving transitions are correct.
- Daily activities normally close when the next one opens. A group poll may close earlier after every member active when the poll opened has voted. Poll votes can be changed until closure.
- A correct photo-date month/year guess awards 50 individual Birre; an incorrect guess awards zero. Poll votes award 25 Birre immediately, followed by a 25 Birre bonus to leading-option voters when the poll closes; a tie has no bonus.
- Poll correctness uses plurality: the leading option wins without requiring more than half of all votes. Resolve eligible poll members from the active membership at poll opening.
- Custom daily creators choose a reward from 25, 50, or 100 Birre before pool entry. MVP objectives use either a numeric result with a unit and target, or a clearly defined completion task. The creator selects an in-app measurable result or text/photo proof reviewed by an Administrator. Automatically validate only objectives the app can verify; use Administrator review for judgment-based results. Do not require GPS tracking. Creators may participate in and earn rewards from their own challenge under the same rules as other members.
- Enforce one official participation per member per activity where applicable, and prevent duplicate score awards.
- The photo submitter records the hidden month/year and may optionally record the exact day; both stay private until the activity closes, while the guess and scoring use month/year only. The submitter is eligible for the same 50 Birre as other members. Remove location metadata from uploaded photos.
- All members can submit photo-date prompts, polls, and custom daily/team challenges. Tag entries by type and select uniformly within the chosen pool. Do not repeat until all eligible entries of that type have been used, then shuffle and allow repeats. Administrators can remove the last eligible entry of a type, which pauses that type until a replacement is submitted.
- Creators can edit or withdraw entries until their first draw. Selection locks the entry. Administrators can remove a selected entry from future draws without changing its history.
- Daily activity rewards and eligibility must be clear to members before participation. Use trusted server-side logic for selection, validation, closing, and Birre awards.

### Weekly team challenge invariants

- Team weeks run from Monday 00:00 through Sunday 23:59:59 Europe/Zurich. Assign active members at Monday 00:00 to the two teams randomly, without score balancing; keep team sizes as even as possible and assignments fixed for the week.
- Each week has exactly two random pool selections: one head-to-head challenge between the teams and one within-team collaborative challenge, both created by members. An Administrator seeds at least one eligible entry for each team challenge type before launch. If a required pool later has no eligible entry, pause that draw until an eligible entry is restored. Administrators can remove pool entries subject to the last-entry rule.
- The head-to-head challenge compares the same measurable outcome for both teams and is finalized at week end; award 200 team points to the winner, or 200 to each team on a tie.
- Evaluate within-team completion separately for each team and award 200 points to a team as soon as it completes the challenge during the week. Completion criteria and evidence methods must be stated before pool entry. Apply identical criteria to both sides of a head-to-head challenge. Do not require GPS tracking; use objective validation where possible and Administrator review for subjective evidence.
- Challenge awards contribute to team points, not direct individual Birre. At week end, each team's accumulated score is credited in full to every member assigned to that team for that week, even if they later leave the group. Do not divide the score by team size.
- Keep team score transactions separate from the individual Birre ledger; weekly distribution creates the individual ledger awards. Preserve source team, week, challenge, member, amount, and timestamp.
- Each team can earn up to 400 points from the two weekly challenges. Do not use the superseded 100/300 point amounts or 2–3 short-challenge structure.

### Special game invariants

- Any active group member can create a special-game session and invite members. Start it after all invitees accept; allow the creator to revise the invite list after a decline, and expire unanswered invitations after 24 hours.
- Validate membership, participant set, wagers, role assignments, outcomes, and awards in trusted server/database logic. Never accept client-submitted odds, balances, roles, winners, or Birre amounts as authoritative.
- Make game creation, bet placement/closing, random selection, role assignment, and payout idempotent where retries can occur. Record all Birre debits and credits in the auditable ledger.
- For pari-mutuel bets, calculate displayed odds from the server's current wager pool and do not freeze them before betting closes. Escrow stakes and refund all wagers for tied/invalid results or when no one backed the outcome. The creator may wager under the same rules, but cannot set an additional prize.
- Wheel prizes are capped at 100 Birre and credited as new Birre to the winner; they are never funded or reserved from the creator, so nothing is refunded on cancellation. The creator is a participant by default and can opt out while the game is inviting. Impostor prizes are creator-funded, capped at 100 Birre, and reserved at game start. If the impostor is identified, non-impostors split the prize; otherwise the impostor gets it.
- Set the Bet close time no more than seven days after opening. A member has one active wager and can change it until closing if their balance covers it. Require at least one distinct bettor other than the creator; if fewer place wagers by close, refund all stakes (changed 26 November 2026). The creator records the pre-defined outcome after closing; an Administrator resolves disputes.
- Wheel requires at least two participants. Impostor requires at least four; the group only wins when more than half of valid votes identify the impostor. On a winning group split, return any indivisible remainder to the prize creator.
- Before a game resolves, cancellation refunds escrowed bets and returns reserved creator prizes. Only an Administrator can void a started game.
- Impostor discussion takes place outside the app, in person or in the group's existing messaging app; the game provides secret role assignment and one secret in-app vote per player, with no chat feature. Restrict role visibility to the intended participants and game phase. Wheel selections and Impostor role assignments must use trusted randomness.
- Secret Santa registrations must form a one-to-one assignment of the participant set with no self-gifts, and both assignments and guesses stay owner-visible until the reveal. Correctness is derived server-side by matching each guess to the giver registered for that guesser; each correct guesser receives 50 newly credited Birre through the ledger. Nothing is reserved or debited at start, so cancellation before the reveal moves no Birre. Only the creator can end the game, and the reveal RPC must refuse to expose the mapping before the game is finished.
- Confessionale degli Ubriachi opens immediately on publication to all active members other than the author, with no invitations. Each member has one server-validated guess; the RPC returns only the correctness flag and, when correct, the author id. The author id must never be readable directly: `confession_games` has no client SELECT grant, neither confession table is published to Realtime, and the read model exposes the author only to the author and correct guessers. Each correct guess credits 25 newly created Birre through the ledger, keyed by the guess row so retries cannot duplicate it. A wrong guess must reveal nothing, before or after close. Confessions close at `created_at + 7 days` through Cron or earlier by the author, and are hidden once the author is no longer active.

### Scoring invariants

- Team assignment is generated once per team week and remains fixed until that week is finalized.
- Include only members whose membership is active at the time the Monday assignment is generated. A member who joins after that assignment becomes eligible at the next Monday assignment; do not insert members into an in-progress team week.
- Two teams should be as balanced as possible; when membership is odd, their sizes may differ by one.
- Each team's weekly points are accumulated independently.
- At weekly finalization, the full team total is credited to every member assigned to that team. Do not divide the team total by the number of members.
- Determine reward recipients from the immutable team assignments for that week, not from current membership status at distribution time. A member who leaves or is removed after assignment remains eligible for that week's reward. Preserve the historical assignment and award in the ledger even though the former member's access is revoked.
- Both teams receive their earned points. There is no winner bonus and no loser penalty. Equal team totals are recorded as a tie and do not alter the full reward for either team.
- At season close, calculate and persist every member's final position. Members with equal Birre share the same position, and positions are not skipped after ties (dense ranking: 1st, 2nd, 2nd, 3rd, 4th); issue each member a permanent badge containing that position and the season month/year.
- Weekly rewards are credited to the monthly season active on the scheduled reward-distribution date, the Monday 00:00 Europe/Zurich at which the team week ends, not necessarily the season active when the challenges took place. A late retry keeps that same month, so processing time cannot move a reward. A member who joins mid-month starts earning individual Birre from their membership start date; do not backfill Birre for earlier activity.
- Finalization and reward distribution must be atomic or safely retryable and idempotent. A team-week reward must never be credited twice to the same member.
- The ledger should preserve source team, team week, source challenge, member, amount, and timestamp so rewards can be audited.

The individual ledger, monthly seasons, weekly teams, season badges, daily activities, team challenges, and all five special games are implemented in migrations. Confirm any remaining domain details before creating further migrations.

## 5. Security and authorization

- All application data is private by default.
- Use Supabase Row Level Security (RLS) for database access.
- A member can access group data only if they have an active membership in that group.
- Role-specific operations must be enforced in trusted server/database code. In particular, enforce the single-Creator invariant and authorize administrator promotion/demotion exclusively for the Creator; never rely on client-side role controls.
- Never rely on client-side route guards as the only protection.
- Award points through trusted server-side operations with idempotency protections.
- Daily activity pool selection, participation validation, poll closure, reward calculation, challenge-pool changes, team randomization, weekly finalization, special-game state transitions, random outcomes, and payouts must run in trusted server-side code or a database function, never in the client.
- Keep service-role credentials server-side only.
- Review storage policies for avatars, event media, and private game photos/evidence.
- Test both allowed and denied access paths.

### Identity implementation (current scaffold)

The first migration (`supabase/migrations/20261118090000_identity_core.sql`) creates:

- `profiles`: display name (required), bio, avatar path, timestamps.
- `group_settings`: a singleton row with the group name and the `Europe/Zurich` timezone.
- `memberships`: one row per user with `creator` / `admin` / `member`, active/removed state, and removal history. A partial unique index enforces exactly one Creator.
- `invitations`: individual or shared, optional email, a SHA-256 token hash, creator, and redemption/revocation metadata.
- `invitation_redemptions`: one record per invitation/user redemption.

RLS is enabled on every table. The `anon` role has no table access. `authenticated` receives only SELECT on memberships, invitations, and redemptions, SELECT/UPDATE on group settings, and SELECT/INSERT/UPDATE on its own profile. Memberships and invitations are never written directly by clients.

Profile reads require an active membership: an owner always sees their own row, an Administrator sees every row including removed members, and an active member sees other active members only. The correction lives in `supabase/migrations/20261119120000_tighten_profiles_select.sql`; the original policy checked whether the profile's owner was a member but never whether the requester was, which exposed active members' profiles to any authenticated account. The policy suite caught it on its first run.

Trusted workflows run through `SECURITY DEFINER` functions in `public`:

- `complete_onboarding(token, display_name, bio)` validates the token hash, revocation, email binding, and single use, then creates the profile, membership, and redemption atomically.
- `create_individual_invitation(email)` and `create_shared_invitation()` return a raw token once; only its hash is stored.
- `revoke_invitation(id)`, `set_member_role(user_id, role)`, and `remove_member(user_id)` enforce Creator/Administrator boundaries.
- `bootstrap_creator(user_id, display_name, bio)` is executable only by `service_role`. The Next.js server calls it after comparing the authenticated email with the server-only `CREATOR_EMAIL` value and confirming that no Creator exists.

Authentication alone never reaches group screens: the `(main)` layout requires an active membership and redirects to onboarding or access denied. Invitation context is preserved through the magic-link confirmation page using an allowlisted same-origin `next` path.

Magic links never rely on the PKCE `code` exchange. The email templates link to `/auth/confirm?next=…&token_hash=…&type=magiclink` (or `type=signup` for the Confirm signup email Supabase sends when the address is new), and the page verifies the hash only after a button press. Because no code verifier is involved, the link works when the email opens in another browser or the installed PWA, and prefetching mail scanners cannot consume the one-time token. The legacy `/auth/callback` route remains for other Supabase auth flows.

### Profile implementation

Profilo lets a member edit display name and bio, and upload or remove a personal photo. Photos go through the same server-side re-encode as game images, so EXIF/GPS is stripped, and are stored in the private `profile-photos` bucket. Only the server signs or deletes them; the owner's `avatar_path` is written through the existing owner-only RLS policy, and replacing a photo deletes the old object.

`get_member_profile()` is the read model for the inspectable profile at `/profile/[id]`. It returns only group-visible fields — name/bio/photo, role, join date, current score and position, team, participation counts and season badges — and excludes email and private settings. The group-facing recent ledger is read separately through `get_member_ledger()`, while the full ledger stays owner-only. It rejects outsiders and profiles of removed members. Ranking rows link to these views. The role on this inspect view uses the same `RoleBadge` disclosure as the owner's card; the motto comes from the group-visible role and reveals no private data. The same badge also replaces the plain-text role label in the shell. Gestione keeps the plain-text role label; the monthly and all-time Classifica views show a plain-text role label beside each member while the weekly teams view keeps plain names; role options inside the `<select>` control keep their plain label too. Classifica reads active members' roles from the RLS-scoped `memberships` table through `getMemberDirectory()`.

A single `MemberAvatar` component renders a member's photo wherever identity appears — the shell's top-right circle, Home's event organizer, the event RSVP list, Classifica, admin member list and the inspect view — falling back to the stable coloured initial when no photo exists. Signed URLs are generated server-side and never cached in a service worker.

The role on the `Il mio profilo` card is rendered by a small client-side disclosure, `RoleBadge`, which reads the label and motto from `ROLE_LABELS` and `ROLE_MOTTOS` in `src/lib/auth/roles.ts` using the stored membership role. It only toggles local UI state; it never navigates or mutates membership data. A gear link at the top right of the `Il mio profilo` card opens the dedicated `/profile/impostazioni` page. The page has two sections, `Modifica il profilo` and `Preferenze`, both collapsed by default. They contain profile editing, the join date, the global sound-effects toggle with its volume slider, the background-music toggle with its own volume slider, per-category notification preferences, a link to `/privacy`, and PWA install guidance. There are no separate device subscription controls: saving at least one enabled category requests permission and calls `savePushSubscription()` for the current browser, using the VAPID public key passed from the server. The install guidance includes the iPhone note. Sign out stays on the profile card. Mutations revalidate both `/profile` and `/profile/impostazioni`.

### Sound effects implementation

One client service (`src/lib/ui/sound-effects.ts`) owns seven UI sounds: the tick for ordinary interactions, a bell for recap continuation and the season insignia, a coin chime for Birre gains, a softer descending chime for Birre losses, a ratchet tick scheduled at a slowing rhythm during a wheel spin, the recorded page turn that opens Cronache di Birre, and the recorded camera click that opens Bacheca delle Memorie. The five synthesized WAV assets are generated by `scripts/generate-sounds.mjs`; the two recordings are trimmed, gated, normalised and faded with `scripts/process-journal-sound.py` from `scripts/sounds-source/page-turning.m4a` and `scripts/sounds-source/bacheca.m4a`. All assets live in `public/sounds/`, are fetched and decoded once into cached Web Audio buffers, and play through one shared gain node. `SoundProvider` is mounted once in the root layout and delegates buttons, text links, nav links, choice options, Gioca panels and collapsible summaries, using a semantic `data-sfx` marker for the two achievement moments; a small `useActionSound()` hook replays the tick when an action resolves. `celebrateBirre()` announces a reward with a short coin chime through the same service, so the master toggle and volume slider govern it too. The context resumes inside user gestures for iOS, playback is throttled so repeated taps do not stack, and failed or blocked playback is silent. The master toggle (on by default, 60% volume) and the separate background-music toggle (off by default, 35% volume) with its own slider are browser-local. No background music is started by the effects system.

Secondary flows use dedicated subpages instead of inline disclosures: Profilo has `/profile/impostazioni`, and Gioca has an overview with `/play/giornaliera`, `/play/squadre`, `/play/partite`, `/play/crea` and `/play/pool`. Game creation lives on `/play/partite`; daily-activity and team-challenge proposals live in two collapsed sections on `/play/crea`; the pool list lives on `/play/pool`. The navigation treats those subpages as part of their parent section, and `revalidatePlay()` refreshes every Play route after a mutation.

### Push notification implementation

Decision (24 November 2026): opt-in Web Push for games, events, the start of a new season and the start of a new week.

- `notification_preferences` stores four private booleans per member, all false until saved. `push_subscriptions` holds the member's browser endpoint and keys, one subscription per member, written and deleted through owner-scoped RLS. `push_delivery_config` is a singleton holding the app origin and a shared secret for the scheduled sender; authenticated clients have no access to it or to `notification_queue`.
- Trusted `SECURITY DEFINER` triggers on `events`, `event_responses`, `game_invitations`, `special_games`, `team_weeks` and `seasons` enqueue notifications. A unique `(user_id, source_key)` pair makes each trigger idempotent and the queue refuses writes from clients. `private.notify_users()` filters for active members who opted into that category, so removed members and members who turned a category off are never queued.
- `run_due_maintenance()` also ensures the current season and team week exist and posts the daily activity note. `private.ensure_daily_activity()` still needs a member session, so the daily note does not draw the activity at midnight; it links to Gioca.
- `pg_cron` calls `/api/push/flush` every minute through `pg_net`, sending the origin and shared secret from `push_delivery_config`. The route handler authenticates the secret with a constant-time comparison, claims rows with `FOR UPDATE SKIP LOCKED`, sends via `web-push` using server-only VAPID keys, and acknowledges delivery. Invalid subscriptions (404/410) are deleted; transient failures are retried up to five times. Payloads contain only Italian copy and an in-app path.
- The service worker shows notifications and opens the linked page on click. No private member or group data is cached or included in notification content. The browser permission prompt is triggered by an explicit member action.

### Events implementation (current scaffold)

`supabase/migrations/20261119130000_events.sql` and its corrective `20261119140000_fix_events_returning.sql` create `events` and `event_responses`. Visibility rules live in RLS: active members read events that are not cancelled and ended no more than 30 days ago; every active member can create an event and becomes its organizer; only the organizer can edit, and cancellation goes through the security-definer `cancel_event` function. RSVPs are visible with their event and can be written only by the responding member until the event ends.

The read-only screens are server components under `/events` and `/events/[id]`. `src/lib/events/data.ts` loads visible events, organizer names, RSVP totals, and the viewer's own answer through the request-scoped Supabase client, so RLS remains the authorization boundary. The list splits upcoming and past rows in the app because visibility is already enforced by the query, and the detail page calls `notFound()` when RLS returns no row. A profile that the viewer cannot read (for example, a removed member's) falls back to a neutral label rather than exposing membership history.

Creation and editing use the same form at `/events/new` and `/events/[id]/edit`; the edit route redirects non-organizers to the detail page. Server actions in `src/lib/events/actions.ts` validate and normalize the input, never accept an organizer from the client, and write through the request-scoped client. `datetime-local` values are wall-clock times in `Europe/Zurich`, converted to the stored instant by `src/lib/events/time.ts`, including daylight-saving transitions. Cancellation is a client-confirmed form that calls `cancel_event` and returns to the list. Both mutations revalidate `/events` and the affected detail route.

RSVPs are written from the detail screen by `setRsvp`, which upserts the member's own row with `onConflict: event_id,user_id`. The database enforces one answer per member and event, allows writes only until the event ends, and carries the state through the existing insert/update policies. The picker is replaced by the stored answer once the event is past, and the RSVP list refreshes as part of the same revalidation.

Home reuses `getEventOverview` for two real widgets: the next upcoming event, with its organizer, schedule, place, RSVP totals, the viewer's answer, and a link to the detail page; and recent group activity, currently event proposals ordered by `created_at`. The season strip, weekly team board, and daily poll hero read real data.

### Scoring implementation (current scaffold)

`supabase/migrations/20261120120000_scoring_core.sql` creates the scoring foundation:

- `seasons`: one row per calendar month, from the first to the last day, with an `active`/`closed` state.
- `point_transactions`: the append-only individual Birre ledger. Each row records the member, signed amount, reason, optional source, season month, note, creator, and timestamp. A partial unique index on `(user_id, reason, source_id)` makes every sourced award idempotent; rows without a source are corrections or other one-offs. `adjust_member_birre()` is a security-definer RPC restricted to active Creator/Administrator callers: it validates the target is an active member, the signed amount, and an optional note, then writes an `admin_adjustment` row attributed to the caller. Plain members have no execute grant and cannot write ledger rows directly.
- `season_badges`: immutable end-of-season positions and scores, using dense ranking.
- `team_weeks`, `team_assignments`, and `team_score_transactions`: the Monday–Sunday team period, its fixed roster, and team points. Each team can receive one head-to-head and one within-team award per week; only corrections may repeat.

Calendar helpers under `private` derive the Zurich date, day start, week start, month start, and current season from `now()`. `private.ensure_season`, `private.record_point`, `private.ensure_team_week`, `private.finalize_team_week`, and `private.close_season` contain the write logic. `private.record_point` inserts with `on conflict do nothing`, so retrying an award never duplicates it; `finalize_team_week` credits each assigned member the full team total under the team-week id and marks the week finalized once.

Cron owns the scoring transitions: `run_due_maintenance()` finalizes every open week whose end has passed and closes every month whose last day has passed, writing its badges. `ensure_current_team_week()` is still called from a Play or Classifica read to create the current week and draw its challenges, and `get_monthly_leaderboard(month)` remains a read; all of these are `SECURITY DEFINER` functions that require an active membership. Finalization is no longer triggered by a page render, so overlapping page loads cannot finalize a week or a season twice.

RLS is enabled on all six tables. The `authenticated` role receives only `SELECT`; `point_transactions` is further restricted to the caller's own rows, and every policy also requires an active membership. Clients cannot write scores, roles, or outcomes. `src/lib/scoring/data.ts` loads the leaderboard, current team week, private ledger, and badges through the request-scoped client, and `src/lib/scoring/format.ts` owns the Italian month, week, rank, and point labels. Classifica, Profilo, and Home call these modules; `src/lib/supabase/database.types.ts` mirrors the new tables, enums, and functions by hand.

Setup, local database commands, and the policy tests are documented in `supabase/README.md`.

### Daily activities implementation (all four formats)

`supabase/migrations/20261123120000_daily_activities.sql` adds the shared daily activity, `20261123170000_daily_photos.sql` adds the photo format, and `20261123180000_daily_challenges.sql` adds the custom challenge:

- `daily_pool_entries`: member-submitted prompts tagged `photo`, `poll`, `custom`, or `meme`. Polls store two to six options; a photo stores its private object path plus the hidden `answer_month`/`answer_year` and an optional 5–140 character title, which defaults to the generic question and is copied into the activity and the Bacheca caption; a custom challenge stores its form (`numeric` or `task`), evidence rule, objective, unit/target, and reward (25/50/100). A `withdrawn` status hides an entry from future draws, and image retention withdraws an entry automatically once its image is gone. Withdrawn entries with no draw reference are permanently deleted 3 days after withdrawal by the daily `birre-pool-prune` cron job; active and drawn entries are kept.
- `daily_pool_state`: one shuffle cycle per activity type. Each draw uses an entry whose `drawn_cycle` is older than the current cycle, so a type never repeats until every active entry has been used, then the cycle advances.
- `daily_activities`: exactly one row per `Europe/Zurich` calendar day, unique on `activity_date`, with the prompt snapshot (including the photo path, hidden answer, or challenge specification), open/close instants, the member count captured at opening, and an `open`/`closed` state.
- `daily_participations`: one row per member and activity, holding exactly one of a poll option, a photo guess, or a challenge submission. A poll vote can be updated until close; a photo guess is immutable; a challenge submission can be replaced while pending or rejected, and is locked once approved.

`ensure_daily_activity()` closes every activity whose window has passed, then draws today's activity inside an advisory transaction lock, so overlapping page loads cannot create two activities or spend two pool entries. It returns `null` while no pool has an eligible entry. `private.close_daily_activity()` is idempotent and keyed by activity id through `private.record_point()`: a poll pays the plurality bonus once per winning voter and nothing on a tie, and a photo pays 50 Birre to each member whose month/year matches the hidden answer. `vote_daily_poll()` stores or changes a vote, awards 25 Birre only on the first vote, and closes the poll early when every member counted at opening has voted. `guess_daily_photo()` stores one immutable guess and awards nothing, because correctness is only known at close; a photo never closes early. `submit_custom_challenge()` validates the objective, evidence rule, and reward from the allowed set. `submit_daily_challenge()` stores one completion per member with the evidence rule enforced on submission, and `review_daily_challenge()` lets the Creator or an Administrator approve or reject it; only approval pays the reward, read from the activity snapshot and keyed by activity in the ledger. A rejection can be resubmitted until close, and reviews remain possible after close so the queue can be cleared the next day. `submit_poll()` and `submit_photo()` validate and add the other entries to the pool for any active member.

Clients receive only `SELECT`: activities are readable by active members, while pool entries and participations are restricted to their owner. `get_daily_activity()` returns the hidden month/year, the optional day and the correct-guess count only once a photo closes, and exposes the member's own submission and review note. `src/lib/daily/data.ts` parses the payload, and `src/components/daily-poll.tsx`, `src/components/daily-photo.tsx`, and `src/components/daily-challenge.tsx` render the three formats and their proposal forms on Gioca; Home shows the same activity as its daily hero. `list_pending_challenge_reviews()` and `src/app/(main)/admin/challenge-review.tsx` give Administrators the review queue, while members see only their own review outcome. A drawn entry with incomplete data shows a placeholder rather than breaking the page.

### Daily image storage and retention

Photos live in the private `daily-photos` Supabase Storage bucket and challenge proof images in `challenge-proof`. Neither bucket has client policies: only the server, using the secret key, uploads, signs, and deletes. The browser resizes a chosen image to a 1600px JPEG before upload so the request stays under the platform body limit and an iPhone HEIC becomes a format the server accepts; that step is a convenience, not a trust boundary. `src/lib/daily/photos.ts` then re-encodes with `sharp`, which applies the orientation tag and writes no EXIF, ICC, or XMP, so GPS location cannot survive. `submit_photo()` and `submit_daily_challenge()` only register objects that already exist under unguessable UUID names.

- Meme: templates live in `meme-templates`, finished memes in `meme-submissions` (both private buckets). `renderMeme()` downloads the template with the secret key and composites the captions with `sharp`, so no cross-origin canvas is needed. Captions are converted to vector paths with `opentype.js` and a bundled OFL font (served from `public/fonts/anton`) instead of SVG `<text>`: serverless runtimes have no system fonts, and `librsvg` would render every character as a missing-glyph box. Characters absent from the bundled font (for example emoji) become a question mark. Members place one to three captions on the template and style them from `MemeEditor`; the browser fetches the same font and calls the same `captionSvg()` used by the server, so the preview matches the final JPEG. Caption JSON is validated and clamped in `submit_daily_meme()` — positions, scale, rotation and outline are numeric ranges and colours must come from a fixed palette — then stored in `daily_memes.captions`, with older rows backfilled to their former top/bottom slots. `daily_memes` and `daily_meme_votes` are owner-scoped by RLS; `get_daily_activity()` hides author names until close and voters cannot choose their own meme. `close_daily_activity()` pays each creator `10 × votes` once per activity via `daily_meme_vote`. `list_expired_meme_submissions()`/`mark_meme_submissions_deleted()` clear meme images 30 days after close while keeping results.

Members see images through one-hour signed URLs created server-side. `list_expired_daily_photos()`/`mark_daily_photos_deleted()`, `list_expired_challenge_proof()`/`mark_challenge_proof_deleted()` and the meme sweep implement the 30-day retention rule: `getDailyActivity()` sweeps them on page load, deletes the objects, then clears the paths while keeping the result, hidden answer, and review decision in history. Only rows whose window has really expired can be cleared, so a member cannot hide a live photo or proof. Cleanup failures are logged and retried on the next load rather than breaking the page.

### Bacheca delle Memorie implementation

`supabase/migrations/20261207120000_bacheca_memorie.sql` adds the permanent photo board. `memory_board_photos` stores the object path, source (`upload` or `daily_photo`), optional source activity, uploader, caption, the photo's own month/year and an optional `taken_date`. It reuses the private `daily-photos` bucket: there is no second bucket and no image copy. RLS lets active members read every row; only the uploader or an Administrator can delete, and inserts go through the `add_memory_board_photo()` security-definer RPC after the server action has uploaded and normalised the image. The table is published to Realtime like other shared, RLS-filtered tables.

A trigger on `daily_activities` inserts a board row when a photo activity closes, using the revealed month/year, optional day, title and submitter; the day becomes `taken_date` and is shown as a full Italian date on the card. The migration backfills closed photo activities whose image still exists. A later migration makes the trigger skip an object path already on the board, because a pool entry can be drawn again after its shuffle cycle. The read model also deduplicates by object path, so an image repeatedly drawn as Foto del giorno appears once. The foreign key uses `ON DELETE SET NULL` so a board row keeps its image, caption and date if its source activity is later deleted. Both `list_expired_daily_photos()` and `mark_daily_photos_deleted()` now skip any object path present on the board, so the 30-day sweep cannot delete a permanent image. Already-deleted images cannot be recovered.

`src/lib/bacheca/data.ts` groups photos by month/year and signs URLs server-side; `src/lib/bacheca/actions.ts` owns upload and delete. `src/app/(main)/bacheca/page.tsx` is reachable from a Home shortcut and keeps Home highlighted. `DownloadPhotoButton` fetches the signed image into a blob before saving it, uses the Web Share API on iOS where available, and falls back to opening the image with a long-press hint. No private data is cached by the service worker and no score or notification is written.

### Weekly team challenge implementation

`supabase/migrations/20261123200000_team_challenges.sql` adds the weekly challenge layer on top of the existing `team_weeks`, `team_assignments`, and `team_score_transactions`:

- `team_challenge_entries` is the member-created pool, tagged `head_to_head` or `within_team`, with the objective, measurable form, evidence rule, unit/target, and a `require_all_members` flag for within-team tasks. A head-to-head entry must compare numbers. `team_challenge_state` tracks the per-type shuffle cycle so an entry is not repeated until every active entry of its type has been drawn.
- `team_week_challenges` snapshots one challenge of each type per week. `ensure_current_team_week()` still creates the week and its fixed random assignments, then draws the two challenges under an advisory lock so overlapping page loads cannot spend two pool entries. A type with an empty pool is skipped until an entry appears.
- `team_challenge_submissions` still holds one team-level completion for within-team challenges. For head-to-head, `team_challenge_contributions` holds one row per contribution: a member logs a positive value and a photo proof all week, the team is derived from the assignment, and an Administrator approves or rejects it before the week closes. `get_team_progress()` returns the live approved totals per team and the viewer's own contribution history, including proof paths; the aggregate is readable by every member while individual contributions stay owner-scoped.

Every result is reviewed by the Creator or an Administrator. `list_team_challenge_reviews()` and `src/app/(main)/admin/team-review.tsx` provide the queue, which must be cleared before the week ends because `review_team_challenge()` rejects late decisions: once finalization starts, the team ledger closes and a late approval could not be distributed. Approval of a within-team result inserts 200 team points immediately; head-to-head points are deferred to week end.

`private.finalize_team_week()` now computes the head-to-head award before summing and distributing. It sums the approved contributions per team: no approved contributions from either side means no award; one team with contributions wins 200; equal positive totals pay both teams 200. All awards are append-only and keyed by week/team/reason, so retries cannot duplicate them. The existing distribution then credits each team's full score to every member assigned for that week, in the season active at the Monday boundary.

Clients get only `SELECT`: pool entries and their own team result are owner-scoped, while the week's challenges and team scores are readable by active members. Proof images reuse the private `challenge-proof` bucket and the same one-hour signed URLs, 30-day retention sweep, and metadata stripping as custom daily challenges.

`supabase/migrations/20261205120000_team_proof_required.sql` (decision of 5 December 2026) makes the photo mandatory on both submission paths: `submit_team_contribution` gained a validated `p_proof_path` argument and `submit_team_result` requires a stored proof for every evidence rule. The note remains optional. Existing rows were not backfilled; the retention sweep now covers contribution proofs as well as within-team submissions.

### Birre Up! implementation (prototype)

The Phase 2 prototype adds a client-only 3D engine under `src/components/birre-up/engine/` (scene/loop, character controller, orbit camera, procedural level, platforms and collectibles) with pure configuration, types, level generation, local records and audio under `src/lib/birre-up/`. Three.js, React Three Fiber and Rapier are pinned dependencies; the canvas is loaded with a client-only `next/dynamic` import so it never enters the server bundle. Mutable frame state stays in refs and HUD snapshots are throttled, so per-frame physics does not re-render React. The game is reached from a creation card on `/play/partite` and from `/play/birre-up`. No database tables, migrations or reward RPCs exist yet: the prototype writes records only to versioned local storage. Later phases will add authoritative run/reward RPCs using `private.record_point`, race tables and Realtime broadcast for positions only; details are in `BIRRE_UP_IMPLEMENTATION.md`.

### Birrevision implementation

`supabase/migrations/20261221090000_birrevision_kinds.sql` through `20261221120000_birrevision_rewards.sql` add the synchronized Italian music quiz on the same `special_games` foundation as Birropoly. All mutations are `SECURITY DEFINER` RPCs under a per-game advisory lock; songs, guesses, transition idempotency records and rewards have no client grant, and unrevealed answers leave only through `birrevision_get_state()`. Round transitions are driven by client calls to `birrevision_advance_if_due()` at the stored server deadlines, with `birrevision_sync()` and `run_due_maintenance()` as recovery/fallback; Realtime publishes state tables as a signal only. Host election uses a configurable heartbeat timeout, deterministic ordering and a compare-and-swap on host_id; a room with no connected players voids the unheard round and pauses until someone returns. Audio uses a replaceable provider hook (`private.birrevision_clip_url`), Web Audio `start(when, offset, duration)` scheduled against a measured server-clock offset, drift resynchronization and development diagnostics. Winner conversion reuses `private.record_point()` with a Birrevision-only 100 🍺/Zurich-day cap. See `BIRREVISION_IMPLEMENTATION.md`.

### Special games implementation

`supabase/migrations/20261123230000_special_games.sql` and `20261123240000_admin_game_list.sql` add the original three special games; `20261125170000_secret_santa_kind.sql` and `20261125171000_secret_santa.sql` add Secret Santa:

- `special_games` holds the kind, creator, title, status, prize, bet options and close time, recorded outcome, and the assigned impostor. `game_invitations` tracks one pending/accepted/declined/expired answer per invitee, with a 24-hour expiry. The three `create_*` functions accept an invitee array and a creator-participation flag and write the game, participants and invitations in one transaction, so invitations are sent at creation time. `set_creator_plays()` remains available to change participation while a game is inviting but is not shown in the creation flow. The creator can remove declined or expired invitations and replace them; `start_game()` refuses to start while any invitation is still pending and enforces the two-player minimum for Wheel/Bet and four for Impostor.
- `game_participants` is the set locked at start. `game_bets`, `game_votes`, and `game_ledger_events` hold one wager, one secret vote, and one ledger-event id per member per game. Every Birre movement calls `private.game_move()`, which inserts a unique event and then a ledger row, so a retry cannot pay twice. Stakes and prizes are debited immediately and credited back on refunds.
- Bet: `get_bet_odds()` computes live shares from the current stake pool; odds are never stored. `place_bet()` derives the bettor from the session, allows the creator to wager under the same one-active-wager and balance rules as everyone else, refunds the previous stake before deducting a changed one, and checks the balance from the ledger after locking the game row. `close_bet()` now finishes any active bet for its creator; the minimum of one other bettor cannot produce a payout on its own and a result with no winning bets is refunded by `record_bet_outcome()`. `close_bet()` and `record_bet_outcome()` let the creator pick a winning option or an explicit refund. A tie/invalid outcome, no winning bets, cancellation, voiding, and an outcome left unrecorded for 24 hours all refund the pool; floor shares leave any remainder to the earliest winning bettor so the full pool is paid with no house cut.
- Wheel: no ledger debit happens at start. `draw_wheel()` selects a participant with trusted database randomness and credits the capped prize once as `wheel_prize`. The wheel UI spins with the confirmed participants' names and reveals the winner returned by the RPC.
- Impostor: one participant is randomly assigned the hidden role at start. Each player sees only their own role until `close_impostor()`; votes are owner-visible RLS rows until then, and `get_impostor_reveal()` exposes roles and the tally only after the game finishes. More than half of valid votes identifying the impostor means the non-impostors split the prize, with any indivisible remainder returned to the creator; otherwise the impostor takes it.
- Secret Santa: `game_santa_assignments` and `game_santa_guesses` hold the privately registered draw and one secret guess per player. `register_santa_assignment()` checks the recipient is another participant, permits corrections until the draw is complete, and then locks it; `place_santa_guess()` requires a complete draw. `close_secret_santa()` is creator-only and single-shot, compares guesses to stored assignments, and credits 50 `secret_santa_prize` Birre per correct guesser through `private.game_move()`; no balance is debited or reserved. `get_santa_reveal()` exposes assignments, guesses and winners only after the game is finished, while `get_my_games()` includes the viewer's own assignment, guess and registration progress.
- Confessionale degli Ubriachi: `confession_games` holds the anonymous text, the private author id, the open/closed state and `closes_at = created_at + 7 days`; `confession_guesses` holds one immutable attempt per member with its server-computed correctness. `create_confession()` publishes immediately and enqueues an author-free "Games" notification; `submit_confession_guess()` locks the game row, rejects duplicates/self/removed targets and late attempts, pays 25 `confessionale_prize` Birre keyed by the guess id on a correct answer, and returns the author id only in that case; `close_confession()` is author-only. `private.sweep_expired_confessions()` is called by `run_due_maintenance()`. `get_my_games()` appends confession rows with viewer-scoped author visibility. Clients have no grant on the author table, and neither table is published: row-level triggers bump `group_activity_tick` instead.
- Intesa vincente: `intesa_words` is a fixed Italian word bank; `game_intesa_rounds` snapshots one shuffled guesser and one distinct word per player, with a 60-second window; `game_intesa_state` is the only game table clients read, and is published to Realtime so open tabs refresh without exposing words. `create_intesa_vincente()` validates the 1–100 newly credited prize and reuses `private.add_game_invitees()`; `start_game()` enforces three participants, shuffles the turns, and opens the first window. `get_my_intesa_state()` hides the word from the current guesser and anyone not playing, and `submit_intesa_result()` accepts only the current guesser's button before the deadline. `private.advance_intesa_round()` resolves the turn, opens the next one or finalizes the game and pays tied top scorers once through `private.game_move()`; `run_due_maintenance()` calls it with a pass for expired turns. `get_intesa_reveal()` exposes words, scores, winners and payouts only after the game is finished. Cancellation and voiding move no Birre.

Clients have only `SELECT` on the game tables, scoped to their own invitation, bet, vote, Secret Santa assignment/guess, and ledger events. All transitions that move Birre or reveal secrets run through `SECURITY DEFINER` functions; `get_my_games()` is scoped to the viewer, while `list_started_games()` is an Administrator-only view used to void started games. Expired invitations and overdue bets are swept by `run_due_maintenance()` every 30 seconds; only image retention remains a lazy app sweep.

### Daily wheel fortune implementation

`supabase/migrations/20261130150000_daily_wheel_fortune.sql` adds the solitary daily wheel. It is separate from the multiplayer **Wheel** special game, although both reuse the same conic-gradient wheel technique and the existing Bavarian palette.

- `daily_wheel_spins` stores one append-only row per spin: outcome, probability snapshot, balance before/after, signed delta, the 64-bit roll that produced it and `next_spin_at = spun_at + 24 hours`. RLS gives each active member `SELECT` only on their own rows; clients have no write grant.
- `private.fortune_probability(balance, outcome)` implements `d(B) = 0.05 × max(0, 1 − B/1000)` capped at 0.05 for negative balances, with +50 at `0.07 + d` and −50 at `0.15 − d`; the ten outcomes always total 1. `private.fortune_delta()` applies x2, rounded x0.5, bankruptcy, jackpot and the fixed amounts to the **monthly** balance. `private.fortune_balance()` sums the active season's ledger rows.
- `spin_daily_wheel()` is the only entry point. It derives the member from `auth.uid()`, takes a transaction advisory lock keyed by the member, rejects a spin before `next_spin_at`, draws a roll with `extensions.gen_random_bytes(8)`, chooses the slice from cumulative probabilities, writes one spin row and one `wheel_fortune` ledger row keyed by the spin id, and returns the outcome, its slice index, the probability and both balances. A movement outside the ledger's ±1,000,000 range is rejected before anything is written, so no cooldown is consumed.
- The client animates only towards the returned slice; it never submits an outcome or an amount. `src/lib/fortune/data.ts` loads the current monthly score and last spin; `src/lib/fortune/actions.ts` wraps the RPC and revalidates Home, `/ruota` and Play. `src/components/fortune-widget.tsx` tracks the cooldown client-side and refreshes when it expires; `src/components/fortune-wheel.tsx` reuse `celebrateBirre()` and the shared reward layer for gains and losses, with local confetti for jackpot and bankruptcy.
- The Home "È successo" panel has no shared activity feed table (it reads recent event proposals), so wheel results are **not** injected into it.

### Pool management

Creators can edit or withdraw their own daily and team pool entries only while `drawn_cycle` is null. After the first draw the entry is locked, so changing it cannot rewrite what members actually played. Photo entries are withdraw-and-resubmit because the image and hidden date are inseparable. Administrators can withdraw any entry from future draws; activities and team weeks that already reference it keep their snapshot. Creators and administrators may withdraw the last active entry of a type; an empty type is skipped by the draw until a new eligible entry is submitted. `list_admin_pool_entries()` gives administrators a combined view of both pools. `withdrawn_at` is recorded on every withdrawal path and drives the 3-day retention sweep. `admin_erase_pool_entry()` permanently deletes any withdrawn entry, including a drawn one; the `pool_entry_id` references on `daily_activities` and `team_week_challenges` are nullable with `ON DELETE SET NULL`, so played snapshots survive the erase.

## 6. PWA and offline behavior

Initial PWA goal: installability and a reliable app-like shell. **All app functionality requires an active internet connection.**

- Detect loss of connectivity and show a clear offline state explaining that the member must reconnect.
- Do not support offline viewing, gameplay, event actions, or queued submissions.
- Cache only the minimum static resources needed for PWA installation, startup handling, and updates; cached resources must not expose private member or group data.
- Use network-aware loading and robust failure handling.
- Handle application version updates so users are not left on stale versions.
- Opt-in Web Push notifications use the same service worker to show alerts and open in-app destinations. They never cache private data or work offline; delivery requires the member to have opted in, granted browser permission, and be online.

## 7. Quality strategy

- Unit tests for business rules (especially scoring, weekly finalization, month-boundary allocation, random team balancing, and permissions).
- Integration tests for database policies and data operations. Policies are tested with pgTAP (`supabase/tests/`) against a freshly migrated database, covering both allowed and denied paths for every role.
- End-to-end tests for sign-in, event creation, RSVP, and challenge participation.
- Type checking, linting, and the production build in CI.
- Manual mobile checks for installability, navigation, and responsive layouts.

GitHub Actions runs the application checks and the policy suite on every push to `main` and every pull request. Vercel deploys independently, so a failing Actions run does not block a deployment; treat a red workflow as a stop signal before relying on `main`. The Supabase GitHub integration's production deployment stays disabled: apply migrations with `supabase db push` only after the policy suite is green.

## 8. Environments and secrets

Expected environments:
- Local development — configured through `.env.local`, Supabase local stack optional.
- Preview/staging — not configured yet; Vercel previews inherit the Production variables.
- Production — Vercel (`https://birre-six.vercel.app`) with Supabase in Zurich (`eu-central-2`).

Use environment variables and provide a sanitized `.env.example`. Never commit real credentials. Database migrations should be versioned and applied consistently across environments.

Expected server-side variables include the Supabase project URL and publishable key, a server-only Supabase secret/service-role key, and `CREATOR_EMAIL` for one-time Creator bootstrap. Never expose the service-role key or `CREATOR_EMAIL` to the browser. `NEXT_PUBLIC_SITE_URL` differs per environment because magic links must return to the origin that requested them.

Supabase's built-in email delivery may be used during development. Custom SMTP is configured in the hosted project and is required before inviting members, because the built-in sender only reaches organisation members and is capped at two emails per hour.

## 9. Operational defaults (confirmed 23 November 2026)

These are the recommended launch defaults; the product owner must confirm them against budget and policy.

- **Supabase plan:** keep the Free tier for now. The owner accepts that the project can pause after a week of inactivity and that platform backups are not included. Revisit before the group depends on continuous availability.
- **Backups:** no automated platform backups on the Free tier. Take a logical dump with `supabase db dump --remote` before risky changes and store it outside the repository. Never rely on manual production SQL edits; migrations remain the only schema path.
- **Monitoring:** manual reviews only. Supabase Reports, Advisors and Logs are checked weekly, and Vercel deployments/runtime logs are checked after each release. Supabase has no configurable threshold alerts and Vercel alerts require the Pro plan, so no automatic alerting is configured on the current plans. No third-party monitoring service for now. Exact checks are in `docs/OPERATIONS.md`.
- **Alert thresholds:** disk above 70%, CPU above 70% for 15 minutes, connection saturation above 80%, and app 5xx above 1% over 10 minutes. Alerts go to the project owner's email.
- **Deployments:** Vercel deploys from GitHub on push to `main`; database migrations are applied manually with `supabase db push` only after CI is green. Hosted auth/config changes go through a throwaway worktree and `supabase config push`, never by pushing the repository config wholesale.
- **Email:** custom SMTP is mandatory for invitations. Hosted Supabase uses Apple iCloud Mail (`smtp.mail.me.com`, port 587) with credentials configured only in the hosted project. Record any switch to a DPA-backed provider in `docs/PRIVACY.md` before launch.
- **Secrets:** store production values in Vercel environment variables, rotate the Supabase secret key on a schedule, and keep `.env.example` as documentation with placeholders only.
- **Regions:** Supabase stays in Zurich (`eu-central-2`); host the Next.js app in the Vercel region closest to Zurich (Frankfurt/`fra1`) where available.

## 10. Remaining technical follow-ups

1. Apple iCloud Mail is accepted for the MVP; revisit if the group grows or a DPA becomes necessary. Monitoring checks and restore steps are in `docs/OPERATIONS.md`; all monitoring is manual on the current plans, so no dashboard alert switches remain to be set.
2. Select validation and form libraries only when a feature needs them.
