# Birrevision — implementation record

**Status:** implemented and verified locally (2026-12-22). On-device group QA and hosted migration deployment remain outstanding.

## 1. Architecture decisions

- **No second backend.** Birrevision reuses Next.js 16 App Router, Supabase Auth/Postgres/RLS/Realtime, the existing `special_games`/`game_participants` foundation, the append-only `point_transactions` ledger and the Birre Calde design system.
- **Server-authoritative state machine.** Every mutation is a `SECURITY DEFINER` RPC in `public` with `set search_path = ''`, wrapped by thin `"use server"` actions. Clients never submit correct answers, scores, timestamps, host assignments or rewards.
- **Deadline-driven transitions, cron only as fallback.** `birrevision_rounds.start_at` and `reveal_at` are stored by the server. Connected clients arm countdowns from a synchronized server clock and call `birrevision_advance_if_due()` at each deadline; `birrevision_sync()` and `run_due_maintenance()` recover missed transitions. `birrevision_round_events(round_id, kind)` makes transitions idempotent. Supabase Realtime publishes state tables as a wake-up signal only.
- **Deterministic host election.** Heartbeats (15 s client interval, configurable 10–120 s per room) drive `private.birrevision_elect_host()` under a per-game advisory lock with a compare-and-swap on `host_id`. Election never alters round timestamps, answers or scoring. When nobody is connected, an open lobby is cancelled and a live room is paused after voiding the unheard round; a replacement round is scheduled on resume.
- **In-match Salsicce 🌭 only.** Quiz points are Salsicce, named "salsicce" everywhere. Only winner(s) convert at the snapshotted 100:1 rate (`1.000 🌭 = 10 🍺`), capped at **100 🍺 per Zurich day** for `birrevision_conversion` using the existing Birre Up! per-reason daily-sum pattern. Cancelled, voided, abandoned and paused games pay nothing.
- **Code-free lobby join.** Active members discover open rooms through `birrevision_open_lobbies()` and join with `birrevision_join_room()` directly from `/play/birrevision`; the room-code column remains in the database for compatibility but is not used by the UI.
- **Replaceable audio provider.** `private.birrevision_clip_url(song_id)` resolves a song to its browser URL. The dev provider serves original public-domain WAV clips; the temporary Deezer provider stores only an opaque `deezer:<track_id>` reference and exposes `/api/birrevision/clip/<song_id>`. Because Deezer's preview URLs are signed and expire after about an hour, the authenticated endpoint resolves a **fresh** 30 s preview from `https://api.deezer.com/track/<id>` and returns it with `Cache-Control: no-store, private`; the browser fetches audio **directly from Deezer's CORS-enabled CDN** to avoid serverless streaming lag. No full-track URL or credential reaches the browser and no audio is cached locally. User-gesture AudioContext unlocking is handled in the game screen.

## 2. Migrations and security

| Migration | Purpose |
|---|---|
| `20261221090000_birrevision_kinds.sql` | Adds `birrevision` to `game_kind` and `birrevision_conversion` to `point_reason` (separate transaction for PostgreSQL enum rules) |
| `20261221100000_birrevision_foundation.sql` | Enums, tables, RLS, grants, Realtime publication, 10 categories, 12 dev songs, helpers, read models and lobby RPCs |
| `20261221110000_birrevision_rounds.sql` | Round scheduling, scoring, idempotent transitions, answer submission, `birrevision_advance_if_due`, `birrevision_sync` |
| `20261221120000_birrevision_rewards.sql` | Host election, pause/resume, winners, conversion with daily cap, leaderboard, fallback sweep in `run_due_maintenance()` |
| `20261222090000_birrevision_playability.sql` | Millisecond/microsecond deadline tolerance, `birrevision_open_lobbies()`, `birrevision_join_room()` |
| `20261222100000_birrevision_controls.sql` | Host cancellation, player leave during a match, 30-second dev clips |
| `20261222110000_birrevision_hide_history.sql` | Show only active rooms in the member game list |
| `20261222120000_birrevision_deezer_provider.sql` | Private `provider_url` column, `deezer:` proxy path hook, `get_state()` wiring |
| `20261222130000_birrevision_scoring_and_reveal.sql` | Artist-only scoring (+ speed bonus), `artistOnly` rule, 5 s inter-round reveal hold |

Tables: `birrevision_games`, `birrevision_players`, `birrevision_categories`, `birrevision_songs`, `birrevision_rounds`, `birrevision_answers`, `birrevision_round_events`, `birrevision_events`, `birrevision_rewards`.

Security:
- **No client grants** on `birrevision_songs` (hidden answers), `birrevision_answers` (guesses), `birrevision_round_events` (idempotency) or `birrevision_rewards` (ledger links).
- `birrevision_games`, `birrevision_players`, `birrevision_rounds`, `birrevision_events` are SELECT-only for authenticated, gated by `private.birrevision_is_player()` and `private.is_active_member()`, and published to Realtime.
- Unrevealed titles/artists appear only in `birrevision_get_state()` for rounds whose status is `revealed`; rounds are client-readable without song names.

## 3. Code layout

```text
src/lib/birrevision/            types, parse, server data loaders, server actions
src/lib/birrevision/audio/      provider interface, clock sync, Web Audio player, diagnostics
src/app/api/birrevision/time/   server-time probe for clock offset estimation
src/components/birrevision/     home, lobby, game shell, action form
src/app/(main)/play/birrevision/            home route
src/app/(main)/play/birrevision/[gameId]/   lobby/game/results route
scripts/generate-birrevision-audio.mjs      generates the 12 public-domain dev WAV clips
public/birrevision/audio/                   generated clips + CC0 dedication
supabase/tests/birrevision.test.sql         69 pgTAP assertions
e2e/scenarios/birrevision.spec.ts           4 multi-client deep browser/RPC scenarios
```

Integration points: `FormatMotif` (`birrevision`), `globals.css` (`.brv-*`, `.motif-birrevision`), `LiveRefresh`, `revalidatePlay()`, `special-games.tsx` creation card, `database.types.ts`, `scoring/format.ts`, `.env.example`.

## 4. Environment and external services

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_BIRREVISION_AUDIO_PROVIDER` | `deezer` or `dev` (default); selects the provider behaviour |
| `NEXT_PUBLIC_BIRREVISION_DEBUG` | Set to `1` to show the audio diagnostics panel and `console.table` export |

No credentials are required for either provider: the dev provider serves static WAV clips, and the temporary Deezer provider uses public 30 s preview URLs through the authenticated proxy (which reads them with the existing server-only `SUPABASE_SECRET_KEY`). Deezer previews are for private development/testing only — using them for an independent quiz may not be permitted by Deezer's terms. A licensed production provider needs server-side credentials and a replacement for `private.birrevision_clip_url()` returning short-lived signed URLs.

## 5. Populating the catalogue

1. **Temporary Deezer dev catalogue:** run `node scripts/import-birrevision-deezer.mjs` with `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`. It resolves a curated list of ~66 Italian songs across all ten categories via Deezer's public search, imports those with working 30 s previews (currently 54 active unique tracks), skips the rest, and deactivates the synthesized dev rows. Re-run anytime to refresh preview URLs.
2. **Original dev clips:** run `node scripts/generate-birrevision-audio.mjs` to regenerate the twelve public-domain 30-second WAV clips in `public/birrevision/audio/`.
3. **Licensed production catalogue:** replace rows in `public.birrevision_songs` with licensed song titles, artists, categories, optional `title_aliases`/`artist_aliases`, `clip_path`, `clip_offset_seconds` and `clip_duration_seconds`. Never edit applied migrations; insert via an authenticated admin workflow or a new versioned migration. Album artwork (`artwork_path`) is supported in the schema.

## 6. Tests executed

- `supabase db reset` — all 95 migrations applied cleanly.
- `supabase test db` — **PASS**, 34 files, 1,059 assertions (105 new Birrevision assertions).
- `npm run lint`, `npm run typecheck`, `npm run build` — clean; all three new routes emitted as dynamic.
- `node scripts/import-birrevision-deezer.mjs` — **57 imported (54 active unique tracks), 9 skipped**, dev clips deactivated.
- `npx playwright test --project=deep e2e/scenarios/birrevision.spec.ts` — **9 passed**: two clients receive the same scheduled clip/deadline, duplicate transitions harmless, missed realtime event recovery, host disconnection during playback and total-disconnect pause, player leave and host cancel, final-results song reveal, top back link, code-free lobby join, clip resolver authorization and direct CDN playback, two browser clients scheduling the same 30-second clip window.
- `npx playwright test --project=deep e2e/scenarios/birropoly.spec.ts` — **7 passed** (non-regression).
- `npm run test:e2e` — **35 passed** (smoke suite).

## 7. Known limitations and follow-up

- The Deezer preview catalogue is for private development/testing only and depends on Deezer's public preview availability; 9 curated songs had no matching preview and were skipped. A licensed provider/catalogue is required for production. The default `p_min_players` is **1** for solo testing and should be raised to **2** when the game launches (pass `p_min_players => 2` in `birrevision_create` or change its default in a new migration).
- Audio synchronization uses Web Audio scheduling plus drift correction; it is **not sample-perfect**. Device/Bluetooth output latency cannot be corrected, and browsers do not always expose the true audible start time. Diagnostics make these metrics visible under `NEXT_PUBLIC_BIRREVISION_DEBUG=1`.
- Realtime delivery is not guaranteed. Deadline timers, `birrevision_sync` and the 30 s cron fallback cover missed events; a backgrounded mobile tab may react late.
- A room whose host never sends a heartbeat keeps its host role until another connected player's heartbeat triggers election (same pattern as Birropoly).
- No album artwork and no dedicated "play again" room cloning yet — "Gioca ancora" returns to `/play/birrevision`.
- Hosted migration deployment and on-device phone QA remain outstanding.
