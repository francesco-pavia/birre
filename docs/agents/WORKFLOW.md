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
6. Agent runs relevant checks and updates docs/tests.
7. Agent commits the completed change with a concise summary and verification results.
8. Product owner or reviewer checks behavior, security, and scope as needed.
9. Open a pull request only when requested or when the task explicitly requires review before integration. For isolated-branch work, merge only after approval and passing required checks.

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
