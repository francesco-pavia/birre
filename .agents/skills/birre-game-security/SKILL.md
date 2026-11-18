---
name: birre-game-security
description: Implement or review Birre Calde membership, authorization, daily activities, team competitions, seasons, or Birre scoring and rewards.
---

# Birre Calde game rules and security

Use this skill for backend, database, authorization, scoring, scheduled work, or security-sensitive feature changes. Read [`AGENTS.md`](../../../AGENTS.md), the relevant rules in [`docs/PRODUCT_SPEC.md`](../../../docs/PRODUCT_SPEC.md) and [`docs/FEATURES.md`](../../../docs/FEATURES.md), and the invariants in [`docs/ARCHITECTURE.md`](../../../docs/ARCHITECTURE.md). Do not implement an unresolved product or architecture proposal as though it were approved.

## Authorization and privacy

- There is one private group. Scope every read and write to an authorized member; enforce access in trusted server or database code, not just in the UI.
- The roles are Creator, Administrator, and Member. There is exactly one Creator; only the Creator can grant or revoke Administrator privileges. Administrators cannot change the Creator or other administrators' roles.
- Validate untrusted input at system boundaries. Never trust client-submitted roles, membership, scores, timestamps, or permissions.
- Keep secrets server-side. Use versioned migrations for schema changes and avoid destructive data changes without explicit approval.

## Scoring and time invariants

- The server is the authority for scoring. Record awards in an auditable ledger with their source and make retries idempotent.
- Individual seasons follow calendar months. Monthly ties use dense ranking; retain season history and badges as specified.
- Team weeks run Monday through Sunday. Team assignment is fixed for that week, and both teams keep their earned points.
- Weekly team challenges are collaborative within each team. Team challenge contributions affect team points only; they do not award individual Birre directly. At week end, distribute each team's full weekly score to every member assigned to that team for that week, even if that person has left before distribution. A tie has no winner bonus or loser penalty.
- The month when a weekly reward is distributed determines which monthly season receives it.
- Daily activities use the group's `Europe/Zurich` IANA timezone. Calculate local midnight boundaries with timezone-aware logic so daylight-saving days may be 23 or 25 hours.
- Keep all timing, eligibility, finalization, and reward calculations in trusted server/database operations. Protect against duplicate participation and duplicate reward distribution.

Before changing a rule or data model, check whether the product documents agree and whether the rule is approved. Add tests for affected business rules and both allowed and denied authorization paths when the implementation supports them.
