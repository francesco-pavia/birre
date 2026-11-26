# Automated bot QA — approved plan

**Status:** Approved 26 November 2026. **Planned, not yet implemented.** This document records the agreed design so it can be built without re-deciding product, security, or architecture questions. Nothing described here exists in the repository today.

**Goal:** exercise every game and scoring flow with multiple synthetic users so the founding group only sees a finished product. No real friend is used for testing.

## 1. Non-negotiable constraints

- Bots run **only on an isolated local Supabase stack** (the same one configured through `E2E_SUPABASE_*` in `playwright.config.ts` and populated by `.github/workflows/ci.yml`). They must never touch the hosted production project: fake accounts would pollute leaderboards, send real notifications, and expose real members' data.
- Bots follow **deterministic, scripted flows**. Randomised "human-like" timing adds flakiness without useful coverage.
- In-flow actions always run with the acting bot's own Supabase session so `auth.uid()`, RLS, and the trusted `SECURITY DEFINER` functions see the real caller. The service key is reserved for provisioning, fixtures, and time travel only.
- **No production code is changed to make testing possible.** In particular, there is no fake clock, no client-supplied time, and no test-only branch in game/scoring logic.
- Each run starts from a clean local database. CI already does `supabase db reset` before the suite; local runs must reset or clean up equivalently so a previous run cannot poison the next.

## 2. Bot roles

- **N member bots (at least four)** with `role: "member"`. Four is the Impostor minimum and also covers Bet, Wheel, and Secret Santa.
- **One admin bot** with `role: "admin"`, provisioned directly in test setup. It approves or rejects daily challenge completions, head-to-head contributions and team results; voids games; adjusts Birre; and manages pool entries to control deterministic draws.
- **No creator bot.** Creator-only controls are out of scope for this suite.
- Each bot gets its own Playwright `BrowserContext` (separate cookies/session) and a per-user Supabase client built from a verified magic-link session.

The existing helper in `e2e/core-journeys.spec.ts` already creates a real member, profile, membership and magic-link sign-in; the harness generalises that pattern to a pool of bots.

## 3. Driving modes

A hybrid keeps the suite both realistic and reliable:

- **UI mode** for screens whose rendering and interaction matter: game creation, invitations, betting, voting, admin review queues, reveals, wheel animation.
- **RPC mode**, called as the relevant bot, for setup and for steps that happen outside the app: Impostor discussion, Secret Santa's external draw, bulk pool seeding, and cleanup. These are not reachable through the UI by design.

## 4. Bypassing time-based transitions

The trusted database functions already accept injectable time, so no clock override is needed. Two complementary techniques:

1. **Service-role functions with a time parameter.** `private.finalize_team_week(week_id, p_now, p_season_month)`, `private.close_season(month, p_now)` and `private.close_daily_activity(activity_id, p_closed_at)` are granted only to `service_role` and can be called directly with a future time. This finalises weeks, closes seasons and resolves activities instantly without mutating stored rows.
2. **Shift stored deadlines for `now()`-driven paths.** `sweep_expired_bets()`, `public.run_due_maintenance()`, Bet's automatic close, 24-hour invitation expiry, the 30-day image/event retention windows and similar checks read `now()` internally. Move the relevant stored timestamp (`bet_closes_at`, invitation expiry, `closes_at`, `closed_at`, `ends_at`) into the past in the local database, then invoke the normal RPC or cron path. This exercises the real maintenance path rather than a shortcut.

Rejected alternatives: changing the Docker container clock (breaks JWTs/certificates and needs privileges), waiting real days, and adding an app-level fake clock (would bypass the authoritative database logic).

Helpers live in the test harness (for example `e2e/harness/time.ts`, plus test-only SQL applied to the local stack after `db reset` if needed) and must never be added to `supabase/migrations/`. Suggested names: `advanceToTomorrow()`, `closeCurrentActivity()`, `finishTeamWeek()`, `closeSeason()`, `expireInvites()`.

## 5. Coverage matrix

- **Poll:** vote, change vote, early close when every member present at opening voted, plurality bonus, tie pays no bonus, 25 Birre awarded once.
- **Photo:** one guess per member, hidden month/year revealed only after close, 50 Birre for a correct guess including the submitter, 30-day image deletion.
- **Custom daily challenge:** submit, admin reject, resubmit, approve; reward read from the activity snapshot; no double payout.
- **Make it Meme:** captions, anonymity while voting, no self-vote, 10 Birre per received vote, authors revealed only after close.
- **Team challenges:** balanced Monday assignment, contributions summed per team, tie pays both teams, no contributions pays neither, within-team 200 points immediate, full team score credited to every assigned member, month-boundary season attribution, season badges with dense ranking.
- **Bet:** one changeable wager, insufficient balance, early close, fewer than two other bettors refund, proportional split of the full pool, tie/no-winner refund, 24-hour auto-close, unrecorded outcome refund.
- **Wheel:** two participants, creator opt-out, prize of 1–100 newly credited Birre, winner reveal, cancellation moves nothing.
- **Impostor:** four players, role visibility, majority group win and split, impostor wins, indivisible remainder back to creator, administrator void.
- **Secret Santa:** one-to-one registration with no self-gift, secret guesses, reveal RPC refuses before the creator ends the game, 50 Birre per correct guesser, cancellation moves nothing.
- **Events and membership:** RSVP rules, shared-code check-in paying 25 Birre once per member and 10 to the organizer per participant, 30-day history expiry, removal loses access on the next request, re-joining resets membership.
- **Ranking and notifications:** all-time ledger sum, dense monthly ties, notification queue rows, and the `401` rejection on `/api/push/flush` without the cron secret. Real browser push delivery is not tested in CI; the queue is the testable boundary.

Image-based prompts (photo-date, proof, meme templates) use small locally generated JPEG fixtures uploaded through the existing server-side path.

## 6. Harness layout

```text
e2e/
  core-journeys.spec.ts          # existing, kept
  harness/
    members.ts                   # create users, profiles, memberships, roles
    sessions.ts                  # magic-link verification -> token + UI context per bot
    rpc.ts                       # call an RPC as a given bot
    time.ts                      # time-travel helpers
    fixtures.ts                  # pool entries, JPEG fixtures, cleanup
  scenarios/                     # tagged @smoke or @deep
    daily.spec.ts
    team.spec.ts
    games-bet.spec.ts
    games-wheel.spec.ts
    games-impostor.spec.ts
    games-secret-santa.spec.ts
    events-membership.spec.ts
    ranking-notifications.spec.ts
```

## 7. CI split

Playwright currently runs serially (`fullyParallel: false`, `workers: 1`), and a full multi-user suite would add several minutes to every push. Coverage is therefore split by *when* it runs, not by *what* it covers:

- **`smoke` project** (`grepInvert: /@deep/`) runs in the existing `.github/workflows/ci.yml` `database-and-e2e` job on every PR and push. It includes the current untagged `core-journeys.spec.ts` plus a few fast representatives: a poll vote, one admin approval, one Bet resolution, one Impostor round, one week/season time-travel transition.
- **`deep` project** (`grep: /@deep/`) runs the full matrix in a separate `.github/workflows/qa-deep.yml` with the same Supabase and environment setup. Triggers: `workflow_dispatch` (manual, with an optional scenario filter), a PR labelled `full-qa`, and pushes touching `supabase/migrations/**`, `src/lib/games/**`, `src/lib/daily/**` or `src/lib/team/**`.

Scripts: `test:e2e` becomes `playwright test --project=smoke`; add `test:e2e:deep` as `playwright test --project=deep`.

A per-push CI run is advisory rather than a true gate: Vercel deploys `main` independently of GitHub Actions. Run the deep workflow before inviting the group.

## 8. Build order

1. Harness, admin bot, time helpers, JPEG fixtures, and one poll smoke scenario — validates the whole approach before scaling it.
2. Daily formats and admin review UI.
3. Team challenges plus week and season rollover.
4. The four special games.
5. Events, membership, ranking and notifications.
6. CI projects, deep workflow, and documentation updates.

## 9. Definition of done

`npm run verify`, `supabase test db`, the smoke suite in CI, and a full deep run all green; no secrets committed; documentation updated; production game and scoring logic unchanged for testability.
