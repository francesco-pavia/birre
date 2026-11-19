# Birre Calde

**Birre Calde** is a private, mobile-first social app for a group of friends. It brings together shared activities, event and trip planning, playful competition, and memories in one place.

The project is being designed as a **Progressive Web App (PWA)**: usable from a browser and installable on mobile devices.

> Product status: app foundation in progress. Supabase authentication, membership, invitations, and row-level security are scaffolded. The screens still use illustrative mock data for events, scores, and game outcomes; scoring and persistent game actions are not connected yet.

## Product pillars

- **Stay connected:** see what's happening in the group.
- **Make plans:** organize outings, dinners, trips, and other shared events.
- **Play together:** participate in challenges and friendly competitions.
- **Build shared history:** collect memories, achievements, and group milestones.

## Documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Feature catalogue](docs/FEATURES.md)
- [Architecture proposal](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Roadmap](docs/ROADMAP.md)
- [Agent instructions](AGENTS.md)
- [Agent workflow](docs/agents/WORKFLOW.md)
- [Task template](docs/agents/TASK_TEMPLATE.md)
- [Architecture decisions](docs/decisions/)

## Project status

See [ROADMAP.md](docs/ROADMAP.md) for phases, open decisions, and progress.

## Run the app locally

Requirements: Node.js 20.9 or newer, plus a Supabase project (or Docker and the Supabase CLI for a local stack).

```sh
npm install
Copy-Item .env.example .env.local
npm run dev
```

Then:

1. Create the Supabase project in **Zurich, Switzerland (`eu-central-2`)**.
2. Apply `supabase/migrations/` with `supabase link --project-ref <ref>` and `supabase db push`, or paste the migration into the SQL editor.
3. In **Authentication → URL Configuration**, set the Site URL to the app origin and allow `<origin>/auth/callback`.
4. Fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CREATOR_EMAIL`, and `NEXT_PUBLIC_SITE_URL` in `.env.local`.
5. Open `http://localhost:3000` and sign in with `CREATOR_EMAIL` to bootstrap the single Creator. Everyone else needs an invitation created from **Gestione** by the Creator or an Administrator.

`SUPABASE_SECRET_KEY` and `CREATOR_EMAIL` are server-only. Never commit `.env.local` or expose those values to the browser. Until the public keys are present, every route shows the setup screen at `/setup`.

See [`supabase/README.md`](supabase/README.md) for the local database workflow and the authorization model.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```

Database policy tests require Docker: `supabase start`, `supabase db reset`, and `supabase test db`. CI runs the same checks on pull requests.

All current names, scores, events, member actions, and game results remain demonstrative mock data. Do not use this build as a source of real Birre balances or group records.

## Contributing and coding agents

Read `AGENTS.md` and the relevant documents in `docs/` before making changes. Work should be scoped, tested, and submitted through pull requests. Do not assume an undocumented product decision is final.
