# Birre Calde

**Birre Calde** is a private, mobile-first social app for a group of friends. It brings together shared activities, event and trip planning, playful competition, and memories in one place.

The project is being designed as a **Progressive Web App (PWA)**: usable from a browser and installable on mobile devices.

> Product status: authentication, membership, invitations, events, the scoring foundation (Birre ledger, monthly seasons, weekly teams, badges), the four daily formats, weekly team challenges, daily participation streaks, the daily Ruota della Fortuna, the weekly **Cronache di Birre** journal, the **Bacheca delle Memorie** photo board, and the special games Bet, Wheel, Impostor, Babbo Natale segreto (Secret Santa), Intesa vincente, and Confessionale degli Ubriachi are applied to the hosted Supabase project and covered by the policy suites in CI. The real-time board game **Birropoly** is implemented, locally verified and applied to the hosted project. Notes: [`BIRROPOLY_IMPLEMENTATION.md`](BIRROPOLY_IMPLEMENTATION.md). The synchronized multiplayer Italian music quiz **Birrevision** is implemented and locally verified with dev/test audio; see [`BIRREVISION_IMPLEMENTATION.md`](BIRREVISION_IMPLEMENTATION.md).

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
- [Birre Up! implementation record](BIRRE_UP_IMPLEMENTATION.md)
- [Automated bot QA](docs/QA_BOTS.md)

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
4. Fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CREATOR_EMAIL`, and `NEXT_PUBLIC_SITE_URL` in `.env.local`. For push notifications, generate a pair with `npx web-push generate-vapid-keys`; put the public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and the private key in `VAPID_PRIVATE_KEY`, set `VAPID_SUBJECT` to a `mailto:` address, and set `PUSH_CRON_SECRET` to a long random string. All three private values and the VAPID private key must stay server-side; see `.env.example`. Cronache di Birre generates local demo drafts without configuration; to enable AI generation, set `CRONACHE_AI_BASE_URL`, `CRONACHE_AI_API_KEY`, `CRONACHE_AI_MODEL` and `CRONACHE_CRON_SECRET` together in both Vercel and `.env.local`.
5. Open `http://localhost:3000` and sign in with `CREATOR_EMAIL` to bootstrap the single Creator. Everyone else needs an invitation created from **Gestione** by the Creator or an Administrator.

`SUPABASE_SECRET_KEY` and `CREATOR_EMAIL` are server-only. Never commit `.env.local` or expose those values to the browser. Until the public keys are present, every route shows the setup screen at `/setup`.

Eight short UI sounds live in `public/sounds/` and are played through one client-side sound manager: a soft neutral tick for buttons, links, choices and collapsible sections, a cheerful bell for the **Continua** button on weekly/season recaps and the season insignia on Home and Classifica, a coin chime when earned Birre appear, a softer descending chime for Birre losses, a wooden ratchet tick that slows down while the Ruota della Fortuna spins, a one-second dice roll that starts together with the confirmed dice animation in Birropoly, a short processed page-turn recording when the Home journal icon opens **Cronache di Birre**, and a short processed camera click when the Home camera icon opens **Bacheca delle Memorie**. The five synthesized effects come from `node scripts/generate-sounds.mjs`; the three recordings are kept as committed WAV files and rebuilt from `scripts/sounds-source/page-turning.m4a`, `scripts/sounds-source/bacheca.m4a` and `scripts/sounds-source/dice.m4a` with `python scripts/process-journal-sound.py`, which trims quiet sections, gates low-level noise, normalises and fades the edges. The camera icon is processed from `public/bacheca-icon-source.jpg` with `python scripts/process-bacheca-icon.py` into a transparent `public/bacheca-icon.webp`. Members can switch **Effetti sonori** on or off (on by default) and adjust both effects volume and music volume in Profilo → Impostazioni; all four preferences are local to each browser. The sound-effects system never starts background music.

Optional background music: place a loopable, licensed audio file at `public/birre-theme.mp3` (or replace the existing file with your own). Members enable it in Profilo → Impostazioni; the choice is local to each browser, music starts only after they switch it on, and its volume defaults to 35%.

See [`supabase/README.md`](supabase/README.md) for the local database workflow and the authorization model.

## Deployment

Production runs on Vercel at `https://birre-six.vercel.app`, backed by the Supabase project `fvalacbmhcisgvcsbtoa` in Zurich, Switzerland (`eu-central-2`).

- Vercel builds every push to `main`. `NEXT_PUBLIC_*` values are inlined at build time, so changing one requires a redeploy without build cache.
- `NEXT_PUBLIC_SITE_URL` is `http://localhost:3000` in `.env.local` and `https://birre-six.vercel.app` in Vercel. It is also the origin used by the `birre-push-flush` cron job, so the Vercel value must be the canonical HTTPS URL before enabling notifications.
- Push delivery needs the same VAPID keys and `PUSH_CRON_SECRET` in Vercel as in the member's local configuration. The first member who activates notifications records the origin and secret in the database for the scheduled sender.
- Database changes ship as migrations. The Supabase GitHub integration's **Deploy to production** option is **off**: a push to `main` must not change the production schema. After CI is green, apply pending migrations with `supabase db push`; `supabase migration list` compares local files with the remote ledger.
- Never edit a migration that has been applied. If a deployed migration is wrong, ship a new one that corrects it. Supabase auto-deploy was on once, applied `20261119130000` in its first broken form before CI reported, and `20261119140000` had to correct it.
- Custom SMTP is configured in the hosted project. Supabase's built-in sender only delivers to addresses on the organisation and is capped at two emails per hour, so it cannot reach the group.

## Checks

```sh
npm run verify
```

That runs lint, type checking, and a production build in one go. The same commands are available individually as `npm run lint`, `npm run typecheck`, and `npm run build`.

`npm run test:e2e` runs the Playwright **smoke** journeys against the local Supabase stack from `E2E_SUPABASE_*`. `npm run test:e2e:deep` runs the full multi-user bot suite: scripted member bots plus an admin bot exercise every game and scoring flow without involving real friends. See [docs/QA_BOTS.md](docs/QA_BOTS.md) for the harness, time-travel rules, and the split between per-push smoke coverage and the on-demand deep workflow.

Database policy tests require Docker: `supabase start`, `supabase db reset`, and `supabase test db`.

`.github/workflows/ci.yml` repeats these checks on every push to `main` and on pull requests: lint, typecheck, build, and the pgTAP policy suites against a freshly migrated database. Vercel deployments are independent of GitHub Actions, but Actions itself needs the GitHub account's billing to be in good standing. Run `npm run verify` before pushing anyway.

Account, profile, membership, invitation, event, and scoring data are real, including RSVPs, the private Birre ledger, monthly standings, weekly teams, and season badges. The three daily formats, the weekly team challenges, and the special games are real too: members propose prompts and team challenges, one activity is drawn per day, and one head-to-head plus one within-team challenge are drawn per week. Completions are scored server-side and reviewed by an Administrator before points are paid. Special games run with invitations, escrowed stakes and prizes, secret Impostor roles, and administrator voiding. Secret Santa keeps each player's drawn recipient private until the creator ends the game, then pays 50 new Birre to every correct guesser. Intesa vincente gives every player one 60-second guessing turn with a hidden word from a built-in Italian list; the guesser's button scores +1/−1/0, and tied top scorers split a creator-set prize in newly credited Birre. Confessionale degli Ubriachi lets any member publish an anonymous confession that is immediately open to every other member for one guess each: the server answers immediately, credits 25 newly created Birre to each correct guesser, and never reveals the author to a wrong guesser, even after the game closes seven days later. **Cronache di Birre** is the weekly journal: scheduled maintenance creates a demo draft every Monday at 12:00 Zurich, an Administrator publishes it, and all active members can read the archive at `/cronache`. Without credentials the drafts are explicitly labelled as demonstrative; with the three `CRONACHE_AI_*` values plus `CRONACHE_CRON_SECRET` set, the Monday 12:00 job calls a protected endpoint and a provider-agnostic adapter generates the text instead.

## Contributing and coding agents

Read `AGENTS.md` and the relevant documents in `docs/` before making changes. Work should be scoped, tested, and submitted through pull requests. Do not assume an undocumented product decision is final.
