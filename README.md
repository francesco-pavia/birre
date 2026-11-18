# Birre Calde

**Birre Calde** is a private, mobile-first social app for a group of friends. It brings together shared activities, event and trip planning, playful competition, and memories in one place.

The project is being designed as a **Progressive Web App (PWA)**: usable from a browser and installable on mobile devices.

> Product status: app foundation in progress. The App Router interface is running on illustrative mock data. Authentication, Supabase, scoring, and persistent game actions are not connected yet.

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

Requirements: Node.js 20.9 or newer.

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. The app is designed mobile-first and can be reviewed in a browser. The manifest is present, but service-worker install/update behavior is not implemented yet.

All current names, scores, events, member actions, and game results are demonstrative mock data. Do not use this build as a source of real Birre balances or group records.

## Contributing and coding agents

Read `AGENTS.md` and the relevant documents in `docs/` before making changes. Work should be scoped, tested, and submitted through pull requests. Do not assume an undocumented product decision is final.
