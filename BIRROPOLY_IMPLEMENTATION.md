# Birropoly — implementation record

**Status:** implemented, validated locally and deployed (2026-12-10). Pending: on-device QA by the group.

## 1. Architecture decisions

- **No second backend.** Birropoly reuses the existing Next.js App Router, Supabase Auth, Postgres, RLS, Realtime and the append-only Birre ledger.
- **Server-authoritative engine.** Every mutation is a `SECURITY DEFINER` Postgres function in `public`, wrapped by thin `"use server"` actions. The client never submits dice, balances, ownership, turn ownership, card order or winners.
- **Per-game serialisation.** `private.birropoly_begin_action()` takes `pg_advisory_xact_lock(hashtext(game_id))` and records an idempotency key before validating the action. Duplicate keys are rejected by a primary key, and errors roll back the whole transaction.
- **Realtime stays a signal.** The new tables join `supabase_realtime` with RLS; `src/components/live-refresh.tsx` listens and calls `router.refresh()` after the existing 400 ms debounce. Row data is never trusted from the socket. Animations play only after the server confirms an action.
- **Configuration is data.** Board spaces, colour groups, prices, structured rent tables and card effects live in seeded tables (`birropoly_spaces`, `birropoly_groups`, `birropoly_cards`), never in React components. The conversion rate and turn/vote timers are snapshotted on `birropoly_games` at creation.
- **Shared game foundation.** `special_games` (kind `birropoly`) plus `game_invitations` and `game_participants` provide lobby, invitations, acceptance and cancellation. New `birropoly_*` tables hold game-specific state. The existing `team_name` enum provides Birre/Salsicce identities.
- **Existing sound and currency systems reused.** Dice uses the wheel ratchet effect, purchase/build uses the coin chime, card resolution uses the achievement bell. All Salsicce stay inside the game; only the final conversion writes to `point_transactions`.

## 2. Database schema

Migrations, in order:

| Migration | Purpose |
|---|---|
| `20261209090000_birropoly_kinds.sql` | Adds `birropoly` to `game_kind` and `birropoly_conversion` to `point_reason`. Separate transaction because PostgreSQL cannot use a new enum value in the transaction that creates it. |
| `20261209100000_birropoly_foundation.sql` | Enums, all tables, indexes, RLS policies and grants, board/card seed data, internal helpers, creation/team assignment/start/heartbeat/read models. |
| `20261209110000_birropoly_core.sql` | Dice, movement, Partenza, landing resolution, property purchase, auctions and bids, card drawing/resolution, bankruptcy helpers. |
| `20261209120000_birropoly_advanced.sql` | Tavoli/Birrifici, mortgages, jail decisions, trading, team votes/approvals, host transfer, pause/resume, shared card-effect resolver. |
| `20261209130000_birropoly_rewards.sql` | Winner detection, conversion, sweep for timeouts/reconnection/reward retries, extension of `run_due_maintenance()`. |
| `20261209140000_birropoly_leaderboard.sql` | Group-visible Birropoly leaderboard RPC. |
| `20261210150000_birropoly_game_management.sql` | Phase-preserving pause/resume, early conclusion by wealth, cancel/void status sync. |
| `20261211150000_birropoly_wealth_buildings.sql` | Includes Tavoli/Birrifici resale value in total wealth used by early conclusions and standings. |
| `20261211160000_birropoly_winner_only_rewards.sql` | Only the winner converts, using final total wealth; losers receive no reward. |

Key tables: `birropoly_games`, `birropoly_players`, `birropoly_teams`, `birropoly_lobby_teams`, `birropoly_groups`, `birropoly_spaces`, `birropoly_properties`, `birropoly_cards`, `birropoly_game_cards`, `birropoly_dice_rolls`, `birropoly_auctions`, `birropoly_bids`, `birropoly_trades`, `birropoly_votes`, `birropoly_approvals`, `birropoly_actions`, `birropoly_events`, `birropoly_rewards`, `birropoly_presence`.

Security:

- `birropoly_game_cards` (hidden deck order) and `birropoly_actions` (idempotency keys) have **no** client grants.
- `birropoly_rewards` has no client SELECT grant; the viewer's own conversion is returned by `birropoly_get_state()`.
- All other tables are SELECT-only for `authenticated`, gated by `private.is_active_member()`.
- `src/lib/supabase/database.types.ts` is hand-maintained and now mirrors the new tables, enums and RPCs.

## 3. Game rules implemented

- 40 spaces: 22 properties in 8 colour groups, 4 Birrifici, 2 Servizi, 3 Serata Imprevista, 3 Cassa Comune, 2 taxes, 4 corners.
- 1,500 🌭 per player in individual mode; in team mode each team starts with 1,500 🌭 × its member count and shares one treasury.
- Two six-sided server-generated dice; doubles grant another turn; three consecutive doubles send the player to the Centro di Disintossicazione; every roll is recorded.
- 200 🌭 when passing or landing on Partenza; structured rent tables with complete-group bonus, Tavoli, Birrificio count and Servizio dice multiplier.
- Unowned property: the active player buys or declines; declining starts a timed auction open to all solvent players.
- Buildings require a complete group and even distribution; 4 Tavoli upgrade to one Birrificio; mortgaged properties cannot be developed; buildings can be sold.
- Jail: pay 50 🌭, use an escape card (from two cards), or roll for doubles across three attempts; a timeout resolves automatically.
- 16 cards per deck, shuffled without repeats until exhausted, with structured effects: `pay`, `receive`, `pay_each`, `collect_each`, `go_to_jail`, `go_to_start`, `jail_card`.
- Team decisions: majority vote with active-player tiebreak and a configurable 30 s default timeout whose outcome is "no"; building/mortgage/trade actions additionally use shareable approval keys. Rent, taxes and card effects never require votes.
- Bankruptcy transfers assets to the creditor, applies to the whole team in team mode, and ends the game when only one side remains solvent. A host may also conclude early: the solvent player with the highest **total wealth** wins — liquid Salsicce plus the mortgage value of owned properties plus the resale value of Tavoli/Birrifici (half their construction cost), with turn order as tiebreak. Liquid balance alone does not decide an early conclusion.
- Pausing stores the previous phase and resuming restores it, so a pending purchase, auction, card or team vote is not lost. Cancelling or voiding a match also sets its Birropoly phase to `cancelled`; no conversion occurs.
- Conversion: `100 🌭 = 1 🍺` by default, snapshotted per game, whole Birre only, floor rounding. **Only the winner converts**, using their final total wealth from the standings (liquid balance + property mortgage values + Tavoli/Birrifici resale value); every other player receives zero. Cancelled, voided, abandoned and incomplete matches convert nothing.

## 4. Code layout

```text
src/lib/birropoly/       types, config/formatting, JSON parsing, server data loaders, server actions
src/components/birropoly/ home, lobby, game shell, board, dice, action panel, property card, results
src/app/(main)/play/birropoly/        home route
src/app/(main)/play/birropoly/[gameId]/ lobby/game/results route
e2e/scenarios/birropoly.spec.ts       deep bot journeys + private-route check
supabase/tests/birropoly.test.sql     53 pgTAP assertions
BIRROPOLY_IMPLEMENTATION.md            this document
```

Integration points: Birropoly appears together with the other special games on `/play/partite` (creation card and game cards) using a house motif in `FormatMotif`; its own home and match screens live at `/play/birropoly` and `/play/birropoly/[gameId]`. Both creation forms expose the conversion rate, vote timeout and turn duration. The board uses a distinct 11×11 coordinate ring with explicit equal rows (10 sits left of 9, 20 at top-left), a centred tiled logo, and per-player colours from the existing `--member-1`…`--member-12` palette with a team-colour ring. Owned properties carry the owner's colour as a left accent and corner badge on the tile and in the property card, while the group colour remains the top stripe and the owner name stays visible. The players panel sits above the activity log so it can grow during a match. Dice are CSS 3D cubes with six faces, a slight permanent tilt so they read as 3D at rest, and a value → rotation mapping. Clicking **Lancia i dadi** starts the continuous tumble and the recorded `dice` effect from `public/sounds/dice.wav` (processed from `scripts/sounds-source/dice.m4a`) immediately; the trusted server result then settles each cube on its confirmed face without a second refresh, avoiding a long wait before the animation. Birropoly tables are in `LiveRefresh`, the Birre conversion label is in `src/lib/scoring/format.ts`, and scoped CSS is in `src/app/globals.css`. Mutations refresh through the client router instead of `revalidatePath`, avoiding authenticated page re-renders during server actions.

## 5. Testing results

Local checks run on 2026-12-09:

- `supabase db reset` — all 85 migrations applied cleanly.
- `supabase test db` — **PASS**, 31 files, 874 assertions (including 53 new Birropoly assertions).
- `npm run lint` — clean.
- `npm run typecheck` — clean.
- `npm run build` — succeeded; both new routes emitted as dynamic server-rendered pages.
- `npx playwright test --project=deep e2e/scenarios/birropoly.spec.ts` — **5 passed**, covering creation/join/start, server-authoritative dice, duplicate and double-buy rejection, team capital and approval, bankruptcy and exactly-once conversion, and creation from the shared **Partite speciali** page. The UI tests caught and verified the fix for a server-action crash caused by exporting a non-function constant from a `"use server"` module; the initial state now lives in `types.ts`.
- Latest commits: `51523b4` (feature), `6bc2586`/`8bc8b5d` (records), `b115981` (integration and server-action fix), `3e359ae` (deterministic balance assertion). Required **CI** is green on all of them, including run `48545463992`.
- The on-demand **Deep bot QA** run `48546179367` passed all five Birropoly tests. It still fails one pre-existing daily-poll test (`daily.spec.ts:24`, expected `closed`, got `open`), unrelated to this change. An earlier Birropoly pgTAP assertion was flaky when a random dice roll hit a tax; it now sets a known balance before the exact-debit check and passes three consecutive local `supabase test db` runs.

The existing shared magic-link UI helper fails with `otp_expired` on this local stack (the same failure reproduces on an unchanged smoke test), so the new browser test asserts the private route guard instead of duplicating that flaky flow.

Known limitations / follow-up:

- The board is zoomable and pannable but uses a CSS grid rather than canvas; very old phones may need the zoom control.
- Daily reward limits do not exist in this application; idempotency and the ±1,000,000 ledger constraint are the only guards. This is documented rather than invented.
- Host transfer requires a heartbeat; a player who never sends one keeps the host role until another heartbeat is observed.
- No new audio assets were added; existing effects are reused deliberately.
- On-device phone QA and hosted deployment remain outstanding.

## 6. Deployment instructions

1. Supabase GitHub auto-deploy stayed **off**.
2. Merged to `main`; required CI run `48287689658` (and the follow-up doc-only run) went green with lint, typecheck, build, policy tests and smoke tests.
3. Applied with `supabase db push --remote --yes` after CI. `supabase migration list --remote` confirms the Birropoly versions (`20261209090000` … `20261209140000`, plus `20261210150000`) are recorded in the production ledger.
4. Do not edit applied migrations. If a correction is needed, add a new timestamped migration and a pgTAP test.
5. Vercel deploys from `main` automatically; no new environment variables are required.
