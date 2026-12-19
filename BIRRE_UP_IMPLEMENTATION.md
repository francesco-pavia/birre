# Birre Up! — implementation record

**Status:** Phase 5 implemented (19 December 2026). The Solo game spans all five continuous zones with checkpoints and zone-specific hazards, follows the global sound settings, and saves server-validated results, personal records, rewards and a single leaderboard. The second mode is **A Squadre**, an open team match between the current weekly Birre and Salsicce teams, chained with 2.5 m Rapier rope joints. There are no power-ups by decision.

## Product decisions (product owner, 15 December 2026)

1. **Salsicce:** collected 🌭 are a private in-run score. Only the **winning A Squadre team** converts them to Birre, at a server-defined rate (proposed `10 🌭 = 1 🍺`, integer floor), inside the daily Birre cap. No global Salsicce wallet is introduced.
2. **A Squadre (19 December 2026):** the second mode replaces Race entirely. It uses open rooms that any eligible member can join from a list without a code, with ready toggles, host-selected duration (5/10/15/20 min) and countdown. The room code is internal only. Teams are the current weekly Birre/Salsicce assignments; members without a weekly assignment cannot join. Chain length is 2.5 m; a falling player is caught by the rope and auto-rescued to a teammate after 2 seconds. The winning team is the first to the Paradiso portal or, at expiry, the team with the highest single-member altitude.
3. **Reward caps (approved):** Solo `+5 🍺` per zone completed per 24 h (max `25/day`), `+10 🍺` for a new personal record (max `1/day`); A Squadre `+15 🍺` per winner and `+5 🍺` per loser, max `2` rewarded matches and `30 🍺/day`. Minimum run duration, altitude-vs-time bounds, per-run idempotency and administrator void apply. All amounts are enforced in trusted server code; the client never submits an amount.
4. **Prototype scope:** Solo mode, procedurally generated zones, desktop and mobile controls. Phase 2 shipped one zone and three platform types; Phase 3 completed all five zones with checkpoints and hazards.
5. **No power-ups (17 December 2026):** Birre Up! does not include temporary speed boosts, higher jumps, fall protection or movement assistance. The challenge stays purely skill-based.

## What is implemented now

- A real-time 3D scene rendered with React Three Fiber and Rapier physics: low-poly procedural rooftops, a spiral climb, parapets, a floating beer-stein summit marker, and floating salsicce. GLATTBRONX is a poor rural outskirts with dusty ground, rusty shacks with corrugated roofs, broken walls, fences, barrels, hay bales and water tanks.
- **LETTEN** adds the Limmat swimming area: a visual river below the climb, wooden rafts, slippery wet surfaces, floating buoy hazards, diving boards, rocks and reeds, plus a `SPLASH!` overlay when falling into the water resets the player to the latest checkpoint.
- **PARADISO finale**: a castle courtyard sits just beyond the final platform, with a battlemented wall and two large white doors that swing open as the player approaches. A `Im Talacher 43` sign is mounted on a post in front of the doors, raised clear of the courtyard floor. Walking through the doors ends the run and shows the attached angel image with the `betta_complimenti.wav` cue; reaching the final platform alone does not finish it. `betta_sveglia.mp3` plays at 1% of Paradiso and `Betta_capocchia.wav` at 50%; the recorded cues are fetched on demand and follow the global sound settings.
- **A Squadre** adds open team matches, weekly-team assignment, host-set duration and countdown, local player physics with Realtime position proxies, 2.5 m `useRopeJoint` chains with visible links and chain-catch rescue, and server-owned winner/reward finalisation.
- **Solo results are server-owned**: `submit_birre_up_run` validates bounds and the altitude/duration ratio, derives completed zones, stores one run per client run id, awards `birre_up_zone` and `birre_up_record` through the existing ledger with the approved daily caps, and exposes a dense-ranked `birre_up_leaderboard` on the Birre Up! subpage only. It lists the maximum altitude and the minimum time spent reaching it; there is no separate records panel and no Birre Up! panel on Classifica. The HUD results screen shows the saved result and any error.
- **OKTOBERFEST** adds giant beer mugs, sausages, beer tents, rotating stages, foam platforms and rolling keg hazards. **PARADISO** adds golden floating islands, clouds, temple columns, moving cloud platforms and a brighter sky. Each zone has entry/upper checkpoints and its own fog colour.
- The zone-entry fade also plays on spawn for GLATTBRONX, so the first zone is announced like any later one. Game audio is unlocked on the first key press or pointer gesture, so cues work immediately instead of needing a mute-toggle cycle.
- **ZÜRICH HB** continues the climb above GLATTBRONX: station walls with columns and windows, arched hall ribs, a working clock face with ticks and hands, a departure board, rails with sleepers, platform canopies, departure signs, moving walkways, escalating platform types (rotating, collapsing, slippery), four windowed train hazards and checkpoints at the zone entry and upper section. Falling or touching a train respawns at the latest checkpoint; the HUD shows the active zone and per-zone progress, and the sky/fog tint shifts when a new zone is entered. All detail is procedural geometry with no new dependency or downloaded asset.
- Character controller with WASD, sprint, air control, jump, grounded raycast, collision, falling and respawn at the start. Bouncy platforms keep their energetic `1.15` restitution, but upward speed is capped at the normal jump speed and recorded altitude is capped at the level ceiling, so bouncing in place cannot climb forever. Hold-to-move and jump/sprint on desktop; a virtual joystick and action buttons on touch devices (sprint uses ⚡). The player is a low-poly **walking beer stein** with a foam head that squashes on landing, swinging legs and a handle-arm, chosen from three concept models rendered in the real engine.
- Third-person orbit camera with pointer drag, wheel zoom, smooth following and a geometry clip guard. Adaptive render quality (DPR, shadows, antialias) based on input device and hardware hints.
- HUD with current/max altitude, timer, salsicce, falls, zone progress and completion feedback; pause menu and results screen. Personal records are stored server-side and reported by `submit_birre_up_run`; the HUD's `Record` figure is the current run's maximum altitude. Synthesised Web Audio cues follow the shared **Effetti sonori** toggle and volume; contextual sounds cover jump, landing, bouncy platforms, collectibles, falling, water splash and zone entry. The HUD speaker button toggles the same global setting.
- Italian copy throughout, use of existing design tokens, `FormatMotif` motif `birre_up`, a launch card on `/play/partite` and a dedicated route at `/play/birre-up`.
- Graceful fallback when WebGL is unavailable.

## Module map

| Concern | Location |
|---|---|
| Pure config and tuning | `src/lib/birre-up/config.ts` |
| Shared types | `src/lib/birre-up/types.ts` |
| Procedural level generation | `src/lib/birre-up/level.ts` |
| Server data and actions | `src/lib/birre-up/data.ts`, `src/lib/birre-up/actions.ts` |
| Synthesised audio | `src/lib/birre-up/audio.ts` |
| Scene, engine loop | `src/components/birre-up/engine/` |
| HUD, touch controls, overlays | `src/components/birre-up/` |
| Home and mode selection | `src/components/birre-up/birre-up-home.tsx` |

The canvas is loaded with a client-only `next/dynamic` import (`ssr: false`) so Three.js and Rapier never reach the server bundle. Mutable frame state lives in refs and is never stored in React state; HUD snapshots are throttled to roughly 8 Hz.

## Verification performed

- `npm run typecheck`, `npm run lint`, `npm run build` — all green.
- Desktop browser: scene rendered, keyboard movement, jump, fall/respawn, pause, results and local storage verified; no console errors.
- Playwright mobile emulation (iPhone 13): canvas, joystick and jump button visible; touch jump changed altitude; no page errors.

## Not yet implemented

- Real-device testing of A Squadre chain feel and Realtime latency with several simultaneous phones.
- Real-device battery/FPS and audio-latency measurements.
- Administration can void a Birre Up! A Squadre match. Other special games have `void_game` and this schema has a `cancelled` status, but there is no Birre Up! void RPC or admin action yet. Reversing an incorrect payout currently needs a manual admin balance adjustment, which does not mark the match as annulled. A void needs a product decision on whether awarded Birre are reversed and whether the daily cap and two-rewarded-match counter are released.

## Known limitations

- Three.js 0.187 emits deprecation warnings (Clock and shadow map) through React Three Fiber; they are non-fatal and will be revisited when the renderer is upgraded.
- `npm audit` still reports two dev-only transitive advisories (`cross-spawn` via ESLint, `minimatch` via typescript-eslint); they predate this feature and were not changed here.
