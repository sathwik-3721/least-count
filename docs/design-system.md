# Design system

The look and feel live in `apps/web/src`. You can browse every token, card and component state at **http://localhost:5173/#/preview** while `npm run dev` is running.

## Tokens

Every color and font is a variable in the `@theme static` block of `apps/web/src/index.css` (Tailwind v4 is configured in CSS; there's no `tailwind.config`).

- `--color-*: initial` removes Tailwind's stock palette, so only the project's tokens exist as utilities: `bg-panel`, `text-primary`, `text-on-primary`, `font-card` and so on.
- `static` keeps every variable in the output, because SVG attributes use them through `var()`.
- Custom utilities include `felt` (the table cloth), `felt-rail` (its padded edge), `lounge` (the menu background), `glass` (translucent panels), `numeric` (tabular numbers), `scroll-fade`, and `pt-safe` / `pb-safe` / `px-safe` for notches and home bars.

**Palette:** "Emerald Royale": near-black green background, emerald felt, champagne-gold accents used sparingly. The danger red is `#f77d73` (a touch lighter than the brief's `#f06a61`, which is only 4.0:1 on the felt).

**Themes:** menus, the lobby and the match-end screen use the **lounge** look (a dim emerald club room). The table is green **felt**, or the **VIP Lounge** cloth when chosen in "Your display".

## Fonts

All self-hosted, so the app works offline: **Inter** (text), **Bricolage Grotesque** (display), and **Fraunces** (the `LEAST COUNT` title).

## Accessibility rules

- **Contrast is tested.** `theme/contrast.test.ts` reads the colors from `index.css` and checks every pair in `CONTRAST_PAIRS` (`theme/contrast.ts`) against WCAG AA: 4.5:1 for text, 3:1 for UI parts. When you add a color pairing, add it there.
- **Color never carries meaning alone.** Danger, joker and turn states always come with an icon or a label.
- **Disabled controls** use solid muted colors, never `opacity`, so nothing behind a sticky button shows through.
- Suits are drawn as SVG paths, not ♠♥♦♣ characters, which iOS renders as emoji.
- Icon-only buttons (sound, hint) have an `aria-label`. Toggles use `aria-pressed`, and live game updates use polite live regions.
- **Reduced motion:** looping animations stop, the confetti and Show reveal skip, and numbers jump straight to their value. Short transitions stay.

## Components (`apps/web/src/ui`, imported from `./ui`)

| Component | Notes |
|---|---|
| `Card` | A 100×140 SVG, purely visual (wrap it in a button to make it pickable). Props: `faceDown`, `wild`, `selected`, `fourColor`, `size`, `back` |
| `CardBack` | Three backs (Emerald Royale, Midnight Gold, Royal Burgundy) as inline SVG. Face-down cards read the player's choice from `CardBackContext` (provided in `App.tsx` from `Prefs.cardBack`); the picker is in Your display |
| `Avatar`, `AvatarPicker` | 12 illustrated avatars (one SVG drawing, looks in `avatars.ts`; the index is what's saved and sent). `active` adds the gold turn ring, `bot` a robot badge |
| `Trophy` | The match-end cup |
| `Button` | Variants `primary`, `secondary`, `ghost`, `danger`; sizes `md`, `lg` |
| `Panel` | A surface; `glass` for the lounge screens |
| `Pill`, `StatusDot` | Small labels; a status light that always carries a label |
| `Modal` | Native `<dialog>`, controlled by its `open` prop, animated in CSS |
| `Segmented` | A segmented control for settings |
| `HoldButton` | Press-and-hold (keyboard hold works; assistive tech gets a two-step confirm) |
| `TimerRing`, `AnimatedNumber`, `Spinner`, `ThinkingDots`, `Confetti` | Game feel |
| Icons | Small stroke icons in `icons.tsx` |

Helpers that aren't components go in separate files (for example `cardText.ts`), or ESLint's react-refresh rule warns.

## Motion

- **Easing tokens** in `@theme`: `--ease-out` (entering, press feedback), `--ease-in-out` (moving on screen), `--ease-drawer`. The matching curves and springs for Motion are in `ui/motion.ts`.
- Everything pressable scales to 0.97 on press. Animate only `transform` and `opacity`, keep UI motion under 300 ms, and make exits faster than entrances.
- On your turn, the status line over your hand gets a gold outline, as the active seat does. It always says what to do next.
- Countdowns stay out of live regions, and after a move the keyboard focus goes to the next useful control.
- First-game tips float over the foot of the felt (gold edge, lightbulb, close button), so the table never shifts. Each shows once per device.
- Cards in your hand carry at most one badge: **+** (same rank as your pick), a tick (matches the pile, so no draw; can be turned off in Your display) or **New** (the card you just drew, until your next drop).
- Cards use their engine id as a Motion `layoutId`, so a card glides from your hand to the pile and from the pile into a hand.
- The deal animation and Show reveal are timed with the server: the first turn of a round starts only after the deal has played.

## Layouts to check

- **Phones:** 360×740 and 390×844 (portrait), 740×360 and 844×390 (landscape). Landscape phones use a one-row table with seats down both sides.
- **Desktop:** the oval table with a Scores drawer on the right.
- Headless Chrome can't go below about 500 px wide with `--window-size`. Use device emulation (`Emulation.setDeviceMetricsOverride`) instead.
