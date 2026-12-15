# Coding-agent workflow

## 1. Source of truth

- Product intent: `docs/PRODUCT_SPEC.md`
- Feature behavior: `docs/FEATURES.md`
- Technical constraints: `docs/ARCHITECTURE.md`
- Visual conventions: `docs/DESIGN_SYSTEM.md`
- Priorities: `docs/ROADMAP.md`
- Repository-wide agent rules: `AGENTS.md`

GitHub Issues define the scope of an individual assignment. If an issue conflicts with the docs, stop and ask for clarification.

## 2. Task lifecycle

1. Product owner creates or approves an issue.
2. Orchestrator checks dependencies and identifies files/components affected.
3. Agent claims one task and works on `main` by default. Create a separate branch only when the user asks for isolation or parallel work makes it necessary.
4. Agent inspects the existing code and relevant documentation.
5. Agent implements only the agreed scope.
6. Agent runs relevant checks (`npm run verify`, available DB policy tests and E2E suites) and updates docs/tests.
7. Agent commits the completed change and pushes routine work to `main` itself, with a concise conventional message. No branch or pull request unless the user requests isolation or review before integration.
8. Agent watches the CI run with `gh run list --branch main` and `gh run view`/`gh run watch`. If a check fails, the agent fixes it and pushes again before reporting completion.
9. If the change contains a new migration, the agent applies it after CI is green: `supabase migration list`, `supabase db push --remote --yes`, then `supabase migration list --remote` again to confirm the remote ledger. The product owner has given standing approval for hosted database pushes, so do not ask for permission each time. Take a logical backup before destructive data changes. Never run migration SQL by hand or edit an applied migration. If there is no migration, skip this step.
10. Agent reports the commit, CI result, applied migrations and remaining limitations. Product owner or reviewer checks behavior, security, and scope as needed.
11. Open a pull request only when explicitly requested or when the task requires review before integration. For isolated-branch work, merge only after approval and passing required checks.

## 3. Parallel work

Parallelize only tasks with clear boundaries.

Good examples:
- One agent implements the event UI while another independently writes tests against an agreed interface.
- One agent reviews accessibility while another implements a backend feature.

Avoid:
- Two agents editing the same components or migration files simultaneously.
- Parallel schema changes without a shared approved data model.
- Building dependent features before their interfaces are agreed.

For shared files, assign one owner or serialize the work.

## 4. Main branch and optional pull request conventions

Routine work goes directly to `main`. If an isolated branch is needed, suggested names are:
- `docs/<topic>`
- `feat/<short-feature-name>`
- `fix/<short-bug-name>`
- `chore/<short-maintenance-task>`

Suggested commit prefixes:
- `docs:`
- `feat:`
- `fix:`
- `test:`
- `chore:`

## 5. Pull request checklist

- [ ] Scope matches the issue.
- [ ] No unrelated changes.
- [ ] Tests added/updated where appropriate.
- [ ] Lint and type checks run.
- [ ] Security and authorization considered.
- [ ] Mobile/responsive behavior checked for UI changes.
- [ ] Documentation updated.
- [ ] Limitations and follow-up work disclosed.

## 6. Task handoff

Use `TASK_TEMPLATE.md` for agent assignments. A task is not complete merely because code was written; it is complete when acceptance criteria and checks are reported.
