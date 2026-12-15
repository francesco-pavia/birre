# Instructions for coding agents

These instructions apply to every human or AI contributor working in this repository.

## 1. Start with context

Before changing code:

1. Read `README.md`.
2. Read `docs/PRODUCT_SPEC.md` and the relevant sections of `docs/FEATURES.md`.
3. Read `docs/ARCHITECTURE.md` and `docs/DESIGN_SYSTEM.md` before making architectural or UI changes.
4. Check `docs/ROADMAP.md` and the assigned issue/task.
5. Inspect the existing implementation before proposing a new structure.

The documentation is a working source of truth. If it conflicts with the code, do not silently choose one: report the conflict and ask for a decision or document the proposed resolution.

## 2. Product principles

- The product is **Birre Calde**, a private social app for a defined group of friends.
- The primary experience is mobile-first and must work well as a PWA.
- Prioritize clarity, speed, accessibility, and a playful but coherent experience.
- Do not introduce public social-network features or monetization without an explicit product decision.
- Do not assume that a proposed feature, stack, or data model is approved merely because it appears as a proposal in the docs.

## 3. Engineering rules

- Follow the established stack, conventions, and directory structure once implementation decisions are approved.
- Prefer small, focused, maintainable changes over broad rewrites.
- Reuse existing components and utilities; avoid unnecessary dependencies.
- Keep TypeScript strict and avoid `any` unless there is a documented reason.
- Validate untrusted input at system boundaries.
- Enforce authorization on the server/database, not only in the UI.
- Never trust client-submitted points, roles, membership, or permissions.
- Never commit secrets, credentials, private keys, tokens, or real user data.
- Keep environment variables documented in `.env.example`; never put actual secrets there.
- Consider loading, empty, error, offline, and permission-denied states.
- Keep accessibility and responsive behavior in scope.

## 4. Data and security

- Treat the group and its content as private by default.
- Every read and write must be scoped to an authorized group member.
- Define and test authorization policies before exposing database-backed features.
- Use migrations for schema changes; do not rely on manual production-only edits.
- Avoid destructive migrations and data deletion without explicit approval.
- Do not log passwords, tokens, or sensitive personal information.

## 5. Git workflow

- Use `main` for routine work; create a separate branch only when the user asks for isolation or parallel work makes it necessary.
- Keep a task focused. Do not bundle unrelated refactors.
- Check the current branch and repository state first. Do not overwrite another contributor's work.
- Commit with clear, conventional messages.
- Open a pull request only when requested or when a task explicitly requires review before integration.
- If a task overlaps with another active task, stop and coordinate rather than editing the same files concurrently.
- The agent owns CI and database delivery for a task; do not leave these steps to the product owner. After local checks pass, commit and push routine work to `main` without asking.
- After pushing, watch the CI run (`gh run list --branch main`, then `gh run view`/`gh run watch`) and report the result. Fix failed checks and repeat before reporting the task complete.
- If the change contains a new migration, apply it after CI is green: check pending versions with `supabase migration list --remote`, run `supabase db push --remote --yes`, then re-run `supabase migration list --remote` to confirm the remote ledger matches. The product owner has granted standing approval for hosted database pushes, so do not ask for permission each time. Never apply migration SQL by hand or edit an applied migration. If the change has no migration, skip the database step.

## 6. Definition of done

Before reporting completion:

- Implement only the agreed scope.
- Run the relevant formatter, linter, type checker, and tests available in the project.
- Add or update tests for behavior changes.
- Check the mobile layout and relevant PWA behavior for user-facing changes.
- Update documentation when behavior, setup, architecture, or decisions change.
- Report: summary, changed files, checks run and results, known limitations, and follow-up work.
- Do not claim a check passed if it was not run.

## 7. When requirements are unclear

Do not invent product behavior, scoring rules, privacy rules, or technical decisions. State the ambiguity, offer a small number of concrete options, and wait for the product owner when the choice affects users, data, security, or future architecture.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
