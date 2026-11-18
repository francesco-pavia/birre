# Roadmap

**Status:** Active — product definition  
Progress is tracked here at a high level. Individual tasks should be GitHub Issues with acceptance criteria.

## Phase 0 — Product and technical foundations
- [x] Create initial repository documentation.
- [ ] Confirm MVP scope and remaining product open questions.
- [x] Record agreed product decisions in the specification and feature catalogue as they are made.
- [ ] Approve technical stack and architecture decisions.
- [ ] Approve visual identity direction.
- [ ] Create initial GitHub issue backlog.

## Phase 1 — PWA foundation
- [ ] Initialize application and TypeScript configuration.
- [ ] Add responsive app shell and navigation.
- [ ] Configure PWA manifest, icons, and installability.
- [ ] Add linting, formatting, type checking, and CI.
- [ ] Configure local, preview, and production environments.

## Phase 2 — Identity and private group
- [ ] Implement authentication.
- [ ] Implement member profiles.
- [ ] Implement administrator-issued invitations and revocable shared invitation links, including optional use limits, plus membership flow.
- [ ] Implement Creator, Administrator, and Member roles with server-enforced role assignment permissions.
- [ ] Add and test database authorization policies.

## Phase 3 — Events
- [ ] Event list and detail views.
- [ ] Event creation, editing, and cancellation.
- [ ] RSVP flow.
- [ ] Home view with upcoming events and recent activity.

## Phase 4 — Play and leaderboard
- [ ] Agree scoring rules and challenge formats.
- [ ] Implement challenge participation.
- [ ] Implement point transaction ledger.
- [ ] Implement leaderboard and member statistics.
- [ ] Add anti-duplication and authorization tests.

## Phase 5 — Polish and launch
- [ ] Accessibility and responsive QA.
- [ ] PWA install/update/offline QA.
- [ ] Security and privacy review.
- [ ] End-to-end tests for core journeys.
- [ ] Invite initial group and collect feedback.

## Later / candidate features
- Rich trip itinerary planning.
- Shared expenses and budgets.
- Photo albums and event memories.
- Comments and polls.
- Push notifications.
- More challenge types, teams, seasons, and achievements.


## Current focus

**Phase 0 — product definition and documentation is the active task.** Product decisions are being discussed and recorded in `PRODUCT_SPEC.md` and `FEATURES.md`. This is deliberate project work, not merely note-taking.

### Agreed so far
- Five primary sections: Home, Play, Events, Ranking, Profile.
- One private group only; no multi-group creation or switching.
- Both administrator-issued individual invitations and shared invitation links; shared links are revocable and may optionally have a use limit.
- Three roles: one Creator, Administrators appointed/revoked only by the Creator, and Members.
- Weekly team rewards go to everyone assigned to a team for that week, even if they leave or are removed before distribution.
- Founding group: 8 members, expected to remain stable; membership changes are supported as edge cases rather than a central product flow.\n- New members can access the app immediately and start monthly individual XP from their membership start date, with no retroactive points; they join the weekly team competition at the next Monday assignment after their membership becomes active.
- One shared daily activity per Europe/Zurich calendar day, administered by admins; members can submit ideas.
- Daily Quiz: five questions, randomized mixed difficulty, equal scoring, 20 XP per correct answer (100 XP maximum), individual XP only, one attempt.
- Quiz feedback: correct answers and explanations appear after all five answers are submitted.
- Quiz topics: mostly mixed topics, with occasional single-theme quizzes.
- Monthly individual seasons and weekly randomly assigned team competitions, with the agreed score distribution rules in the product specification.
- Equal monthly XP totals share the same final ranking position, using dense ranking with no skipped positions (e.g. 1st, 2nd, 2nd, 3rd); every member receives a permanent end-of-season badge with their position and season month/year.
- A tie in the weekly team competition does not change rewards: both teams receive their full accumulated points.

### Still to do in Phase 0
- Resolve remaining product questions in `PRODUCT_SPEC.md` (one group and both invitation methods are decided).
- Confirm MVP scope and priorities.
- Decide the technical stack and architecture; the current stack is still a proposal.
- Agree visual identity and design direction.
- Create GitHub Issues for implementation tasks once the MVP is sufficiently defined.

Do not start broad feature implementation until the MVP scope, data/privacy model, and core scoring decisions are sufficiently clear. When a product decision is confirmed, update the relevant docs and keep this roadmap's summary current.
