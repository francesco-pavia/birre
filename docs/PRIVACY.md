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
- **Custom SMTP provider**: transactional magic-link and signup emails. Provider name and DPA details must be recorded before launch.

The group and all content are private by default: no public profiles, no multi-group support, and no general-purpose sharing.

## Controls already in place

- Row Level Security on every user-data table; authorization enforced in database functions and trusted server code.
- The secret/service key and `CREATOR_EMAIL` are server-only; only `NEXT_PUBLIC_*` values reach the browser.
- Uploaded images are re-encoded without EXIF/ICC/XMP, so GPS location is stripped.
- Storage buckets have no client policies; access goes through short-lived signed URLs.
- The service worker caches only the static offline shell, never group or member data.
- Append-only ledger and idempotent awards; destructive UI actions require confirmation.
- Policy and browser test suites run in CI on every change.

## Open decisions before launch

1. **Lawful basis and notice.** Decide the basis for processing (e.g. operating a private group by legitimate interest) and whether to publish a short in-app privacy notice.
2. **Individual rights.** Decide whether to offer self-service data export and account deletion, or document that removal is admin-managed and that scoring history is retained for fairness.
3. **Invitation retention.** Decide whether expired/revoked invitations and their email addresses should be pruned on a schedule.
4. ** processors and logs.** Record the SMTP provider, confirm DPAs with Supabase/Vercel, and set platform log retention to the minimum practical.

## Recommended defaults

- Publish a concise in-app privacy note linked from the login/onboarding screens, not a long legal document.
- Keep scoring and participation history for the life of the group; do not offer self-service erasure of ledger entries, because that would corrupt rankings. Member removal already blocks access.
- Prune invitation token hashes and emails when an invitation is redeemed or revoked, while keeping a non-identifying redemption record.
- Keep image retention at 30 days after close; keep ended events readable for 30 days; keep everything else only while the group exists.
