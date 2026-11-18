---
name: birre-mobile-ui
description: Design or implement Birre Calde user-facing screens and interactions, especially responsive mobile and PWA experiences.
---

# Birre Calde mobile UI

Use for UI, interaction, responsive layout, accessibility, or PWA work in this repository. Read [`AGENTS.md`](../../../AGENTS.md), the relevant feature sections in [`docs/FEATURES.md`](../../../docs/FEATURES.md), and [`docs/DESIGN_SYSTEM.md`](../../../docs/DESIGN_SYSTEM.md) before changing the interface.

## Interface conventions

- Design for narrow phone screens first; desktop should enhance the mobile experience.
- Keep the five primary destinations clear and reachable: `Home`, `Gioca`, `Eventi`, `Classifica`, `Profilo`. On mobile, use the persistent bottom navigation described in the design system.
- Use natural, consistent Italian for interface copy. Preserve the English labels `Home`, `Quiz`, `Guess Who?`, `Poll`, and `Daily Challenge`.
- Home is a practical, personalized dashboard: emphasize the daily activity, the member's team and season status, group scores, recent activity, and upcoming events. Avoid a greeting-led hero or decorative illustrations as its defining treatment.
- Keep Play as one screen with distinct sections for daily games, weekly team challenges, and special games. Daily games come first and receive the strongest emphasis.
- Use the approved playful, social direction and the consistent identities for Birre (amber/gold) and Salsicce (tomato/coral). Do not rely on color alone for meaning. Exact palette, type, logo, and artwork remain open until approved.
- Include clear loading, empty, success, error, offline, and permission-denied feedback where relevant. Use semantic structure, visible focus, accessible names, comfortable touch targets, readable contrast, and reduced-motion support.

## PWA behavior

The initial PWA goal is installability and a reliable app shell. The app requires an active connection: show a clear reconnect state while offline, do not promise offline gameplay or queued actions, and do not cache private group or member data. Read the architecture document before choosing or changing PWA tooling; its provider and library choices may still be proposals.

Reuse existing components and project conventions. Treat the design system as directional where it marks visual details open, and avoid introducing dependencies solely for styling convenience.
