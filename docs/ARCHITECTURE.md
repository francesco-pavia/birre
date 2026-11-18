# Technical architecture

**Status:** Partially approved — frontend framework and language selected; remaining stack components are proposals pending confirmation  
**Date:** 2026-11-18

## 1. Proposed stack

The following choices are approved:
- **Web application:** Next.js with the App Router.
- **Language:** TypeScript.

All other technologies in the table below remain proposals until explicitly approved.
- **Backend platform and database:** Supabase, using its managed PostgreSQL database and starting on the Free plan. The project may be upgraded if production availability, capacity, or operational needs outgrow the free tier.
- **Authentication flow:** Supabase Auth passwordless email magic links. After a member opens a QR invitation, the app must preserve the invitation context through email verification and return the member to the onboarding flow before granting group access. The server must validate the invitation and create/activate membership; successful authentication alone does not grant group access.
- **Application hosting and deployment:** Vercel, connected to the GitHub repository for Next.js deployments. Begin with the Hobby plan, subject to its usage limits and eligibility; reassess the plan before production use if the app's usage or commercial status requires it.
- **File storage:** Supabase Storage for member profile photos, event cover images, and Daily Challenge evidence. Access policies must follow group privacy and authorization rules; private submissions and other non-public files must not be exposed through unrestricted public URLs.
- **PWA implementation:** use a web app manifest and Serwist for the service worker, installation support, and update handling, provided its Next.js integration is compatible with the selected Next.js version. Cache only the minimum static resources needed for startup and updates; do not cache private member/group data or enable offline gameplay. When offline, show a clear reconnect message.
- **UI styling and component system:** Tailwind CSS with shadcn/ui components. Use the components as accessible, customizable primitives and adapt their visual styling to the approved Birre Calde design system rather than adopting an unmodified default theme.
- **Testing:** Vitest for unit tests, Playwright for end-to-end browser tests across key mobile and desktop flows, and Supabase integration tests for database behavior, authorization policies, and security-sensitive workflows. Critical scoring and access-control rules must have automated tests.
- **Git and deployment workflow:** develop changes on dedicated feature branches and open pull requests into `main`. Run automated checks and tests on pull requests and provide Vercel preview deployments for review. Protect `main` from direct agent commits; merge approved pull requests to trigger production deployment from `main`.

| Layer | Proposed technology | Rationale |
|---|---|---|
| Web application | Next.js (App Router) | React framework with routing and server-side capabilities |
| Language | TypeScript | Safer refactoring and agent-friendly code |
| UI | Tailwind CSS | Consistent responsive styling |
| Backend platform | Supabase | Managed PostgreSQL, authentication, storage, and realtime |
| Database | PostgreSQL | Relational data and strong authorization options |
| Authentication | Supabase Auth | Managed identity and sessions |
| File storage | Supabase Storage | Avatars and optional event media |
| Hosting | Vercel | Straightforward Next.js deployment |
| PWA | Web manifest + service worker | Installable web experience |

This stack is a recommendation, not yet an approved implementation decision. See the decision records in `docs/decisions/`.

## 2. High-level components

- **Presentation layer:** routes, layouts, accessible UI components, forms, and client-side interaction.
- **Application layer:** use cases and business rules for events, membership, challenges, team assignment, season management, and scoring.
- **Data layer:** typed database access, migrations, and server-side queries.
- **Identity and authorization:** authentication plus group membership and role checks.
- **PWA layer:** manifest, icons, service worker, caching, and update behavior.
- **External services:** email/invitation delivery and other integrations, only when selected.

Keep business rules out of presentation components. A UI component must not be the authority for permissions or score calculation.

## 3. Suggested source layout

The exact structure should be adapted to the chosen framework and generated project:

```text
src/
  app/                 # Routes, layouts, route handlers
  components/
    ui/                # Reusable primitives
    layout/            # Navigation and page structure
    features/          # Feature-specific UI
  features/
    auth/
    members/
    events/
    challenges/
    teams/
    seasons/
    leaderboard/
  lib/
    supabase/          # Supabase clients and helpers
    validation/        # Shared schemas and input validation
    permissions/       # Authorization helpers
  types/               # Shared application types
supabase/
  migrations/
  seed/
public/
  icons/
  manifest.webmanifest
tests/
  unit/
  integration/
  e2e/
```

Avoid creating empty abstractions before they are needed. This is a target organization, not a requirement to generate every directory on day one.

## 4. Initial domain model (conceptual)

Likely entities:
- `users/profiles`: public-facing member profile linked to authenticated identity.
- `group_settings` (or equivalent): configuration for the single private group, including its name and timezone. Do not introduce multi-group creation or group-switching abstractions.
- `memberships` (or equivalent): membership and role for users in the one group, using the three roles `creator`, `admin`, and `member`. The founding group has 8 members and is expected to remain stable; support correct onboarding/removal without building unnecessary complexity for frequent turnover. Enforce exactly one Creator account.
- The Creator role is a reserved singleton role. The Creator has all administrator permissions and is the only principal authorized to grant or revoke the `admin` role. Administrators cannot modify administrator assignments or the Creator role. Revoking `admin` returns the user to `member`.
- `invitations` (or equivalent): support both administrator-issued invitations to specific people and administrator-created shared invitation links. Shared links must be revocable and may optionally enforce a maximum use count. Invitation acceptance must create membership in the single group; validate tokens and enforce all invitation rules server-side.
- `events`: shared plans and outings.
- `event_responses`: RSVP per member and event.
- `challenges`: rules, availability window, challenge type, and scoring mode (individual, team, or both), including the daily-activity flag and publication state.
- `daily_activity_suggestions`: member-submitted ideas with review status and administrator moderation metadata.
- `challenge_participations`: one official submission per member/activity, with format-specific answer or evidence data and timestamps.
- The single group's settings include its timezone, initially set to the IANA identifier `Europe/Zurich`.
- `seasons`: calendar-month individual scoring periods, with start/end dates and lifecycle status.
- `season_badges` (or equivalent): immutable end-of-season records associating every member with their final ranking position and the season month/year; these records power permanent profile badges and season history. Members with equal Birre share the same final position, using dense ranking with no skipped positions (1st, 2nd, 2nd, 3rd, 4th).
- `team_weeks`: weekly competition periods running Monday through Sunday, with status and finalization metadata.
- `team_assignments`: the team to which each member is assigned for a given team week.
- `team_score_transactions` (or equivalent ledger entries): points earned by a team for a challenge during a team week.
- `point_transactions`: append-only individual Birre ledger, including individual awards and weekly team rewards distributed to members.
- `achievements` and `member_achievements`: definitions and earned achievements.
- `activity_items`: optional feed records derived from relevant actions.

### Daily activity and scheduling invariants

### Weekly team challenge invariants

- Weekly team challenges are collaborative within each assigned team: members contribute toward a shared objective and common team score, rather than competing against their own teammates individually.
- The two teams' accumulated weekly scores are still compared at the end of the week; collaboration is within each team, while the existing weekly competition remains between the two teams. Implementations should be able to represent at least three collaborative mechanics: collective targets, combined member contributions, and team puzzles requiring members to combine clues or answers. Team-level success must not depend on every assigned member participating. Model challenge completion from the defined shared objective and valid contributions; do not impose a global all-members-must-contribute condition.
- Contributions to collaborative weekly team challenges update the team's weekly score only; they must not create separate individual Birre awards. Individual Birre are credited to team members only through the established weekly score distribution.
- Administrators manually create the weekly team challenges for now. Do not assume automatic challenge generation or a built-in challenge library in the initial implementation.
- A team week supports 2–3 shorter collaborative challenges plus one overarching head-to-head challenge active for the full Monday–Sunday week. Both teams receive the same objective and are compared on the same measurable outcome (for example, combined kilometres run). Determine the result by comparing aggregate team performance at the end of the week, not by tracking milestone rewards. The challenge affects team points only and must not create separate individual Birre awards. Award **100 team points (Birre)** to the winning team for each shorter challenge and **300 team points (Birre)** to the winning team for the overarching weekly challenge; the other team receives zero points for that specific challenge. Store these awards in the team's shared weekly score ledger. Do not create direct individual Birre awards for challenge participation or victory. With 2–3 shorter challenges, the maximum a team can earn from the weekly challenge set is **500–600 team points**.


- There is exactly one shared daily activity per group-local calendar date.
- The group timezone is the IANA timezone `Europe/Zurich`, not a fixed UTC offset. Calculate each local midnight boundary using timezone-aware date/time logic so daylight-saving transitions are correct.
- The activity opens at local midnight and closes at the following local midnight. The actual elapsed UTC duration may be 23, 24, or 25 hours around daylight-saving transitions.
- At the closing boundary, participation must stop and results/rewards must be finalized safely. Scheduled opening, closing, and result publication must be reliable if a job is delayed or retried.
- Enforce one official participation record per member per activity with a database uniqueness constraint (for example, unique `activity_id + member_id`). Poll votes may be updated until closing; other formats follow their single-attempt/final-submission rules.
- Only administrators can publish/schedule daily activities. Members may create suggestions, but suggestions require administrator review and approval before publication.
- A daily activity awards individual Birre according to its configured rules, with a hard maximum of **100 Birre per member per daily activity**. The configured reward must be visible before participation. It contributes to weekly team points only if explicitly designated as a team challenge.
- Daily Challenge submissions must be reviewed by an administrator. The server records the review outcome and awards the configured Birre only after approval; the client cannot self-certify completion or award points. Each challenge may configure its own reward, which must be visible before participation and must not exceed **100 Birre per member**.
- For Guess Who?, a correct final guess awards **100 Birre** and an incorrect guess awards **0 Birre**. All correct guesses receive the same reward regardless of response speed; no speed-based bonus is permitted.
- Correct answers and successful challenge outcomes may receive performance-based Birre. A Poll awards **20 Birre** for participation regardless of the selected option, with no winning-option bonus. Keep all awards auditable.

### Scoring invariants

- Team assignment is generated once per team week and remains fixed until that week is finalized.
- Include only members whose membership is active at the time the Monday assignment is generated. A member who joins after that assignment becomes eligible at the next Monday assignment; do not insert members into an in-progress team week.
- Two teams should be as balanced as possible; when membership is odd, their sizes may differ by one.
- Each team's weekly points are accumulated independently.
- At weekly finalization, the full team total is credited to every member assigned to that team. Do not divide the team total by the number of members.
- Determine reward recipients from the immutable team assignments for that week, not from current membership status at distribution time. A member who leaves or is removed after assignment remains eligible for that week's reward. Preserve the historical assignment and award in the ledger even though the former member's access is revoked.
- Both teams receive their earned points. There is no winner bonus and no loser penalty. Equal team totals are recorded as a tie and do not alter the full reward for either team.
- At season close, calculate and persist every member's final position. Members with equal Birre share the same position, and positions are not skipped after ties (dense ranking: 1st, 2nd, 2nd, 3rd, 4th); issue each member a permanent badge containing that position and the season month/year.
- Weekly rewards are credited to the monthly season active on the reward-distribution date, not necessarily the season active when the challenges took place. A member who joins mid-month starts earning individual Birre from their membership start date; do not backfill Birre for earlier activity.
- Finalization and reward distribution must be atomic or safely retryable and idempotent. A team-week reward must never be credited twice to the same member.
- The ledger should preserve source team, team week, source challenge, member, amount, and timestamp so rewards can be audited.

This model is conceptual. Confirm the remaining domain and scoring details before creating migrations.

## 5. Security and authorization

- All application data is private by default.
- Use Supabase Row Level Security (RLS) for database access.
- A member can access group data only if they have an active membership in that group.
- Role-specific operations must be enforced in trusted server/database code. In particular, enforce the single-Creator invariant and authorize administrator promotion/demotion exclusively for the Creator; never rely on client-side role controls.
- Never rely on client-side route guards as the only protection.
- Award points through trusted server-side operations with idempotency protections.
- Daily activity publication, participation validation, closing, result reveal, and reward calculation must be controlled by trusted server-side logic; never trust client timestamps or client-submitted scores.
- Team randomization, weekly finalization, and reward distribution must run in trusted server-side code or a database function, never in the client.
- Keep service-role credentials server-side only.
- Review storage policies for avatars and event media.
- Test both allowed and denied access paths.

## 6. PWA and offline behavior

Initial PWA goal: installability and a reliable app-like shell. **All app functionality requires an active internet connection.**

- Detect loss of connectivity and show a clear offline state explaining that the member must reconnect.
- Do not support offline viewing, gameplay, event actions, or queued submissions.
- Cache only the minimum static resources needed for PWA installation, startup handling, and updates; cached resources must not expose private member or group data.
- Use network-aware loading and robust failure handling.
- Handle application version updates so users are not left on stale versions.

## 7. Quality strategy

- Unit tests for business rules (especially scoring, weekly finalization, month-boundary allocation, random team balancing, and permissions).
- Integration tests for database policies and data operations.
- End-to-end tests for sign-in, event creation, RSVP, and challenge participation.
- Type checking and linting in CI.
- Manual mobile checks for installability, navigation, and responsive layouts.

## 8. Environments and secrets

Expected environments:
- Local development.
- Preview/staging.
- Production.

Use environment variables and provide a sanitized `.env.example`. Never commit real credentials. Database migrations should be versioned and applied consistently across environments.

## 9. Open technical decisions

1. Confirm Next.js versus a lighter Vite-based React PWA.
2. Confirm Supabase and Vercel as the backend/hosting providers.
4. Decide how scheduled Monday team assignment and weekly score finalization will be triggered and monitored.
5. Decide whether server actions, route handlers, or a separate API layer will own mutations.
6. Select validation, form, and test libraries only when needed.
7. Decide whether push notifications are required for the first release.
