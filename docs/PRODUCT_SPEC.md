# Birre Calde — Product specification

**Status:** Draft v0.2  
**Product owner:** Francesco  
**Last updated:** 2026-11-18

## 1. Product vision

Birre Calde is primarily a private multiplayer game for a group of friends. It turns the group's shared experience into friendly competition through games, challenges, team battles, Birre, rankings, and achievements. It also supports organizing outings and trips and preserving a shared history, but these are supporting features rather than the app's central purpose.

The app is designed to complement, not replace, the group's existing messaging platform (such as WhatsApp). Everyday conversations and spontaneous chat stay there; Birre Calde focuses on gameplay, participation, competition, rewards, and group activities.

It is not intended to be a public social network. The default audience is a known, invited group.

## 2. Problem to solve

Plans, conversations, events, photos, and friendly competitions often end up scattered across messaging apps, calendars, spreadsheets, and social platforms. Birre Calde aims to provide one shared space for the group's activities and history.

## 3. Product goals

1. Make group activity and upcoming plans easy to discover.
2. Reduce friction when proposing and organizing outings and trips.
3. Encourage participation through lightweight games, challenges, and friendly rankings.
4. Preserve a shared history of events and achievements.
5. Feel excellent on a phone and be installable without requiring an app-store release.
6. Give members a reason to return regularly through fresh daily activities and a changing weekly team competition.

## 4. Target users

- **Members:** invited friends who participate in the group.
- **Organizers:** members who create and manage events or trips.
- **Creator:** the single owner of Birre Calde. The Creator has all administrator powers and is the only person who can grant or revoke administrator privileges.
- **Administrators:** trusted members appointed by the Creator. They manage invitations, membership, daily activities, shared app settings, and Birre balances, but cannot grant or revoke administrator privileges or change the Creator role.
- **Members:** everyone else in the group. They participate in activities, organize events, and can create custom daily and team challenges for the challenge pool.

The interface labels these roles **Mastro Birraio** (Creator), **Salsicciaro Maggiore** (Administrator), and **Bevitore Semplice** (Member). Database values and internal identifiers remain `creator`, `admin`, and `member`; the themed labels are presentation only and grant no additional permissions.

The founding group consists of **8 members**, and the product is expected to serve this stable group rather than accommodate frequent membership turnover. Membership changes should still be handled correctly, but should remain a lightweight edge case rather than drive unnecessary product complexity.\n\nBirre Calde serves **one private group only**. Members share the same events, daily activities, competitions, rankings, and group history. Users cannot create, join, or switch between multiple groups within the app. There is exactly one Creator; the Creator role is reserved and cannot be assigned or revoked by an administrator. The Creator can promote a member to Administrator or revoke an Administrator's privileges, returning that person to Member. The initial Creator is established from a server-side `CREATOR_EMAIL` allowlist on first sign-in; no other account can claim the Creator role.

## 5. Product principles

- **Private by default:** content is visible only to authorized members.
- **Transparent gameplay:** game scores, Birre totals, rankings, team assignments, challenge participation, and the latest five Birre movements (with notes) on a member's group profile are visible to all members of the private group.
- No member can hide their ranking or opt out of competition in the initial release.
- **Personal data stays private:** email addresses, account details, notification preferences and personal settings are not visible to other members. The full Birre transaction history stays owner-only; active members can see only the latest five movements, with notes, on a member's group profile. Profile information and shared group activity follow the visibility rules defined in the feature specification. **Decision (4 December 2026):** the Cronache di Birre generator is an explicit exception. Its server-side payload may include full ledger notes, individual votes, confession authors, secret game roles and assignments, member tags (role and team), bios and the previous week's published journal, and is sent to the configured AI provider. This does not change member-facing visibility; it is a disclosed third-party processing exception.
- **Game first:** prioritize features that make the group experience more fun, competitive, or rewarding. Avoid duplicating general-purpose messaging and chat features that the group already handles elsewhere.
- **Social, not noisy:** prioritize meaningful group activity over engagement gimmicks.
- **Playful, not punitive:** rankings and challenges should create fun, not shame or pressure. **Decision (2 December 2026, amended 4 December 2026):** the weekly **Cronache di Birre** journal is an explicit exception: sharp, provocative insults are allowed there, including about personal or protected traits and secret game information present in the data. The prompt must not invent facts or use names absent from the data; emails, auth ids, account settings and browser preferences are still excluded from the payload.
- **Mobile-first:** core flows must be comfortable on a phone.
- **Low-friction:** creating an event or responding to an invitation should take very few steps.
- **Transparent:** users should understand how points, rankings, and permissions work.
- **Incremental:** launch a coherent MVP before adding complex features.
- **Italian-first:** the initial app experience is in Italian, reflecting the language shared by the founding group. Keep the primary navigation label **Home** in English. The daily activity labels are **Foto del giorno**, **Sondaggio**, and **Sfida del giorno**.

## 6. Main navigation and product areas

The app is organized around five primary sections:

1. **Home** — the daily dashboard. It highlights the active monthly season, the current weekly team battle, challenges that need attention, recent group activity, and upcoming events. It should quickly answer: "What is happening, and what can I do today?"
2. **Gioca** — the interactive area for daily activities, team challenges, and special games.
3. **Eventi** — the social planning area for dinners, nights out, parties, outings, and trips, including invitations, RSVPs, and planning details.
4. **Classifica** — individual monthly standings, an all-time individual ranking, weekly team results, permanent season badges, and previous season results.
5. **Profilo** — a member's identity, personal statistics (including the current and best daily participation streak), full owner-only Birre transaction history (with the latest five movements visible on group profiles), season badges, and preferences.

These are the agreed top-level product areas. Exact page layouts can evolve without changing the five-section structure. MVP scope is defined in Section 9.

## 7. Competition and scoring rules

Birre Calde has two connected competition cycles: an individual monthly season and a team competition that runs weekly.

### 7.1 Monthly individual season

- A season starts on the **1st day of each calendar month** and ends on the last day of that month.
- Each member has an individual monthly score, displayed as Birre.
- Eligible individual activities and weekly team rewards contribute to this score.
- The individual ranking is based on the Birre accumulated during the active month. Members with the same Birre share the same final position, and positions are not skipped after ties (dense ranking: 1st, 2nd, 2nd, 3rd, 4th).
- At the end of the month, the season is closed and its results should remain available as history; the next month's individual score starts from zero.
- At the end of each season, every member receives a permanent season badge showing their final ranking position and the month/year, for example **“3rd — September 2027”**. The badge remains visible in the member's profile and season history.
- A newly joined member starts accumulating individual monthly Birre as soon as their membership becomes active. Their score begins at zero from that point; no points are awarded retroactively for activity before joining. A member who is removed and later re-invited is treated as a brand-new membership: their membership start date resets, they begin again at zero Birre, and they re-enter the weekly team competition only at the next Monday assignment.
- Additional level and achievement systems are deferred; permanent season-ranking badges are included in the MVP.

### 7.2 Weekly team competition

- Every game week runs from **Monday 00:00 through Sunday 23:59:59 Europe/Zurich**, ending as the next Monday begins.
- At Monday 00:00 Europe/Zurich, active group members are randomly assigned to **two teams**, split as evenly as possible. If the number of members is odd, team sizes may differ by one. Assignment is random and does not use past scores.
- Team membership is fixed for that week's competition. A fresh random assignment is made the following Monday.
- Each week has exactly **two team challenges**, selected randomly from the challenge pool: one head-to-head competition between Birre and Salsicce, and one collaborative challenge completed within each team. Members create and submit these challenges; administrators can remove challenges from the pool.
- The head-to-head challenge runs for the full Monday–Sunday week. Both teams work toward the same measurable outcome (for example, kilometres run). Members log contributions throughout the week rather than a single final number, and an Administrator reviews each contribution. Every contribution must include a photo as proof; a written note is optional. The approved values are summed per team; the higher total gets **200 team points**, equal totals pay both teams, and a team with no approved contributions gets none.
- The within-team challenge is available during the team week and awards **200 team points** to each team as soon as that team completes the challenge. Each team's success is evaluated independently against the challenge's completion criteria; participation is not automatically required from every assigned member. Every submission must include a photo as proof; a written note is optional, whatever the challenge's evidence rule.
- **Decision (5 December 2026):** a photo is mandatory for every new weekly team submission. Submissions already stored before this decision keep their history and are not backfilled.
- Team challenges must state measurable completion criteria and an evidence method before pool entry. Apply the same criteria to both teams in a head-to-head challenge. Use automatic validation when possible and administrator review for subjective evidence; do not require GPS tracking.
- Both challenge types award team points only while underway; they do not award direct individual Birre for participation or victory. A team can earn up to 400 points from these two challenges in a week, before distribution.
- Each team's score is accumulated independently. Both teams keep all points they earn.
- At the end of the week, the accumulated score of **each team is awarded in full to every member of that team** and added to each member's individual monthly Birre. The team score is not divided among its members.
- Reward eligibility is determined by the team assignment for that competition week, not by whether the person is still a group member when rewards are distributed. Every member assigned to a team for that week receives that team's full weekly reward, even if they leave or are removed before distribution.
- There is **no winner bonus and no loser penalty**. The team with the higher score is identified as the weekly winner for recognition only; this does not change the points awarded. If the teams finish with equal scores, it is a tie; both teams still receive their full accumulated points.
- Weekly results and team assignments should remain viewable after the week ends.

### 7.3 Month boundary rule

The month in which weekly points are distributed determines the monthly season that receives them, not the dates on which the team earned them.

For example, if a weekly competition spans the end of November and the beginning of December, and its points are distributed on the first Monday in December, those points count towards the December season.

### 7.4 Scoring integrity

- The server is the authority for calculating and awarding points.
- Every award must be recorded in an auditable points ledger.
- A weekly team reward must be awarded once per team member and once per week; retries must not duplicate it.
- The ledger should identify the source of each award (individual activity, team-week reward, event check-in, or an authorized administrator adjustment). The Creator and Administrators can add or subtract any whole number of Birre for any active member, including themselves; the adjustment is written to that member's ledger with the administrator recorded and an optional note.
- The user interface must explain the scoring rules clearly.

### 7.5 Daily activity

- The group has exactly **one shared daily activity** available to all members for each calendar day.
- The group timezone is **Europe/Zurich**. A new activity opens at 00:00 local group time, and the previous day's activity closes at that same boundary. Use the IANA timezone identifier so daylight-saving changes are handled automatically; do not use a permanently fixed UTC offset.
- Each activity is available for that group's local calendar day (normally 24 hours; the elapsed UTC duration may vary at daylight-saving transitions).
- The daily activity closes when the next one starts at local midnight. A group poll can close earlier once every member who was active when it opened has voted. Members may change their vote until the poll closes. Daily activities reset each day; missed activities do not carry over.
- There are exactly **four daily activity types** (decided 24 November 2026):
  1. **Guess the photo date:** members guess the month and year a group photo was taken. A correct guess awards **50 Birre**; an incorrect guess awards zero. Each member gets one guess. The member who submitted the photo can participate and is scored by the same rule as everyone else.
  2. **Group poll:** members vote on a question about the group. The option with the most votes is the correct answer; this is a plurality rule and does not require more than half of all votes. Each vote awards **25 Birre immediately**; after the poll closes, members who selected the leading option receive a **25 Birre bonus**. Members may change their vote until close. A tie for the lead has no bonus. Polls close when all members active at opening have voted or when the next daily activity starts.
  3. **Custom challenge:** a member creates a daily challenge in the Play area and submits it to the daily challenge pool.
   4. **Make it Meme:** the drawn activity supplies one member-submitted meme template. Each member adds **one to three captions**, places each one anywhere over the template, and styles it (size, rotation, colour, outline, dark background) from a style panel; the browser preview and the final image use the same vector renderer and the server validates and clamps all values. Memes are anonymous while voting: each member may vote once for somebody else's meme and may change that vote until close. At close, each creator receives **10 Birre per vote received**, paid once per activity. Authors are revealed only after the activity closes. Submitted memes are deleted 30 days after close; results remain in history.
- Any member can submit photo-date prompts, polls, and custom daily or team challenges from Play. Entries are tagged by type and enter the eligible pool directly without prior administrator approval. Each day, choose uniformly among the four daily activity types that have eligible entries, then choose uniformly among eligible entries of the selected type. For weekly team challenges, draw separately from the head-to-head and within-team pools. Shuffle each type's pool and allow repeats only after all its eligible entries have been used. Before launch, an Administrator seeds at least one eligible photo-date entry, meme template, poll, custom daily challenge, head-to-head challenge, and within-team challenge. If any required pool later has no eligible entry, pause that draw until an entry is restored. Administrators can remove the last eligible entry of a type; that type is then paused until a replacement is available.
- Creators may edit or withdraw entries until the first draw. Once selected, an entry is locked. Administrators can remove it from future draws without changing a selected challenge or its history. **Decision (13 December 2026):** administrators can permanently erase a withdrawn entry, including one already drawn, with a confirmed action in the admin panel; the played activity/team-week snapshot stays in history and its pool reference is cleared.
- Custom daily challenge creators choose a reward from **25, 50, or 100 Birre** and provide the objective and evidence method before pool entry. MVP challenge objectives use one of two forms: a numeric result with a unit and target, or a clearly defined completion task. Evidence is either an in-app measurable result or text/photo proof reviewed by an Administrator. Use automatic validation only where the app can verify the objective; an Administrator reviews judgment-based results. Do not require GPS tracking. Creators may participate in and earn the reward from their own challenge under the same rules as other members.
- Photos are manually selected/uploaded from the shared Apple Photos album. The submitter records the hidden month/year and may optionally record the exact day and a title of 5–140 characters; a blank title keeps the default question. The title is stored openly on the pool entry, becomes the activity heading, and is used as the Bacheca caption when the photo closes. Store the hidden date privately and remove location metadata before making a photo available in the game. The guess always uses month/year only. Keep the result and hidden date in game history; a photo that joins the Bacheca is kept rather than deleted after 30 days.
- Daily individual awards count toward the active monthly season and are separate from weekly team points. Award all Birre through trusted server-side logic and show rewards before participation.
- Daily activity state and scoring must be finalized safely at the close boundary and must not award twice on retries.

### 7.6 Special games

- Special games are distinct from daily activities and team challenges.
- Any member can start a special game and invite other group members. The game starts when the invited members accept. There is **no participant cap beyond active group membership** (decided 23 November 2026): the founding group has eight people, so the practical maximum is the group size. The minimums for Wheel and Impostor are set below.
- The special-game creator can set a Birre prize for the winner when the game supports a winner prize. Reserve creator-funded prizes from the creator's Birre balance when the game starts.
- The special games are:
  - **Bet:** a member creates a bet with options. The creator sets a closing time no more than seven days after betting opens and defines how the outcome will be determined. Members, including the creator, place one active Birre wager each, and may change its option or stake until close if their balance covers it. Displayed odds change with the pool until betting closes. Stakes are held in escrow. At least one distinct member other than the creator must place a wager by close; otherwise, refund all stakes (decided 26 November 2026). At resolution, winning bettors split the full pool in proportion to their winning stakes; there is no house cut or separate creator prize. If the result is tied, invalid, or has no winning bets, refund all stakes. The creator may wager like any other member under the same balance rule. The creator records the outcome after close; an administrator resolves disputes.
  - **Wheel:** requires at least two participants. The participant list locks when the draw starts. The creator is a participant by default but may opt out while invitations are open. The creator chooses a prize between 1 and 100 Birre (decided 24 November 2026); it is **not** funded or reserved from their balance. The selected member receives newly credited Birre, and cancelling a wheel refunds nothing because nothing was reserved. The draw is shown as a spinning wheel with the confirmed participants' names and a clear winner reveal.
  - **Impostor:** requires at least four players, randomly assigns one impostor, and privately assigns each player's role. Players discuss outside the app, using in-person conversation or their existing group messaging app; the game does not include chat. Each player casts one secret in-app vote. The group wins only if more than half of valid votes identify the impostor; otherwise, the impostor wins. The non-impostors split the creator-funded prize if they win; otherwise, the impostor receives it. The prize is capped at **100 Birre** and reserved when the game starts. Any indivisible remainder returns to the creator.
  - **Babbo Natale segreto (Secret Santa):** the draw happens outside the app (the group uses drawnames.com). After the game starts, each participant privately registers the recipient assigned to them; the server verifies the registrations form a one-to-one assignment with no self-gifts and locks them once complete. Each participant casts one secret in-app guess of who was assigned to gift them. There is no automatic reveal: the creator explicitly ends the game, which reveals assignments and guesses and credits **50 newly created Birre** to each correct guesser. There is no product minimum beyond the database's two-participant floor for special games, no prize funding or reservation, and no gift-idea field; discussion and the gift exchange happen outside the app.
   - **Intesa vincente:** requires at least three players and has no teams. Each player gets exactly one guessing turn; the server shuffles the turn order and assigns a distinct word from a built-in Italian list. The other players describe the word outside the app. Each turn lasts **60 seconds**, enforced by the database; only the current guesser's button is authoritative (**+1** correct, **−1** wrong, **0** pass), and an expired turn is an automatic pass. Rule-violation penalties are not enforced in-app. The highest personal score wins; the creator sets a prize of **1–100 Birre**, newly credited and split evenly among tied top scorers with any indivisible remainder to the earliest winner. The prize is paid even when every score is zero or negative. Nothing is reserved, so cancellation before the end and administrator voiding move no Birre.
   - **Confessionale degli Ubriachi:** any active member can publish an anonymous confession at any time; each confession is its own game and opens immediately to every other active member, with no invitations. Each member has exactly one guess; the server answers immediately with a correct/incorrect result and never names the author on a wrong guess. Each correct guesser receives **25 newly credited Birre**, with no stake or creator funding and no cap on winners. The author is revealed only to members who guessed correctly and to the author themselves; wrong guessers never see the author, not even after the game ends. A confession closes automatically seven days after publication, or earlier if the author closes it. Nothing is reserved, so closing moves no Birre beyond awards already earned; confessions whose author is no longer an active member are hidden.
- **Birropoly:** a real-time, 40-space property-trading board game in Italian with individual (2–8 players) and team (Birre vs Salsicce) modes. Team members share money, properties and buildings; collective decisions use majority voting with the active player breaking ties and a configurable timeout whose default outcome is "no". Salsicce 🌭 are a private in-game currency: on successful completion **only the winner** converts their final total wealth from the standings (liquid balance plus property mortgage values plus Tavoli/Birrifici resale value) to existing Birre 🍺 at a rate snapshotted at game start (default 100 🌭 = 1 🍺, whole Birre, rounded down); losing players receive no conversion. Cancelled, voided, abandoned and incomplete matches convert nothing. Dice, money, ownership, card order, turn ownership and winners are never trusted from the client.
- **Birre Up!** is a 3D vertical climbing platformer in the Play section. Decisions (15 December 2026): Solo mode records altitude, time and collectibles locally in the Phase 2 prototype; The second mode is **A Squadre**, not a race: an open room that any eligible member joins from a list, with player list, ready state, host-chosen duration and countdown, using the current weekly Birre/Salsicce assignments. Collected 🌭 stay a private run score in Solo; only the winning A Squadre team converts them to Birre at a server-defined rate inside the approved daily reward caps. Solo rewards are `+5 🍺` per zone completed per 24 h (max `25/day`) and `+10 🍺` for a new personal record (max `1/day`); A Squadre pays `+15 🍺` to winners and `+5 🍺` to losers with at most two rewarded matches and `30 🍺/day`. Minimum run duration, altitude-vs-time bounds and per-run idempotency limit farming; all rewards are computed in trusted server code. All five zones (GLATTBRONX, ZÜRICH HB, LETTEN, OKTOBERFEST, PARADISO) are now implemented. Decision (17 December 2026): **no power-ups** — no temporary speed boosts, higher jumps, fall protection or movement assistance; the challenge is purely skill-based. Solo results, personal records and the approved rewards are implemented. The single Birre Up! leaderboard lives on its subpage and ranks maximum altitude with the minimum time needed to reach it; there is no Classifica entry or separate records panel. A Squadre is implemented with 2.5 m rope-joint chains and chain-catch rescue; the winner is the first team to the Paradiso portal or the highest single-member altitude at expiry. See `BIRRE_UP_IMPLEMENTATION.md`.
- Special-game invitations, participation, outcomes, and Birre transactions must be scoped to active group members. Random role assignment and winner selection must use trusted server-side logic.

### 7.7 Daily participation streak

**Decision (30 November 2026):** the current streak and the best streak of all time are group-visible personal statistics.

- A streak day is earned by any official participation in that day's daily activity: a poll vote (a changed vote still counts once), a photo-date guess (right or wrong), a daily challenge submission (including pending or rejected), or a meme submission/vote.
- Streak days are counted on `Europe/Zurich` calendar dates. A day with no drawn daily activity is skipped and does not break the streak; a day with an activity but no participation ends the current run. The activity of the current local day is not counted as missed while it is still open.
- The current streak is the latest completed run; the best streak is the longest run on record. Both are derived from participation history and are shown on the group-inspectable profile and on the owner's Profilo card.
- On every fifth consecutive day (5th, 10th, 15th…), the member receives **50 newly credited Birre** in addition to any other reward for that activity, recorded in the ledger as `streak_bonus` and credited to the season of that activity. The award is credited immediately when that day's participation is recorded, is visible in the Birre movements at once, and is idempotent per member and activity.
- The statistics include historical participation, but no bonus is paid retroactively for activities already closed when this rule took effect. A member removed and later re-invited starts a new streak from their new membership start date.
- Streaks are purely rewarding: there are no penalties, losses, or public shaming for a broken run.
- A special game starts when every invitee accepts. If someone declines, the creator may revise the invite list before starting. Unanswered invitations expire after 24 hours and cannot be extended; the creator can revise the invite list or replace an expired invite.
- Before a special game resolves, cancelling it refunds escrowed bets and returns any reserved creator prize. Only an administrator can void a game after it has started.
- The daily activity should be prominent on Home and have a clear state (scheduled, open, closed/results available).

### 7.8 Ruota della Fortuna giornaliera

- Ogni membro può girare una ruota una volta ogni 24 ore. Il cooldown parte dall'istante del giro completato e non è legato al cambio di giorno o a mezzanotte.
- Il saldo usato dalla ruota è quello **della stagione mensile attiva** (lo stesso valore della classifica mensile e della Home), non il saldo storico. Ogni movimento è scritto nel ledger con la stagione corretta; il saldo negativo è ammesso.
- La ruota ha esattamente dieci esiti: x2, x0.5, Bancarotta, Jackpot +200, +50, +25, +10, −10, −25, −50. x0.5 arrotonda all'intero più vicino (51 → 26); Bancarotta azzera il saldo mensile, anche se negativo.
- Le probabilità variano in modo continuo con il saldo `B`: `d(B) = 0,05 × max(0, 1 − B/1000)` limitato a 0,05 per saldi negativi, `P(+50) = 0,07 + d(B)`, `P(−50) = 0,15 − d(B)`, tutte le altre costanti. La somma è sempre 100% e il valore atteso è `EV(B) = 5 − 0,01 × B` (zero a 500, positivo sotto, negativo sopra; scarto di arrotondamento al massimo 0,015 🍺 per saldi dispari).
- Il risultato, la probabilità e il saldo prima/dopo sono calcolati e registrati lato server con casualità crittografica; il client riceve solo l'esito e anima la ruota fino allo spicchio assegnato, senza poterlo modificare.
- La ruota giornaliera è distinta dalla partita speciale **Wheel**: quest'ultima è un gioco multiplayer con premio a carico del gruppo, mentre la ruota giornaliera è un gioco solitario con premio o penalità sul saldo mensile.
- I giri sono registrati come transazioni del ledger con motivo `wheel_fortune` e sono auditabili; richieste simultanee e retry non possono produrre premi duplicati.

### 7.9 Cronache di Birre

- One weekly journal is generated for the Monday–Sunday week that just ended, at **Monday 12:00 Europe/Zurich**. The first journal covers 30 November – 6 December 2026 even if the feature is live for only part of that week; earlier weeks are not backfilled and there is no minimum-activity gate.
- The journal recaps in-app activity for that week. Per the decision in §5, the generator payload may include display names, bios, role/team tags, monthly and streak statistics, full ledger notes with authors, individual daily/votes and game votes, confession text with authors and guesses, secret game roles and assignments, event and game detail, team-week results, and the previous week's published journal. Emails, auth ids, account settings and browser preferences are still excluded. This is third-party processing only; it does not change what other members can see in the app.
- Generation is server-owned and idempotent by week. Until an AI provider is configured, the generated draft is a deterministic demo marked as such; with provider credentials set, a provider-agnostic OpenAI-compatible adapter receives the raw JSON payload described above and generates the text. The payload carries the exact inclusive `weekLabel` and `weekEndInclusive` alongside the exclusive `weekEnd`; the prompt and a deterministic post-check keep the dated references consistent and always use 🍺 rather than a currency symbol. No API key or provider secret is exposed to the browser.
- The journal is informational: it changes no scores, teams, badges, roles or permissions. Creator and Administrators publish drafts; only published journals are visible to active members. Past demo journals are removed in a confirmed cleanup when a real provider is enabled.

### 7.10 Bacheca delle Memorie

**Decision (7 December 2026):** the group keeps a permanent, group-visible photo board, **Bacheca delle Memorie**, as part of its shared history. It is a simple chronological board, not a rich media album system.

- Members can upload a group photo with an optional caption and the month/year it was taken. Every active member can see every photo; there is no per-photo visibility setting.
- A `Foto del giorno` photo joins the Bacheca automatically when its activity closes and the hidden answer is revealed. Its title becomes the caption and its submitter is credited. The 30-day game-photo deletion no longer applies to images on the board; other game images keep that rule.
- Photos are ordered by the month/year they were taken, then by their exact date when the day is known, then by the date they were added. Photos with no known day sit at the bottom of their month. When the day is known the card shows the full Italian date; otherwise it shows month/year only. A stored image appears only once even if its daily pool entry is drawn again on later dates: board identity is the image, not each draw. Older photos whose images have already been deleted cannot be restored.
- The uploader or an Administrator can remove a photo. A removed member's photos remain in group history with a neutral uploader label.
- Images stay in the private `daily-photos` bucket and are served only through short-lived, server-signed URLs after EXIF/GPS removal. There are no new public URLs.
- Any active member may save an individual Bacheca photo to their device's camera roll. This is an explicit exception to the "no self-service export" decision recorded in `docs/PRIVACY.md`; it is not a structured data export and does not expose hidden game data.
- The board changes no Birre, scores, teams, badges or permissions and sends no push notifications. It is opened from a Home shortcut at `/bacheca` and does not add a sixth primary section.

## 8. Core user journeys

### Join the group
1. An administrator can invite a specific person directly. A direct invitation is bound to the invitee's email, is single-use, and has no expiry. Administrators can also create a shared invitation link.
2. Shared invitation links are reusable, can be revoked, and have no automatic expiry or use limit.
3. A new member opens the invitation or link, verifies their email using a Supabase Auth magic link, and accepts the invitation. No user-created password is required.
4. The server validates and redeems the invitation before activating membership; successful authentication alone does not grant group access.
5. They can use the app immediately after membership becomes active according to their permissions.
6. They become eligible for weekly team competition at the next Monday 00:00 Europe/Zurich assignment after membership activation; they are not added to a competition already underway.

Both invitation methods are supported. Invitation creation and management are administrator-only. Successful authentication does not grant access unless a valid direct invitation or shared link is redeemed.

### Open Home and complete the daily activity
1. A member sees the one shared daily activity for the current Europe/Zurich calendar day.
2. They can participate, subject to the activity's format-specific rules.
3. The member's completion Birre are awarded immediately. For a poll, award the participation Birre on voting and finalize the leading-option bonus after the poll closes. A poll also closes early if every member active when it opened has voted; otherwise the activity closes when the next daily activity starts.

### Open Home and participate
1. A member sees the active monthly season and their current individual position.
2. They see the current week's teams, team scores, and available challenges.
3. They can open the daily activity or another challenge in Play.
4. They can also see recent group activity and upcoming events.

### Participate in a challenge
1. A member sees an available challenge.
2. They participate before its deadline.
3. The app records the result according to explicit rules.
4. Individual and/or team points are awarded according to the challenge's configured scoring rules, with no duplicate awards.

### Create and join an event
1. A member proposes an event with a title, start date/time (and an optional end for multi-day trips), location, and description.
2. Other members view the event and respond.
3. The organizer can update details and communicate changes.
4. Members can see the latest attendance status.

### View rankings
1. A member opens Ranking.
2. They can inspect the individual monthly leaderboard and weekly team results.
3. They can understand the ranking period and scoring basis.
4. They can inspect how their own points were earned and review past seasons.

## 9. MVP boundary

The MVP includes:

- Private access and member identity.
- The five-section navigation and a useful Home dashboard.
- Basic event creation, listing, details, and RSVP only.
- A Play experience with the four daily activity types, two weekly team challenge types, and the special games Bet, Wheel, Impostor, Babbo Natale segreto (Secret Santa), and Intesa vincente.
- Monthly individual Birre and leaderboard.
- Member-owned full Birre transaction history, with the latest five movements visible on the group profile, permanent season-ranking badges, and group-visible current/best daily participation streaks.
- Weekly random team assignment, team challenge scoring, and weekly reward distribution.
- A transparent, auditable points ledger.
- Installable, responsive PWA foundations.

Defer event photos, event discussion, event budgets/expenses, and levels and achievements beyond the agreed permanent season badges. Event QR check-in with a 25 Birre attendance reward is now in scope and shown on the event detail page. Opt-in Web Push notifications are in scope as decided on 24 November 2026: games (invitations, game start/results, the daily activity and the weekly challenge draw), events (created, changed, cancelled, RSVP to the organizer), the start of a new season and the start of a new week. Every category is off until the member enables it. The all-time individual ranking is now in scope: it sums every member's Birre across all seasons and is shown on Classifica. Also defer sophisticated trip itineraries, rich media albums beyond the simple **Bacheca delle Memorie** board, multiple groups, public profiles, and integrations with external social platforms.

For the initial release, event details, RSVP, and QR check-in are the event interactions. Do not add event photos, comments, event polls, or expenses/budgets. Group polls are part of Play.

## 10. Non-goals

At this stage, Birre Calde is not intended to be:
- A public network for discovering strangers.
- A ticketing, payment, or booking platform.
- A general-purpose messaging replacement.
- A commercial beer marketplace.
- A location-tracking application.

## 11. Success criteria

The MVP is useful when invited members can reliably:
- Access the private group from a phone.
- Understand what is happening and what is planned.
- Create an event and respond to it.
- Participate in an individual or team challenge and see a fair, understandable score.
- See their monthly individual position and the weekly team standings.
- Install and reopen the PWA like an app.

Quantitative targets (active members, event participation, retention) should be agreed after the first prototype.

## 12. Open product questions

These require product-owner decisions before the relevant features are fully implemented:

### Games and scoring

### Other product questions

- Applicable privacy/legal requirements for the group still need review. The selected Supabase database region is Zurich, Switzerland (`eu-central-2`); regional hosting alone does not establish legal compliance.

Do not silently resolve these questions in code. Record approved answers in the relevant feature or decision document.
