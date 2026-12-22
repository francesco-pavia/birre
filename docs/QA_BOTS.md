# Automated bot QA

**Status:** Approved 26 November 2026 and implemented. Fast `smoke` coverage runs on every push; the full `deep` suite runs on demand and for changes to game code.

**Goal:** exercise every game and scoring flow with multiple synthetic users so the founding group only sees a finished product. No real friend is used for testing.

## 1. Non-negotiable constraints

- Bots run **only on an isolated local Supabase stack** (the same one configured through `E2E_SUPABASE_*` in `playwright.config.ts` and populated by CI). They must never touch the hosted production project: fake accounts would pollute leaderboards, send real notifications, and expose real members' data.
- Bots follow **deterministic, scripted flows**. Randomised "human-like" timing adds flakiness without useful coverage.
- In-flow actions always run with the acting bot's own Supabase session so `auth.uid()`, RLS, and the trusted `SECURITY DEFINER` functions see the real caller. The service key is reserved for provisioning, fixtures, and time travel only.
- **No production code is changed to make testing possible.** In particular, there is no fake clock, no client-supplied time, and no test-only branch in game/scoring logic.
- Each run starts from a clean local database. CI does `supabase db reset` before the suites; for repeated local runs, reset the stack first so a previous run cannot poison the next.

## 2. Bot roles

- **N member bots (at least four)** with `role: "member"`. Four is the Impostor minimum and also covers Bet, Wheel, and Secret Santa.
- **One admin bot** with `role: "admin"`, provisioned directly in test setup. It approves or rejects daily challenge completions, head-to-head contributions and team results; voids games; adjusts Birre; and manages pool entries to control deterministic draws.
- **No creator bot.** Creator-only controls are out of scope for this suite.
- Each bot gets its own Playwright `BrowserContext` (separate cookies/session) and a per-user Supabase client built from a verified magic-link session.

`e2e/core-journeys.spec.ts` still covers the original single-member journeys, including UI sign-in. The harness generalises that pattern to a pool of bots.

## 3. Driving modes

A hybrid keeps the suite both realistic and reliable:

- **UI mode** for screens whose rendering and interaction matter: the admin review queue and its approval action, plus the existing navigation and profile journeys.
- **RPC mode**, called as the relevant bot, for setup and for steps that happen outside the app: Impostor discussion, Secret Santa's external draw, pool seeding, and cleanup. These are not reachable through the UI by design.

## 4. Bypassing time-based transitions

The trusted database functions already accept injectable time, so no clock override is needed. Two complementary techniques:

1. **Service-role functions with a time parameter.** `private.finalize_team_week(week_id, p_now, p_season_month)`, `private.close_season(month, p_now)` and `private.close_daily_activity(activity_id, p_closed_at)` are granted only to `service_role` and can be called directly with a future time. This finalises weeks, closes seasons and resolves activities instantly without mutating stored rows.
2. **Shift stored deadlines for `now()`-driven paths.** `sweep_expired_bets()`, `public.run_due_maintenance()`, the 24-hour invitation expiry, Bet's 24-hour no-outcome refund, season end and the 30-day retention windows read `now()` internally. Move the relevant stored timestamp (`closes_at`, `closed_at`, `ends_at`, `month_end`, `expires_at`) into the past in the local database with the service key, then invoke the normal RPC path as a member. This exercises the real maintenance path rather than a shortcut.

Rejected alternatives: changing the Docker container clock (breaks JWTs/certificates and needs privileges), waiting real days, and adding an app-level fake clock (would bypass the authoritative database logic).

The helpers are in `e2e/harness/time.ts` and `e2e/harness/fixtures.ts`; the raw service client is used only for timestamp columns deliberately absent from the app's typed `Update` surface. They are never added to `supabase/migrations/`.

## 5. Coverage matrix

- **Poll:** vote, change vote, early close when every member present at opening voted, plurality bonus, tie pays no bonus, 25 Birre awarded once.
- **Photo:** one guess per member, hidden month/year revealed only after close, 50 Birre for a correct guess including the submitter.
- **Custom daily challenge:** submit, admin reject, resubmit, approve; reward read from the activity snapshot; no double payout.
- **Make it Meme:** captions, anonymity while voting, no self-vote, 10 Birre per received vote, authors revealed only after close.
- **Streak:** derived current/best across poll, photo, custom and meme participation, skipped days without an activity, a missed day resetting the current run, +50 `streak_bonus` credited immediately on the fifth participation, no duplicate bonus on a second participation or close, no retroactive bonus, both counters on the group and owner profiles, and the Home progress widget with its side-by-side mobile placeholder.
- **Team challenges:** balanced Monday assignment, contributions with photo proof summed per team, mandatory photo and optional note on every submission, tie pays both teams, no contributions pays neither, within-team 200 points immediate, full team score credited to every assigned member.
- **Bet:** odds from the live pool, changeable wager, one bettor besides the creator is enough to resolve, proportional split with remainder, explicit refund, 24-hour no-outcome auto-refund.
- **Wheel:** creator opt-out path in setup, prize of 1–100 newly credited Birre, single winner, cancellation moves nothing.
- **Impostor:** four players, role visibility, majority group win and split, impostor wins, administrator void and creator refund.
- **Secret Santa:** one-to-one registration with no self-gift, secret guesses, reveal RPC refuses before the creator ends the game, 50 Birre per correct guesser, cancellation moves nothing.
- **Intesa vincente:** three-player minimum, distinct built-in words, hidden word for the current guesser, +1/−1/0 scored by that guesser, tie split with remainder, reveal only after the last turn, timeout advanced by `run_due_maintenance()`, and cancellation moving nothing.
- **Confessionale degli Ubriachi:** immediate anonymous publication, one attempt per member, no author id in a wrong answer or in a wrong guesser's read model, 25 newly credited Birre per correct guesser, author revealed only to correct guessers, author-only early close, and seven-day expiry swept by `run_due_maintenance()`.
- **Birrevision:** two clients receive the same scheduled clip, offset and deadline; idempotent deadline transitions without cron; sync recovery for missed Realtime events; solo and multiplayer rooms; deterministic host election during playback and pause on total disconnect; winner conversion and the 100 🍺/day cap; identical two-browser Web Audio scheduling within tolerance.
- **Events and membership:** shared-code check-in paying 25 Birre once per member and 10 to the organizer per participant, removal loses access on the next request.
- **Cronache di Birre:** one demo draft per week from the Monday-noon guard, drafts hidden from members, admin publish flow, archive visibility and the demo label; no external AI call in CI.
- **Ranking and notifications:** all-time and monthly dense ties, season badges, notification queue rows, and the `401` rejection on `/api/push/flush` without the cron secret. Real browser push delivery is not tested in CI; the queue is the testable boundary.

Image-based prompts (photo-date, proof, meme templates) use small locally generated JPEG fixtures uploaded through the existing server-side storage path.

### Bet minimum decision (26 November 2026)

The earlier product rule required at least two bettors besides the creator. The product owner changed it to **at least one**. The suite asserts the new rule: a bet with exactly one other bettor resolves and pays normally. `close_bet` was already permissive, so no production migration is needed; with no other bettors there is no payout beyond returning the creator's own stake, and a result with no winning bets is still refunded.

## 6. Harness layout

```text
e2e/
  core-journeys.spec.ts          # existing, kept
  harness/
    env.ts                       # local-stack clients and unwrap helper
    bots.ts                      # create users, profiles, memberships, sessions
    games.ts                     # invitations, start, game-scoped ledger reads
    fixtures.ts                  # pool entries, JPEG fixtures, time-travel setup, ledger helpers
    time.ts                      # deadline shifts and public maintenance calls
    scenario.ts                  # bot pool creation, funding, team lookups, cleanup
  scenarios/
    smoke.spec.ts                # @smoke
    daily.spec.ts                # @deep
    team.spec.ts                 # @deep
    games-bet.spec.ts            # @deep
    games-wheel.spec.ts          # @deep
    games-impostor.spec.ts       # @deep
    games-secret-santa.spec.ts   # @deep
    games-intesa-vincente.spec.ts # @deep
    events-membership.spec.ts    # @deep
    ranking-notifications.spec.ts # @deep
```

## 7. CI split and reporting

Playwright runs serially (`fullyParallel: false`, `workers: 1`), and the full multi-user suite would add several minutes to every push. Coverage is therefore split by *when* it runs, not by *what* it covers:

- **`smoke` project** (`grepInvert: /@deep/`) runs in `.github/workflows/ci.yml` `database-and-e2e` on every PR and push. It includes the untagged `core-journeys.spec.ts` plus an admin-review, Bet, and week-finalisation scenario.
- **`deep` project** (`grep: /@deep/`) runs in `.github/workflows/qa-deep.yml` with the same Supabase and environment setup. Triggers: `workflow_dispatch` (manual), a PR labelled `full-qa`, and pushes touching `supabase/migrations/**`, `src/lib/games/**`, `src/lib/daily/**`, `src/lib/team/**`, `e2e/**` or `playwright.config.ts`.

Scripts: `npm run test:e2e` runs `--project=smoke`; `npm run test:e2e:deep` runs `--project=deep`.

Reporting is deliberately small: Playwright writes an HTML report and `test-results/results.json`, CI keeps the `line` log, and the deep workflow uploads the report and traces as an artifact **on failure** with seven-day retention. CI logs already identify failed tests, so no custom summary, JSON consumer, or pgTAP artifact upload is needed.

A per-push CI run is advisory rather than a true gate: Vercel deploys `main` independently of GitHub Actions. Run the deep workflow before merging game/scoring changes, before `supabase db push`, and before inviting the group.

## 8. Definition of done

`npm run verify`, `supabase test db`, the smoke suite in CI, and a full deep run all green; no secrets committed; documentation updated; production game and scoring logic unchanged for testability.
