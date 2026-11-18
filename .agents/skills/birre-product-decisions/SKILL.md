---
name: birre-product-decisions
description: Apply Birre Calde product decisions when planning or implementing a feature; use when requirements, scope, language, roles, or feature behavior could be ambiguous.
---

# Birre Calde product decisions

Use this skill when a task needs product interpretation, feature planning, or clarification of requirements. Treat the repository documents as the source of truth and keep the assigned issue's scope intact.

## Read the relevant project context

- Start with [`README.md`](../../../README.md) and [`AGENTS.md`](../../../AGENTS.md).
- Read the relevant sections of [`docs/PRODUCT_SPEC.md`](../../../docs/PRODUCT_SPEC.md) and [`docs/FEATURES.md`](../../../docs/FEATURES.md).
- Check [`docs/ROADMAP.md`](../../../docs/ROADMAP.md) for current phase and dependencies.
- Read architecture or design documents when the task affects those areas.

## Product decisions to preserve

- Birre Calde serves one invited, private group. Do not add public profiles, multiple groups, or general-purpose chat.
- The app is game-first; events and shared history support the group's activities.
- The initial interface and user-facing copy are in Italian. Keep the primary navigation label `Home` and daily game format names `Quiz`, `Guess Who?`, `Poll`, and `Daily Challenge` in English.
- Distinguish agreed decisions from proposals and open questions in the docs. In particular, do not treat a proposed feature or technical choice as approved just because it is documented.
- Follow the five agreed primary areas: Home, Gioca, Eventi, Classifica, and Profilo.

## When requirements conflict or are incomplete

If the task, implementation, and product documents disagree, identify the conflict instead of silently choosing one. For ambiguity that affects user-visible behavior, scoring, privacy, permissions, data shape, or architecture, present a small set of concrete options and wait for the product owner. For routine implementation details within approved decisions, use judgment and document a meaningful decision where appropriate.

Keep the change within the issue's agreed scope. Update the relevant product documentation when an approved behavior or decision changes.
