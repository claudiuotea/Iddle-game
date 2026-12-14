# Garage to Galaxy — UI style guide

Status: v0.1 (written for M1). Owner: ui-designer.
Applies to everything in `src/game/`. Placeholder art (shapes and text) until M10, but every rule here
is meant to survive the switch to cartoon 2D art.

All sizes are in **game units (gu)** of the 720×1280 logical canvas. With `Scale.FIT` on a typical phone
(360–430 pt wide) one game unit is about **0.5–0.6 pt**. Keep that in mind: 48 gu is only ~26 pt on a phone,
which is smaller than the platform guidelines (44 pt iOS, 48 dp Android). See "Touch targets" below.

---

## 1. Look and feel

- **Cartoon, warm, chunky.** Thick dark outlines, rounded corners, a "3D" bottom edge on buttons, bright
  saturated colors on a darker backdrop so that cards and buttons pop.
- **Cream cards on a dark slate backdrop.** Dark text on cream is readable without strokes; white text is only
  used on colored buttons and on the backdrop, always with a dark stroke.
- **One color = one meaning**, across all eras (table below). Era backdrops may change; the meaning colors don't.
- **Numbers are the heroes.** Coins and income per second are the biggest, most stable things on screen.

## 2. Colors

### 2.1 Base

| Token | Hex | Use |
|---|---|---|
| era `mood` | per era, §2.3 | Background of the screen |
| era `panel` | per era, §2.3 | Panels: goal strip, bottom nav, chips, modals (replaces the single `bg.slate` of M1–M3) |
| era `edge` | per era, §2.3 | Page around the game (replaces `bg.deep`) |
| `card` | `#FFF6E5` | Line cards, shop rows, sheets |
| `card.dim` | `#D9CFBE` | Locked card body |
| `outline` | `#2A1E2E` | All outlines (4 gu), text strokes, shadows |
| `text.dark` | `#3A2E39` | Body text on cream |
| `text.muted` | `#7A6E73` | Secondary text on cream (labels, "per repair") |
| `text.light` | `#FFFFFF` | Text on colored buttons and on the backdrop (always with stroke) |
| `text.lightMuted` | `#C9CFF5` | Secondary text on the backdrop (income label, era name) |
| `shadow` | `#000000` @ 35% | Drop shadows, sheet backdrop dim (50%) |

### 2.2 Meaning colors

| Token | Fill | Edge (3D bottom / outline tint) | Meaning |
|---|---|---|---|
| `coin` | `#FFC83D` | `#B7791F` | Money: coin icon, coin numbers, coin pops |
| `buy` | `#4CC25A` | `#2E8B3A` | Affordable purchase (level up, shop item, unlock) |
| `auto` | `#3FA7F5` | `#1F6FB2` | Mechanics / automation |
| `goal` | `#FF8A3D` | `#C45A14` | The current next goal (goal strip, next locked line) |
| `disabled` | `#B8B3A8` | `#8C877D` | Too expensive / not yet available |
| `progress` | `#7CF08A` | `#2E8B3A` | Progress bar fill (repair, milestone, "how close am I") |
| `income` | `#7CF08A` | — | Income per second text on the backdrop, "+" deltas |
| `danger` | `#E5484D` | `#A3262B` | Damage, alarms (M6). **Never** used for "too expensive" |
| `era` | `#8E5CF7` | `#5B32B8` | Era goal, prestige, Blueprints (M4) |
| `energy` | `#2FD6E0` | `#16919A` | Energy (M5) |
| `shield` | `#6C8EF5` | `#3A57B8` | Shields (M6) |
| `turbo` | `#FF4FA3` | `#B8246B` | Turbo meter and cards (M7) |
| `ad` | `#FFE14D` | `#B89A12` | "Watch ad" buttons (M8), always with a small TV icon |

Rules:
- White text on `buy`, `auto`, `goal`, `era`, `danger` needs a **4 gu `outline` stroke** (contrast is too low
  without it). On `coin`, `disabled`, `ad`, `energy` use `text.dark` without stroke.
- "Too expensive" is shown with `disabled` plus a progress fill (see §6), not with red. Red means something bad
  happened to you.
- Color is never the only signal: every state also changes an icon, a label, or a shape (color-blind players).

### 2.3 Era looks (M4a)

Four things change per era: background, panels, page edge and light, plus the pale box behind the vehicles. The table is
`ERA_LOOK` in `src/game/ui/eraLook.ts` (design: `era-change.md` §4.2). Components ask `getLook()` while they are built; the scene is
rebuilt on an era change, so nothing has to be recolored. Repeated runs keep the era's colors and take another era's light in turn.

Purple text: `#B79CFF` on dark panels, `#5B32B8` on cream; never the fill `#8E5CF7`.

## 3. Fonts

- **Final font (proposal):** **Fredoka** (SIL Open Font License, rounded, cartoon, weights 400–700). Bundle the
  font files with the game (no CDN: the app must work offline in Capacitor) and wait for
  `document.fonts.load(...)` before the first Phaser text is created, or text renders in the fallback font.
- **Placeholder / fallback:** `system-ui, sans-serif`, bold, as now in `MainScene.ts`.
- Use the font tokens below, never ad-hoc sizes.

| Token | Size (gu) | Weight | Stroke | Use |
|---|---|---|---|---|
| `font.hero` | 72 | 700 | 6 | One-off celebration banners ("SPEED ×2!", "UNLOCKED!") |
| `font.coins` | 56 | 700 | 6 | Coin total in the HUD |
| `font.title` | 40 | 700 | 0 / 5 | Sheet titles ("Shop") |
| `font.cardTitle` | 32 | 700 | 0 | Line name on a card |
| `font.button` | 30 | 700 | 4 | Main label on buttons ("Level up", "Hire") |
| `font.income` | 28 | 700 | 4 | Income per second in the HUD |
| `font.body` | 26 | 600 | 0 | Card stats, shop item effect text, goal strip text |
| `font.small` | 22 | 600 | 0 / 3 | Secondary button line (price, "+$2 / repair"), bar labels |
| `font.tiny` | 20 | 600 | 0 / 3 | **Minimum size.** Labels only (milestone "12/25", "Lv"), never sentences |
| `font.pop` | 34 | 700 | 5 | Floating coin pops ("+$40") |

- Minimum readable text is **20 gu** (~11 pt on a small phone). Anything a player must read to make a choice
  (prices, effects) is **22 gu or more**.
- Numbers that change often (coins, income, timers) must not make the layout jump: anchor them on a fixed
  point (left, right or center origin) and reserve the width of the longest expected string
  (`$99.9am`, and as a rate `+$99.9am/s`).
- Text on colored buttons or on art always has a stroke in `outline`.

## 4. Spacing, shapes, layers

- **8 gu grid.** Allowed steps: 4, 8, 12, 16, 24, 32, 48.
- **Screen margin:** 16 gu left and right. Top safe margin 24 gu (notch / rounded corners on phones where FIT
  doesn't letterbox).
- **Corner radius:** cards and sheets 20, buttons 16, bars and chips fully rounded (height / 2).
- **Outline:** 4 gu `outline` on cards, buttons, bars, icons. 3 gu on elements smaller than 48 gu.
- **3D buttons:** a 6 gu bottom edge in the button's edge color. On press, the face moves down 4 gu and the
  edge shrinks to 2 gu (classic cartoon button press).
- **Shadow:** cards get a 6 gu down offset shadow (`shadow`); nothing else does.

Draw order (Phaser depth), low to high:

| Depth | Layer |
|---|---|
| 0 | Era backdrop (art) |
| 10 | Line cards and their content |
| 20 | Floating feedback (coin pops, sparks, "+1 Lv") |
| 30 | HUD, goal strip, Turbo meter, bottom nav |
| 40 | Sheets (Shop) and their dim backdrop |
| 50 | Modals (return screen, moving screen) |
| 60 | Toasts and hints |
| 70 | Era change animation: covers everything |

## 5. Touch targets

| Element | Minimum visual size | Hit area |
|---|---|---|
| Primary buttons (Level up, Unlock, Buy, Hire) | **80 gu tall**, 160 gu wide | Visual + 8 gu each side |
| Large call to action (Collect M2, Raid M5, era goal M4) | 96 gu tall, 240 gu wide | Visual + 8 gu |
| Icon buttons (Shop in nav, settings, close ✕) | 80×80 gu | Visual + 8 gu |
| Vehicle tap area | 216×128 gu (the whole art stage) | The whole card above its buttons (688×180 gu) |
| Bottom nav slots | 128 gu wide × 112 gu tall | Whole slot |

- The brief's 48 gu minimum is too small at FIT scale (48 gu ≈ 26 pt). **80 gu ≈ 43 pt** is our floor for
  anything you tap often; **64 gu** is the absolute floor for rare actions.
- At least 8 gu of dead space between two separate targets.
- Taps on vehicles react on `pointerdown` (instant feel). Buttons fire on `pointerup` inside the hit area, so a
  scroll drag that started on a button doesn't buy anything (matters in the Shop list).
- The most frequent actions (vehicle taps, level up) live in the middle and lower half of the screen, within
  thumb reach. Rare actions (settings) go top-left.

## 6. Component patterns

### 6.1 Buy button (used by Level up, Unlock, Hire, Shop items)

Two lines: action on top (`font.button`), price below (`font.small`, with coin icon / `$`).

| State | Look | Tap result |
|---|---|---|
| Affordable | `buy` fill, white stroked text | Buys; press animation + feedback |
| Too expensive | `disabled` fill, `text.dark` text, a lighter **progress fill** behind the label from left to right showing `coins / price` | Shake "nope" (§ feedback); nothing bought |
| Just became affordable | Transition to Affordable with one shine sweep + scale pulse (1.0 → 1.06 → 1.0, 200 ms) | — |
| Pressed | Face down 4 gu, 8% darker | — |
| Holding (repeatable buys only) | After 400 ms held, repeats every 150 ms, speeding up to every 60 ms | One purchase per repeat, each with light feedback |
| Not available yet | `disabled`, lock icon, reason text ("At Lv 5") | Toast with the reason |
| Done / owned | No button; replaced by a chip ("AUTO", "OWNED ✓") | — |

The affordable/too expensive state is decided from the exact numbers in the state, never from the formatted text.

### 6.2 Progress bar

- Rounded, 4 gu outline, `progress` fill on a darker track (`#3A2E39` @ 25%).
- Label inside, centered, `font.small`, stroked if on fill.
- Fills tween smoothly; a full bar flashes white for 120 ms.

### 6.3 Chip

Small rounded label (height 40–48 gu): "Lv 12", "AUTO", "OWNED ✓", energy and shield counters.
Not tappable unless stated.

### 6.4 Toast

Rounded `bg.slate` pill above the bottom nav (center y ≈ 1100), `font.body`, white. Slides up 12 gu and fades
in (150 ms), stays 1.8 s, fades out. One at a time; a new one replaces the old.

## 7. Number formatting

One function for the whole game (`formatCoins`, `formatRate`, `formatTime` in `src/game/`; pure, unit-tested).

### 7.1 Money

| Range | Format | Examples |
|---|---|---|
| < 1,000 | Whole number | `$0`, `$7`, `$999` |
| ≥ 1,000 | **3 significant digits** + suffix | `$1.23K`, `$12.3K`, `$123K`, `$1.50M` → shown `$1.5M` |
| Trailing zeros | Dropped | `$1.5M`, `$2K`, `$10K` |

Suffixes: `K` 10³, `M` 10⁶, `B` 10⁹, `T` 10¹², then two letters: `aa` 10¹⁵, `ab` 10¹⁸, `ac` 10²¹, … `az`, `ba`, … (user decision).

**Rounding direction (important):**
- Amounts you **have** (coins, deposit) round **down**: 1,239 → `$1.23K`.
- Amounts you **must pay** (prices) round **up**: 1,231 → `$1.24K`.
- So the screen never shows "$1.24K" coins next to a "$1.24K" price on a button that's still disabled.
- M10 adds an optional "Scientific numbers" setting (`$1.4e15`), off by default.
- Rounding across a suffix boundary moves to the next suffix: 999,999 owned → `$999K`, as a price → `$1M`.

### 7.2 Rates and small values

- Income per second: same rules, with `/s`: `$45/s`, `$1.23K/s`.
- Below $10/s show one decimal when it isn't whole: `$1.5/s`, `$3/s`. (Pay per repair can be fractional once
  multipliers apply; show one decimal below $10, whole numbers from $10 to $999.)
- Pay per repair: `$40 / repair`.
- Multipliers: `×2`, `×3` (use the real `×` sign; check the font has it, fall back to `x`).
- Levels: `Lv 12`.

### 7.3 Time

| Range | Format | Examples |
|---|---|---|
| < 10 s | One decimal | `1.5 s`, `0.4 s` |
| 10 s – 59 s | Whole seconds | `45 s` |
| 1 min – 59 min | Minutes and seconds | `3m 20s` |
| ≥ 1 h | Hours and minutes | `2h 05m` |
| ≥ 1 day | Days and hours | `1d 4h` |

Repair times shorter than **0.25 s** are not shown as a time at all: the bar switches to "fast mode"
(see garage-screen.md §5.4) and shows `$/s` instead.
In the card's stats line such a line shows "super fast" instead of a time (`$208 / repair · super fast`).

### 7.4 Prices below $1,000 (M1 note)

Prices round **up** to whole dollars ($5.40 shows `$6`). The player is never shown a price lower than what
is charged, but for a moment the HUD can show `$5` next to a green `$6` button (coins 5.50, price 5.40).
Accepted for M1. Real fix (rule change, architect / balance-designer): core charges "display-exact" prices,
rounded up to whole dollars below $1,000 and to 3 significant digits above. Then the shown price is the
charged price and the rounding rules above can never contradict each other.

## 8. Motion

| Token | Duration | Ease | Use |
|---|---|---|---|
| `t.press` | 80 ms | `Quad.out` | Button / vehicle press |
| `t.pop` | 250 ms | `Back.out` | Elements appearing, badges, chips |
| `t.sheet` | 250 ms in / 200 ms out | `Cubic.out` / `Cubic.in` | Shop sheet |
| `t.float` | 700 ms | `Cubic.out` (move), linear fade in last 300 ms | Coin pops, "+1 Lv" |
| `t.count` | 300 ms (max) | `Cubic.out` | Coin counter roll-up |
| `t.flash` | 120 ms | linear | White flash on fills, unlocks |
| `t.celebrate` | 900 ms | mixed | Milestone, unlock bursts |
| `t.depositCount` | 800 ms | `Cubic.out` | Return modal amount count-up (M2) |
| `t.collect` | 800 ms | `Cubic.out` | HUD coin roll-up after collecting the deposit (M2) |

- Nothing loops forever except: the current goal's gentle pulse, the "TAP!" hint, and the mechanic working.
  Constant wobbling everywhere hides what matters.
- Big celebrations never block input; the player can keep tapping through them.
- Later (M10): a "reduce motion" setting that turns off shakes and bursts.

## 9. Sound (hooks for M10)

Sound direction is an open question (GDD §16). From M1 on, the UI should call named sound hooks so that M10
only has to add files. M1 may ship silent or with simple synthesized blips.

| Hook | When |
|---|---|
| `sfx.tap` | Vehicle tap (pitch rises slightly with fast tapping, resets after 0.5 s idle) |
| `sfx.repairDone` | Repair finished on a manual line (automated lines: only every ~1 s at most, quiet) |
| `sfx.coin` | Coin pop |
| `sfx.buy` | Level up, shop purchase |
| `sfx.nope` | Tap on a too-expensive / unavailable button |
| `sfx.milestone` | Speed milestone reached |
| `sfx.hire` | Mechanic hired |
| `sfx.unlock` | Line unlocked |
| `sfx.sheetOpen` / `sfx.sheetClose` | Shop open / close |
| `sfx.toggle` | Buy-amount toggle (×1 / ×10 / MAX) |
| `sfx.welcome` | Return modal opens (M2) |
| `sfx.coinTick` | Return modal count-up ticks, rising pitch (M2) |
| `sfx.depositFull` | "FULL" stamp in the return modal; soft, not a fail sound (M2) |
| `sfx.collect` | Deposit collected, coin cascade (M2) |
| `sfx.capUp` | Deposit cap upgraded (M2, with `sfx.buy`) |
| `sfx.warning` | Another-tab banner appears (M2) |
| `sfx.goalReady` | The era goal can be paid (M4a) |
| `sfx.van` | The moving van, or the star streak of later jumps (M4a) |
| `sfx.eraStart` | Title of the new era (M4a) |
| `sfx.blueprint` | The blueprint sheet unrolls (M4a) |
| `sfx.stolen` / `sfx.bonus` | Reserved: theft in the return modal (M6), ad ×2 collect (M8) |
| `sfx.shieldBlock`, `sfx.shieldGain`, `sfx.damage`, `sfx.fixed`, `sfx.revengeWin` | Being raided, shields, repair, revenge (M6b, `defending.md` §8) |
