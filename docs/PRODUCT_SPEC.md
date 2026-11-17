# Birre Calde — Product specification

**Status:** Draft v0.1  
**Product owner:** Francesco  
**Last updated:** 2026-11-18

## 1. Product vision

Birre Calde is a private digital clubhouse for a group of friends. It should make it easier and more fun to stay connected, organize things together, keep track of shared experiences, and add a playful competitive layer to group life.

It is not intended to be a public social network. The default audience is a known, invited group.

## 2. Problem to solve

Plans, conversations, events, photos, and friendly competitions often end up scattered across messaging apps, calendars, spreadsheets, and social platforms. Birre Calde aims to provide one shared space for the group's activities and history.

## 3. Product goals

1. Make group activity and upcoming plans easy to discover.
2. Reduce friction when proposing and organizing outings and trips.
3. Encourage participation through lightweight games, challenges, and friendly rankings.
4. Preserve a shared history of events and achievements.
5. Feel excellent on a phone and be installable without requiring an app-store release.

## 4. Target users

- **Members:** invited friends who participate in the group.
- **Organizers:** members who create and manage events or trips.
- **Administrators:** trusted members who manage invitations, membership, and group settings.

A person may hold more than one role. Exact role permissions are to be defined before implementation.

## 5. Product principles

- **Private by default:** content is visible only to authorized members.
- **Social, not noisy:** prioritize meaningful group activity over engagement gimmicks.
- **Playful, not punitive:** rankings and challenges should create fun, not shame or pressure.
- **Mobile-first:** core flows must be comfortable on a phone.
- **Low-friction:** creating an event or responding to an invitation should take very few steps.
- **Transparent:** users should understand how points, rankings, and permissions work.
- **Incremental:** launch a coherent MVP before adding complex features.

## 6. Proposed information architecture

The initial navigation proposal has five areas:

1. **Home** — group activity, announcements, upcoming events, and shortcuts.
2. **Events** — outings, dinners, parties, trips, RSVPs, and event details.
3. **Play** — quizzes, polls, challenges, and other group games.
4. **Leaderboard** — points, rankings, levels, and achievements.
5. **Profile** — member identity, personal statistics, preferences, and account settings.

This is a starting proposal, not a frozen navigation decision. A dedicated trips area may be warranted if trip planning grows beyond event functionality.

## 7. Core user journeys

### Join the group
1. A new member receives an invitation.
2. They authenticate and accept the invitation.
3. They see the group home and their profile.
4. They can participate according to their membership permissions.

### Create and join an event
1. A member proposes an event with a title, date/time, location, and description.
2. Other members view the event and respond.
3. The organizer can update details and communicate changes.
4. Members can see the latest attendance status.

### Participate in a challenge
1. A member sees an available challenge.
2. They participate before its deadline.
3. The app records the result according to explicit rules.
4. Points or achievements are awarded only once per eligible participation.

### View group rankings
1. A member opens the leaderboard.
2. They can understand the ranking period and scoring basis.
3. They can inspect how their own points were earned.

## 8. MVP boundary

The first usable release should focus on:

- Private access and member identity.
- A simple group home.
- Event creation, listing, details, and RSVP.
- A basic leaderboard with a transparent, auditable points ledger.
- A small set of manually configured challenges or activities.
- Installable, responsive PWA foundations.

The following should be considered later unless the product owner reprioritizes them: sophisticated trip itineraries, expense splitting, chat, rich media albums, automated recurring competitions, push notifications, multiple groups, public profiles, and integrations with external social platforms.

## 9. Non-goals

At this stage, Birre Calde is not intended to be:
- A public network for discovering strangers.
- A ticketing, payment, or booking platform.
- A general-purpose messaging replacement.
- A commercial beer marketplace.
- A location-tracking application.

## 10. Success criteria

The MVP is useful when invited members can reliably:
- Access the private group from a phone.
- Understand what is happening and what is planned.
- Create an event and respond to it.
- Participate in a challenge and see a fair, understandable score.
- Install and reopen the PWA like an app.

Quantitative targets (active members, event participation, retention) should be agreed after the first prototype.

## 11. Open product questions

These require product-owner decisions before the relevant features are fully implemented:

1. Is there exactly one group, or should the data model support multiple groups from the beginning?
2. Who can invite new members, and should invitations be links, email-based, or admin-created accounts?
3. Should the leaderboard be cumulative, seasonal, event-based, or offer multiple views?
4. Which actions earn points, and who can create or approve challenges?
5. Should members be able to hide their ranking or opt out of competitions?
6. Are event expenses and trip budgets part of the first release?
7. Should events support comments, polls, photo uploads, or only RSVP?
8. What visual personality should the brand have (e.g. warm and convivial, irreverent, retro, minimalist)?
9. Which languages are required at launch?
10. Which hosting region and privacy/legal requirements apply to the group?

Do not silently resolve these questions in code. Record approved answers in the relevant feature or decision document.
