# Privacy and data handling

This document records what Birre Calde actually stores, who can see it, and how long it is kept. It is an engineering inventory, not legal advice; the product owner must confirm the lawful basis, retention periods and any notices before inviting the group.

## Data inventory

| Data | Where | Who can read it | Retention today |
|---|---|---|---|
| Email, auth user id, verification tokens | Supabase Auth | The member and server-side auth flows | While the account exists; no automated deletion |
| Display name, bio, `avatar_path` | `profiles`, private Storage bucket `profile-photos` | Active members see name, bio and profile photos; email is never exposed | While the account exists; a replaced photo's old object is deleted immediately |
| Membership role, status, joined/removed dates | `memberships` | Active members; admins manage it | Kept as group history |
| Invitation kind, email, token hash, redemption | `invitations`, `invitation_redemptions` | Administrators only | Indefinite; no expiry or cleanup |
| Optional promotion requests from `/privacy` (requester id, note, status) | `admin_role_requests` | Creator and Administrators only; not visible to other members | Kept as group history; dismissed requests stop appearing in the queue |
| Events, descriptions, places, RSVPs | `events`, `event_responses` | Active members; cancelled events hidden from all reads | Ended events readable for 30 days; cancelled hidden immediately |
| Daily photos, challenge/proof images | Private Storage buckets `daily-photos`, `challenge-proof` | Server-generated one-hour signed URLs; owner sees own proof | Image deleted 30 days after close unless it joined the Bacheca; result and hidden answer (month/year and optional day) kept |
| Bacheca delle Memorie photos (`memory_board_photos`) | Private Storage bucket `daily-photos` | Active members see every photo through server-signed one-hour URLs; uploader or Administrator can delete | Kept permanently as group history; stored date is month/year plus the optional day |
| Questions, guesses, votes, contributions, game state | Daily and game tables | Shared results to active members; individual votes/roles owner-scoped | Kept as game history |
| Birre ledger and season badges | `point_transactions`, `season_badges` | Full ledger owner-only; latest five movements with notes visible to active members on group profiles; badges visible to all members | Permanent, needed for ranking and audit |
| Notification preferences and browser subscription | `notification_preferences`, `push_subscriptions` | Owner only; never shown to other members | Until the member disables notifications or the account is removed |
| Meme templates, submitted memes and votes | `meme-templates`, `meme-submissions`, `daily_memes`, `daily_meme_votes` | Authors hidden until the activity closes; afterwards revealed to the group | Meme images deleted 30 days after close; results kept |
| Weekly Cronache journals | `cronache` | Active members see published journals; admins see drafts | Kept as group history; demo journals removed when AI generation is enabled |
| Cronache delivery config | `cronache_delivery_config` | No client access; service-role sender only | Until the AI provider is turned off |
| Queued notifications | `notification_queue` | No client access; service-role sender only | Removed after delivery or after five failed attempts |
| Push delivery origin and shared secret | `push_delivery_config` | No client access; service-role sender only | Until reconfigured |
| Error logs | Server console, Vercel/Supabase platform logs | Server operators and platform staff | Per platform log retention |

Members can upload their own profile photo from Profilo → Impostazioni. The image is re-encoded without EXIF/GPS and stored in the private `profile-photos` bucket; it is visible to every active group member, there is no per-photo visibility setting, and replacing or removing it deletes the old object. `MemberAvatar` shows the photo wherever identity appears and falls back to the coloured initial when none is set.

## Third parties

- **Supabase** (EU Zurich, `eu-central-2`): database, auth, storage, scheduled jobs.
- **Vercel**: app hosting and server-side execution; edge locations are outside the database region.
- **Apple iCloud Mail**: transactional magic-link and signup emails, sent through `smtp.mail.me.com` on port 587. The mailbox and app-password live only in hosted Supabase Auth configuration, never in the repository. **Decision (23 November 2026): keep it for the MVP.** It is a personal consumer account with no conventional DPA and a personal sender address; that risk is accepted for a small private group and should be revisited if the group grows or a formal DPA becomes necessary.
- **Browser push services** (Apple, Google, Mozilla or the member's browser vendor): Web Push messages are encrypted end to end with the subscription keys, so the push service delivers an opaque payload and cannot read the Italian text or destination. The endpoint is stored only in the member's private subscription row. On iOS, delivery requires the installed PWA.
- **AI provider for Cronache di Birre — Groq Cloud.** Until `CRONACHE_AI_BASE_URL`, `CRONACHE_AI_API_KEY`, `CRONACHE_AI_MODEL` and `CRONACHE_CRON_SECRET` are all set, journals are generated locally by a deterministic demo routine and no group text leaves the app. With those values set, the Monday job sends a raw JSON payload to Groq's OpenAI-compatible chat completions endpoint, using the configured model (currently `openai/gpt-oss-120b`). Per decision in `PRODUCT_SPEC.md` §5, that payload includes display names, bios and role/team tags; monthly and streak statistics; full ledger rows with notes and authors; individual daily and game votes; confession text with authors and guesses; secret game roles and assignments; event and game detail; team-week results; and the previous week's published journal. It still never sends emails, auth ids, account settings or browser preferences. This disclosure covers third-party processing only; it does not change what other members can see in the app. Per Groq's documented terms, inference inputs/outputs are not retained by default; they may be logged temporarily for up to 30 days only for reliability troubleshooting or abuse investigation. Any retained customer data is stored in Google Cloud Platform buckets in the United States, and Groq states that standard contractual clauses apply to transfers. Zero Data Retention can be enabled by organization admins in Groq Data Controls; the group owner should consider enabling it.

The group and all content are private by default: no public profiles, no multi-group support, and no general-purpose sharing.

## Controls already in place

- Row Level Security on every user-data table; authorization enforced in database functions and trusted server code.
- The secret/service key and `CREATOR_EMAIL` are server-only; only `NEXT_PUBLIC_*` values reach the browser.
- Uploaded images are re-encoded without EXIF/ICC/XMP, so GPS location is stripped.
- Storage buckets have no client policies; access goes through short-lived signed URLs. Members can save an individual Bacheca photo to their device, but no structured group data is exported.
- The service worker caches only the static offline shell, never group or member data.
- Append-only ledger and idempotent awards; destructive UI actions require confirmation.
- Notifications are opt-in per category, exclude removed members, carry no private group data, and cannot be read or written by other members.
- Policy and browser test suites run in CI on every change.

## Decisions (23 November 2026)

1. **Supabase stays on the Free tier for now.** The owner accepts the risks of inactivity pausing and no automated backups; revisit before the group depends on it.
2. **Monitoring is manual**: Supabase Reports/Advisors/Logs and Vercel deployment/runtime logs, with no automatic alerts on the current plans and no external service for now.
3. **A short in-app privacy notice** is published at `/privacy` and linked from login and onboarding. The full inventory stays in this document.
4. **No self-service structured export or account deletion.** Admin removal blocks access; scoring and participation history are retained for fair rankings. Redeemed and revoked invitations lose their email address and live token hash, while keeping non-identifying redemption metadata. Decision (7 December 2026): saving an individual Bacheca photo that the member can already see to their own camera roll is an explicit exception; it is not a structured data export and reveals no hidden game data.
5. **Apple iCloud Mail is accepted for the MVP.** The owner accepts the personal-sender and no-DPA trade-off for a small private group; revisit if the group grows or a formal DPA becomes necessary.

## Decision (4 December 2026)

- The member-facing notice at `/privacy` now discloses the Cronache AI provider generically ("an AI provider configured by the group owner") and explains which member-facing data are shared, which stay private and when secret votes/roles are revealed. It does not name the provider or make retention claims about it.
- A hidden section at the bottom of `/privacy` lets an active member **ask** to become a Salsicciaro Maggiore, with an optional note. The request is stored in `admin_role_requests`, visible only to Creator and Administrators in Gestione, and contributes to the admin notification badge. Ordinary visits to `/privacy` are **not** logged: only submitted requests identify who read that far. Asking never changes a role — only the Creator can promote, as before.

## Decision (7 December 2026)

- **Bacheca delle Memorie** keeps dedicated uploads and closed `Foto del giorno` images permanently as group history. They stay in the private `daily-photos` bucket, are served through one-hour signed URLs, and are exempt from the 30-day game-image deletion. All active members can view every photo and save an individual image to their device; only the uploader or an Administrator can delete it. The complete `docs/PRIVACY.md` profile-photo inventory was corrected in the same change: profile images have been implemented since `ARCHITECTURE.md` documented them.

## Retention now in force

- Images: game images are deleted 30 days after the activity closes while results and hidden answers are kept; Bacheca photos are kept permanently; profile photos until replaced or removed.
- Events: readable for 30 days after they end; cancelled events hidden immediately.
- Invitations: email and live token removed on redemption or revocation.
- Profiles, memberships, game history, ledger and badges: kept for the life of the group.
