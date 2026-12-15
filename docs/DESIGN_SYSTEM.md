# Design system

**Status:** Tokens approved 23 November 2026 — warm, tactile, slightly gritty editorial direction. The palette, type roles and component treatment are final for the MVP; individual game motifs remain lightweight inline CSS/SVG.

## 1. Brand

- Product name: **Birre Calde**
- Product type: private multiplayer game for one group of friends, delivered as a mobile-first PWA.
- Approved visual direction: **playful and social**.
- Desired qualities: convivial, colorful, expressive, warm, humorous, recognizable, and easy to use.
- The visual language should use friendly colors, expressive illustrations or graphic details, and rounded, approachable cards and controls.
- The interface should feel like a fun shared game for friends, not a corporate productivity tool or a generic messaging app.

Use the existing design system as the MVP visual baseline. The app logo and install icons are based on `public/birre-logo.png` (source artwork: `public/birre_logo.jpg`). The exact color palette, typography, illustration style, and component styling can still be refined through review before being treated as final.

The weekly teams have permanent identities: **Birre** and **Salsicce**. Each team has a consistent visual identity throughout the app wherever team membership, team scores, challenges, or results appear. **Birre** uses a warm amber/golden-yellow identity; **Salsicce** uses a tomato-red/coral identity. Apply these colors consistently while maintaining accessible contrast, and do not rely on color alone to distinguish teams.

## 2. UX principles

- **App language:** Italian is the default language for the user interface and all user-facing copy in the initial release. Use natural, consistent Italian for navigation, buttons, instructions, notifications, validation messages, dates, and activity content. Keep the primary navigation label **Home** in English. Label daily activities **Foto del giorno**, **Sondaggio**, and **Sfida del giorno**. Membership roles appear as **Mastro Birraio**, **Salsicciaro Maggiore**, and **Bevitore Semplice**.

- Design mobile-first; desktop should enhance rather than dictate the experience.
- Keep primary navigation and common actions easy to reach with one hand.
- Prefer clear labels and recognizable icons over icon-only controls.
- Make event creation and RSVP flows short.
- Show useful empty states that explain what users can do next.
- Provide visible feedback for loading, success, errors, and offline states.
- Use confirmation for destructive or consequential actions.
- Keep leaderboard and points information understandable and transparent.

## 3. Layout direction

The Home screen uses a **hybrid dashboard/game-lobby approach**: retain a clear dashboard structure, while giving the daily activity strong visual prominence and using playful visual elements to make the experience feel like a game. The screen should surface the weekly team battle, monthly season progress, and upcoming events without competing with the daily activity for attention. The Home screen is **personalized to the signed-in member**: show their assigned team, personal Birre and monthly position, participation status, and relevant progress. It should also retain a shared group perspective through both teams' scores, group activity, and upcoming events, so personalization does not hide what is happening across the group. Keep Home primarily **clean, practical, and information-focused** rather than giving it an expressive, greeting-led personality. Do not add a prominent personalized welcome message or decorative illustrations as a defining feature of Home. The playful visual character should be concentrated more strongly in the game and challenge experiences; Home can use the established team colors and restrained playful details while preserving dashboard clarity.

A two-tile grid sits between the Home summary strip and the daily activity: a compact streak widget on the left and the equally sized **Ruota della Fortuna** tile on the right. The streak widget uses a decorative SVG ring (`--gold` progress on a `--surface-sunk` track) with `3/5`-style text at its centre and a short Italian note about the days missing to the next +50 🍺 reward; it carries an accessible name and respects reduced motion. The wheel tile reuses the same panel sizing and the existing CSS-drawn wheel motif. When the spin is available it gains a solid `--gold` border, a soft radial glow and a gentle periodic sway around the motif, plus the text `Giro disponibile!`; after a spin it returns to a quiet dashed border with a monospace countdown and no animation. The glow and sway are restrained, disappear immediately after a spin and are removed entirely under reduced motion. Both tiles stay side by side at 50/50 width on mobile and the wheel tile keeps the standard click tick.

The journal and camera shortcuts sit in a two-card `home-shortcuts` row directly below the Home heading and above the summary strip; the season insignia remains alone in the heading. Each card is a horizontal link with a small artwork thumbnail and a text label, so neither destination depends on an icon-only control. The journal artwork is the supplied burgundy journal with a foaming beer mug and an orange pencil, stored as `public/cronache-icon.webp`; its source JPG at `public/cronache-icon-source.jpg` is processed by `scripts/process-cronache-icon.py`, which removes the black background, crops the artwork and exports a transparent 256 px WebP. The artwork renders at 40 px on desktop and 32 px on mobile. Images are decorative (`aria-hidden`); the visible text carries the accessible name together with a fuller `aria-label`. Hover lifts the card slightly; pressing sinks it by one pixel. Both transforms disappear under reduced motion. The Home section stays highlighted while either archive is open. When unread journals are published, a small coral count badge overlaps the journal card's top-right corner and clears when the archive is opened; it never replaces the link's accessible name.

The `/cronache` page itself is a deliberate, self-contained exception to the app's modern dashboard styling: it is composed as a 19th-century Bavarian newspaper rather than a set of rounded cards. Its scoped palette uses aged parchment `#E8D5AE`, warm paper `#F3E6C8`, primary ink `#302016`, faded ink `#72563B`, antique bronze `#927044` and muted forest `#435B36`. A tiny tiled `public/cronache/paper-grain.svg` and edge gradients add subtle wear without hurting readability. A small editorial **← Torna alla Home** link sits above the masthead; the masthead then opens directly with the centred decorative divider and the **Cronache di Birre** title — no journal emblem or repeated Birre Calde brand above it, since the app header already carries the brand. Self-hosted, OFL-licensed UnifrakturCook is reserved for that title, IM Fell English carries editorial headings and italic copy, and Old Standard TT handles body paragraphs. The parchment treatment bleeds to the full width of the app's main content area, including the top padding. The existing main column and content padding also carry the same paper texture, so the area down to the bottom navigation matches the newspaper without adding any extra scrollable space. Reusable inline SVG ornaments — the symmetrical flourish divider, short rule, corner rosette and issue diamond — provide engraved structure; dividers and rules are block-level and centred in their column. The empty state is a double-ruled parchment announcement with corner rosettes; published entries become collapsed, numbered newspaper issues whose summary shows a sequential number starting at **N. 1** and the complete week range with both end day and year. Opening one plays the recorded journal sound and reveals editorial dividers, a drop cap, styled inline emphasis from the generator's Markdown-like text and, on wide screens, two text columns. The global app shell, navigation, permissions, generation logic and data model remain unchanged.

The season label beside the Home and Classifica headings is a small collectible Bavarian brewery insignia rather than a control. One reusable, month-driven component renders a different decorative motif for each of the twelve months (snowflakes, hops, Maibaum, pretzel, Bavarian lozenges, autumn leaves, festive ornaments and so on) inside a consistent forest-green, cream and antique-gold label with a fine inner border, subtle texture and restrained shadow. It stays compact on mobile. It has the same pointer cursor and subtle hover/press feedback as a standard button, but it is purely decorative: no handler, navigation or state change. Reduced motion removes the transform.


Proposed mobile navigation areas:
- Home (keep this label in English)
- Gioca
- Eventi
- Classifica
- Profilo

Use a **persistent bottom navigation bar on mobile** with five equally clear primary destinations. Order: **Eventi, Gioca, Home, Classifica, Profilo** — Home sits in the centre. Keep the navigation conventional and predictable rather than giving Play a separate floating or oversized navigation treatment. The five destinations should remain easy to reach with one hand. Use a single monochrome SVG icon set (`currentColor`) for every destination, and give the current section a filled amber marker plus an inset rule so the active state does not rely on colour alone. On larger screens, use a compact sidebar or top navigation if it improves usability. The **Play destination is an overview screen**, not separate primary-navigation tabs for each game category. It shows five differentiated panels — **Attività del giorno**, **Sfide di squadra**, **Partite speciali**, **Crea un gioco** and **Il tuo pool** — that open dedicated subpages. Gioca stays highlighted in the navigation on those subpages. Give creation forms and pool status a clear place on the relevant subpage without obscuring the daily activity.

The **Eventi** page opens with the shared month calendar: a Monday-first table grid with hairline `--line-soft` separators on `--surface`, weekday headers on `--surface-alt`, and the month label in `--display`. It is the page's one strong visual element; the list below stays quiet. Event chips use `--surface-alt` with a 3px `--gold` left rule and `--link` text; a dashed rule marks a continuing multi-day event, and the existing **Nuovo** marker is reused on chips. Today gets a `--gold` inset rule plus the visible word `OGGI`, and the selected day gets a `--gold-pale` cell — colour is never the only cue. Each cell previews at most three chips with an exact `+N altri` link; the full day list sits in a strip below the grid and is the only animation on the page (a short slide-in removed under reduced motion). Below 600px the chips collapse to small gold ticks under the day number and the whole cell selects the day, so crowded months never require horizontal scrolling or truncation of the underlying data. Each organizer receives a distinct accent from the `--member-1` … `--member-12` token family, assigned by stable `user_id` order among the organizers in view. The accent is a left rule on calendar chips and day rows and a small dot beside the organizer's name on event cards; the organizer's name (and a screen-reader label on chips) always accompanies the colour, so identity never depends on colour alone; day-panel rows also carry the existing `MemberAvatar` at 32px. No new typefaces or assets are introduced.

## 4. Game visual language

Give each game format its own recognizable illustration and visual theme so activities feel distinctive, memorable, and playful. The daily activity formats currently cover guessing the date of a group photo, group polls, and member-created custom challenges. Team challenges distinguish head-to-head competitions from within-team collaboration. Special games include Bet, Wheel, Impostor, the Christmas Secret Santa, which uses a gift tag / ribbon motif, and Intesa vincente, which uses overlapping speech bubbles. Keep all treatments within one coherent design system: shared typography, spacing, card structure, interaction patterns, and accessibility rules. Decision (23 November 2026): use lightweight inline CSS/SVG motifs per format — photo frame, ballot, target, team flag, wheel, mask, gift tag, opposing flags for head-to-head and a group of three members with one in front for within-team challenges — rather than generated or licensed artwork. The motifs should be decorative (`aria-hidden`), use the existing palette, and be implemented after the group's first feedback; final detailed visual tokens remain open. On the **Partite speciali** subpage, state is the hierarchy: live games use a charcoal scoreboard panel with a gold rim (`--button` with `--gold`), invitations use a green-tinted ticket row (`--green-pale`), and finished games use quiet expandable rows on `--surface-alt`. The creation menu uses compact `--surface` rows on the `--surface-sunk` panel; the open row's summary shifts to `--surface-alt` and keeps its +/− marker. The **Crea un gioco** subpage reuses that row treatment for its proposal cards, with the existing ballot, photo frame, target, meme and team-flag motifs. Only the first live panel animates on load, with a short entrance that disappears under reduced motion. No new colours or typefaces are introduced for this treatment.

On Home, the daily-activity hero shows the real signed image for **Foto del giorno** and **Make it Meme** (the meme template) in the same full-card image treatment: the media panel is filled with `object-fit: cover`, so no empty side bars remain, falling back to the format motif only when the image is unavailable.

The dedicated **Ruota della Fortuna** page uses the same ten-slice wheel motif at a much larger scale: a fixed pointer above the circle, a narrow cream separator after every wedge so each outcome is clearly bounded, slice labels on the existing cream-on-colour treatment, and the established gold/coral/green/lavender families for special, negative and positive outcomes. Gains alternate with losses and special results around the circle. Colour is always paired with the outcome text. The celebratory layer reuses the existing Birre burst and sound cues, with lightweight CSS confetti for Jackpot and x0.5/Bancarotta; no new asset or typeface is added.

The **Make it Meme** editor keeps the playful character inside a practical, mobile-first frame: the template sits in a square stage with a faithful live overlay, and numbered circular handles mark the draggable captions. Handles use `--button` with a `--gold` ring when selected. A collapsed **Stile del testo** panel groups caption selection, colour swatches, sliders and toggles on `--surface`; swatches show selection with a `--gold` border and `--gold-pale` halo, and sliders reuse the existing accent colour. Pointer dragging works with touch and mouse, and each handle is focusable: arrow keys nudge the caption, with Shift for larger steps, so keyboard users can position it without sliders. No new colours or typefaces are introduced.

The head-to-head progress uses one shared bar component on both Home and the team page: a gold Birre segment and a coral Salsicce segment on `--surface-sunk`, with the team names above their values and the **TU** tag where applicable. When both totals are zero the bar is neutral at 50/50. The bar is decorative (`role="img"` with a text label), and the within-team metric reuses the same team-name treatment with the beer emoji next to the points.

## 4. Components to standardize

As the UI is implemented, create reusable components for:
- Buttons and icon buttons.
- Text inputs, selects, text areas, and form validation.
- Cards and section headers.
- Avatar and member identity.
- Event cards and RSVP controls.
- Challenge cards and status labels.
- Leaderboard rows and point indicators.
- Empty, loading, error, and offline states.
- Dialogs, sheets, and confirmation prompts.

## 5. Accessibility

- Use semantic HTML and logical heading order.
- Ensure keyboard navigation and visible focus.
- Maintain readable contrast.
- Provide accessible names for icon-only controls.
- Do not use color as the only way to communicate status.
- Respect reduced-motion preferences.
- Make touch targets comfortably sized.

## 6. Responsive and PWA behavior

- Support narrow mobile screens first.
- Avoid horizontal scrolling for core workflows.
- Test safe-area insets on modern phones.
- Ensure install icons, splash/theme colors, and browser chrome feel coherent once the visual identity is approved.
- On a cold start or PWA launch (a fresh browser tab/session), a branded splash shows the Birre Calde logo on the paper background with a gentle scale/rotate animation and a pulsing halo for at least 500 ms, then fades out. It is static, contains no private data, respects reduced motion, and does not reappear on in-app navigation or same-tab reloads. The OS-native launch surface before the page paints remains under the browser's control.
- When a weekly or season recap is pending, its full-screen opening screen begins only after the splash has finished and faded out (see `docs/FEATURES.md` §9). It is a dedicated overlay, not a page in the five-section navigation, and it never replaces the practical Home dashboard. Content appears in gentle staggered entrances, the seasonal screen is deliberately more festive than the weekly one, and a prominent **Continua** button stays fixed at the bottom with safe-area padding. All motion respects reduced-motion preferences, and the layout works on narrow phones first.
- Tapping a different destination in the bottom navigation bar plays a short beer-glass transition: a traditional Bavarian Maßkrug — a sturdy, nearly cylindrical transparent glass stein with a thick right handle, a reinforced base, glass reflections and a subtle Bavarian diamond etch — fills with golden Helles, grows a generous fluffy white head, overflows slightly, settles, then fades once the destination is ready. It uses the same paper background as the app shell. Navigation starts behind the overlay on tap so the destination is ready when the pour finishes; the page is revealed with a short fade and no extra wait, while a slower route keeps the full mug visible a little longer. Repeat taps are blocked during the transition. The in-app route-loading logo animation has been removed entirely: other route loads render no loader. The beer transition respects reduced motion (a static full mug is shown briefly instead of animating) and replaces the earlier card-shaped skeleton, logo loader and nav-item shimmer. The cold-start splash in the previous bullet is unaffected.

## 7. Tokens

The single source of truth is the `:root` block in `src/app/globals.css`. Do not introduce new one-off colours for common roles; add or reuse a token.

**Colour**

- `--paper: #efe4cf`, `--surface: #fffaf0`, `--surface-alt: #f7edda`, `--surface-sunk: #efe3ca` — parchment background, cream cards, and recessed surfaces.
- `--ink: #2a2119`, `--muted: #6d5b49` — warm charcoal text and secondary text (both ≥ 4.5:1 on paper and surface).
- `--line: #c9b391`, `--line-soft: #e6d7bd` — crisp ruled borders and dividers.
- `--gold: #b97a12`, `--gold-deep: #825300`, `--gold-pale: #f3dfa9` — amber glass / toasted malt, Birre identity.
- `--coral: #a83e2c`, `--coral-deep: #8a2f20`, `--coral-pale: #f3d6cb` — cured-meat crimson, Salsicce identity.
- `--green`, `--green-pale`, `--blue`, `--blue-pale`, `--lavender` — status and secondary accents.
- `--button: #33261c`, `--button-hover: #241a12`, `--button-ink: #fff7e8` — charcoal controls with cream text.
- `--focus: #8a5a18`, `--link: #3f6b46`, `--danger: #9d3425` — focus ring, inline links, destructive text.

**Type**

- `--display`: Georgia / Iowan Old Style / Times New Roman — bold editorial headings.
- `--sans`: Aptos / Segoe UI / Arial — body copy and controls.
- `--mono`: ui-monospace / SFMono-Regular / Consolas — counters, labels, badges, metadata.

**Shape and depth**

- `--radius: 16px`, `--radius-sm: 10px`, `--radius-lg: 22px`.
- `--shadow`: a hard 1px underline plus a soft warm drop shadow; `--shadow-press`: the underline alone, used on `:active`.
- Buttons lift 2px on hover and sink 1px on press; reduced-motion disables the transform.
- A single central sound manager plays a short, soft tick for buttons, button links, navigation links, text links/buttons, poll and RSVP options, Gioca panels and opening/closing collapsible sections; a small shared hook replays the same tick when an action resolves. Six deliberate exceptions use distinct effects: a cheerful bell on the **Continua** button of weekly and season recaps and on the season insignia on Home and Classifica, a short coin chime when earned Birre appear, a softer descending chime for Birre losses, a quiet wooden ratchet tick repeated with a slowing rhythm while the Ruota della Fortuna spins, a short, processed page-turn recording when the Home journal icon opens **Cronache di Birre**, and a short, processed camera click when the Home camera icon opens **Bacheca delle Memorie**. There are no other clinks, knocks or gear effects. A single root provider owns these delegated clicks using semantic `data-sfx` markers. Link clicks are detected even though client-side routing calls `preventDefault()`. The **Effetti sonori** toggle is on by default and stored locally per device, never in the group database. Repeated taps are throttled, playback errors degrade to silence, and audio is unlocked inside user gestures for iOS.
- Profilo → Impostazioni offers a **Volume effetti** slider (0–100, default 60) alongside the effects toggle. Changes stay adjustable while effects are off and are remembered when they are switched back on.
- An optional looping background track can be switched on in Profilo → Impostazioni → "Musica di sottofondo". It is off by default, also stored locally per device, starts only after the member enables it, and pauses when the tab is hidden. Its separate **Volume musica** slider defaults to 35%. The audio file is a static asset in `public/birre-theme.mp3`; group data is never cached for offline use. The sound-effects system never plays background music.
- Birre movements get a short, non-blocking animation: a floating signed amount (`+X 🍺` or `-X 🍺`) with the existing ledger reason label beneath it, a beer-emoji burst (six for up to 25 Birre, rising to eight, ten, twelve and a capped fourteen for larger magnitudes) and sparkles. Gains follow curved trajectories toward the measured Classifica navigation icon and finish with a brief bounce plus golden glow; losses drift downward and fade instead, never reaching the icon. The whole effect lasts about 5 seconds, runs above the bottom navigation but below page and recap overlays, and never blocks or delays the ledger write. It respects reduced motion by showing the signed amount and reason statically without movement. Movements that arrive while the app is closed (for example the daily poll bonus at midnight or an administrator adjustment) are replayed once on the next cold start after the splash and any pending recaps: ledger movements from the last 24 hours are grouped by reason and sign so a stake and its refund cannot cancel, capped at three animations, and remembered per device. A movement already animated live is marked as shown and never replayed on the next cold start.

**Texture**

- The page background uses a low-opacity SVG turbulence tile; cards use faint ruled horizontal lines. Both are decorative, cheap to render, and must never reduce text contrast.

**Motifs**

- Format motifs are CSS-drawn and decorative (`aria-hidden`): photo frame, ballot, target, team flag, wheel, mask, gift tag, speech bubbles, opposing flags for head-to-head and a group of three members with one in front for within-team challenges. They use the palette above and never carry meaning on their own.

## 8. Season badges and recap screens

**Decision (27 November 2026):** permanent season badges are reusable, collectible Bavarian brewery medallions derived only from the stored `season_badges` position, month and Birre. They share one component across Profilo, the group inspect view and the Season Finale, replacing the older inline `✦ N° posto` text markup.

- **Shape:** a rounded coin-like medallion with a complete tier-coloured outer border (no clipped corners), a cream inner disc, a fine inner ring and the standard hard underline plus warm shadow — the same insignia language as the monthly `season-emblem`.
- **Motif:** the twelve month motifs already defined in `src/components/season-emblem.tsx` are reused as the badge centre, via a shared helper. Each season's badge is therefore unique and visually tied to that month's emblem. Motifs are decorative (`aria-hidden`).
- **Content:** the ordinal position in `--display`, the month/year in `--mono` small caps, and the score using the agreed Birre convention (`340 🍺`). Every badge has a full accessible name such as *“3° posto — Settembre 2026 · 340 🍺 · Boccale di bronzo”*.
- **Tiers:** derived from `position` for presentation only, never stored as a new achievement. 1° **Boccale d'oro** uses the existing `--gold` family; 2° **Boccale d'argento** and 3° **Boccale di bronzo** use new `--silver*` and `--bronze*` token families; positions 4° and above use the neutral `--surface-alt` / `--line` / `--muted` **Boccale di legno**. The tier word is always visible, so colour is never the only signal. Lower tiers remain celebratory and rustic rather than punitive.
- **Tokens:** add `--silver`, `--silver-deep`, `--silver-pale`, `--bronze`, `--bronze-deep` and `--bronze-pale` to the `:root` block in `src/app/globals.css` and keep this list current. Avoid the team amber/coral on individual badges so season results are not confused with weekly team identity.
- **Sizes:** a compact badge for profile lists and a large badge for the Season Finale hero shelf, with a restrained staggered entrance animation that disappears under reduced motion.
- **Season Finale hierarchy:** the final rankings read as a “boccali del mese” shelf — the top three badges enlarged, the rest in a row beneath, with each ranking row showing the member's badge inline beside name, position and Birre. Celebratory visuals stay lightweight CSS/SVG motifs within the existing palette; no generated artwork or new dependency.

## 9. Bacheca delle Memorie

- The photo board is deliberately calm: month/year headings in `--display`, counts in `--mono`, and a single-column card grid on phones that becomes two columns on wider screens. Each month is a collapsed disclosure with a chevron; only the ordered month headings are visible until a member opens one. Cards show the full Italian date in `--mono` when the day is known, otherwise month/year. It uses only existing `--surface`, `--line`, `--gold` and `--muted` tokens; no new typeface, colour or generated artwork.
- The Foto del giorno proposal and Bacheca upload forms use the same month/year selects plus an optional day select. Years start at 2026, the group's founding year; the day list is limited to dates that exist in the selected month/year. All three selects reuse the existing `.field` treatment, and on phones the date fields wrap to two columns.
- Each card's image fills its whole media panel on `--surface-sunk` with `object-fit: cover` (a fixed `4/3` panel with a capped height), so no empty side bars appear; caption, uploader and format label sit beneath. A missing image becomes a quiet placeholder rather than a broken icon. The empty state reuses the existing photo-frame motif and explains both ways to add a photo.
- The Home shortcut uses the supplied camera artwork at `public/bacheca-icon.webp`, processed from `public/bacheca-icon-source.jpg` with `scripts/process-bacheca-icon.py` to remove the white background, crop the illustration and keep the cream, red and yellow details opaque. It sits in the same `home-shortcuts` row as the Cronache card with matching size, hover lift, press sink and reduced-motion behaviour, and is labelled simply **Bacheca delle Memorie**. Pressing it plays the recorded camera click through the shared sound manager. Home stays highlighted on `/bacheca`.
- **Scarica foto** is a normal outlined button in the card footer. Its spinner-free busy label, share-sheet fallback and error hint stay inside the card; the download never navigates away from the board. Delete uses the existing confirmed-danger control. All controls keep comfortable touch targets and visible focus.
