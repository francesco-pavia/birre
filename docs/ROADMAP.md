# Roadmap

**Status:** Phase 4 is complete and Phase 5 implementation is done apart from launch and deferred on-device checks. Scoring, the four daily formats, weekly team challenges, the Bet/Wheel/Impostor games, the Christmas Secret Santa game, Intesa vincente, Confessionale degli Ubriachi, the all-time individual ranking, event QR check-in, daily participation streaks, the daily Ruota della Fortuna, the weekly **Cronache di Birre** journal, the **Bacheca delle Memorie** photo board, and the shared month calendar on Eventi are implemented. All five draw pools are seeded. Cronache currently generates labelled demo drafts; live AI generation is enabled by the three `CRONACHE_AI_*` environment values. The real-time board game **Birropoly** is implemented, locally verified and applied to the hosted project; on-device QA by the group remains. See `BIRROPOLY_IMPLEMENTATION.md`.

## Birre Up! — new special game

- [X] Phase 1 audit and architecture: repository, Play section, economy, Realtime and conventions documented in `BIRRE_UP_IMPLEMENTATION.md`.
- [X] Phase 2 playable prototype: Solo mode in GLATTBRONX with real 3D physics, third-person camera, desktop and touch controls, HUD, pause, results and a local record; verified with lint, typecheck, build, desktop browser and iPhone mobile emulation.
- [X] Phase 3 world and gameplay: ZÜRICH HB (station, trains, walkways), LETTEN (river, rafts, buoys, splash resets), OKTOBERFEST (mugs, sausages, tents, rotating stages, kegs) and PARADISO (golden islands, clouds, temple, castle doors). Power-ups were explicitly rejected; the audio cues are implemented.
- [X] Phase 4 Solo persistence: server-validated runs, rewards within the approved caps through the existing ledger, personal records and a single leaderboard on the Birre Up! subpage showing maximum altitude and minimum time.
- [X] Phase 5 A Squadre: open rooms any member can join with host-set duration, weekly Birre/Salsicce teams, 2.5 m rope-joint chains, Realtime position proxies, portal/time winner logic and capped team rewards.
- [ ] Phase 6/7: remaining Birre Calde integration and on-device QA. Reward integrity tests are in place (`birre_up_solo.test.sql` and `birre_up_teams.test.sql`, green in CI); an admin void for A Squadre matches is still open.

## Immediate next step (Phase 5 — polish and launch)

1. Phone verification of Foto del giorno, Sfida del giorno, cumulative team contributions, and the five special games is **deferred** until the newly seeded daily activities have had a chance to appear across days. These flows are live and independent of the daily draw, so they can be checked at any time; auth, invitations, events, and Sondaggio are already phone-verified.
2. Remaining Phase 5 checklist: invite the group and collect feedback. End-to-end tests are green. On-device QA of the new game flows stays deferred until the daily activity rotates; the installed-PWA reinstall check is already done.
3. No product decisions are pending for launch: pool management, Cron, Realtime, destructive confirmations, the service worker, the all-time ranking, and event QR check-in are all implemented. Remaining work is inviting the group and the deferred on-device checks.

Progress is tracked here at a high level. Individual tasks should be GitHub Issues with acceptance criteria.

## Phase 0 — Product and technical foundations

- [X] Create initial repository documentation.
- [X] Confirm MVP scope; keep the remaining product questions listed in `PRODUCT_SPEC.md`.
- [X] Record agreed product decisions in the specification and feature catalogue as they are made.
- [X] Approve the core stack, hosting region, authentication, mutation pattern, and scheduler.
- [X] Use the existing design system as the MVP baseline; refine detailed tokens after a mobile prototype.
- [X] Set daily activity labels, type-balanced draws, launch pool seeds, MVP challenge evidence formats, the minimum Bet participation, and the Impostor discussion flow.
- [X] Create a standalone clickable, mobile-first mock-data prototype to validate the flows (superseded by the Next.js app and removed).
- [X] Review the mobile-first flows on a phone; the first Next.js preview now provides the review target.
- [ ] Create initial GitHub issue backlog.

## Phase 1 — PWA foundation

- Build the approved prototype flows directly into the real Next.js project, using mock data until authentication and database features are ready.

- [X] Initialize application and TypeScript configuration.
- [X] Add responsive app shell and five-section navigation.
- [X] Add initial mobile layouts for Home, Gioca, Eventi, Classifica, and Profilo.
- [X] Add an app manifest and initial icon; service worker with offline shell and update prompt implemented. On-device update-prompt check deferred with the other phone QA.
- [X] Add linting, type checking, and CI.
- [X] Configure the local and production environments: Supabase project, Vercel deployment, Auth URL configuration, custom SMTP, and CI.
- [ ] Add code formatting (Prettier or equivalent) and a dedicated preview environment.

## Phase 2 — Identity and private group

- [X] Scaffold Supabase magic-link authentication, the callback route, and proxy session refresh.
- [X] Add profiles, memberships, invitations, and redemption tables with enforced row-level security.
- [X] Bootstrap the single Creator from the server-only `CREATOR_EMAIL` allowlist.
- [X] Implement direct (email-bound, single-use) and shared (reusable, revocable) invitations.
- [X] Add onboarding, the gated app shell, and a minimal administration screen for invitations, roles, and removal.
- [X] Apply the migration to the hosted Supabase project and verify magic-link delivery end to end.
- [X] Run and pass the pgTAP policy suite with `supabase test db` (44 assertions, green in CI).
- [X] Verify the invitation, role, and removal flows on a phone with real accounts.

## Phase 3 - Events

- [X] Basic event list and detail views (no event photos; QR check-in added in Phase 5).
- [X] Event creation, editing, and cancellation.
- [X] RSVP flow.
- [X] Home view with upcoming events and recent activity.

## Phase 4 — Play and leaderboard

- [X] Implement the approved numeric-result and completion-task challenge forms with their evidence/review paths.
- [X] Implement member-created challenge pools and type-balanced daily/weekly selections. All five pools were seeded on 23 November 2026.
- [X] Implement daily activities, team challenges, and special-game sessions.
- [X] Implement point transaction ledger.
- [X] Implement leaderboard and member statistics.
- [X] Add anti-duplication and authorization tests.

## Phase 5 — Polish and launch

- [X] Accessibility and responsive QA — code-level audit and Lighthouse check complete (login page scores 1.0 for accessibility, best practices, and SEO; console clean). On-device QA remains deferred with the other phone checks.
- [X] PWA install/update QA — static manifest, icons, theme colors and viewport audited; user verified delete/reinstall on a phone. A minimal service worker now precaches only the offline shell, serves it when navigation fails, and prompts for reload on a new version. Needs a device check of the update prompt.
- [X] Confirmations for destructive actions (member removal, invitation revocation, event cancellation, game cancellation and voiding).
- [X] Security and privacy review. RLS and grants, server-only secret handling, private storage buckets, and data passed to client components were audited; the only change needed was removing the viewer's email from the shell props.
- [X] Supabase Cron maintenance and Realtime refresh for shared screens.
- [X] End-to-end tests for core journeys — Playwright suite and CI job green: sign-in via generated magic-link token, Home, poll vote, Classifica, Profilo.
- [X] Profile editing, private profile photos, settings area and the group-facing inspect view at `/profile/[id]`.
- [X] Navigation responsiveness: loading skeleton, no per-render maintenance RPCs, hourly image sweeps and request-level data deduplication.
- [X] All-time individual ranking on Classifica, summing the full Birre ledger for active members (decided 24 November 2026).
- [X] Event QR check-in: one shared code for the organizer, camera scanning with manual fallback, 25 🍺 once per member during the event and 10 🍺 to the organizer per participant (decided 24 November 2026).
- [X] Eventi shared group calendar: month grid of all visible events with multiple events per day, URL-based month/day navigation, full selected-day panel, and a list limited to ongoing plus up to five past events. No schema change; the single `＋ Crea evento` action remains the only way members add plans (6 December 2026).
- [X] Admin Birre adjustments: Creator and Administrators can add or subtract any whole number of Birre for any active member, including themselves, with an audited ledger row (decided 24 November 2026).
- [X] Profilo settings open from a gear icon on a dedicated `/profile/impostazioni` page; Gioca overview links to four dedicated section pages (decided 24 November 2026).
- [X] Opt-in Web Push notifications for games, events, new season and new week (decided 24 November 2026).
- [X] Fourth daily format **Make it Meme**: template pool, anonymous in-app captioning, one changeable vote, 10 Birre per vote (decided 24 November 2026).
- [X] Add automated multi-user bot QA (approved and implemented 26 November 2026; see [docs/QA_BOTS.md](QA_BOTS.md)).
- [X] Animated Birre collection: a visual-only signed burst with the ledger reason, gains flying to Classifica with a coin chime, losses drifting down with a softer chime, reduced-motion fallback and one-time cold-start catch-up for offline movements including admin adjustments. No scoring or ledger changes.
- [X] Group-visible daily participation streaks: current and best derived from all four daily formats, +50 newly credited Birre at every fifth consecutive day, idempotent on participation.
- [X] Daily Ruota della Fortuna: Home widget replaces the `In arrivo` tile, dedicated `/ruota` page, ten server-assigned outcomes with balance-dependent progressive probabilities, 24-hour cooldown, auditable `wheel_fortune` ledger rows and result-specific animations.
- [X] Privacy notice refresh and the hidden promotion request at `/privacy` (decided 4 December 2026): generic AI-provider disclosure, corrected visibility wording, context-aware back link, and an in-app ask visible only to Creator/Administrators in Gestione.
- [X] Bacheca delle Memorie: permanent group photo board from dedicated uploads and closed Foto del giorno photos, with per-photo download and RLS-scoped deletion (decided 7 December 2026).
- [ ] Invite initial group and collect feedback.

### Planned: multi-user bot QA (approved 26 November 2026)

[docs/QA_BOTS.md](QA_BOTS.md) documents the implemented bot QA: scripted member bots plus one admin bot on an isolated local Supabase stack cover every daily format, team challenge, special game, event, ranking and notification path without involving real friends. Time-based transitions are bypassed by shifting stored deadlines in the test database and calling the existing trusted functions — production logic is unchanged. Coverage is split into a fast per-push `smoke` project and a full `deep` project run by `.github/workflows/qa-deep.yml` on demand. The Bet minimum was changed to one bettor besides the creator on 26 November 2026; the suite asserts the new rule and no production migration is needed.

## Later / candidate features

- Rich trip itinerary planning.
- Event photos, event discussion, and budgets/expenses.
- Levels and additional achievements beyond permanent season badges.
- [X] Opt-in Web Push notifications for games, events, new season and new week (decided and implemented 24 November 2026).
- More challenge types, teams, and seasons.
- New daily challenge: challenges to complete (e.g. take a photo of a member and post it on the whatsapp group; buy something for member x; etc.); they can be generated with ai and stay forever in the pool as they can be done again.

## Current focus

**Phase 5 — polish and launch — is current (24 November 2026).** Identity and events were phone-verified on 19 and 20 November; Play and leaderboard are implemented and live. Classifica now includes an all-time individual ranking, and events support shared-code QR check-in with a 25 Birre attendance reward. Remaining work: invite the group, collect feedback, enable operational alerts, finish the deferred on-device checks above, and implement the approved Welcome/Recap screens (`docs/FEATURES.md` §9) and shared season-badge component (`docs/DESIGN_SYSTEM.md` §8).

**One-time fairness correction (19 December 2026):** the Creator's November 2026 season (840 Birre, earned before the other members joined) was zeroed with a single audited `admin_adjustment` row, so the all-time standing now matches the active month (15 at the time). Leaderboard logic, other members and the already-issued November badge are unchanged.

**Completed milestone — Phase 2 — identity and the private group — verified on a phone (19 November 2026).** Production runs on Vercel against the hosted Supabase project in Zurich (`eu-central-2`) with custom SMTP; the pgTAP policy suite passes in CI; the database matches the repository. Shared and personal invitations, email binding, revocation, role changes, removal, and re-joining were checked with real accounts.

**Phase 3 — events is complete and verified on a phone (20 November 2026).** List, detail, creation, editing, cancellation, RSVP, and the Home widgets for the next event and recent event proposals run against the real tables. Home's season, Birre, team, and daily-activity widgets also read real data from Phase 4 onward.

**Phase 4 — Play and leaderboard — is implemented.** The scoring foundation is written and applied: an append-only Birre ledger, monthly seasons with dense ranking and end-of-month badges, and weekly team assignment, scoring, and idempotent reward distribution. Classifica, Profilo, and Home read real scores and team data. The shared daily activity now runs end to end for the **Sondaggio** format: a member-submitted poll is drawn per Europe/Zurich day from a no-repeat pool, voting awards 25 Birre with idempotent retries, the plurality earns a 25 Birre bonus at close, and tied leads pay none. Gioca and the Home hero read it. **Sfida del giorno** now runs end to end too: a member proposes a completion task or a numeric result with a 25/50/100 Birre reward, each member sends one completion, and an Administrator reviews it in the Admin panel before the reward is paid. A rejected member can resubmit until close; proof images live in a private bucket and are deleted 30 days after close while the decision stays in history. Team challenges now run end to end: each Zurich week draws one head-to-head and one within-team challenge from member-created pools, and an Administrator reviews all evidence before any points are paid. Members add head-to-head contributions throughout the week instead of one final result; an Administrator approves each contribution, approved values are summed per team, and the larger total wins 200 points at week end (equal totals pay both, no contributions pay none). Within-team challenges keep one team-level completion that pays 200 immediately. The existing finalization then distributes each team's full score to everyone assigned that week. **Bet, Wheel, and Impostor** now run end to end: games are created by members, invitations are accepted or declined with a lazy 24-hour expiry, and the game starts only when no invitation is pending. Stakes and creator-funded prizes move through the append-only ledger with refunds on cancellation, voiding, invalid results, and overdue bets. Bet pools are split proportionally with no house cut; an unrecorded outcome auto-refunds after 24 hours. Wheel draws use trusted randomness. Impostor assigns one private role, keeps votes secret, and reveals roles and the tally after the creator closes voting.

Behaviours confirmed during phone verification:

- A removed member loses app access on the next request and lands on the invite prompt (`/onboarding`) rather than a dedicated "access denied" screen. The unused `/access-denied` page was removed; onboarding covers both first-time and removed-member cases with sign-out and recovery instructions. Decided 23 November 2026.
- Re-joining after removal resets the membership start date, so the member is treated as brand new for monthly Birre and weekly team eligibility (now recorded in `PRODUCT_SPEC.md` and `FEATURES.md`).

Operational facts learned while going live:

- Supabase's built-in email sender cannot reach future members; custom SMTP is mandatory before inviting the group.
- GitHub Actions only runs while the account's billing is in good standing. `npm run verify` is the local equivalent for lint, types, and build; the policy suite needs Docker or CI.
- Supabase's GitHub integration once auto-deployed migrations on push to `main`, independently of CI. It applied `20261119130000` in its broken first form before the workflow reported, and `20261119140000` had to correct it. Auto-deploy is now disabled: push, wait for CI, then `supabase db push`. Applied migrations are immutable, so a deployed mistake gets a new corrective migration.
- The policy suite proved its value immediately: its first run found a `profiles_select` policy that checked only the target's membership, letting any authenticated account read active members' profiles. The fix is `20261119120000_tighten_profiles_select.sql`.

### Agreed so far

- Five primary sections: Home, Play, Events, Ranking, Profile.
- One private group only; no multi-group creation or switching.
- Both administrator-issued individual invitations and shared invitation links; direct invitations are single-use with no expiry, while shared links are reusable with no automatic expiry or use limit.
- The initial Creator is bootstrapped from a server-side `CREATOR_EMAIL` allowlist on first sign-in.
- Onboarding requires a display name; bio and profile photo are optional.
- Three roles: one Creator, Administrators appointed/revoked only by the Creator, and Members. The interface labels them **Mastro Birraio**, **Salsicciaro Maggiore**, and **Bevitore Semplice** while the stored identifiers stay `creator`, `admin`, and `member`.
- Weekly team rewards go to everyone assigned to a team for that week, even if they leave or are removed before distribution.
- Founding group: 8 members, expected to remain stable; membership changes are supported as edge cases rather than a central product flow.
- The group is based in Zurich, so the group timezone is `Europe/Zurich` (changed from `Europe/Rome` on 23 November 2026). The two zones share the same UTC offset and daylight-saving rules, so no stored instant, activity date, or season month moved; `20261123160000_zurich_timezone` renames the calendar helpers and updates `group_settings`.
- New members can access the app immediately and start monthly individual Birre from their membership start date, with no retroactive points; they join the weekly team competition at the next Monday assignment after their membership becomes active.
- Exactly one shared daily activity is drawn randomly per Europe/Zurich calendar day. Photo-date guesses use month/year and award 50 Birre when correct, including for the photo submitter; uploaded images are deleted 30 days after close while results remain in history. Polls award 25 Birre for participation plus a 25 Birre bonus for choosing the leading option; custom daily rewards are chosen from 25, 50, or 100 Birre. Photo and poll entries as well as custom challenges are member-submitted.
- All members can submit photo-date, poll, and custom daily/team pool entries in Play. Entries are tagged by type, drawn uniformly without repetition until that type's pool is exhausted, then reshuffled. Creators may edit/withdraw until first selection and can participate in their own challenge; administrators can remove entries from future draws, including the last eligible entry of a type; that type is then paused until a replacement is submitted. Creators can now edit or withdraw their own entries until the first draw, after which the entry is locked; photo entries are withdrawn and re-submitted. Administrators can withdraw any entry from future draws without changing the referenced activity/week history. A withdrawal is allowed even when it leaves a type with no active entry; that type is skipped by the draw until restored. These rules apply to both the daily and team pools.
- Each Monday 00:00 Europe/Zurich, active members are randomly reshuffled into balanced teams without score balancing. Each Monday–Sunday team week draws one head-to-head team competition and one within-team collaborative challenge. Each is worth 200 team points; within-team points are added when each team completes the challenge. In the head-to-head, members log contributions all week, the Administrator approves them, and the approved values are summed per team: equal positive totals pay both teams 200, and a team with no approved contributions earns no head-to-head points. Decision (5 December 2026): each new head-to-head contribution and each new within-team submission requires a photo proof, while notes are optional.
- Special games: pari-mutuel Bet (winning bettors split the pool proportionally; refunds for ties/invalid outcomes/no winners), Wheel (minimum two participants, creator-optional participation, prize of 1–100 new Birre credited to the winner with a spinning-wheel reveal), Impostor (minimum four players, one random impostor, majority group vote; creator-funded prize capped at 100 Birre), and Babbo Natale segreto (Secret Santa). Secret Santa uses a draw made outside the app: each participant privately registers their assigned recipient, the server locks the one-to-one assignment, guesses stay secret, and the creator explicitly ends the game to reveal results and credit 50 newly created Birre to each correct guesser. Games start after invite acceptance; declined invites can be revised and unanswered invites expire after 24 hours. There is no participant cap beyond active membership and no product minimum for Secret Santa. An Administrator can void a started game; cancellations return escrow and reserved prizes, while Secret Santa cancellation moves no Birre. Intesa vincente needs at least three players and no teams: each player guesses once in a server-shuffled order with a distinct word from a built-in Italian list, the other players describe outside the app, a 60-second turn gives +1/−1/0 from the guesser's button (timeout is a pass), and tied top scorers split a 1–100 Birre prize in newly credited Birre, paid even when all scores are zero or negative; cancellation and voiding move no Birre. Confessionale degli Ubriachi adds anonymous, immediately published confessions with one guess per other member, an immediate correct/wrong answer that never names the author on a mistake, 25 newly credited Birre per correct guesser, author visibility limited to the author and correct guessers, and a seven-day automatic close with optional early close by the author.
- Monthly ranking ties display the same dense-ranking position with no opt-out. The all-time ranking added on 24 November 2026 uses the same dense rule and sums every active member's full Birre ledger, including the current season. Events use RSVP plus a shared-code QR check-in that pays 25 Birre once per member and 10 Birre to the organizer per participant while the event runs (decided 24 November 2026); photos, discussion, budgets, and push notifications are deferred, while group polls live in Play. Season badges stay in the MVP; further levels and achievements are deferred.
- The MVP includes the agreed core game features, private Birre history, monthly rankings and season badges, weekly team results, and basic event RSVP.
- Supabase, Supabase Auth email magic links, PostgreSQL, Supabase Storage, Supabase Realtime, Vercel, Zurich (Switzerland) database region, Next.js Server Actions/Route Handlers, and Supabase Cron are approved core architecture decisions. Cron is configured: `run_due_maintenance()` runs every 30 seconds, handling invite expiry, overdue bet refunds, activity closing, team-week finalization, and season closing; a daily job prunes run history. Image deletion still needs the Storage API and remains lazy in the app, with the load-time calls kept as a safety net. All game and scoring tables are published for Realtime with RLS filtering (owner-scoped rows reach only their owner), open tabs refresh through the normal server-rendered path after a 400 ms debounce, and mobile also refreshes on focus and visibility change. App compute should be configured near Zurich where available; applicable privacy/legal requirements still need review.
- The existing design system is the MVP visual baseline; the current app logo and install icons live in `public/` and may still be refined through review.
- Daily activity labels are Foto del giorno, Sondaggio, and Sfida del giorno. Select daily formats uniformly among types with eligible entries, then select an entry uniformly within the chosen type. All five pools (poll, photo, custom daily, head-to-head, within-team) were seeded on 23 November 2026.
- MVP custom challenges use a numeric result with unit and target or a clearly defined completion task. Evidence is an in-app measurable result or text/photo proof reviewed by an Administrator; no GPS requirement.
- Bet requires at least one distinct bettor other than the creator; refund all stakes if fewer bet by closing. The creator may also wager, under the same balance and one-wager rules as other members (decided 23 November 2026, minimum changed 26 November 2026). Impostor discussion happens outside the app; players cast one secret in-app vote each.
- The Creator and Administrators can add or subtract any non-zero whole number of Birre for any active member, including themselves, from the Admin area. The change is written as an `admin_adjustment` row in the member's private ledger with the administrator recorded and an optional note; amounts are limited to the ledger's ±1,000,000 range.
- Use Birre consistently as the reward name. In numeric UI, show the amount followed by the beer-glass symbol (`25 🍺`) instead of writing the word after the number; team standings use the same symbol rather than "punti".
- Monthly individual seasons and weekly randomly assigned team competitions, with the agreed score distribution rules in the product specification.
- Equal monthly Birre totals share the same final ranking position, using dense ranking with no skipped positions (e.g. 1st, 2nd, 2nd, 3rd); every member receives a permanent end-of-season badge with their position and season month/year.
- A tie in the weekly team competition does not change rewards: both teams receive their full accumulated points.
- Decision (27 November 2026): on a cold start, after the branded splash and before the main app, show a weekly recap (finalized week's winner plus the new team assignments) and, after a closed monthly season, a season finale (final individual ranking plus permanent badges recorded in `season_badges`). There is no season team ranking. When both are pending, show the weekly recap first and the season finale after **Continua**, then enter the app. Each screen is recorded as viewed per member and period in a database table, so it never reappears. The cold-start gate and the shared screen shell are modular for future recap types. See `docs/FEATURES.md` §9 and `docs/DESIGN_SYSTEM.md` §8.
- Permanent season badges become one reusable collectible medallion component derived from `season_badges` (position, month, Birre): tiered gold/silver/bronze/wood treatments and the existing month motifs, never new stored achievements. See `docs/DESIGN_SYSTEM.md` §8.
- Decision (30 November 2026): the daily **Ruota della Fortuna** uses the **monthly season score** as its balance (not the all-time ledger total), allows negative balances, rounds x0.5 to the nearest integer (51 → 26), and is reachable only from the Home widget. Its cooldown is exactly 24 hours from the spin, with no midnight reset; the wheel's ten outcomes, probabilities, result and ledger row are server-owned. It is distinct from the multiplayer Wheel special game. See `docs/PRODUCT_SPEC.md` §7.8 and `docs/FEATURES.md` §11.
- Decision (30 November 2026): **daily participation streaks** are a group-visible statistic, labelled **Serie attuale** and **Serie record** on the inspectable profile and on the owner's Profilo card. Any official action in a daily activity counts (poll vote, photo guess, challenge submission including pending/rejected, meme submission or vote); days with no drawn activity are skipped, days with an activity and no participation break the run, and today's open activity is not counted as missed. Streaks are derived from existing participation history, so no backfill is needed, and a removed/re-invited member starts fresh. Every fifth consecutive day pays 50 new Birre as a `streak_bonus` ledger row keyed to the activity, credited on participation with the animation firing immediately and no retroactive payments. Streaks never penalize inactivity. See `docs/PRODUCT_SPEC.md` §7.7 and `docs/FEATURES.md` §4.
- Decision (2 December 2026): **Cronache di Birre** is a weekly journal generated every Monday at 12:00 Europe/Zurich for the week just ended; the first journal covers 30 November – 6 December 2026 even if partial, with no backfill. A journal card in the Home shortcut row below the heading opens `/cronache`; journals are published by Creator/Administrators after review. Generation falls back to a labelled local demo when credentials are absent; an OpenAI-compatible adapter and the Monday HTTP job become active when `CRONACHE_AI_BASE_URL`, `CRONACHE_AI_API_KEY`, `CRONACHE_AI_MODEL` and `CRONACHE_CRON_SECRET` are set together, and past demo journals are removed in a confirmed cleanup at that point. Groq Cloud with `openai/gpt-oss-120b` is configured as the current provider. Sharp, provocative banter is allowed in Cronache only. Decision (4 December 2026): the AI payload is an explicit privacy exception that may include full ledger notes, individual votes, confession authors, secret game roles/assignments, member tags and bios, plus the previous week's published journal; emails, auth ids and account settings remain excluded. Groq Cloud is now configured as the provider. See `docs/PRODUCT_SPEC.md` §5 and §7.9, `docs/FEATURES.md` §12 and `docs/PRIVACY.md`.
- Decision (4 December 2026): the in-app privacy notice mentions the AI provider only generically, without retention claims or ZDR details. A hidden control at the end of `/privacy` records an optional **promotion request** to become Salsicciaro Maggiore; only submitted requests are stored and only Creator/Administrators can read or dismiss them. This makes the easter egg reveal who read that far, without logging ordinary visits, and never changes roles automatically. See `docs/PRIVACY.md` and `docs/FEATURES.md` §5.
- Decision (7 December 2026): **Bacheca delle Memorie** is a permanent, group-visible photo board at `/bacheca`, opened from Home without a sixth navigation section. Members upload photos with month/year and optional caption; closed Foto del giorno photos join automatically with their revealed date and are exempt from the 30-day image deletion. Any active member can save one photo to their camera roll; this is a clarified exception to the no-export decision, not a structured data export. Only the uploader or an Administrator can delete photos. Rich media albums and event photos remain deferred. See `docs/PRODUCT_SPEC.md` §7.10 and `docs/FEATURES.md` §13.

### Still to do in Phase 0

- Review the new Next.js app on a phone and refine design tokens and flows before connecting live data.
- Monitoring is manual on the current plans: Supabase Reports/Advisors/Logs and Vercel deployments/runtime logs. Supabase has no threshold-alert editor and Vercel alerts require Pro, so no automatic alerting is configured. Details are in `docs/OPERATIONS.md`. The Zurich region does not decide legal compliance.
- Operational defaults are confirmed in `docs/ARCHITECTURE.md` §9 (Free tier accepted, logical dumps before risky changes, platform built-in monitoring).
- Create GitHub Issues for implementation tasks once the MVP is sufficiently defined.

Keep the first app phase focused on the approved screens and shell. Connect real accounts, private group data, scoring, and payouts only through the approved server/database rules. When a product decision is confirmed, update the relevant docs and keep this roadmap's summary current.
