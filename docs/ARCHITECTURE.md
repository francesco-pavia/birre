# Technical architecture

**Status:** Proposal — confirm before implementation  
**Date:** 2026-11-18

## 1. Proposed stack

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
- **Application layer:** use cases and business rules for events, membership, challenges, and scoring.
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
- `groups`: private social group (even if launch begins with one).
- `group_memberships`: user-to-group membership and role.
- `invitations`: controlled onboarding into a group.
- `events`: shared plans and outings.
- `event_responses`: RSVP per member and event.
- `challenges`: rules, availability window, and challenge type.
- `challenge_participations`: member submissions or participation records.
- `point_transactions`: append-only record of awarded or adjusted points.
- `achievements` and `member_achievements`: definitions and earned achievements.
- `activity_items`: optional feed records derived from relevant actions.

This model is conceptual. Confirm single-group versus multi-group scope and scoring rules before creating migrations.

## 5. Security and authorization

- All application data is private by default.
- Use Supabase Row Level Security (RLS) for database access.
- A member can access group data only if they have an active membership in that group.
- Role-specific operations must be enforced in trusted server/database code.
- Never rely on client-side route guards as the only protection.
- Award points through trusted server-side operations with idempotency protections.
- Keep service-role credentials server-side only.
- Review storage policies for avatars and event media.
- Test both allowed and denied access paths.

## 6. PWA and offline behavior

Initial PWA goal: installability and a reliable app-like shell.

Do not promise full offline editing in the MVP. Start with:
- Cached static assets and app shell where safe.
- Network-aware loading and useful offline messaging.
- Version/update handling.
- No broad caching of private member or event responses until a deliberate strategy is designed.

## 7. Quality strategy

- Unit tests for business rules (especially scoring and permissions).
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
3. Decide whether to support multiple groups in the initial schema.
4. Decide whether server actions, route handlers, or a separate API layer will own mutations.
5. Select validation, form, and test libraries only when needed.
6. Decide whether push notifications are required for the first release.
