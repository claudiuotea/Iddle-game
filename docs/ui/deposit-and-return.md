# Deposit and "Welcome back" — M2 screens

Status: v0.1 (2026-12-10), design for **M2**, with places reserved for M6 (raids on the deposit) and M8
(rewarded ad ×2). Owner: ui-designer.
Read with `docs/ui/style-guide.md`, `docs/ui/garage-screen.md` (HUD §4, reserved slots §10) and `docs/GDD.md`
§6, §9.2, §12.1. All coordinates are game units (gu) on the 720×1280 canvas, origin top-left.

> **Update 2026-12-10 (user decision, docs/milestones/M2.md §7):** the return screen appears after **30 minutes** away, not 5. Under 1 minute, money goes straight into coins; 1–30 minutes goes into the deposit without the screen (§4.4 applies to that range).

> **Update M4a (as built):** some deposit levels open in a later era, see §5.3.

Numbers marked **(rule)** are proposals that belong to core / the balance-designer, not to `src/game/`.
The UI only displays values that core provides (§8).

---

## 1. What the player must understand

1. **"My mechanics earned money while I was away."** Big number, one tap to take it.
2. **"The deposit only holds so much."** A visible fill bar against the cap, and a clear "full" state.
3. **"I can make it hold more."** One obvious path from "full" to the cap upgrade.
4. Later (M6): **"Uncollected money can be stolen."** That is why collecting is one tap from anywhere.

Only lines **with a mechanic** earn while away. The UI says so wherever the deposit is explained, because a
player with no mechanic comes back to nothing and must learn why.

## 2. When the return screen appears

| Situation | What the player sees |
|---|---|
| New game, or first start after updating from an M1 save (no "last seen" stamp) | Nothing (normal start) |
| Away **1–30 min**, deposit got money | **No modal.** The HUD deposit chip fills and shows a "+$1.2K" float (§4.4). Tap the chip to collect |
| Away **≥ 30 min**, deposit > 0 | **Return modal** (§3) |
| Away ≥ 30 min, deposit = 0 (no mechanic) | No modal. Toast once: "Hire a mechanic to earn while you're away!" |
| Device clock went backwards | No earnings for that gap; neutral note (§7) |
| Away ≥ 30 min with M6 raids, deposit emptied to 0 by raids | Modal still shows (the raid result is the news) |

- "Away" covers both a cold start and returning to a hidden tab (`visibilitychange` to visible): same modal.
- **Why 30 minutes:** shorter than that is a short break. A modal every time would nag, and the amount would be
  small. It equals the 30-minute raid grace period (GDD §9.1), so a short absence can never hide a raid result.
  The value lives in content, not in `src/game/`. Under 1 minute, earnings go straight to coins with no feedback.
- On cold start with the modal, the M1 "coins count up from 0" (garage-screen §9 #18) is **skipped**: coins
  show the saved value right away, so the collect roll-up is the one big moment.

## 3. Return modal ("Welcome back")

Depth 50 (modal layer), backdrop `shadow` dim 60%. Box x 60–660 (600 wide), `bg.slate`, 4 gu outline,
radius 20. **The box is anchored at its bottom (y 1000)** and grows upward when M6/M8 parts are added, so the
Collect button never moves and stays in thumb reach.

### 3.1 M2 layout (deposit not full)

```
x 60                                                        660
  +----------------------------------------------------------+ y 300
  |                  WELCOME BACK!                           |  y 340  font.title, white, stroke
  |              You were away 1h 12m                        |  y 384  font.body, lightMuted
  |                                                          |
  |                    .-""""-.                              |
  |                   /  $$$$  \      coin jar art           |  y 420-560 (160×140)
  |                  |  $$$$$$  |     fill level = deposit   |
  |                  |  $$$$$$  |     / cap                  |
  |                   '--------'                             |
  |                                                          |
  |                (o)  $28.9K                               |  y 600  font.hero 72, coin color, stroke 6
  |            earned by your mechanics                      |  y 650  font.small, lightMuted
  |                                                          |
  |   [###################-----------------]  1h 12m / 2h    |  y 680-712 cap bar 480×32
  |                                                          |
  |                                                          |  y 728-760 note line (empty here)
  |  +----------------------------------------------------+  |
  |  |                 COLLECT   (o) $28.9K               |  |  y 800-896  528×96, buy green
  |  +----------------------------------------------------+  |
  |                 Bigger deposit  ›                         |  y 920-984  text button, 64 tall
  +----------------------------------------------------------+ y 1000
```

### 3.2 M2 layout (deposit full)

```
  +----------------------------------------------------------+ y 300
  |                  WELCOME BACK!                           |
  |              You were away 3h 40m                        |
  |                                                          |
  |                 .-""""-.   +------+                      |
  |                /  $$$$  \  | FULL |  stamp, tilted -8°   |
  |               |  $$$$$$  | +------+  goal orange         |
  |               |  $$$$$$  |                               |
  |                '--------'  (coins overflow the rim)      |
  |                                                          |
  |                (o)  $48.2K                               |
  |            earned by your mechanics                      |
  |                                                          |
  |   [####################################]   FULL · 2h     |  bar in goal orange when full
  |                                                          |
  |       Deposit full after 2h · 1h 40m not stored          |  note line, font.small, white
  |  +----------------------------------------------------+  |
  |  |                 COLLECT   (o) $48.2K               |  |
  |  +----------------------------------------------------+  |
  |      +------------------------------------------+        |
  |      |  ▲ Hold up to 3h   (o) $25K           ›  |        |  upgrade nudge, goal orange outline
  |      +------------------------------------------+        |  (replaces "Bigger deposit ›")
  +----------------------------------------------------------+ y 1000
```

- **Full:** the cap bar fills in `goal` orange (not red: nothing bad happened, it's a nudge), the "FULL" stamp
  lands on the jar, the note line says how much time was **not stored**. Under 60 s it only says
  "Deposit full after 2h". Default wording uses **time, not
  money** ("1h 40m not stored"): it explains the cap without a loss-aversion punch. The money variant
  ("you missed $40.1K") is a question for the user (§10).
- **Upgrade nudge** (full state only): a 464×64 row, `goal` outline, "▲ Hold up to 3h" + next price.
  Tapping it **collects first**, then opens the Deposit sheet (§5). It never buys directly (one place to buy).
  At max cap (8h) the row reads "Deposit at max (8h)" without chevron and isn't tappable.
- Not full: the same slot is a plain text button "Bigger deposit ›" (`text.lightMuted`, 64 tall hit area).

### 3.3 Dismissing (must be quick)

There is no ✕ and no "Later": collecting is always good for the player (raids only steal from the deposit), so
**every way out collects**:

| Input | Result |
|---|---|
| Collect button | Collect (§3.6) |
| Tap on the dim backdrop | Collect |
| Android back (M10) | Collect |
| Tap anywhere **during the count-up** | Skips the count-up to the end (the first tap never collects; prevents an accidental collect before the player saw the number). The Collect button itself always collects at once |
| "Bigger deposit ›" / upgrade nudge | Collect, then open the Deposit sheet |
| M6 Repair / Revenge | Collect, then the action (§3.5) |
| M8 "Watch ad ×2" | Ad flow; on success collect ×2, on failure/cancel the modal stays with Collect available |

Fastest path: modal appears → one tap on Collect (or anywhere twice) → playing again in under 2 s.

### 3.4 Opening sequence (≤ 1.2 s, skippable)

| t (ms) | What happens | Sound |
|---|---|---|
| 0 | Backdrop fades in (150), box pops in (scale 0.8 → 1, `t.pop`) | `sfx.welcome` (short cheerful sting) |
| 150 | Jar bounces in; title + time away fade in | — |
| 250–1050 | Amount counts up from $0 (`t.depositCount` 800 ms, `Cubic.out`); jar fill rises with it; cap bar fills with it; coins tick | `sfx.coinTick` every ~60 ms, pitch rising |
| when bar hits cap | (full only) "FULL" stamp lands (scale 1.6 → 1, -8°), bar flashes white (`t.flash`), jar spills 3–4 coins over the rim | `sfx.depositFull` (soft "clunk", not a fail sound) |
| 1050 | Note line + nudge fade in; Collect button pops (`t.pop`) and starts a gentle pulse | — |

- M6: raid rows slide in after the count-up (§3.5), +500 ms.
- Input is live from t = 0 (taps skip, the Collect button collects).

### 3.5 Reserved places: M6 raids and M8 ad

```
  +----------------------------------------------------------+ y ~80 (grows upward)
  |                  WELCOME BACK!                           |
  |              You were away 6h 05m                        |
  |        (jar, amount, cap bar as in 3.1/3.2)              |
  |                (o)  $36.1K                               |  amount after theft
  |  +----------------------------------------------------+  |
  |  | +------+  Rex the Raider stole $12.4K              |  |  raid row, cream card,
  |  | | Rex  |  and damaged your Scooter line!           |  |  danger left stripe
  |  | | 96²  |  +-------------------+ +----------------+ |  |
  |  | +------+  | Repair  (o) $2.1K | | Revenge  ⚡2  | |  |  80 tall each
  |  |           +-------------------+ +----------------+ |  |
  |  +----------------------------------------------------+  |
  |  +----------------------------------------------------+  |
  |  | (◆) Vex attacked, your shield blocked it! ◆◆◇ left |  |  blocked row: shield blue,
  |  +----------------------------------------------------+  |  no buttons, 64 tall
  |  +------------------------+ +-------------------------+  |
  |  |  COLLECT               | | ▶ Watch ad: ×2          |  |  y 800-896, 256×96 each
  |  |  (o) $36.1K            | |   (o) $72.2K   (4 left) |  |  buy green | ad yellow + TV icon
  |  +------------------------+ +-------------------------+  |
  |                 Bigger deposit  ›                         |
  +----------------------------------------------------------+ y 1000
```

- **M8:** the Collect button splits into two equal buttons side by side (Collect left, ad right). Equal size on
  purpose: the ad is optional (GDD §12.3), it must not look like the only way out. When no ads are left today, or
  ads are unavailable, Collect spans the full width again (M2 look). "(4 left)" uses the daily limit (5, GDD §12.1).
- **M6:** at most 2 raid rows (GDD §9.1: max 2 raids per absence). A raid row is 552 wide; stolen row 184 tall,
  shield-blocked row 64 tall. The big amount shows what is **left** in the deposit; the count-up goes to the
  earned value, then counts **down** to the remainder with a "−$12.4K" float in `danger` (red is right here:
  something bad happened). The damaged line's name is plain bold text; its card flashes after the modal
  closes.
- **Repair** (`danger` fill per garage-screen §5.2) and **Revenge** (`energy` fill, shows its energy cost):
  each collects first, then repairs / opens the raid flow. Without enough coins the Repair button is the normal
  disabled + fill state; M8 adds "▶ Free" ad repair on the card, not in this modal (keeps the modal to one ad).
- Raider portrait 96×96 placeholder: circle in a raider color with the initial.
- With 2 stolen rows the box top reaches y ≈ 80; the HUD is covered, which is fine (coins fly after close).

### 3.6 Collect sequence

| t (ms) | What happens | Sound |
|---|---|---|
| 0 | Button press (`t.press`); 12–20 coin sprites burst from the amount | `sfx.collect` (coin cascade) |
| 0–200 | Box scales to 0.9 and fades out, backdrop fades out (input to the garage is live again at 200) | — |
| 100–800 | Coins fly in staggered arcs (30 ms apart) to the HUD coin icon; each landing bounces the icon (bounce cap from garage-screen §9 #4 is lifted for this) | `sfx.coin` per landing, throttled 50 ms |
| 200–1000 | HUD coins roll up to the new value (`t.collect` 800 ms, never above the real value); income line unchanged | — |
| end | HUD deposit chip empties with a short "slurp" of its jar fill; "+$48.2K" float under the HUD coins (`font.pop`, coin color) | — |

The money is added in core **at the tap**, not when the animation ends (closing the app mid-animation must
not lose it).

## 4. HUD deposit chip (x 16–176, y 96–160)

The deposit only fills while away, so **while playing it is usually empty**. Its everyday job is to show the cap
and open the Deposit sheet; after a short absence it is the collect button.

### 4.1 Geometry

```
 x 16                              176
  +----------------------------------+ y 96
  | +------+   $3.2K                 |      amount: font.small, right column
  | | jar  |   COLLECT               |      label:  font.tiny, letter-spaced
  | | 40×48|                         |
  | +------+ [##########-------]     |      fill bar 96×8 at y 144
  +----------------------------------+ y 160
```

- Chip 160×64 (rare-action floor), radius 32 (fully rounded), 3D edge 4 gu.
- Jar icon 40×48 at x 24–64: an outlined jar whose inside fills with `coin` from the bottom, height = deposit /
  cap. The icon carries the fill level, so the thin bar is a second, precise reading.
- Hit area: visual + 8 gu left/right/bottom, **+4 gu up only** (the settings gear sits at y 24–88).
- Rounding: the amount rounds **down** (it is money you have).

### 4.2 States

| State | When | Look | Tap |
|---|---|---|---|
| **Empty** | deposit = 0 | `bg.slate` fill, `text.lightMuted`; empty jar; right column "DEPOSIT" (tiny) / "2h" (small, the cap) | Opens the Deposit sheet (§5) |
| **Empty, upgrade affordable** | as above and the next cap is affordable | As Empty + green "+" badge 28×28 at the chip's top-right (like the Shop badge), pops when it appears | Opens the Deposit sheet |
| **Has money** | 0 < deposit < cap | `card` cream fill, `coin` outline; jar partly filled; "$3.2K" / "COLLECT" (`text.dark`); one shine sweep when it gets money | Collect (§6 #2) |
| **Full** | deposit = cap | As Has money + "FULL" tab (`goal` orange, tiny text) on the top edge; jar overflowing; slow glint every 3 s (allowed loop: it asks for an action) | Collect |
| **Raided** (M6) | after a theft, deposit > 0 | As Has money, a crack mark on the jar for the session | Collect |
| **Pressed** | — | Face down 4 gu (style guide §4) | — |

- Fill bar: `progress` green, `goal` orange when full. Hidden when empty.
- The empty state shows the **cap**, not "$0": "$0" looks like a broken counter, the cap teaches what the
  deposit is for.
- First time the chip is tapped while empty: the sheet opens (no tutorial toast needed, the sheet explains).

### 4.3 Why the chip stays where it was reserved

HUD left column under the gear, as reserved in garage-screen §4/§10. Top-left is out of thumb reach, which is
acceptable: the main collect path is the return modal (bottom half), the chip is the backup and the entry to the
upgrade.

### 4.4 Short absence (1–30 min, no modal)

On return: the chip pops (`t.pop`), the jar fill rises over 400 ms, a "+$1.2K" float (`font.small`, coin color,
stroke) rises 32 gu from the chip, one shine sweep. No sound (this happens on every app switch).

## 5. Deposit sheet (cap upgrade)

**Decision (proposal):** the cap upgrade lives in its own small **Deposit sheet**, the only place to buy it.
Reasons: it has 5 levels (the Shop is one-time items), it survives prestige (Shop items reset), and it needs
an explanation the Shop row format can't hold. Entry points: HUD chip (empty), the return modal's
"Bigger deposit ›" / upgrade nudge. Not in the Shop list and not a bottom-nav slot (no free slot, too rare).

Same component as the Shop sheet (style, close rules, `t.sheet`), but half height: y 600–1280. The HUD stays
visible above, so the chip's "+" badge and the coins are in view while buying.

```
  +----------------------------------------------------------+ y 0
  |  (gear)               GARAGE                             |
  | [jar 2h +]          (o) $31.4K                           |  HUD visible
  |                       +$45.6/s                           |
  |                                                          |
  |  (dimmed garage)                                         |
  +==========================================================+ y 600  sheet top
  |  Deposit                                       +------+  |  title x 40, y 620
  |  Mechanics earn into it while you're away.     |  ✕   |  |  font.small, muted
  |                                                +------+  | y 696
  |                                                          |
  |   (2h)----(3h)----(4h)----(5h)----(6h)----(8h)           |  cap ladder, y 744
  |    ●        ◎       ○       ○       ○       ○            |  64 circles, x 80..640
  |   now     next                                           |  font.tiny under nodes
  |                                                          |
  |   Holds           2h   →   3h                            |  font.title, arrow in buy green
  |   At your income  $329K →  $493K                         |  font.body, from core
  |                                                          |
  |  +----------------------------------------------------+  |
  |  |        Upgrade to 3h            (o) $25K           |  |  y 1024-1120, 592×96
  |  |  ███████████████████░░░░░░░░░ (when too expensive) |  |
  |  +----------------------------------------------------+  |
  |   Only lines with a mechanic earn while you're away.     |  y 1160, font.small, muted
  |   {M6: Raiders can steal from the deposit. Collect!}     |  y 1200, reserved line
  +----------------------------------------------------------+ y 1280
```

### 5.1 Elements

| Element | Box / position | Notes |
|---|---|---|
| Sheet | x 0–720, y 600–1280 | `card` cream, top radius 32 |
| Close ✕ | x 616–696, y 612–692 | 80×80, same rules as Shop (✕, backdrop tap, drag down, back) |
| Cap ladder | nodes 64×64 at x 80, 192, 304, 416, 528, 640; y 712–776 | Owned: `coin` fill + ✓. Next: white fill, `goal` outline, gentle pulse when affordable. Later: `disabled`. Line between nodes 8 gu, `coin` up to the current node. Labels "2h"…"8h" inside the nodes (`font.small`), "now"/"next" under (`font.tiny`) |
| Holds line | y 840 | "2h → 3h", `font.title`; at max: "8h" alone |
| At your income | y 896 | Cap × current offline income/s, from core. When offline income is 0: "Hire a mechanic to start filling it" in `goal` orange instead |
| Upgrade button | x 64–656, y 1024–1120 | Large CTA (96 tall). Style guide §6.1 buy button |
| Hint line | y 1160 | Always shown |
| M6 line | y 1200 | Reserved, empty in M2 |

### 5.2 Button states

| State | Look | Tap |
|---|---|---|
| Affordable | `buy` green, "Upgrade to 3h" / "(o) $25K" | Buys (§6 #4) |
| Too expensive | `disabled` + coins/price fill | Nope shake, `sfx.nope` |
| Max (8h) | Button replaced by a chip "Max deposit: 8h ✓"; reserved below it: M8+ "Vault +2h" purchase if the user approves it (GDD §16) | — |

- Prices round **up** (style guide §7.1).
- Closed by ✕ or a tap outside. Dragging it down is not built.
- The sheet does not show or collect the current deposit (the chip does that), keeping one job per place.
- **Goal strip:** the deposit upgrade is not a goal in M2 (it would compete with unlocking lines). Question §10.

### 5.3 Levels of a later era (M4a)

| Place | Level of a later era |
|---|---|
| Ladder node | `disabled` fill with a small padlock above the hours; only the first locked one has its era's name under it |
| Holds / At your income | Only the current value, no arrow |
| Button | Padlock and "4h opens in the Workshop": no price, no fill. Tap: nope shake and the message "Move to the Workshop to get the 4h deposit" |
| HUD chip "+" | Never for a closed level |
| "Welcome back", full | "A bigger deposit opens in the Workshop", muted, not a button |
| "Welcome back", not full | No line |

Skipped levels stay open. Which level opens where is content; whether it is open comes from core.

## 6. Feedback list for M2

| # | Action / event | Visual | Sound | Notes |
|---|---|---|---|---|
| 1 | Return modal opens | §3.4: pop-in, jar bounce, amount count-up, cap bar fills | `sfx.welcome`, `sfx.coinTick` (rising) | Skippable by a tap |
| 2 | Deposit reaches the cap (seen in the modal) | "FULL" stamp, bar flash, jar spills coins | `sfx.depositFull` | Neutral/positive sound, never a fail buzz |
| 3 | Collect (modal or chip) | §3.6: coin burst, coins fly to the HUD coin icon, HUD rolls up, chip empties, "+$X" float | `sfx.collect`, `sfx.coin` per landing | From the chip: 6–10 coins, from the modal: 12–20 |
| 4 | Cap upgraded | Button press; next ladder node fills with coin (pop + star burst); line between nodes fills; "2h → 3h" slides to "3h → 4h"; HUD chip cap label pops ("3h"); "+1h" float from the chip | `sfx.buy` + `sfx.capUp` | "+" badge disappears if the next level isn't affordable |
| 5 | Cap upgrade too expensive | Nope shake, price flashes orange | `sfx.nope` | Same as M1 #8 |
| 6 | Next cap becomes affordable | "+" badge pops on the HUD chip; in the sheet: shine sweep on the button | — | Not repeated while it stays affordable |
| 7 | Short absence filled the deposit | §4.4: chip pop, jar rises, "+$1.2K" float | none | |
| 8 | Deposit sheet open/close | `t.sheet`, backdrop dim | `sfx.sheetOpen` / `sfx.sheetClose` | Reuse |
| 9 | Another-tab conflict detected | Toast (exists) then banner (§9.1) slides into the goal strip | `sfx.warning` once | |
| 10 | Clock note shown | Note line fades in (§7) | none | |
| 11 | M6: theft in the modal | Amount counts down, "−$12.4K" float in `danger`, jar shakes, a coin bag flies off-screen with the raider portrait | `sfx.stolen` | M6 |
| 12 | M8: collect ×2 | As #3 but a "×2" stamp on the amount first and twice the coins | `sfx.collect` + `sfx.bonus` | M8 |

New sound hooks (add to `SfxHook` in M2, silent until M10): `sfx.welcome`, `sfx.coinTick`, `sfx.depositFull`,
`sfx.collect`, `sfx.capUp`, `sfx.warning`. Reserved: `sfx.stolen` (M6), `sfx.bonus` (M8).
New motion tokens: `t.depositCount` 800 ms `Cubic.out`, `t.collect` 800 ms `Cubic.out` (style guide §8).

## 7. Clock changes (neutral wording)

Without a server the game can't tell a real absence from a changed device clock. The cap already limits a
forward jump to one full deposit, so the UI says **nothing** about forward jumps. Only a clock that went
**backwards** (now earlier than "last seen") is mentioned, because then the player gets less than they may
expect.

| Case (core decides) | UI |
|---|---|
| Clock went backwards, the modal would show anyway (M6 raids) | Note line in the modal: "(i) Your device's clock changed, so this time away couldn't be counted." |
| Clock went backwards, no modal | Toast once: "Your device's clock changed. Time away couldn't be counted this time." |
| Small backward drift (< 1 min: `offline.minAwaySeconds`, 60 s, e.g. clock sync) **(rule)** | Nothing: treat as 0 away, no message |
| Forward jump | Nothing special: normal return modal, capped as usual |

- Tone: an (i) info icon, `text.lightMuted`, never `danger`, never "cheat", "suspicious" or "tampering". The
  sentence describes what happened to the device, not what the player did.
- Time zones and daylight saving must not trigger this (use epoch time); note for the architect.
- At most once per session.

## 8. Data the UI needs from core (requests to the architect)

| Value | Used in |
|---|---|
| `deposit` (amount), `depositCapSeconds`, deposit fill 0–1 | Chip, modal |
| Return report for the last absence: `awaySeconds` (wall time, for the "You were away" line), `creditedSeconds`, `earned`, `capReached`, `secondsNotStored`, `clockWentBack` | Modal, §7 |
| Whether to show the modal (threshold in core/config, not in `src/game/`) | §2 |
| Offline income per second (automated lines only) and `depositCapAmount` = cap × that rate, current and next level | Sheet "At your income" |
| Cap ladder: list of cap hours, current level, next price, max flag, affordable flag | Sheet, chip badge |
| `collectDeposit(state)` action, `buyDepositCap(state)` action | Buttons |
| M6: raid results (raider name, stolen amount, damaged line id, blocked by shield, shields left) | §3.5 |
| M8: ad ×2 available, uses left today | §3.5 |

## 9. Other M2 screens

### 9.1 Another-tab banner (STATUS.md follow-up)

After the existing 5 s toast, the **goal strip** (x 16–568, y 176–256) is taken over by a permanent banner.
Reasons: it is the most-read spot after the coins, it needs no new zone, and the next goal is pointless while
nothing is saved. The buy toggle stays.

```
+-----------------------------------------------------+  +----------+
| (!)  Not saving: open in another tab   +----------+ |  |   BUY    |
|      Progress here is lost on close    | Reload ↻ | |  |    ×1    |
+-----------------------------------------------------+  +----------+
 x 16                                     400   552 568
```

- Box `bg.slate`, 4 gu `danger` outline (a real risk of losing progress), radius 20. Warning icon 56×56 in
  `danger`. Line 1 `font.body` white; line 2 `font.small` `text.lightMuted`.
- Reload chip: x 408–552, y 188–244 (144×56, white on `buy` green with stroke). The **whole strip** is the hit
  area (552×80), so the small chip is not the only target. Tap → reload the page (no browser dialog).
- Slides in from the left (old goal slides out, same motion as a goal change), `sfx.warning` once. No pulse:
  it is permanent, a loop would be noise.
- Stays until reload. The goal strip's tap-to-scroll is disabled while it shows.

### 9.2 "Please update the game" panel (polish)

Current (`GarageScene.ts:155`): slate box with title and a long sentence over the blank scene. Proposal:

```
  +----------------------------------------------------------+
  |                   (backdrop bg.deep)                     |
  |      +----------------------------------------------+    | y 360
  |      |              (up-arrow icon 96²)             |    |  `buy` green circle
  |      |                                              |    |
  |      |           Please update the game             |    |  font.title, white, stroke
  |      |   This save is from a newer version.         |    |  font.body, lightMuted
  |      |   Update to keep playing.                    |    |
  |      |                                              |    |
  |      |      ✓ Your progress is safe                 |    |  font.body, income green
  |      |                                              |    |
  |      |   +--------------------------------------+   |    |
  |      |   |              Reload                  |   |    |  web now: 96 tall, buy green
  |      |   +--------------------------------------+   |    |  store build (M10): "Update"
  |      +----------------------------------------------+    | y 920
  +----------------------------------------------------------+
```

- Shorter text in two lines plus a separate reassurance line (the important part was buried at the end).
- Web: a **Reload** button (a newer build may already be deployed and the page is cached). M10: "Update"
  opens the store page. Box x 60–660, y 360–920.

## 10. Questions for the user

1. **Missed amount wording when full:** show time ("1h 40m not stored", default, gentler) or money
   ("you missed $40.1K", stronger push to upgrade)?
2. **Threshold:** no return screen for absences under **30 minutes** (money still goes into the deposit and the
   HUD chip shows it). Decided by the user: 30 minutes (M2.md §7 decision 1).
3. **Very short absences** (under ~1 min, e.g. a tab switch): keep them in the deposit too (one rule
   everywhere), or add them straight to coins? Recommendation: same rule everywhere (deposit), simpler to
   understand and to test.
4. **Deposit upgrade as the goal strip's goal?** Proposal: not in M2. Maybe once all lines are unlocked and the
   last return showed "full".
5. Name on screen: "Deposit" (as in the GDD) with a coin-jar icon. Keep "Vault" for the possible paid +2h
   upgrade (GDD §16)?

## 11. Build review notes (2026-12-10, M2 branch)

Corrections to the spec after reviewing the built screens (390×844 and 360×640). They override §4 and §6 where they differ.

1. **Floats must sit above the HUD.** Every float started from the HUD chip ("+$X" after a 1–30 min absence,
   "+1h" after a cap upgrade) uses depth `hud + 1` and starts on the chip (y ≈ 112), rising 32 gu. A depth below
   `hud` hides it behind the chip and the goal strip.
2. **"+$X" after a collect** goes to the **right of the HUD coin amount** (left-aligned, 16 gu after the number,
   y = coins line), rising 24 gu. Not under the coins: rising from there it covers the coin number.
3. **Chip text, "has money" and "full" states** (chip-local y): amount `font.small` at y 4–30, "COLLECT"
   `font.tiny` letter spacing 1 at y 30–50, fill bar 96×6 at y 52. The text keeps 12 gu clear of the right edge.
4. **"FULL" tab** sits over the jar (centered x 28 chip-local, y −6), not over the amount.
5. **"+" badge** sits on the chip's top-right corner, centered on (160, 0) chip-local, like the Shop badge, so it
   never covers "DEPOSIT".
6. **Jar fill:** the empty part of the jar is a dark glass tint (`bg.deep` at 60%), not the chip fill; any
   deposit > 0 shows at least 15% fill so a short absence doesn't look like an empty jar.
7. **Time text:** whole minutes only from 1 minute up ("You were away 45m", "45m / 2h"); seconds only under 1 minute.
8. Accepted simplifications for M2 (revisit at M10 art/juice pass): ladder node pulse instead of the button shine
   sweep, a single expanding star on cap-up, Graphics jar, flat tappable AUTO chip with the "Works even while
   you're away" toast, and taps in the gear/chip overlap (y 92–100) going to the chip.

### 11.1 Re-check after the fixes (2026-12-10, commits 0d584a5, 1711e84)

All eight §11 points pass in the build. The polish items below (visual only, no rules) were **all fixed before the
M2 merge**; for item 4 the float's bottom edge starts at y 96:

1. **Shine/glint is not clipped to the chip.** The 24×84 slab sweeps past the chip's rounded edge and
   shows as a grey bar on the dark HUD on the left and right (empty→money shine and the 3 s glint in the full
   state). Clip it with a mask from the chip's rounded rect, or fade its alpha to 0 at x < 8 and x > 152.
2. **Jar minimum fill reads smaller than 15%.** The 3 gu outline and the coin-edge line cover about a third of
   a 15% fill: visible gold is about 11–12% (chip and return screen). Measure the minimum fill from the
   inner edge of the outline, or use 0.2 for the minimum.
3. **Chip glass reads grey, not dark.** `bg.deep` at 60% over the cream chip comes out about #76757E. Use
   `bg.deep` at 85% (or solid) in the money and full states. The return screen jar (on slate) is fine.
4. **Chip floats start on the amount text** (y 112) and overlap "$X" for about 150 ms. Start them at the chip's
   top edge (y 96) and rise 32 gu.
5. **Fill bar end** (x 72–168, y 52–58) runs into the chip's rounded corner and the gold inner stroke.
   Use x 72–160.
6. **Refresh of an open return screen** replays the pop, the welcome sound and the count-up from $0. Better:
   count from the old amount to the new one without the pop or the sound.
