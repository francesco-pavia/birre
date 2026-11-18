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
- **Administrators:** trusted members appointed by the Creator. They manage invitations, membership, daily activities, and shared app settings, but cannot grant or revoke administrator privileges or change the Creator role.
- **Members:** everyone else in the group. They participate in activities, organize events, and can submit ideas for daily activities.

The founding group consists of **8 members**, and the product is expected to serve this stable group rather than accommodate frequent membership turnover. Membership changes should still be handled correctly, but should remain a lightweight edge case rather than drive unnecessary product complexity.\n\nBirre Calde serves **one private group only**. Members share the same events, daily activities, competitions, rankings, and group history. Users cannot create, join, or switch between multiple groups within the app. There is exactly one Creator; the Creator role is reserved and cannot be assigned or revoked by an administrator. The Creator can promote a member to Administrator or revoke an Administrator's privileges, returning that person to Member.

## 5. Product principles

- **Private by default:** content is visible only to authorized members.
- **Transparent gameplay:** game scores, Birre totals, rankings, team assignments, and challenge participation are visible to all members of the private group.
- **Personal data stays private:** email addresses, account details, notification preferences, personal settings, and Birre transaction histories are not visible to other members. Profile information and shared group activity follow the visibility rules defined in the feature specification.
- **Game first:** prioritize features that make the group experience more fun, competitive, or rewarding. Avoid duplicating general-purpose messaging and chat features that the group already handles elsewhere.
- **Social, not noisy:** prioritize meaningful group activity over engagement gimmicks.
- **Playful, not punitive:** rankings and challenges should create fun, not shame or pressure.
- **Mobile-first:** core flows must be comfortable on a phone.
- **Low-friction:** creating an event or responding to an invitation should take very few steps.
- **Transparent:** users should understand how points, rankings, and permissions work.
- **Incremental:** launch a coherent MVP before adding complex features.
- **Italian-first:** the initial app experience is in Italian, reflecting the language shared by the founding group. Keep the primary navigation label **Home** in English and retain the daily game format names **Quiz**, **Guess Who?**, **Poll**, and **Daily Challenge** in English.

## 6. Main navigation and product areas

The app is organized around five primary sections:

1. **Home** — the daily dashboard. It highlights the active monthly season, the current weekly team battle, challenges that need attention, recent group activity, and upcoming events. It should quickly answer: "What is happening, and what can I do today?"
2. **Gioca** — the interactive area for quizzes, polls, individual challenges, team missions, predictions, and friendly head-to-head games.
3. **Eventi** — the social planning area for dinners, nights out, parties, outings, and trips, including invitations, RSVPs, and planning details.
4. **Classifica** — individual monthly standings, weekly team results, levels, achievements, and previous season results.
5. **Profilo** — a member's identity, personal statistics, Birre history, achievements, and preferences.

These are the agreed top-level product areas. Exact page layouts and the MVP scope within each area can evolve without changing the five-section structure.

## 7. Competition and scoring rules

Birre Calde has two connected competition cycles: an individual monthly season and a team competition that runs weekly.

### 7.1 Monthly individual season

- A season starts on the **1st day of each calendar month** and ends on the last day of that month.
- Each member has an individual monthly score, displayed as Birre.
- Eligible individual activities and weekly team rewards contribute to this score.
- The individual ranking is based on the Birre accumulated during the active month. Members with the same Birre share the same final position, and positions are not skipped after ties (dense ranking: 1st, 2nd, 2nd, 3rd, 4th).
- At the end of the month, the season is closed and its results should remain available as history; the next month's individual score starts from zero.
- At the end of each season, every member receives a permanent season badge showing their final ranking position and the month/year, for example **“3rd — September 2027”**. The badge remains visible in the member's profile and season history.
- A newly joined member starts accumulating individual monthly Birre as soon as their membership becomes active. Their score begins at zero from that point; no points are awarded retroactively for activity before joining.
- The precise Birre values for individual activities and the level/achievement system remain to be designed.

### 7.2 Weekly team competition

- Weekly team challenges are **collaborative within each team**: teammates work together toward a shared objective and contribute to their team's common weekly score. The challenges are not individual-versus-individual contests. The two teams' accumulated scores are still compared at the end of the week under the existing weekly competition rules. The initial supported collaborative mechanics should include (1) collective targets that the team reaches through combined effort, (2) combined-contribution challenges where each member completes a task toward a shared team outcome, and (3) team puzzles where members combine clues or answers to solve a problem. Team success must not require participation from every assigned member: the team may complete a shared objective through the contributions of only some members. Individual participation is encouraged, but there is no universal 100% participation requirement.


- Every week runs from **Monday to Sunday**.
- On Monday morning, active group members are randomly assigned to **two teams**, split as evenly as possible. If the number of members is odd, team sizes may differ by one.
- Team membership is fixed for that week's competition. A fresh random assignment is made the following Monday.
- Challenges completed during the week add points to the relevant team's shared weekly score.\n- Each team week should include **2–3 shorter collaborative team challenges**, plus **one overarching head-to-head team challenge active for the entire Monday–Sunday week**. Both teams face the same objective and compete directly on the same measurable outcome (for example, the team that collectively runs the most kilometres during the week). The result is determined by comparing the teams' combined performance at the end of the week; this is one direct contest between the teams, not a set of milestones. The challenge contributes to the weekly team competition and awards team points only, with no additional individual Birre. For now, administrators create the shorter weekly team challenges and the overarching weekly challenge manually; no automatic challenge generation or challenge library is part of the agreed scope. Each shorter challenge awards **100 team points (Birre) to its winning team**; the other team receives zero points for that challenge. The overarching weekly challenge awards **300 team points (Birre) to its winning team**; the other team receives zero points for that challenge. These are team-score awards, not individual Birre. With 2–3 shorter challenges, a team can earn up to **500–600 team points** across the week. Contributions to collaborative weekly team challenges award **team points only**; they do not grant additional individual Birre. The only individual Birre credited from the weekly team competition are each member's share of the team's full weekly score distributed at the end of the week.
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
- The ledger should identify the source of each award (individual activity, team-week reward, or an authorized correction).
- The user interface must explain the scoring rules clearly.

### 7.5 Daily activity

- The group has exactly **one shared daily activity** available to all members for each calendar day.
- The group timezone is **Europe/Zurich**. A new activity opens at 00:00 local group time, and the previous day's activity closes at that same boundary. Use the IANA timezone identifier so daylight-saving changes are handled automatically; do not use a permanently fixed UTC offset.
- Each activity is available for that group's local calendar day (normally 24 hours; the elapsed UTC duration may vary at daylight-saving transitions).
- The previous activity closes at midnight. Results are revealed after it closes. Missed activities do not carry over.
- Initially, activities are created and scheduled by administrators. Members may submit ideas for future activities; administrators can review, edit, approve, or reject suggestions. Only administrators can publish or schedule an activity.
- Supported initial formats are **Quiz**, **Guess Who?**, **Poll**, and **Daily Challenge**.
- **Daily Quiz rules agreed:** five questions per quiz, mixed difficulty, equal points for every correct answer, and individual Birre only (no weekly team points). The one-attempt-per-member rule applies.
- The five questions use a **randomized mix of easy, medium, and hard difficulty**; the distribution may vary from day to day while maintaining a balanced experience over time.
- After submitting all five answers, the member sees the correct answers and explanations immediately. This reveal happens before the activity closes, so members who have not yet played are not shown the answers.
- **Question categories:** use a hybrid approach: most quizzes mix different topics, while occasional quizzes may focus on a single daily theme.
- Each correct answer awards **20 Birre**, for a maximum of **100 Birre per quiz**. There is no speed-based bonus.
- **All daily activity formats have a maximum individual reward of 100 Birre per member per activity.** The actual reward may be lower and must be shown before participation.
- **Guess Who?** awards **100 Birre** for a correct final guess and **0 Birre** for an incorrect guess. Every correct guess receives the same reward regardless of response speed; there is no speed-based bonus.
- Whether there is any per-question time limit remains open.
- Each member has one official submission per activity: one quiz attempt, one final Guess Who? guess, one poll vote (which may be changed until closing; participation awards 20 Birre regardless of the selected option), or one official challenge submission. Challenge evidence, such as a photo, may be required by the activity. Attempts and submissions must be enforced server-side.
- Each activity can award individual Birre. Activities explicitly configured as team challenges can also contribute to the current weekly team score. Team scoring is opt-in per activity, not automatic for every daily activity.
- **Daily Challenge submissions are judged by administrators.** The administrator reviews the submitted response/evidence and determines whether the challenge requirements were met before the reward is awarded. The reward is configured per challenge (for example, 30, 60, or 100 Birre), must be displayed before participation, and cannot exceed **100 Birre per member**.
- Correct answers and successful challenge outcomes can earn performance-based rewards. Activities without right or wrong answers, such as polls, can award participation points. Exact point values and detailed scoring curves remain open and must be configured transparently.
- The daily activity should be prominent on Home and have a clear state (scheduled, open, closed/results available).

## 8. Core user journeys

### Join the group
1. An administrator can invite a specific person directly, and administrators can also create a shared invitation link.
2. Shared invitation links can be revoked and may optionally have a maximum number of uses.
3. A new member opens the invitation or link, authenticates using their email address through a passwordless email verification step, and accepts the invitation. No user-created password is required.
4. They become a member of the single private group and can use the app immediately according to their membership permissions.
5. They become eligible for weekly team competition at the next Monday team assignment after their membership becomes active; they are not added to a competition already underway.

Both invitation methods are supported. Invitation creation and management are administrator-only.

### Open Home and complete the daily activity
1. A member sees the one shared daily activity for the current Europe/Zurich calendar day.
2. They can participate once, subject to the activity's format-specific rules.
3. At 00:00 Europe/Zurich, the activity closes and its results become available.
4. Individual Birre and, when configured as a team challenge, team points are awarded according to the activity rules.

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
1. A member proposes an event with a title, date/time, location, and description.
2. Other members view the event and respond.
3. The organizer can update details and communicate changes.
4. Members can see the latest attendance status.

### View rankings
1. A member opens Ranking.
2. They can inspect the individual monthly leaderboard and weekly team results.
3. They can understand the ranking period and scoring basis.
4. They can inspect how their own points were earned and review past seasons.

## 9. MVP boundary

The first usable release should focus on:

- Private access and member identity.
- The five-section navigation and a useful Home dashboard.
- Event creation, listing, details, and RSVP.
- A basic Play experience with a small set of challenge types.
- Monthly individual Birre and leaderboard.
- Weekly random team assignment, team challenge scoring, and weekly reward distribution.
- A transparent, auditable points ledger.
- Installable, responsive PWA foundations.

The following should be considered later unless the product owner reprioritizes them: sophisticated trip itineraries, expense splitting, chat, rich media albums, push notifications unrelated to events, multiple groups, public profiles, and integrations with external social platforms. The initial version may send configurable push notifications for event-related updates only.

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

1. How should ties be displayed in the monthly individual ranking and weekly team result?
2. What exact Birre values and performance-based scoring curves should each daily activity and challenge format use? Daily Quiz has five mixed-difficulty questions, equal points per correct answer (20 Birre each; 100 Birre maximum), and individual-only scoring.
5. How should monthly Birre be handled for a newly joined member? Weekly team eligibility is settled: a new member can use the app immediately but joins the team competition at the next Monday assignment after their membership becomes active. Members who leave or are removed retain eligibility for the weekly reward for any week in which they were assigned to a team, even if they are no longer members at distribution time.
3. Should members be able to hide their ranking or opt out of competitions?
4. Who can create, edit, or approve non-daily challenges? Daily activity publishing is administrator-only; members may submit activity ideas for administrator review.
5. Are event expenses and trip budgets part of the first release?
6. Should events support comments, polls, photo uploads, or only RSVP?
7. What visual personality should the brand have (e.g. warm and convivial, irreverent, retro, minimalist)?
8. Which languages are required at launch?
9. Which hosting region and privacy/legal requirements apply to the group?

Do not silently resolve these questions in code. Record approved answers in the relevant feature or decision document.
