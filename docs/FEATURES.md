# Feature catalogue

**Status:** Draft — proposed scope  
This document describes intended behavior at a product level. Detailed acceptance criteria belong in individual implementation issues.

## 1. Home

**Purpose:** Give members a quick overview of the group's current activity.

Potential content:
- Upcoming events and pending invitations.
- Recent group activity (new event, RSVP, completed challenge).
- Announcements or pinned information.
- Shortcuts to create an event or open a challenge.

MVP: upcoming events and a simple activity feed. Avoid building a complex algorithmic feed.

## 2. Events and outings

**Purpose:** Coordinate shared plans.

Proposed capabilities:
- Create, edit, and cancel an event.
- Title, description, date/time, location, optional cover image.
- Organizer and participant list.
- RSVP states such as Going, Maybe, and Can't go.
- Event detail page with latest information.
- Filter upcoming and past events.

Questions: Can all members edit an event? Are comments, polls, reminders, and expense tracking in scope?

## 3. Trips

**Purpose:** Support plans that span multiple days and contain multiple activities.

Potential capabilities:
- Trip dates, destination, organizer, participants.
- Itinerary with dated activities.
- Shared notes and useful links.
- Optional budget and expense tracking.
- Packing or preparation checklist.

Recommendation: initially model a trip as a specialized event or event collection only if the requirements stay simple. Build a separate trip domain when itinerary, costs, or multiple sub-events justify it.

## 4. Play and challenges

**Purpose:** Add lightweight shared games and friendly competition.

Possible formats:
- Quizzes and trivia.
- Polls and predictions.
- Time-limited group challenges.
- Attendance or participation challenges.
- One-to-one or team duels.

Each challenge must define:
- Who can create and participate.
- Start and end time.
- Eligibility and attempt limits.
- Scoring and tie-breaking rules.
- Whether results are automatic or require organizer approval.

MVP recommendation: start with one or two simple challenge types. Do not implement a generic game engine prematurely.

## 5. Leaderboard and progression

**Purpose:** Show playful recognition for participation.

Potential elements:
- Total points (XP).
- Ranking for a defined period.
- Levels or titles.
- Achievements and badges.
- History explaining why points were earned.

Important requirements:
- Store point changes in an auditable ledger.
- Prevent duplicate awards for the same eligible action.
- Calculate rankings from trusted server-side data.
- Make scoring rules visible.
- Define how corrections and disputes are handled.

The scoring formula, reset schedule, and opt-out behavior are open decisions.

## 6. Member profiles

**Purpose:** Give each member a recognizable identity in the group.

Potential fields:
- Display name and avatar.
- Short bio or nickname.
- Join date.
- Achievements and participation statistics.
- Account and privacy settings.

Do not expose private email addresses or account metadata to other members by default.

## 7. Notifications

Potential notification types:
- Event invitation or update.
- RSVP or organizer update.
- New challenge.
- Challenge deadline or result.

MVP: in-app notifications or clear activity updates. Push notifications should be added only after the PWA deployment and permission experience are tested.

## 8. Administration and membership

Potential capabilities:
- Invite and remove members.
- Assign administrator privileges.
- Manage group settings.
- Moderate or correct challenge results.
- Review membership and pending invitations.

Permissions must be enforced on the backend/database, not merely hidden in the interface.

## 9. PWA requirements

- Responsive mobile-first interface.
- Web app manifest with app name, icons, and theme colors.
- Installability on supported browsers.
- Service worker and deliberate caching strategy.
- Clear offline/failure behavior.
- Update strategy that avoids leaving users on stale application versions.

Do not cache private API responses or member data indiscriminately. Offline support should be designed around explicit privacy and synchronization rules.
