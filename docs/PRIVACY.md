# Privacy and data handling

This document records what Birre Calde actually stores, who can see it, and how long it is kept. It is an engineering inventory, not legal advice; the product owner must confirm the lawful basis, retention periods and any notices before inviting the group.

## Data inventory

| Data | Where | Who can read it | Retention today |
|---|---|---|---|
| Email, auth user id, verification tokens | Supabase Auth | The member and server-side auth flows | While the account exists; no automated deletion |
| Display name, nickname, bio, `avatar_path` | `profiles` | Active members see name/nickname/bio; email is never exposed to other members | While the account exists; no automated deletion |
| Membership role, status, joined/removed dates | `memberships` | Active members; admins manage it | Kept as group history |
| Invitation kind, email, token hash, redemption | `invitations`, `invitation_redemptions` | Administrators only | Indefinite; no expiry or cleanup |
| Events, descriptions, places, RSVPs | `events`, `event_responses` | Active members; cancelled events hidden from all reads | Ended events readable for 30 days; cancelled hidden immediately |
| Daily photos, challenge/proof images | Private Storage buckets `daily-photos`, `challenge-proof` | Server-generated one-hour signed URLs; owner sees own proof | Image deleted 30 days after close; result and hidden answer kept |
| Questions, guesses, votes, contributions, game state | Daily and game tables | Shared results to active members; individual votes/roles owner-scoped | Kept as game history |
| Birre ledger and season badges | `point_transactions`, `season_badges` | Ledger visible only to its owner; badges visible to all members | Permanent, needed for ranking and audit |
| Error logs | Server console, Vercel/Supabase platform logs | Server operators and platform staff | Per platform log retention |

`profiles.avatar_path` exists in the schema, but the app currently renders initials only; no profile photos are uploaded or stored by the UI.

## Third parties

- **Supabase** (EU Zurich, `eu-central-2`): database, auth, storage, scheduled jobs.
- **Vercel**: app hosting and server-side execution; edge locations are outside the database region.
- **Apple iCloud Mail**: transactional magic-link and signup emails, sent through `smtp.mail.me.com` on port 587. The mailbox and app-password live only in hosted Supabase Auth configuration, never in the repository. **Decision (23 November 2026): keep it for the MVP.** It is a personal consumer account with no conventional DPA and a personal sender address; that risk is accepted for a small private group and should be revisited if the group grows or a formal DPA becomes necessary.

The group and all content are private by default: no public profiles, no multi-group support, and no general-purpose sharing.

## Controls already in place

- Row Level Security on every user-data table; authorization enforced in database functions and trusted server code.
- The secret/service key and `CREATOR_EMAIL` are server-only; only `NEXT_PUBLIC_*` values reach the browser.
- Uploaded images are re-encoded without EXIF/ICC/XMP, so GPS location is stripped.
- Storage buckets have no client policies; access goes through short-lived signed URLs.
- The service worker caches only the static offline shell, never group or member data.
- Append-only ledger and idempotent awards; destructive UI actions require confirmation.
- Policy and browser test suites run in CI on every change.

## Decisions (23 November 2026)

1. **Supabase stays on the Free tier for now.** The owner accepts the risks of inactivity pausing and no automated backups; revisit before the group depends on it.
2. **Monitoring uses platform built-ins**: Supabase dashboard alerts and Vercel monitoring for 5xx/function errors, with no external service for now.
3. **A short in-app privacy notice** is published at `/privacy` and linked from login and onboarding. The full inventory stays in this document.
4. **No self-service export or deletion.** Admin removal blocks access; scoring and participation history are retained for fair rankings. Redeemed and revoked invitations lose their email address and live token hash, while keeping non-identifying redemption metadata.
5. **Apple iCloud Mail is accepted for the MVP.** The owner accepts the personal-sender and no-DPA trade-off for a small private group; revisit if the group grows or a formal DPA becomes necessary.

## Retention now in force

- Images: deleted 30 days after the activity closes; results and hidden answers kept.
- Events: readable for 30 days after they end; cancelled events hidden immediately.
- Invitations: email and live token removed on redemption or revocation.
- Profiles, memberships, game history, ledger and badges: kept for the life of the group.
