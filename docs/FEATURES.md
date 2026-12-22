# Feature catalogue

**Status:** Product scope and core rules approved; detailed acceptance criteria remain open
This document describes intended behavior at a product level. Detailed acceptance criteria belong in individual implementation issues.

**Product positioning:** Birre Calde is a game-first experience for one private group. Features should support gameplay, friendly competition, participation, rewards, and shared group activities. It complements the group's existing messaging app rather than replacing it; general-purpose chat and messaging are not core features.

**Language:** Italian is the default user-facing language for the initial release. Keep the primary navigation label **Home** in English. Other navigation labels, interface copy, activity instructions, notifications, and system messages should use natural, consistent Italian. The three daily activity labels are **Foto del giorno**, **Sondaggio**, and **Sfida del giorno**.

## 1. Home

**Purpose:** Be the daily starting point and show members what is happening, what needs attention, and how they can participate.

The Home dashboard should bring together:
- **Monthly season card:** current month, personal Birre, individual position, and time remaining.
- **Weekly team battle card:** the member's current team, both team scores, weekly progress, and time remaining.
- **Active challenges:** available daily activities, team missions, deadlines, and shortcuts into Play.
- **Group activity:** recent events, challenge completions, and other meaningful updates.
- **Upcoming events:** the next dinners, nights out, parties, outings, and trips.
- **Useful shortcuts:** create/propose an event, open a challenge, or view the rankings.
- **Archive shortcuts:** the journal and camera links sit in a two-card row directly below the Home heading, leaving only the season insignia in the heading. They open `/cronache` and `/bacheca` with their dedicated paper-rustle and camera-click sounds; the Home section stays highlighted on both routes.
- **Streak widget:** placed above the daily activity, it shows the current streak as a progress ring towards the next 50 🍺 reward (for example `3/5` with the days still missing). The ring fills at 5/5, then starts again at 1/5, and updates as soon as the member takes part in today's activity. The equally sized tile beside it is the **Ruota della Fortuna** widget: when the daily spin is available it shows a wheel motif with a soft glowing aura, a gentle pulse and `Giro disponibile!`; after a spin the aura and animation disappear and the tile shows a live 24-hour countdown while staying clickable so the member can revisit the result. State comes from the database and survives refresh, logout and login; the cooldown flips to available on the device when time expires.

Home should prioritize actionable and time-sensitive information. It should not become a complex algorithmic feed. The exact visual hierarchy can be refined during design.

The **daily activity** must be a prominent Home item, showing its format, prompt/preview, open or closed state, participation status, deadline, and results when available. There is exactly one shared activity for each group-local calendar day. On the Play screen, the daily activity remains visible until the next daily activity starts, including after a member completes it. For completed activities, show the member's completion state, result, and Birre earned. **Make it Meme** shows its signed template image in the same full-card hero treatment as **Foto del giorno**, instead of a format motif. A poll can close earlier once every member has voted.

## 2. Play

**Purpose:** Host the interactive activities that make the group fun to use regularly.

The Play area is an **overview screen** with five panels: **Attività del giorno**, **Sfide di squadra**, **Partite speciali**, **Crea un gioco** and **Il tuo pool**. Each panel opens a dedicated subpage; the bottom navigation still highlights Gioca while a member is on one of them. Daily activities appear first and receive the strongest emphasis. The **Partite speciali** subpage shows live games first, then pending invitations, then a compact game-creation menu with Bet, Ruota, Impostore, Babbo Natale segreto and Intesa vincente collapsed until opened, and finally the most recent results. Each game is presented according to its state: a charcoal scoreboard panel when live, a ticket-style row for an invitation, and a quiet expandable row in the results history. The **Crea un gioco** subpage contains exactly two collapsed sections: **Proponi un’attività giornaliera** and **Proponi una sfida di squadra**. Each proposal type is a compact card with a motif and one-line description that opens into a recessed form, using the same treatment as the Partite speciali creation menu. Game creation lives on **Partite speciali**, while daily-activity and team-challenge proposals live on **Crea un gioco**; forms open in their collapsed sections instead of expanding inline, so no screen becomes cluttered. Keep cards, typography, spacing, and interactions coherent across the overview and subpages. The **Il tuo pool** subpage groups the member's proposals by status (**Nel pool**, **Sorteggiate**, **Ritirate**) with the status shown only by the section heading, and an empty state that links to the creation page. Photo-date and meme-template entries show a short-lived signed thumbnail so identical titles can be told apart; the hidden photo date is never revealed in the pool. Withdrawn proposals are permanently deleted 3 days after withdrawal; active and drawn entries are kept. Administrators can permanently erase any withdrawn proposal, including one already drawn, from **Gestione** with an explicit confirmation; the already-played activity or team week keeps its own snapshot and only loses the link to the erased proposal.

### Daily activity

Exactly one activity is available to all members per Europe/Zurich calendar day. It opens at local midnight and normally ends when the next daily activity starts. A poll ends earlier if every member who was active when it opened has voted. Members can change their votes until close. Use timezone-aware boundaries; daylight-saving days may be 23 or 25 hours. Daily activities reset each day. Award completion Birre immediately; for polls, award the leading-option bonus after the poll closes.

There are four daily activity types, labelled **Foto del giorno**, **Sondaggio**, **Sfida del giorno**, and **Make it Meme**:

1. **Guess when a group photo was taken.** Members guess the month and year; the guess never includes a day. One guess per member; a correct answer awards 50 Birre and an incorrect answer awards zero. The photo submitter can participate and earn under the same rule. Members manually select/upload photos from the group's shared Apple Photos album; the submitter records the hidden month/year and may optionally record the exact day and a title (5–140 characters, blank keeps the default question). That title becomes the daily activity heading and the caption when the photo joins the Bacheca. Both stay private until the activity closes, and location metadata is removed. Year selectors start at 2026, the group's founding year; server validation still accepts older years by design. Retain the result and hidden date in game history, and keep the image when it joins the Bacheca instead of deleting it after 30 days.
2. **Poll about the group.** Members vote on an answer; the leading option (plurality) is correct even if it has less than half of all votes. Each vote immediately awards 25 Birre; after the poll closes, a member who chose the leading option earns a further 25 Birre. A tie for the lead has no bonus. Votes can be changed until close. A poll ends when all members active at opening have voted or the next daily activity starts.
3. **Custom daily challenge.** Any member can create a challenge in Play and submit it to the challenge pool.
4. **Make it Meme.** One member-submitted template is drawn for the day. Each member adds one to three captions, drags each one anywhere over the template, and adjusts size, rotation, colour, outline and a dark background from a style panel; a live preview uses the same vector renderer as the final image. The server validates and clamps every value before rendering the meme onto the template. Memes are anonymous while voting; each member has one changeable vote and cannot vote their own meme. At close, each creator receives 10 Birre per vote received. Authors are revealed only after close; meme images are deleted 30 days later while results stay in history.

Any member can submit photo-date prompts, group polls, and custom daily or team challenges in Play. Entries are tagged by type and enter the pool without prior administrator approval. For each daily draw, choose uniformly among the four daily activity types that have eligible entries, then choose uniformly among eligible entries in the selected type. Draw weekly head-to-head and within-team challenges separately from their respective pools. Shuffle each type's pool and allow repeats only after every eligible entry of that type has been used. Before launch, an Administrator seeds at least one eligible photo-date entry, poll, custom daily challenge, head-to-head challenge, and within-team challenge. If any required pool later has no eligible entry, pause that draw until an eligible entry is restored. An Administrator can remove the last eligible entry of a type; that type is then paused until a replacement is submitted. Creators can edit or withdraw entries until their first draw. After selection, entries are locked; Administrators may remove them from future draws without changing history. Custom daily creators choose a reward of 25, 50, or 100 Birre and state measurable objectives and evidence before entry. MVP objectives use one of two forms: a numeric result with unit and target, or a clearly defined completion task. Evidence is either an in-app measurable result or text/photo proof reviewed by an Administrator. Use automatic validation only where the app can verify the objective; an Administrator reviews judgment-based results. Do not require GPS tracking. Creators may participate in and earn the reward from their own challenges under the same rules as other members. Show rewards before participation, enforce one official participation per member where applicable, and use server-side validation and idempotent Birre awards.

### Team challenges

Each Monday–Sunday team week has two challenges drawn randomly from the pool: one **head-to-head competition** between Birre and Salsicce, and one **within-team collaborative challenge**. Both are custom challenges created by members; administrators can remove pool entries.

- The head-to-head challenge stays open for the full week. Members add contributions whenever they have them (for example each batch of steps), each with a mandatory photo proof and an optional note; an Administrator reviews each one, and the approved values are summed per team. The team with the larger total gets **200 team points** when the week ends. Equal totals pay both teams; a team with no approved contributions earns none.
- Each team's within-team challenge is evaluated independently. A team earns **200 team points** as soon as it completes the challenge during the week. Every submission requires a photo; the note is optional even for numeric-result challenges, while the numeric result itself stays required where the challenge asks for one.
- **Decision (5 December 2026):** the photo proof is mandatory for both weekly challenge types on all new submissions; earlier rows are not changed.
- The Play team page names both teams on each challenge and shows the head-to-head progress as approved contributions per team with a shared progress bar (50/50 when both totals are zero). Head-to-head values use the challenge unit, not Birre; within-team values keep the Birre emoji. Home shows only that head-to-head progress, with an explicit empty state when no contributions have been approved.
- Team challenge participation and completion award team points, not individual Birre. Weekly team points are still distributed in full to every member assigned to that team when the week ends.
- A team can earn up to 400 points from the two weekly challenges. Challenge completion criteria and evidence methods must be stated in advance and need not require every assigned team member unless the challenge says otherwise. Apply identical criteria to both sides of a head-to-head challenge. Use objective validation where possible; an administrator reviews subjective evidence. Do not require GPS tracking.

### Special games

Special games are separate from daily activities and team challenges. Any member creates a game from the **Partite speciali** page: each format is collapsed until opened, and the creation form includes a single checkbox list of active members, with the organizer pre-selected but able to opt out. Invitations are sent when the game is created, not when it is started. The game starts when all invitees accept. Unanswered invitations expire after 24 hours. If someone declines, the creator can cancel and recreate the game with a revised list. The **Partite concluse** section shows the five most recent concluded games; there is no time-based expiry, and older results remain in the database history. Impostor prizes are funded from the creator's Birre balance and reserved when the game starts; Wheel and Secret Santa prizes are newly credited to winners and never reserved. Before resolution, cancellation refunds escrowed bets and reserved prizes; only an Administrator can void a game after it starts.

Special games:

- **Bet:** the creator sets a closing deadline (within seven days) and outcome criteria before betting opens. The deadline triggers automatic closure; the creator may also close betting early with **Chiudi le puntate**. The form starts with two options and lets the creator add up to twelve. Each member, including the creator, has one active wager, which can be changed before close if their balance covers it. At least one distinct member other than the creator must bet by close, or all stakes are refunded (decided 26 November 2026). The creation form displays the active season's balance for reference (labelled **Saldo del mese**), while wager validation still uses the member's full ledger balance. Winning bettors split the full pool in proportion to their winning stakes; there is no house cut or separate creator prize. The results section shows each member's own wager and net Birre result for the bet, including for cancelled or refunded bets. Stakes are escrowed and refunded for a tie, invalid result, or no winning bets. The creator records the result; an Administrator resolves disputes.
- **Wheel:** requires at least two participants. Locks the participant list at the draw; the creator joins by default and can opt out while invitations are open. The creator chooses a prize of 1–100 Birre, which is credited as new Birre to the winner rather than reserved from their balance; cancellation refunds nothing. The draw animates a wheel with the confirmed participants' names and clearly reveals the winner.
- **Impostor:** requires at least four players and randomly assigns one private impostor role. Players discuss outside the app, using in-person conversation or their existing group messaging app; the game does not include chat. Each player casts one secret in-app vote. The group wins only if more than half of valid votes identify the impostor; otherwise, the impostor wins. If the group wins, non-impostors split the creator-funded prize; otherwise, the impostor receives it. The prize is capped at 100 Birre; any indivisible remainder goes back to the creator.
- **Babbo Natale segreto (Secret Santa):** the draw takes place outside the app. After the game starts, each participant privately registers the recipient assigned to them; the server verifies the entries form a one-to-one assignment with no self-gifts and locks them when complete. Each participant then casts one secret in-app guess of who was assigned to gift them. Nothing is revealed automatically: the creator ends the game explicitly, at which point the app compares guesses to the stored assignments and credits 50 new Birre to each correct guesser. Cancellation before that point moves no Birre. Assignments and guesses are owner-visible only until the reveal; gift ideas are not stored and discussion happens outside the app. There is no participant cap beyond active membership and no product minimum (the database requires at least two participants for any special game).
- **Intesa vincente:** at least three players, no teams. The server shuffles the turn order and gives each player one 60-second turn with a distinct word from a built-in Italian list; only the other players see the word and describe it outside the app. The guesser records **Indovinato** (+1), **Sbagliato** (−1) or **Passo** (0); an expired turn is an automatic pass and rule-violation penalties are not enforced in the app. The highest personal score wins a creator-set prize of 1–100 newly credited Birre, split evenly among tied top scorers with any remainder to the earliest winner, and paid even if every score is zero or negative. Roles, words, deadlines, results and payouts are server-owned; cancellation and administrative voiding move no Birre.
- **Confessionale degli Ubriachi:** any member publishes a confession from **Partite speciali** and it goes live immediately for every other active member; there are no invitations and each confession is a separate game. The author stays anonymous. Each other member submits one guess of a member's identity; the server answers immediately with **Indovinato** or **Sbagliato**, and a wrong answer never names the author. Every correct guesser receives **25 newly credited Birre**, with no wager, no reserved prize and no limit on winners. The author's name appears only to the author and to members who guessed correctly, including in the results history; everyone else sees only whether they were right. Confessions close seven days after publication or when the author closes them early. Closing moves no Birre beyond awards already earned, and a confession whose author has been removed from the group is hidden.

- **Birropoly:** a real-time 40-space property board game in Italian, listed and created together with the other games under **Partite speciali**. Individual mode (2–8 players) and team mode (Birre vs Salsicce, shared treasury, majority votes with active-player tiebreak and a 30-second default timeout) are supported. Dice are generated and recorded server-side; properties, auctions, Tavoli/Birrifici, mortgages, jail (Centro di Disintossicazione), cards, trades and bankruptcy are resolved by authoritative database functions. Salsicce 🌭 never touch the permanent balance: at the end of a successful match **only the winner** converts their final total wealth (liquid Salsicce plus property mortgage values plus Tavoli/Birrifici resale value) through the existing ledger at the rate snapshotted when the game started (default 100 🌭 = 1 🍺, floor rounding); all other players receive nothing. Cancelled, voided and incomplete matches convert nothing. Implementation details are in `BIRROPOLY_IMPLEMENTATION.md`.

- **Birrevision:** a synchronized multiplayer Italian music quiz reached from **Partite speciali** and `/play/birrevision`. A host creates a room with categories, round count, answer window and heartbeat timeout; other active members join from the open lobbies list and mark themselves ready. The server schedules every round with absolute `start_at`/`reveal_at` timestamps; all players preload and play the same audio clip at the agreed server time using Web Audio scheduling and drift correction, driven by deadline RPCs and Realtime signals with cron only as fallback. Players guess song title and artist with accent/punctuation/alias normalization; scoring awards 100 🌭 for title and artist, 50 🌭 for title only, plus up to 50 🌭 speed bonus. Winners (including ties) convert their match Salsicce through the existing ledger at the snapshotted 100:1 rate (`1.000 🌭 = 10 🍺`) with a Birrevision-only 100 🍺/day cap. Players can leave an active match and the host can cancel it; departures and cancellations never generate rewards. The initial catalogue uses original public-domain test clips until a licensed provider is configured; see `BIRREVISION_IMPLEMENTATION.md`.

- **Birre Up!:** a 3D vertical climbing platformer listed with the special games. The prototype offers Solo mode across all five continuous zones — GLATTBRONX, ZÜRICH HB, LETTEN, OKTOBERFEST and PARADISO — with their own landmarks, hazards and checkpoints, plus WASD/touch controls, a third-person camera, static/moving/bouncy rooftops, falling and respawn, salsicce collectibles, a HUD and a server-stored personal record. The second mode is **A Squadre**: an open room that any eligible member joins from a list, with ready status, host-selected duration and countdown, where the current weekly Birre and Salsicce teams climb chained together by 2.5 m rope joints. 🌭 are a private run score; only the winning team converts them to Birre at a server-defined rate, inside the approved daily caps. Solo results are validated server-side, rewards use the existing Birre ledger within the approved caps, and the only Birre Up! leaderboard appears on the Birre Up! subpage, showing maximum altitude and the minimum time to reach it; there is no separate records panel or Classifica entry. The Paradiso finale has an `Im Talacher 43` portal, a completion image and the Betta voice cues at 1%, 50% and at the portal; see `BIRRE_UP_IMPLEMENTATION.md`.

Invitations, bets, roles, assignments, guesses, random selection, outcomes, and Birre transactions must be restricted to active group members and handled by trusted server-side logic. The app should show pending invitations and clear accepted/declined states. A Bet requires at least one distinct bettor besides its creator; Impostor discussion takes place outside the app.

## 3. Events

**Purpose:** Coordinate shared plans and bring members together offline.

MVP capabilities:
- **Every group member can create events**; event creation is not restricted to administrators.
- The event creator is the organizer and can edit or cancel only the events they created. Other members cannot edit or cancel someone else's event. When an organizer cancels an event, it is removed from the member-facing event lists and does not appear as a cancelled item in event history.
- Title, description, start date/time with an optional end for multi-day trips, and location.
- Organizer and RSVP list.
- RSVP states such as Going, Maybe, and Can't go. A member can create or change their own RSVP until the event ends; after that the RSVP list stays visible with the event history.
- Past events remain visible in the event history for **30 days** after they take place, together with their RSVP list. After this period, they are removed from the member-facing event history.
- Event detail page with the latest information.
- **Shared group calendar:** Eventi opens with a Monday-first month grid in `Europe/Zurich`. It shows every event visible to the member in the displayed month, including multiple events on one day and multi-day events on each date they cover. A cell previews up to three events with an exact `+N altri` link; selecting a day reveals every event of that date in a panel under the grid, so nothing is hidden on a phone. Month navigation and the selected day live in the URL (`?month=`, `?day=`), an `Oggi` link returns to the current month, and today is marked with a visible `OGGI` label as well as a gold inset rule. Each event's organizer has a distinct colour accent on its chip, day-row and list card, paired with the organizer's name so colour is never the only cue; day rows also show the organizer's profile picture (or the usual coloured initial).
- **Event list below the calendar:** only events currently in progress and up to five of the most recent past events. Future events appear only in the calendar; past events still follow the 30-day visibility rule. A member's own plan is an ordinary event created through the single `＋ Crea evento` action, visible to every active member.
- **Event check-in with a shared QR code.** The organizer (or an administrator) sees one generated code per event and shows its QR; any active member scans it, or types the short code, to check in once while the event is running. A successful check-in records attendance, pays 25 Birre to the participant, and pays 10 Birre to the organizer for each participant. The full code is never exposed to ordinary members; the camera scanner falls back to manual entry where the browser cannot scan. Event photos, comments, event polls, expenses, and budgets are deferred. Group polls belong in Play.

Events include dinners, nights out, parties, day trips, multi-day trips, and other group outings. In the initial version, trips are handled as ordinary events using the same event fields and lifecycle. There is no separate trip type, dedicated multi-day planning flow, itinerary, budget tracking, or packing checklist. These capabilities may be reconsidered in a future version.

## 4. Ranking

**Purpose:** Make individual progression and the weekly team competition transparent and fun.

The Classifica section provides the monthly individual ranking, an all-time individual ranking, and weekly team results. Keep individual monthly standings, all-time standings, and weekly team standings distinct and make each period clear.

### Monthly individual leaderboard

- A season starts on the first day of each calendar month and ends on the last day.
- Every member accumulates individual Birre during the month.
- The leaderboard ranks members by their Birre for the active season. Members with equal Birre share the same final position, and positions are not skipped after ties (dense ranking: 1st, 2nd, 2nd, 3rd, 4th).
- All members appear in rankings; members cannot hide their ranking or opt out of competitions in the initial release. Display tied members at the same position.
- The monthly and all-time Classifica views show each member's role as a plain-text label beside their name; the weekly teams view keeps plain member names.
- At month-end, results are archived and the next season starts from zero.
- At the end of each season, every member receives a permanent badge showing their final position and the season month/year (for example, **“3rd — September 2027”**). Badges remain visible on member profiles and in season history.
- Members can inspect their own full transaction history. Other active members see only the latest five movements, including notes, on that member's group profile; the complete ledger stays owner-only.


### All-time individual leaderboard

- Added on 24 November 2026 as a product decision change.
- It ranks active members by the sum of their entire Birre ledger across every season, including the one in progress — net of stakes, payouts, refunds, and corrections.
- It uses the same dense ranking rule as the monthly leaderboard, so equal totals share a position.
- Removed members are excluded, consistent with the monthly leaderboard and private-group access.
- It is a separate panel on Classifica; monthly standings and permanent season badges remain unchanged. Keep monthly season history and permanent season badges.
- Decision (19 December 2026): a one-time correction of −840 Birre was applied to the Creator's 2026-11 ledger entries (reason `admin_adjustment`, booked in the already-closed November season) because those Birre were earned before the other members joined. The all-time total then matches the active month (15 at the time); the November season badge stays as originally issued and the leaderboard logic is unchanged.

### Weekly team competition

- The competition runs Monday through Sunday.
- The two teams have permanent names: **Birre** and **Salsicce**. These names do not change from week to week; only their member assignments are reshuffled.
- At Monday 00:00 Europe/Zurich, active members are randomly assigned to Birre or Salsicce, split as evenly as possible (team sizes differ by no more than one when the member count is odd). Assignment does not use past scores.
- Team assignments remain fixed for the week.
- Each team week has exactly two challenges drawn randomly from the member-created challenge pool: one head-to-head competition between the teams and one collaborative challenge within each team. Every member can create custom team challenges in Play; administrators can remove them from the pool.
- The head-to-head challenge is active for the full week. Both teams face the same measurable outcome; the winning team's points are added at week end.
- The within-team challenge is evaluated separately for Birre and Salsicce. Each team receives 200 points as soon as that team's members complete its challenge during the week.
- Challenge points affect team scores only; members do not receive individual Birre directly for participation or victory. At week end, each team's accumulated score is still credited in full to every member assigned to it.
- Each challenge is worth 200 points, and a head-to-head tie awards 200 points to both teams. Challenge completion criteria and evidence methods must be stated in advance; use objective validation where possible and Administrator review for subjective evidence. Do not require GPS tracking.
- Both teams retain all points earned; neither team's score is discarded.
- At the end of the week, each team's full accumulated score is awarded to every member of that team and added to their individual monthly Birre. The score is not divided by team size.
- Reward eligibility follows the week's team assignment: everyone assigned to a team receives that team's weekly reward, even if they leave or are removed from the group before the reward is distributed.
- There is no winner bonus and no loser penalty. The higher-scoring team is recognized as the weekly winner, but this recognition does not affect rewards. If both teams finish with equal points, the result is a tie; both teams still receive their full accumulated points.
- Weekly team assignments and results remain available as history.

### Month-boundary handling

The season that receives a weekly team reward is determined by the date on which the reward is distributed. For example, if a week crosses from November into December and the reward is distributed on the first Monday in December, the reward counts towards December's season.

### Integrity and transparency

- Points must be awarded by trusted server-side logic.
- Store every award in an auditable ledger with its source and timestamp; use **Birre** consistently as the reward name.
- Make daily awards, team challenge awards, special-game payouts, and weekly reward distribution idempotent so a retry cannot duplicate an award.
- Keep team points and individual Birre conceptually distinct, even though the weekly team score is added to each member's Birre at distribution time.
- Display the rules and point history to members.

### Daily participation streak

**Decision (30 November 2026):** current and best daily participation streaks are group-visible personal statistics on the inspectable profile and on the owner's Profilo card, labelled **Serie attuale** and **Serie record**.

- Any official participation in the day's activity counts: a poll vote (changing it still counts once), a photo-date guess (correct or not), a daily challenge submission (pending or rejected included), and a meme submission or vote.
- Streak days use `Europe/Zurich` dates. A day with no drawn activity is skipped and does not break the run. A day with an activity but no participation ends the current run, while today's still-open activity is not treated as missed.
- The current streak is the latest run and the best streak is the longest recorded run. Both are derived from existing participation data, so historical activity is included without a backfill.
- Every fifth consecutive day (5, 10, 15, …) pays **50 🍺** on top of the activity's own reward. The award is written to the ledger as `streak_bonus` as soon as that participation is recorded, appears immediately in the Birre movements and triggers the earned-Birre animation, and cannot be duplicated by retries or activity close. No bonus is paid retroactively for activities already completed when this rule took effect.
- A removed and re-invited member starts a new streak from the new membership start date.
- Streaks are rewarding only: a broken run never deducts Birre, removes badges, or shames anybody.

### Deferred progression features

Levels, titles, and additional badges for participation, consistency, or group moments remain deferred beyond the agreed streak statistics. Permanent monthly season badges and monthly season history are included.

## 5. Profile

**Purpose:** Give each member a recognizable identity and a personal overview.

Profile personalization:
- Members can upload and use their own personal photos as profile pictures. Profile photos are visible to every member of the private group; there is no per-photo visibility setting. Do not provide a curated library of illustrated or pre-made avatars.
- Members can set and edit a short personal bio.
- Members can set and edit their display name. A display name is required during onboarding; bio and profile photo are optional.

Keep the profile's default view simple and uncluttered. It should show the member's photo, display name, short bio, membership role (**Mastro Birraio, Salsicciaro Maggiore, or Bevitore Semplice**, stored as `creator`, `admin`, or `member`), current team, a concise summary of current monthly Birre and ranking (including the current/best streak), and the same **Partecipazione** panel available on the group inspect view. Include a clearly labelled **Inspect profile** action that opens a separate detailed view.

On the member's own Profilo card, the role is a compact amber title badge rather than plain metadata. Toggling it expands a small panel below it with the motto for that role — **Mastro Birraio:** "Trasformo l’acqua in birra calda."; **Salsicciaro Maggiore:** "Da grandi salsicce derivano grandi responsabilità."; **Bevitore Semplice:** "Bevo, quindi sono." The badge is a disclosure only: it does not navigate or change any data.

The detailed profile inspection view is visible to every member of the private group and shows the selected member's statistics and history, including current and historical monthly rankings, participation statistics (daily activities, approved team contributions, special games, current and best streak), and permanent season badges. The owner's Profilo card also shows the current and best streak next to Birre, position and team. The membership role is clearly visible as the same interactive badge used on the owner's card, but it is informational and does not grant permissions by itself. The complete Birre transaction history is private to the profile owner; the latest five movements, with notes, are visible to every active group member on this inspect view. Do not expose private email addresses, account metadata, or other private settings to other members.

The profile owner can also see their join date and Birre transaction history. A gear link labelled **Impostazioni** sits at the top right of the **Il mio profilo** card and opens the dedicated `/profile/impostazioni` page. Profile editing, account details, notification preferences, a global **Effetti sonori** toggle with a volume slider, and an optional looping background-music toggle with its own volume slider live there; the default Profilo view stays uncluttered. Effects are on by default at 60% volume; music is off by default at 35% volume. Both preferences are stored per device in the browser, and music starts only after the member switches it on and pauses when the tab is hidden. Both sliders remain adjustable while their toggle is off.

### Privacy and group visibility

- Game-related information is transparent to all group members: individual Birre totals, monthly rankings, team assignments and scores, participation in daily and weekly challenges, and the latest five Birre movements on a group profile. The complete Birre transaction history remains private to its owner.
- Profile photos, display names, bios, membership roles, and the agreed detailed profile statistics are visible to all group members. Members can choose what to write in their optional bio, but profile photos do not have per-photo visibility controls.
- Event information and RSVP records are visible to group members as part of the shared group experience.
- Private account information, including email addresses and account settings, is never exposed to other members.
- The complete Birre transaction history is private to the profile owner; only the latest five movements, with notes, are group-visible.
- Notification preferences and other personal settings are private to the profile owner.
- Access to all group content is restricted to authorized members; this visibility policy does not make the group or its content public.
- The short notice at `/privacy` is linked from login, onboarding and Profilo → Impostazioni. Signed-in members return to Impostazioni from it; signed-out visitors return to login. It discloses the AI provider used for Cronache di Birre only generically and explains that secret votes and roles are hidden while a game is open and revealed only when the game rules say so.
- A hidden control at the bottom of `/privacy` lets an active member request promotion to **Salsicciaro Maggiore** with an optional note (200 characters). The request is stored server-side under the member's account, shown to Creator/Administrators in a **Richieste di promozione** panel in Gestione, and counted in the admin navigation badge. One open request per member is kept; asking again updates it, and an administrator can mark it as handled. The request is an ask only: only the Creator can actually change roles. Ordinary visits to the privacy page are not tracked.

## 6. Notifications

**Decision (24 November 2026):** opt-in Web Push notifications replace the earlier deferral. Notification preferences are private to the profile owner, and every category starts disabled. Saving at least one enabled category requests browser permission and subscribes the current device automatically; there are no separate device subscription controls. On iOS, notifications only arrive when Birre Calde is installed on the home screen (iOS 16.4 or newer). Installation guidance remains in Profilo. The app continues to work in the browser and the online requirement is unchanged.

Four categories can be switched on independently in Profilo → Impostazioni:

- **Games:** a member is invited to a special game; a game starts or records its outcome; a new daily activity is available; the weekly teams and challenges are drawn on Monday.
- **Events:** a new event is created; an event's date, time, location or title changes; an event is cancelled; an attendee changes their RSVP, notifying the event organizer.
- **New season:** the first day of a new monthly season.
- **New week:** the Monday start of a new team competition week.

Notifications contain only the minimum Italian text and an in-app destination. They never include private emails, Birre ledger details, poll answers, hidden photo dates, game roles, or another member's personal data. A removed member receives nothing. Event comments stay out of scope.

In-app section badges complement push: the **Gioca** and **Eventi** navigation icons show a count of pending game invitations and of events created since the member last opened Eventi, respectively. The same counts appear on the Gioca overview panel and the Partite speciali invitation group; new event cards carry a **Nuovo** marker. Game badges clear when the member accepts or declines the invitation; the Eventi badge clears automatically when the section is opened. Events created by the viewer are not counted as new. Administrators also get a count on the Gestione navigation link and heading for pending review confirmations (daily challenge completions, weekly team results and head-to-head contributions); it clears when they open Gestione and returns for new submissions.

## 7. Authentication and account access

- Members authenticate using their email address; the app does not require or store a user-created password.
- Sign-in uses Supabase Auth passwordless email magic links. Require email verification before activating membership.
- Use the provider's standard secure session behavior for the first release.
- Authentication alone does not grant access to group data. A valid invitation permits onboarding; the server must redeem it and activate membership before granting group access.
- Direct invitations are bound to the invitee's email, single-use, and have no expiry. Shared links are reusable and have no expiry or use limit.
- The initial Creator is bootstrapped from a server-side `CREATOR_EMAIL` allowlist on first sign-in; no other account can claim the Creator role.

## 8. Administration and membership

The founding group consists of 8 members and is expected to remain stable. Membership onboarding and removal should work correctly, but frequent turnover is not a core product assumption. A newly accepted member can access the app immediately and starts accumulating individual monthly Birre from their membership start date, with no retroactive points. They enter the weekly team competition only at the next Monday team assignment after their membership becomes active; they are not added to a team mid-week. Members assigned to a team retain that week's reward even if they later leave or are removed. A removed member who is later re-invited is treated as a new membership: their membership start date resets and they start accumulating Birre from zero, entering the team competition at the next Monday assignment.

Birre Calde supports one private group. There is no group creation, multi-group membership, or group switching. All members share the same group space, events, activities, competitions, rankings, and history.

The Creator and Administrators can add or subtract any whole number of Birre (non-zero, within the ledger's ±1,000,000 limit) for any active member, including themselves, from a **Modifica saldo** panel in the Admin area. The amount and an optional note are recorded in the affected member's ledger with reason **Modifica Birre** and the administrator as the author. Plain members cannot call this operation.

The app includes a dedicated **Admin panel** that is visible and accessible only to the Creator and Administrators. Members do not see administrative navigation or controls. The panel groups the tools for managing the private group and its activities into collapsed sections with item counts in their headers; permissions within it still follow the Creator/Administrator hierarchy below. The panel also includes an administrative dashboard with group-level statistics: total membership, recent activity, daily-game participation, event participation, and weekly/monthly engagement. These are operational overview metrics, not additional member rankings or rewards.

Potential capabilities:
- Invite specific people directly. A direct invitation is bound to the invitee's email, is single-use, and has no expiry.
- Create a shared invitation link for easier onboarding. The shared link is reusable, has no automatic expiry or use limit, but administrators can revoke it at any time.
- Provide a printable QR code that encodes the shared invitation link. Friends scan it to open the invitation/onboarding page, access the installable web app, authenticate with their email using passwordless verification, and join the private group.
- Onboarding should explicitly guide every invited member to add Birre Calde to their phone's home screen as an installable PWA. Provide platform-appropriate instructions (including the manual Add to Home Screen flow on iOS) before or during first-time setup. The app should remain accessible in the browser if installation is temporarily unavailable.
- The QR code is a convenient representation of the invitation link, not a separate authentication mechanism. It inherits the invitation link's revocation status.
- Revoke or otherwise manage outstanding invitations and remove members.
- Invitation creation and management are administrator-only.
- The single Creator has all administrator permissions and is the only role allowed to promote Members to Administrator or revoke administrator privileges.
- Administrators cannot appoint other administrators, revoke another administrator's privileges, or assign/change the Creator role.
- Revoking administrator privileges returns that person to the Member role. The Creator role is reserved for one account and cannot be changed through ordinary administrator controls.
- Manage group settings.
- Manage the challenge pool, including removing challenges. All members can create custom daily and team challenges for random selection from the pool.
- Configure the photo-date daily activity and group polls, including closing and scoring rules.
- Manually award or deduct individual Birre from a member's balance to correct mistakes or handle exceptional situations. Every adjustment must be recorded as an auditable transaction with the administrator, affected member, amount, timestamp, and a reason; existing transactions must not be silently overwritten or deleted.
- Review membership and pending invitations.

Permissions must be enforced on the backend/database, not merely hidden in the interface.

## 9. Welcome / Recap screens

**Decision (27 November 2026):** two full-screen opening recaps are shown on a cold start, after the branded splash animation and before the member reaches the main app. They are informational only: they never change scores, teams, badges, or permissions, and they read results from the existing tables rather than duplicating or hardcoding them.

### Weekly recap

- Triggered when the app is entered for the first time after a team week has been finalized at Monday 00:00 Europe/Zurich. It shows the winner of the most recently finalized week and the fresh assignments for the week that has just started.
- Contains: 🏆 the winning team prominently highlighted; a short Italian congratulatory message; and both teams with the members assigned to them for the new week.
- On a tie, both teams are highlighted and labelled **Pareggio**, consistent with the weekly tie rule. There is no winner bonus or loser penalty to report.
- The winning team is visually distinct from the new assignments. The established Birre (amber) and Salsicce (coral) identities stay consistent, and colour is never the only cue.
- Skipped when there is no finalized week, no current assignments, or when the member joined after that week ended or is not assigned to the new week.

### Season finale

- Triggered when the app is entered for the first time after the monthly season has been closed. It shows the final individual ranking of that closed season and the permanent badges earned in it.
- Contains: the full final ranking of every member in dense-rank order, each with their season badge; a congratulatory Italian message; and a more festive visual treatment than the weekly recap.
- The finale is individual. Seasons are monthly individual competitions while teams are weekly, so there is no season team ranking; do not derive or invent one.
- Final positions and badges are read from `season_badges` for the closed month. Scores, ranks, winners and badges are never recomputed, hardcoded or duplicated in the client. Missing or incomplete data degrades gracefully instead of breaking the app.

### Sequencing, persistence and navigation

- When both conditions are pending, show the weekly recap first; after **Continua**, show the season finale; after a second **Continua**, enter the main app.
- Each screen is recorded as viewed only when its own **Continua** is pressed. Viewed state is stored per member in `recap_views`, keyed by member, recap kind and period (the week's `starts_at` date or the season's `month_start`), with RLS scoped to the viewer. It persists across app restarts, sessions and devices.
- Recaps appear only on a cold start, after the boot icon animation finishes. They never appear during normal in-app navigation, after being viewed, or as a navigable route.
- **Continua** dismisses the screen and reveals the main app; no extra navigation step is required.
- Finalization is owned by scheduled database maintenance, so a recap appears on the first cold start after the finalized week or closed season exists. No maintenance RPC runs during a page render.

### Data and modularity

- Content comes from the existing `team_weeks`, `team_assignments`, `team_score_transactions`, `seasons`, `season_badges` and `profiles` data, plus the new viewed-state table. No result data is duplicated.
- The signed-in member is resolved through `requireMember()`, and all reads and writes remain scoped by RLS.
- The UI is a registry of independent recap screens so more can be added later without changing the trigger gate or the shared navigation shell.
- Loading, empty, error and missing-data states show no recap rather than blocking access to the app.

## 10. PWA requirements

- Responsive mobile-first interface.
- Web app manifest with app name, icons, and theme colors.
- Installability on supported browsers.
- Service worker and deliberate caching strategy for installability and application updates.
- An active internet connection is required for all app functionality. When offline, show a clear message explaining that the member must reconnect; do not offer offline access to cached app data or actions.
- Update strategy that avoids leaving users on stale application versions.

The PWA may cache the minimum static resources needed for installation and startup handling, but gameplay, events, profiles, rankings, and all other app features require an active connection. Do not cache private API responses or member data for offline use.

## 11. Ruota della Fortuna giornaliera

- Reachable only from the Home widget (no extra primary-navigation item) at `/ruota`. The page keeps the five-section navigation and the same Home-in-English convention; it does not introduce a sixth Play panel.
- The page shows the title **Ti senti fortunata Birra/Salsiccia?** using the current weekly team, the line **Un giro ogni 24 ore. Audentes (S)Fortuna iuvat!**, the current monthly Birre balance, a ten-slice wheel with clearly separated wedges, a fixed top pointer and distinct colours for gains, losses and special outcomes, and a prominent **GIRA LA RUOTA** button. Gains and losses/special outcomes alternate around the circle; a soft ratchet tick slows down with the spin. The only hint beside the wheel is **Il Fato decide, tu devi solo spinnare.**
- Pressing the button disables it immediately, calls the trusted server function, then spins through several full turns and slows down until it stops on the exact slice returned by the server. Jackpot uses a golden confetti animation, x2 a celebratory one, positive results reuse the flying Birre/coin animation towards the balance, penalties use the loss treatment, and bankruptcy is dramatic but ironic. Reduced motion shows the result statically.
- After the wheel stops, the page shows the outcome message, the exact Birre variation, the updated balance and the remaining cooldown. The probability snapshot is stored in the database for auditing but is not shown to the member. When cooling down the wheel stays visible with the previous result and a disabled button.
- Probabilities use `d(B) = 0,05 × max(0, 1 − B/1000)`, capped at 0,05 for negative balances: +50 is 7% + d(B), −50 is 15% − d(B), everything else stays fixed. `B` is the active monthly balance, including negative values; x0.5 rounds to the nearest integer and bankruptcy zeroes the balance.
- The 24-hour cooldown, result generation, probability snapshot, balance change and ledger row are all owned by the database. There is no midnight reset and no client-supplied amount, probability or outcome. The spin history is owner-visible and append-only.

## 12. Cronache di Birre

- **Cronache di Birre** is a weekly journal, reachable from the journal card in the Home shortcut row and archived at `/cronache`. It does not add a sixth primary section: Home remains the highlighted destination.
- A new journal is generated every **Monday at 12:00 Europe/Zurich** for the week that just ended (Monday–Sunday). The first journal covers 30 November – 6 December 2026 even though the feature goes live mid-week; there is no backfill for earlier weeks and no minimum-activity threshold. Quiet weeks still produce a short journal.
- The journal is a playful recap of everything that happened inside the app during that week. Per decision in `PRODUCT_SPEC.md` §5, the raw JSON payload sent to the AI provider includes display names, bios and role/team tags; monthly and streak statistics; full ledger rows with notes and authors; individual daily and game votes; confession text with authors and guesses; secret game roles and assignments; event and game detail; team-week results; and the previous week's published journal. The payload also includes the exact inclusive week label and end date so the text never treats the exclusive Monday boundary as the last day, and Birre amounts always use 🍺 rather than a currency symbol. Emails, auth ids, account settings and browser preferences are still excluded. This does not change member-facing visibility.
- **Tone:** sharp banter and insults are allowed in Cronache only, as an explicit exception to the general "playful, not punitive" principle. The prompt is intentionally provocative and vulgar when appropriate; it must not invent facts or use names absent from the data. See `PRODUCT_SPEC.md` §5.
- Generation is owned by the server. Until an AI provider is configured, scheduled maintenance creates a deterministic **demo draft** labelled **Modalità dimostrativa · AI non configurata**; it is publishable so the whole flow can be tested. When `CRONACHE_AI_BASE_URL`, `CRONACHE_AI_API_KEY`, `CRONACHE_AI_MODEL` and `CRONACHE_CRON_SECRET` are set together, the app writes its origin and the shared secret into `cronache_delivery_config`, SQL stops writing demo drafts, and the Monday job calls `/api/cronache/generate`, where a provider-agnostic OpenAI-compatible adapter generates the text instead. The free consumer chat plan of a provider does not grant API access.
- Drafts appear in the Admin panel's **Cronache di Birre** section with a count. Creator and Administrators can generate a draft for the current week on demand (**Genera bozza ora**), edit its full text in place and save it before publishing, publish it to all active members, or delete it. Published journals are immutable; only drafts can be edited. Publishing is deliberate: the journal is generated at noon but released only after approval. The same section offers a one-time, confirmed cleanup that removes past demo journals when a real provider is switched on.
- Members read published journals newest first with their week label, generation and publication timestamps, and a visible demo label where applicable. Drafts are invisible to ordinary members.
- A publication raises an **internal notification badge** on the Home journal shortcut card: it counts journals published since that member last opened `/cronache` (or since they joined, if they never opened it). Opening the archive clears the badge immediately. No push notification is involved.
- Playwright and pgTAP suites cover visibility, idempotency, the publish flow and the badge; no external AI call happens in CI.
- The archive is presented as a 19th-century illustrated newspaper: parchment grain, engraved rules, corner rosettes, self-hosted blackletter and Victorian serif typography, and a vintage masthead. A small **← Torna alla Home** link sits above it. The empty state is an engraved announcement rather than a modern card. Published journals are collapsed issues whose summary shows a sequential issue number (the first is **N. 1**) and the full week range including both end day and year; opening one plays the journal sound and reveals the editorial layout with centred dividers, a drop cap, bullets and pull quotes. The generator's Markdown-like `**bold**`, `*italic*`, headings, rules and lists are parsed into safe React elements instead of appearing as literal characters. No generation, data model or application-shell changes are involved. See `docs/DESIGN_SYSTEM.md`.

## 13. Bacheca delle Memorie

- **Bacheca delle Memorie** is a permanent, group-visible board of group photos. It opens from a compact Home camera-icon shortcut beside the Cronache journal at `/bacheca`; the shortcut uses the supplied transparent camera artwork and plays a short recorded camera click through the shared sound manager, respecting the **Effetti sonori** toggle. Home remains the highlighted destination and there is no sixth primary section.
- Any active member can add a photo from the collapsed **Aggiungi una foto** form with an optional caption and the month/year the photo was taken. The browser resizes it, the server re-encodes it without EXIF/GPS and stores it in the private `daily-photos` bucket under an unguessable name. Only server-signed, one-hour URLs are sent to the browser.
- A `Foto del giorno` photo is added to the board automatically when its activity closes: the revealed month/year becomes its date, the prompt title its caption and the submitter its uploader. The image is no longer deleted 30 days after close; all other game images retain that rule.
- The board groups photos by month/year heading in descending order. Within a month, photos with a known day sort by their exact date; undated photos sit at the bottom and are ordered by when they were added. Each month is a collapsed `<details>` section; opening it reveals the cards, so the chronological order stays scannable on a phone. A `← Torna alla Home` link sits above the upload form.
- A stored image appears once even if the same Foto del giorno pool entry is drawn on several dates. Each visible card shows the image, caption, uploader and format label; its date line shows the full Italian date when the day is known and month/year otherwise. Photos whose signed URL could not be created show a quiet placeholder instead of breaking the list.
- **Scarica foto** saves one photo to the member's camera roll. The client fetches the signed image into a blob, uses the native share sheet on iOS where available, otherwise triggers a local download; if both fail it opens the image with a long-press hint. Filenames use the photo date and a short id, never the caption.
- Only the uploader or a Creator/Administrator sees **Rimuovi**, which requires confirmation and deletes both the board row and the Storage object. Other members cannot delete someone else's photo. Removed members keep their photos in group history under a neutral label.
- The board awards no Birre, adds no notifications, and has no per-photo visibility, comments, likes or event linkage. Rich media albums and event photos remain deferred. See `docs/PRODUCT_SPEC.md` §7.10 and `docs/PRIVACY.md`.
