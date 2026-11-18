# Feature catalogue

**Status:** Draft — product structure and competition rules agreed; detailed scope remains open  
This document describes intended behavior at a product level. Detailed acceptance criteria belong in individual implementation issues.

**Product positioning:** Birre Calde is a game-first experience for one private group. Features should support gameplay, friendly competition, participation, rewards, and shared group activities. It complements the group's existing messaging app rather than replacing it; general-purpose chat and messaging are not core features.

**Language:** Italian is the default user-facing language for the initial release. Keep the primary navigation label **Home** in English, and retain the four daily game format names **Quiz**, **Guess Who?**, **Poll**, and **Daily Challenge** in English. Other navigation labels, interface copy, activity instructions, notifications, and system messages should use natural, consistent Italian.

## 1. Home

**Purpose:** Be the daily starting point and show members what is happening, what needs attention, and how they can participate.

The Home dashboard should bring together:
- **Monthly season card:** current month, personal Birre, individual position, and time remaining.
- **Weekly team battle card:** the member's current team, both team scores, weekly progress, and time remaining.
- **Active challenges:** available daily activities, team missions, deadlines, and shortcuts into Play.
- **Group activity:** recent events, challenge completions, and other meaningful updates.
- **Upcoming events:** the next dinners, nights out, parties, outings, and trips.
- **Useful shortcuts:** create/propose an event, open a challenge, or view the rankings.

Home should prioritize actionable and time-sensitive information. It should not become a complex algorithmic feed. The exact visual hierarchy can be refined during design.

The **daily activity** must be a prominent Home item, showing its format, prompt/preview, open or closed state, participation status, deadline, and results when available. There is exactly one shared activity for each group-local calendar day. On the Play screen, the daily activity is the featured item and remains visible for the entire group-local day, including after a member completes it. For completed activities, show the member's completion state, result, and Birre earned instead of removing the activity; keep it visible until the daily activity closes at midnight.

## 2. Play

**Purpose:** Host the interactive activities that make the group fun to use regularly.

Potential formats:
- Daily quizzes and trivia.
- Polls and predictions.
- Individual challenges.
- Weekly team missions and collaborative challenges.
- One-to-one or team duels.
- Time-limited special challenges.

The Play area is a **single screen** that organizes activities into three clear sections: **Daily games**, **Weekly team challenges**, and **Special games**. These are sections within the Play screen, not separate primary-navigation tabs. The specific formats listed above remain subject to the detailed rules and scope defined elsewhere in this document. Within the screen, **Daily games appear first and receive the strongest visual emphasis**, followed by Weekly team challenges and then Special games. This ordering prioritizes the core daily engagement loop while keeping the other activities discoverable. Give individual game formats their own recognizable illustrations and visual themes, while retaining consistent shared card layouts, typography, spacing, and interaction patterns across the Play screen.

### Daily activity

The daily activity is the shared daily ritual and initially supports four formats, retaining their English names: **Quiz**, **Guess Who?**, **Poll**, and **Daily Challenge**.

- Exactly one activity is available to the group per local calendar day.
- The group timezone is **Europe/Zurich**. The activity opens at 00:00 and closes at the next 00:00 in that timezone. The IANA timezone must be used so daylight-saving changes are respected.
- Results are revealed after closing; missed activities do not roll over.
- Administrators create, edit, and schedule activities. Members can submit ideas; administrators can review, edit, approve, or reject them. Only administrators can publish/schedule.
- One official submission is allowed per member per activity. Quiz: one attempt. Guess Who?: one final guess. Poll: one vote, editable until closing; participation awards 20 Birre regardless of the selected option, with no winning-option bonus. Daily Challenge: one official submission, with evidence when required.
- The server enforces participation limits and closing times.
- **Daily Challenge submissions require administrator judgment.** An administrator reviews the member's official submission and any required evidence, then records whether the challenge criteria were met. Birre are awarded only after this review, according to the reward configured for that challenge (for example, 30, 60, or 100 Birre), which must be displayed before participation and is capped at **100 Birre per member**.
- Individual Birre may be awarded for every format. Each daily activity has a maximum individual reward of **100 Birre per member**; the actual reward may be lower and must be displayed before participation. A daily activity contributes team points only when explicitly configured as a team challenge.
- Correct answers/successful outcomes can earn performance-based Birre. A Poll awards **20 Birre** for participation, regardless of the selected option; there is no winning-option bonus. Exact point values for other formats remain undecided.

#### Daily Quiz — agreed configuration

- Five questions per daily quiz.
- Randomized mix of easy, medium, and hard questions; the distribution may vary each day while aiming for a balanced experience over time.
- Equal points for each correct answer; no speed-based scoring.
- Awards individual Birre only and does not contribute to the weekly team score.
- One attempt per member.
- After submitting all five answers, the member immediately sees the correct answers and explanations. This happens before the daily activity closes, so it does not reveal answers to members who have not played.

Question categories use a hybrid approach: most quizzes mix different topics, while occasional quizzes may focus on a single daily theme.

Each correct answer awards **20 Birre**, for a maximum of **100 Birre per quiz**. There is no speed-based bonus.

#### Guess Who? — agreed rule

- Each member submits one final guess.
- Every member who guesses correctly receives **100 Birre**; an incorrect guess receives **0 Birre**.
- All correct guesses receive the same reward regardless of response speed; there is no speed-based bonus.

Still to decide: whether there is any per-question timer.

### General challenge configuration

Each challenge must define:
- Who can create and participate.
- Whether it is individual, team-based, or both.
- Start and end time.
- Eligibility and attempt limits.
- Scoring rules and tie handling.
- Whether results are automatic or require organizer approval.
- How duplicate submissions or retries are prevented.

The challenge experience should clearly show the reward before participation. A challenge may award personal Birre, team points, or both, depending on its rules. The exact Birre values for activity formats remain to be designed.

## 3. Events

**Purpose:** Coordinate shared plans and bring members together offline.

Agreed capabilities:
- **Every group member can create events**; event creation is not restricted to administrators.
- The event creator is the organizer and can edit or cancel only the events they created. Other members cannot edit or cancel someone else's event. When an organizer cancels an event, it is removed from the member-facing event lists and does not appear as a cancelled item in event history.
- Title, description, date/time, location, and optional cover image.
- Organizer and participant list, including a visible record of members who actually attended and successfully checked in.
- RSVP states such as Going, Maybe, and Can't go.
- Past events remain visible in the event history for **30 days** after they take place, together with their confirmed attendee list. After this period, they are removed from the member-facing event history.
- Event detail page with the latest information.
- Filter upcoming and past events.
- **Members earn individual Birre for participating in events**, to encourage real-world socializing. Attendance is confirmed through an in-app QR-code check-in: the organizer presents a **dynamic QR code** for the event and participants scan it with the app. The QR code changes over time and contains a short-lived, server-verifiable token, so a screenshot or previously shared code cannot be reused later. Check-in is accepted only during the event's configured attendance window. A successful check-in records that member's attendance; an RSVP alone does not earn Birre. The server must validate token freshness and event eligibility and prevent duplicate check-ins or rewards for the same member at the same event.
- **Organizers also earn individual Birre based on the number of participants who successfully check in:** 20 Birre per checked-in participant. Each participant who checks in earns **50 individual Birre**. For example, an event with 7 checked-in participants awards 50 Birre to each participant and 140 Birre to the organizer. Organizer rewards are calculated from successful participant check-ins, not RSVPs. Event attendance and organizer rewards contribute only to individual Birre (and therefore the monthly and all-time individual rankings); they never contribute to the weekly team score, which is reserved exclusively for weekly team challenges.
- Optional comments, polls, reminders, and shared links (scope to be decided).

Events include dinners, nights out, parties, day trips, multi-day trips, and other group outings. In the initial version, trips are handled as ordinary events using the same event fields and lifecycle. There is no separate trip type, dedicated multi-day planning flow, itinerary, budget tracking, or packing checklist. These capabilities may be reconsidered in a future version.

## 4. Ranking

**Purpose:** Make individual progression and the weekly team competition transparent and fun.

The Classifica section provides two clearly separated views, accessible through two tabs: **Mensile** and **All-time**. Mensile shows the active monthly season leaderboard; All-time shows the cumulative honorary leaderboard. Keep the two rankings distinct and make the currently selected period clear.

### Monthly individual leaderboard

- A season starts on the first day of each calendar month and ends on the last day.
- Every member accumulates individual Birre during the month.
- The leaderboard ranks members by their Birre for the active season. Members with equal Birre share the same final position, and positions are not skipped after ties (dense ranking: 1st, 2nd, 2nd, 3rd, 4th).
- At month-end, results are archived and the next season starts from zero.
- At the end of each season, every member receives a permanent badge showing their final position and the season month/year (for example, **“3rd — September 2027”**). Badges remain visible on member profiles and in season history.
- Members should be able to inspect the transactions that make up their score.


### All-time leaderboard

- Provide a separate all-time individual leaderboard ranking members by the total individual Birre they have earned since joining the group.
- The all-time total is cumulative and does not reset at the start of a new monthly season.
- Keep this ranking distinct from the monthly seasonal leaderboard; weekly team rewards count toward both because they are credited as individual Birre.
- The all-time leaderboard is honorary only: it does not unlock rewards, titles, badges, or other gameplay advantages.

### Weekly team competition

Weekly team challenges are collaborative within each team. Members work together toward shared objectives and contribute to a common team score; the challenge mechanics should encourage cooperation rather than individual-versus-individual competition. The two teams' total scores are still compared at the end of the week as part of the existing weekly team competition. Support three collaborative mechanics: collective targets (the team reaches a shared measurable goal), combined contributions (members each complete a task toward a shared outcome), and team puzzles (members combine clues or answers to solve a problem). A team can succeed through the contributions of some members; every assigned teammate is not required to participate. Encourage broad participation without imposing a universal 100% participation requirement.


- The competition runs Monday through Sunday.
- The two teams have permanent names: **Birre** and **Salsicce**. These names do not change from week to week; only their member assignments are reshuffled.
- Every Monday morning, members are randomly assigned to Birre or Salsicce, split as evenly as possible (team sizes differ by no more than one when the member count is odd).
- Team assignments remain fixed for the week.
- Team challenges add points to the team's shared weekly total.
- Each week includes **2–3 shorter collaborative team challenges** and **one overarching head-to-head team challenge active for the full Monday–Sunday week**. Both teams face the same objective and compete directly on the same measurable outcome (for example, the team that collectively runs the most kilometres during the week). Compare each team's combined performance at the end of the week to determine the result; this is one direct contest, not a sequence of milestones. The challenge contributes to the weekly team competition and awards team points only.
- **Challenge creation:** administrators create the weekly team challenges manually for now; automatic generation and a reusable challenge library are not currently in scope.
- **Challenge scoring:** the winning team receives **100 team points (Birre)** for each shorter challenge; the other team receives zero for that challenge. The winner of the overarching weekly challenge receives **300 team points (Birre)**; the other team receives zero for that challenge. These points go to the shared team score, not directly to individual members. Across the 2–3 shorter challenges and the overarching challenge, each team can earn up to **500–600 team points** in a week.
- Participation or contributions to collaborative weekly team challenges do not award additional individual Birre; they contribute only to the team's shared weekly score. Individual monthly Birre are credited through the existing weekly team reward distribution.
- Both teams retain all points earned; neither team's score is discarded.
- At the end of the week, each team's full accumulated score is awarded to every member of that team and added to their individual monthly Birre. The score is not divided by team size.
- Reward eligibility follows the week's team assignment: everyone assigned to a team receives that team's weekly reward, even if they leave or are removed from the group before the reward is distributed.
- There is no winner bonus and no loser penalty. The higher-scoring team is recognized as the weekly winner, but this recognition does not affect rewards. If both teams finish with equal points, the result is a tie; both teams still receive their full accumulated points.
- Weekly team assignments and results remain available as history.

### Month-boundary handling

The season that receives a weekly team reward is determined by the date on which the reward is distributed. For example, if a week crosses from November into December and the reward is distributed on the first Monday in December, the reward counts towards December's season.

### Integrity and transparency

- Points must be awarded by trusted server-side logic.
- Store every award in an auditable ledger with its source and timestamp.
- Make reward distribution idempotent so a retry cannot award the same weekly score twice.
- Keep team points and individual Birre conceptually distinct, even though the weekly team score is added to each member's Birre at distribution time.
- Display the rules and point history to members.

### Levels and achievements

Potential additions:
- Levels or titles based on cumulative or seasonal progression (exact basis to be decided).
- Badges for participation, consistency, achievements, or memorable group moments.
- Monthly winners and season archive.
- Personal activity and score history.

Avoid adding punitive streak mechanics or rewards that shame members for inactivity.

## 5. Profile

**Purpose:** Give each member a recognizable identity and a personal overview.

Profile personalization:
- Members can upload and use their own personal photos as profile pictures. Profile photos are visible to every member of the private group; there is no per-photo visibility setting. Do not provide a curated library of illustrated or pre-made avatars.
- Members can set and edit a short personal bio.
- Members can set and edit their display name and nickname.

Keep the profile's default view simple and uncluttered. It should show the member's photo, display name/nickname, short bio, membership role (**Creator, Administrator, or Member**), current team, and a concise summary of current monthly Birre and ranking. Include a clearly labelled **Inspect profile** action that opens a separate detailed view.

The detailed profile inspection view is visible to every member of the private group and shows the selected member's statistics and history, including current and historical monthly rankings, all-time Birre total and all-time leaderboard position, participation statistics, earned achievements, and permanent season badges. The membership role should be clearly visible, but it is informational and does not grant permissions by itself. Birre transaction history should remain private to the profile owner by default unless a separate sharing decision is made. Do not expose private email addresses, account metadata, or other private settings to other members.

The profile owner can also see their join date, Birre transaction history, and account, notification, and privacy settings.

### Privacy and group visibility

- Game-related information is transparent to all group members: individual Birre totals, monthly and all-time rankings, team assignments and scores, and participation in daily and weekly challenges.
- Profile photos, display names/nicknames, bios, membership roles, and the agreed detailed profile statistics are visible to all group members. Members can choose what to write in their optional bio, but profile photos do not have per-photo visibility controls.
- Event information and confirmed attendance records are visible to group members as part of the shared group experience.
- Private account information, including email addresses and account settings, is never exposed to other members.
- Birre transaction history is private to the profile owner.
- Notification preferences and other personal settings are private to the profile owner.
- Access to all group content is restricted to authorized members; this visibility policy does not make the group or its content public.

## 6. Notifications

Push notifications are initially limited to **event-related updates**. Do not send push notifications for daily games, weekly team challenges, team assignments, rankings, or season changes in the initial version.

Potential event notification triggers are:
- A new event is created.
- An event's date, time, or location changes.
- An event is cancelled.
- A comment is added to an event the member organizes or is attending.
- An attendee changes their RSVP, notifying the event organizer.

Members can customize which event notification types they receive. The exact recipient rules for new events and event updates, and the available preference granularity, should be defined during detailed design. Notifications should be useful and restrained rather than noisy.

## 7. Authentication and account access

- Members authenticate using their email address; the app does not require or store a user-created password.
- Sign-in is passwordless and relies on an email-based verification step, such as a one-time sign-in link or code.
- The exact verification method and session behavior remain to be decided during technical design.
- Authentication alone does not grant access to the private group: users must also have an accepted, active membership or a valid invitation flow.

## 8. Administration and membership

The founding group consists of 8 members and is expected to remain stable. Membership onboarding and removal should work correctly, but frequent turnover is not a core product assumption. A newly accepted member can access the app immediately and starts accumulating individual monthly Birre from their membership start date, with no retroactive points. They enter the weekly team competition only at the next Monday team assignment after their membership becomes active; they are not added to a team mid-week. Members assigned to a team retain that week's reward even if they later leave or are removed.

Birre Calde supports one private group. There is no group creation, multi-group membership, or group switching. All members share the same group space, events, activities, competitions, rankings, and history.

The app includes a dedicated **Admin panel** that is visible and accessible only to the Creator and Administrators. Members do not see administrative navigation or controls. The panel groups the tools for managing the private group and its activities; permissions within it still follow the Creator/Administrator hierarchy below. The panel also includes an administrative dashboard with group-level statistics: total membership, recent activity, daily-game participation, event participation, and weekly/monthly engagement. These are operational overview metrics, not additional member rankings or rewards.

Potential capabilities:
- Invite specific people directly.
- Create a shared invitation link for easier onboarding. The shared link is long-lived and has no automatic expiry or scan/use limit, but administrators can revoke it at any time.
- Provide a printable QR code that encodes the shared invitation link. Friends scan it to open the invitation/onboarding page, access the installable web app, authenticate with their email using passwordless verification, and join the private group.
- Onboarding should explicitly guide every invited member to add Birre Calde to their phone's home screen as an installable PWA. Provide platform-appropriate instructions (including the manual Add to Home Screen flow on iOS) before or during first-time setup. The app should remain accessible in the browser if installation is temporarily unavailable.
- The QR code is a convenient representation of the invitation link, not a separate authentication mechanism. It inherits the invitation link's revocation status.
- Revoke or otherwise manage outstanding invitations and remove members.
- Invitation creation and management are administrator-only.
- The single Creator has all administrator permissions and is the only role allowed to promote Members to Administrator or revoke administrator privileges.
- Administrators cannot appoint other administrators, revoke another administrator's privileges, or assign/change the Creator role.
- Revoking administrator privileges returns that person to the Member role. The Creator role is reserved for one account and cannot be changed through ordinary administrator controls.
- Manage group settings.
- Create, schedule, and manage challenges, including daily activities.
- Review, edit, approve, or reject member-submitted daily activity ideas.
- Only administrators can publish or schedule daily activities; all members may submit ideas.
- Manually award or deduct individual Birre from a member's balance to correct mistakes or handle exceptional situations. Every adjustment must be recorded as an auditable transaction with the administrator, affected member, amount, timestamp, and a reason; existing transactions must not be silently overwritten or deleted.
- Review membership and pending invitations.

Permissions must be enforced on the backend/database, not merely hidden in the interface.

## 8. PWA requirements

- Responsive mobile-first interface.
- Web app manifest with app name, icons, and theme colors.
- Installability on supported browsers.
- Service worker and deliberate caching strategy for installability and application updates.
- An active internet connection is required for all app functionality. When offline, show a clear message explaining that the member must reconnect; do not offer offline access to cached app data or actions.
- Update strategy that avoids leaving users on stale application versions.

The PWA may cache the minimum static resources needed for installation and startup handling, but gameplay, events, profiles, rankings, and all other app features require an active connection. Do not cache private API responses or member data for offline use.
