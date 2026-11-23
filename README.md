# Birre Calde

**Birre Calde** is a private, mobile-first social app for a group of friends. It brings together shared activities, event and trip planning, playful competition, and memories in one place.

The project is being designed as a **Progressive Web App (PWA)**: usable from a browser and installable on mobile devices.

> Product status: authentication, membership, invitations, events, the scoring foundation (Birre ledger, monthly seasons, weekly teams, badges), and the three daily formats (**Sondaggio**, **Foto del giorno**, **Sfida del giorno**) are applied to the hosted Supabase project and covered by the policy suites in CI. Team challenges and special games still use illustrative mock data.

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
2. Link the repository with `supabase link --project-ref <ref>` and apply every migration with `supabase db push`. The CLI records applied versions in `supabase_migrations.schema_migrations`; do not run the SQL by hand, or that history falls out of sync with the files.
3. In **Authentication → URL Configuration**, set the Site URL to the app origin and allow `<origin>/**` (the app appends `/auth/confirm?next=…`). The hosted Magic Link template must use `token_hash`, as described in [`supabase/README.md`](supabase/README.md).
4. Fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CREATOR_EMAIL`, and `NEXT_PUBLIC_SITE_URL` in `.env.local`.
5. Open `http://localhost:3000` and sign in with `CREATOR_EMAIL` to bootstrap the single Creator. Everyone else needs an invitation created from **Gestione** by the Creator or an Administrator.

`SUPABASE_SECRET_KEY` and `CREATOR_EMAIL` are server-only. Never commit `.env.local` or expose those values to the browser. Until the public keys are present, every route shows the setup screen at `/setup`.

See [`supabase/README.md`](supabase/README.md) for the local database workflow and the authorization model.

## Deployment

Production runs on Vercel at `https://birre-six.vercel.app`, backed by the Supabase project `fvalacbmhcisgvcsbtoa` in Zurich, Switzerland (`eu-central-2`).

- Vercel builds every push to `main`. `NEXT_PUBLIC_*` values are inlined at build time, so changing one requires a redeploy without build cache.
- `NEXT_PUBLIC_SITE_URL` is `http://localhost:3000` in `.env.local` and `https://birre-six.vercel.app` in Vercel.
- Database changes ship as migrations. The Supabase GitHub integration's **Deploy to production** option is **off**: a push to `main` must not change the production schema. After CI is green, apply pending migrations with `supabase db push`; `supabase migration list` compares local files with the remote ledger.
- Never edit a migration that has been applied. If a deployed migration is wrong, ship a new one that corrects it. Supabase auto-deploy was on once, applied `20261119130000` in its first broken form before CI reported, and `20261119140000` had to correct it.
- Custom SMTP is configured in the hosted project. Supabase's built-in sender only delivers to addresses on the organisation and is capped at two emails per hour, so it cannot reach the group.

## Checks

```sh
npm run verify
```

That runs lint, type checking, and a production build in one go. The same commands are available individually as `npm run lint`, `npm run typecheck`, and `npm run build`.

Database policy tests require Docker: `supabase start`, `supabase db reset`, and `supabase test db`.

`.github/workflows/ci.yml` repeats these checks on every push to `main` and on pull requests: lint, typecheck, build, and the pgTAP policy suites against a freshly migrated database. Vercel deployments are independent of GitHub Actions, but Actions itself needs the GitHub account's billing to be in good standing. Run `npm run verify` before pushing anyway.

Account, profile, membership, invitation, event, and scoring data are real, including RSVPs, the private Birre ledger, monthly standings, weekly teams, and season badges. The three daily formats are real too: members propose polls, photos, and custom challenges; one activity is drawn per group-local day, and completions are scored server-side. Custom-challenge rewards are paid after an Administrator reviews the proof. Team challenges and special-game sessions remain demonstrative.

## Contributing and coding agents

Read `AGENTS.md` and the relevant documents in `docs/` before making changes. Work should be scoped, tested, and submitted through pull requests. Do not assume an undocumented product decision is final.
