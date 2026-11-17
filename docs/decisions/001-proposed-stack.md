# ADR 001: Proposed application stack

- **Status:** Proposed — not approved
- **Date:** 2026-11-18

## Context

Birre Calde is planned as a private, mobile-first social PWA with authentication, relational data, event coordination, challenges, and a leaderboard. It should be straightforward to deploy and maintain with help from coding agents.

## Proposal

Use:
- Next.js with the App Router.
- TypeScript.
- Tailwind CSS.
- Supabase for PostgreSQL, authentication, storage, and realtime capabilities.
- Vercel for hosting.
- A web manifest and service worker for PWA behavior.

## Reasons

- TypeScript and a conventional React ecosystem are widely supported by coding agents.
- PostgreSQL fits relational entities such as members, events, RSVPs, challenges, and point transactions.
- Supabase provides managed authentication and database authorization features.
- Vercel provides a direct deployment path for Next.js.

## Trade-offs and risks

- Next.js adds framework complexity compared with a lightweight Vite PWA.
- Supabase authorization and RLS require careful design and testing.
- PWA capabilities vary by browser and operating system.
- Push notifications and offline writes need separate design work.

## Alternatives to evaluate

- Vite + React + Supabase for a simpler client-focused application.
- A different managed backend if deployment, privacy, or pricing requirements change.

## Decision

Pending product-owner approval. Do not treat this ADR as authorization to initialize the production stack.
