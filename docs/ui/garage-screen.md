# Garage screen (main screen) — layout and states

Status: v0.2, design for **M1** (Garage era only), with space reserved for M2–M7.
v0.2 (2026-12-10, after the M1 build review): buy-amount toggle placed (§6.1), goal strip narrowed and
without the "have" amount (§6), spend feedback moved to the pressed button (§9 #5), deferred items listed (§12).
v0.2.1 (2026-12-10, fix review): spend ghost text is white with stroke instead of muted grey (§9 #5).
v0.3 (2026-12-10, M2 design): deposit chip, return modal and another-tab banner are specified in
`docs/ui/deposit-and-return.md`; §4, §9 #18 and §10 point there.
v0.4 (M4a, as built): the screen is the same in all six eras, with each era's colors and vehicles. Era button and two-part
income (§4), level button text (§5.1), era goal on the strip (§6). Why it is so: `docs/ui/era-change.md`.
Read with `docs/ui/style-guide.md` (colors, fonts, sizes, number formatting) and `docs/GDD.md` §4, §4.1, §4.3, §10.
All coordinates are game units (gu) on the 720×1280 canvas, origin top-left.

---

## 1. What the player must see at a glance

1. **Coins** — biggest number on screen, top center.
2. **Income per second** — directly under the coins.
3. **The next goal** — the goal strip under the HUD: what to buy next, how close it is, roughly how long to wait.
4. **What to tap right now** — the vehicle that needs a tap pulses ("TAP!"); affordable buttons are green.

Everything else is secondary.

## 2. Screen zones

| Zone | y range | Height | M1? | Contents |
|---|---|---|---|---|
| Top safe margin | 0–24 | 24 | yes | Empty (backdrop) |
| HUD | 24–168 | 144 | yes (center only) | Coins, income/s. Left: settings, deposit (M2). Right: energy (M5), shields (M6) |
| Goal strip | 176–256 | 80 | yes | x 16–568: next goal + progress. Becomes the era goal / prestige button in M4 |
| Buy toggle | 176–256 | 80 | yes | x 584–704: ×1 / ×10 / MAX for level-ups (§6.1). Permanent place |
| Turbo meter | 264–296 | 32 | **no (M7)** | Reserved. In M1 the backdrop shows through |
| Line cards | 304–1144 | 840 | yes | 3 cards × 272 + 2 gaps × 12. Scroll container (needed for 4–5 lines in later eras) |
| Toast area | 1080–1128 | 48 | yes | Floats over the bottom of the card list, short-lived |
| Bottom nav | 1152–1280 | 128 | yes (Shop only) | Shop (M1), Boosts (M8), **Raid** (M5), Daily (M7), Log (M6) |

The top zones are anchored to the top and the nav to the bottom, with the card list in between. If the
scale mode later changes from FIT to a mode that uses the full height of tall phones, only the card list
grows; nothing else moves.

## 3. Full screen mockup (M1 state, with reserved slots marked)

One character ≈ 10 gu wide. `{Mx}` = reserved, not drawn in M1.

```
x 0      160              360              560        720
  +----------------------------------------------------------+ y 0
  |                     (top safe margin)                    |
  | {gear}                 GARAGE              {⚡ 8/10  +}  | y 24   HUD
  |                                             {M5 energy} |
  | {vault $3.2K }      (o) $12.3K              {◆ ◆ ◇}     |
  | {Collect   M2}       +$45.6/s               {M6 shields}| y 168
  +----------------------------------------------------------+
  | (!)  Next: Unlock Motorbike   $1.5K |  |  BUY   |       | y 176  GOAL STRIP + BUY TOGGLE
  |      [###############------]  ~32 s |  |   ×1   |       | y 256
  +----------------------------------------------------------+
  | {M7  TURBO  [/////////////-----------------]  32/50  }  | y 264-296
  +----------------------------------------------------------+
  | +------------------+  Bicycle                 [Lv 27]   | y 304  CARD 1
  | |   (bicycle art)  |  $54 / repair · 0.4 s             |        automated
  | |  [M] mechanic    |  Speed ×2 at Lv 50 [##---] 27/50  |
  | +------------------+                                    |
  | [=============================            ]  $135/s    |  repair bar
  | +------------------------------+ +------------------+  |
  | | Level up         (o) $38.2   | |   AUTO  [M]      |  |
  | | +$2 / repair                 | |                  |  |
  | +------------------------------+ +------------------+  | y 576
  +----------------------------------------------------------+
  | +------------------+  Scooter                 [Lv 3]    | y 588  CARD 2
  | |   (scooter art)  |  $120 / repair · 4.0 s            |        manual,
  | |      TAP! ☝      |  Speed ×2 at Lv 10 [#----] 3/10   |        repairing
  | +------------------+                                    |
  | [===========                   ]          2.6 s         |
  | +------------------------------+ +------------------+  |
  | | Level up        (o) $140     | | Mechanic         |  |
  | | +$40 / repair  ░░░░░░░░      | | (lock) at Lv 5   |  |
  | +------------------------------+ +------------------+  | y 860
  +----------------------------------------------------------+
  | +------------------+  Motorbike           (lock)        | y 872  CARD 3
  | |  (dark silhouette|  +$100 per repair with every level |        locked, next goal
  | |    + padlock)    |                                    |
  | +------------------+                                    |
  | +------------------------------------------------------+|
  | |            Unlock Motorbike     (o) $1.5K            ||
  | |  ████████████████████████░░░░░░░░  (coins / price)   ||
  | +------------------------------------------------------+| y 1144
  +----------------------------------------------------------+
  |  +--------+  {+------+}   {  ____  }  {+------+} {+----+}| y 1152 BOTTOM NAV
  |  |  SHOP  |  {Boosts }   { (RAID) }  { Daily } { Log  }|
  |  |   (3)  |  {  M8   }   {  M5    }  {  M7   } { M6   }|
  |  +--------+                                              |
  +----------------------------------------------------------+ y 1280
```

## 4. HUD (y 24–168)

| Element | Position (center or box) | Size | M1 | Notes |
|---|---|---|---|---|
| Era button | center x 360, y 24–64, at most 304 wide; hit area y 8–72, at least 240 wide | Name in `font.tiny` in the era's light color, on the panel color with a 3 gu `era` outline; Blueprint icon and count in white (`font.small`); "›" | **M4a** | Opens "Your journey". Until the last Garage line is unlocked only the name, not a button. Repeated runs: "GALAXY 2" |
| Coin icon | right edge at x = coins text left − 8, y 92 | 48×48 | yes | Placeholder: `coin` circle with `$`. Bounces when coins rise |
| Coins | origin center, x 384, y 92 | `font.coins` (56), white, stroke 6 | yes | Reserve width for `$99.9am` (~256 gu with the icon). Rounds **down** |
| Income/s | centered as a group on x 360, y 140 | `font.income` (28), `income` green, stroke 4; "by hand" part `font.small`, `text.lightMuted` | yes | `+$45.6/s` (lines with a mechanic) and `by hand +$2.5/s` (lines without one, while kept running). Only the parts that are above 0. Before the first repair: "Tap a vehicle to earn!" |
| Settings gear | box x 16–80, y 24–88 | 64×64 (rare action) | optional | Only if M1 needs e.g. a dev "reset save" |
| Deposit chip | box x 16–176, y 96–160 | 160×64 | **M2** | Coin-jar icon (fill = deposit / cap) + amount + "COLLECT"; empty: cap ("2h") and opens the Deposit sheet. Hit area +4 gu up only (gear above). Full spec: `deposit-and-return.md` §4 |
| Energy chip | box x 544–704, y 32–88 | 160×56 | **M5** | `⚡ 8/10` + small "+" (ad / shop). Refill timer under it when < 10 |
| Shield pips | box x 560–704, y 100–148 | 3 × 40 gu icons | **M6** | Filled / empty shields; tap shows an info toast |

Income per second: the UI shows a value the core provides (sum of automated lines' income). The UI must not
compute it from game rules. **Request to architect:** a core selector such as `incomePerSecond(state)`.

## 5. Line card (272 tall, x 16–704)

### 5.1 Card geometry (relative to the card's top-left, card width 688)

```
 0    12                 228 244                                676  688
 +-------------------------------------------------------------------+  0
 |    +-----------------+   Scooter  (cardTitle 32)       [Lv 12]   |  12-52
 |    |                 |   $480 / repair · 4.0 s  (body, muted)    |  56-88
 |    |   ART STAGE     |   Speed ×2 at Lv 25        12/25 (tiny)   |  96-116
 |    |   216 × 128     |   [###########-------------] (16 tall)    |  120-136
 |    +-----------------+                                           |  140
 |    [=========== REPAIR BAR 664 × 28 ===========]  2.1 s          |  148-176
 |    +--------- LEVEL UP 424 × 80 --------+ +- SLOT 224 × 80 -+    |  184-264
 |    | Level up              (o) $1.23K   | |  Hire mechanic  |    |
 |    | +$40 / repair                      | |  (o) $800       |    |
 |    +------------------------------------+ +-----------------+    |
 +-------------------------------------------------------------------+  272
```

- **Art stage** (x 12–228, y 12–140): the vehicle on a small work-bay floor. Placeholder: the era's pale box and floor
  with a simple vehicle in its own paint (`src/game/ui/lineArt.ts`); no letter in the corner since M4a. Real art (M10) must fit 216×128 with the
  vehicle centered and ~12 gu padding; a mechanic character stands at the stage's right edge (≈64×96).
- **Tap area** = the whole card above its buttons (x 0–688, y 0–180), so a thumb that misses the art on a small
  phone still counts (user decision, 2026-12-10; an extra tap never costs anything). The art stays the thing that
  invites the tap: the "TAP!" hint points at it and the vehicle squashes wherever the card is tapped. One tap moves
  one vehicle, never all of them (the user decided against it: it removes the choice). Reacts on `pointerdown`.
- **Lv chip**: 104×40, right-aligned at x 676, `card.dim` fill, `font.small`.
- **Milestone row**: label "Speed ×2 at Lv 25" + bar showing progress from the previous milestone to the next
  (e.g. Lv 10 → 25 at Lv 18 = 8/15 filled; the label shows `18/25`). After the last milestone (200):
  "All speed bonuses reached" and the bar is hidden.
- **Repair bar**: full width under the stage. Label at its right end, outside the fill.
- **Level-up button** (x 12–436): left top "Level up" (`font.button`), left bottom the gain (`font.small`):
  "+$135/s" on lines with a mechanic, "+$40 / repair" on lines without one, for all levels the button buys. When an
  automated line reaches a bonus level with it, the text is `coin` gold with the factor ("×2") beside it. Right side the price with coin icon (`font.button`, rounds **up**).
  **Request to architect:** the core should expose the next level's price and pay (and the next milestone
  level) so the UI doesn't re-implement formulas.
- **Secondary slot** (x 452–676): mechanic in M1; repair button when damaged in M6.

### 5.2 Card states

| State | When | Art stage | Text column | Repair bar | Level-up | Secondary slot |
|---|---|---|---|---|---|---|
| **Locked, next** | First locked line | Dark silhouette (`outline` @ 70%) + padlock | Name + "+$100 per repair with every level" teaser | Hidden | Replaced by one wide **Unlock** button (664×80): "Unlock Motorbike (o) $1.5K", `goal` orange when affordable, `disabled` + coins/price fill when not | Hidden (Unlock button spans the row) |
| **Locked, later** | Locked and not the next | Silhouette, "?" instead of padlock | Name + "Unlock <previous line> first" (e.g. "Unlock Scooter first"), text at full opacity in `text.dark` | Hidden | Hidden | Hidden. Card body and art `card.dim` at 60% opacity; the text is **not** faded (it must stay readable) |
| **Manual, idle** | Unlocked, no mechanic, no repair running | Full color, gentle idle bob; **"TAP!" hand hint** (see §5.3) | Normal | Empty track, centered label "Tap to repair" | Normal buy button | Mechanic slot (§5.5) |
| **Manual, repairing** | Repair running | Vehicle shakes lightly (working), wrench sparks | Normal | Filling, label = time left (`2.6 s`) | Normal | Mechanic slot |
| **Automated** | Mechanic hired | Mechanic character on stage, working loop | Normal | Loops continuously; label = time per repair (`4.0 s`) or `$/s` in fast mode | Normal | "AUTO" chip (`auto` blue, mechanic icon), not a button |
| **Automated, fast** | Repair time < 0.25 s | Mechanic works faster (anim speed ×2) | Normal | Shows a full bar with moving diagonal stripes (no flicker); label `$135/s` | Normal | AUTO chip |
| **Damaged** (M6) | Raided | Red tint, smoke puffs, crack overlay, "50%" badge top-right of stage | Pay line shows halved value in `danger` | Fills at half speed | Normal | **Repair** button (`danger`): "Repair (o) $X" + ad variant "▶ Free" (M8) |

Card transitions: Locked-later → Locked-next happens right after the previous unlock (reveal animation, §7).

### 5.3 "TAP!" hint

- A pointing hand (placeholder: "TAP!" text in a white bubble with a down arrow) bobbing over the art stage.
- Shown on the Bicycle at the very start, until the player has completed 3 repairs.
- Afterwards, shown on a **manual idle** line only after it has been idle for 3 s, so a returning player sees
  where to tap without the hint nagging an active player.
- Never shown on automated lines.

### 5.4 Fast mode

When the repair time drops below 0.25 s (milestones and shop speed items make this happen on the Bicycle), a
bar that fills several times per second just flickers. In fast mode:
- The bar stays full with animated stripes.
- The label shows `$/s` for this line instead of a time.
- Coin pops are combined: one pop for a fixed number of repairs (as many as take about 0.5 s) with the sum ("+$68"), so the
  number only changes when the pay does.

### 5.5 Mechanic slot states

| State | Look | Tap |
|---|---|---|
| Not available (Lv < 5) | `disabled`, padlock, "Mechanic" / "at Lv 5" | Toast "Reach level 5 to hire a mechanic" + nope shake |
| Available, too expensive | `disabled` with coins/price fill, "Hire mechanic" / "(o) $800" | Nope shake |
| Available, affordable | `auto` blue, mechanic icon, shine sweep on becoming affordable; **pulses** while affordable (it's the most important early purchase) | Hires (§7) |
| Hired | "AUTO" chip with mechanic icon, `auto` blue outline on cream | Nothing (tap shows toast "Works even while you're away" from M2) |
| Damaged (M6) | Replaced by the Repair button | Repair |

## 6. Goal strip (y 176–256, x 16–568)

```
+-----------------------------------------------------+  +----------+
| (!)  Next: Unlock Motorbike                 (o) $1.5K|  |   BUY    |
| icon [###################---------------]     ~32 s |  |    ×1    |
+-----------------------------------------------------+  +----------+
 x 16                                             568    584     704
```

- Box: x 16–568 (552×80), `bg.slate` with `goal` orange 4 gu outline, radius 20. Goal icon 56×56 at left
  (target symbol).
- Line 1: "Next: <goal>" (`font.body`, white) from x 88, max width 360 (scale down to fit); price right-aligned
  at x 552 (`font.small`, rounds up). **No "have" amount**: coins are right above in the HUD, and two different
  roundings of the same number (rolling HUD vs. exact) looked like a bug.
- Line 2: progress bar x 88–456 (coins / price, 20 tall), ETA right-aligned at x 552 ("~32 s", from income per
  second). When income is 0, **no ETA** (the old "—" read as a stray mark).
- Labels: unlock goal "Next: Unlock Motorbike" / affordable "Unlock Motorbike!"; Shop goal "Next: Buy Tap Gloves"
  / affordable "Buy Tap Gloves!" (always with the verb, a bare item name is not a call to action).
- Affordable + Shop goal: a small "›" chevron at the right end (x 528–552) shows the strip opens something.
- **Goal choice (M4a, from core), first match:** the next locked line; the era goal if it can be paid; the cheapest
  available Shop item that costs less than the era goal; the era goal to save for ("Next: Move to the Workshop").
- **States:**
  - Saving up: as drawn.
  - Affordable: whole strip fills `goal` orange, text "Unlock Motorbike!" with stroke, glow pulse every 1.5 s.
  - Era goal, saving up: `era` purple outline, bar and icon (house; a rocket when the next stop is Orbit or Galaxy).
  - Era goal affordable: the whole strip turns `era` purple, "Move to the Workshop!", "Tap to see what you get" in place of
    the bar, "›" at the end.
- **Tap:** scrolls to and flashes the target (card or Shop item; opens the Shop if the goal is a Shop item).
  It never buys directly. Era goal: opens the moving screen (`era-change.md` §3), also while it is too expensive (preview).
- Hit area: whole strip, 552×80 (8 gu dead space to the buy toggle's hit area).

### 6.1 Buy-amount toggle (y 176–256, x 584–704) — permanent place

Decision (M1 review): the toggle sits to the right of the goal strip, directly above the card list, for all
eras. Nav slot 5 stays reserved for the Log (M6). Reasons: it controls every level-up button in the list below,
so it reads as a list control; the HUD corners are taken (energy, shields, deposit, settings); the nav has no
free slot; it is a set-and-forget control, so the top of the screen is acceptable for reach.

- Box 120×80, radius 20, 4 gu `outline`; hit area + 8 gu (not toward the goal strip: max 8 there).
- Line 1 "BUY" (`font.tiny`, letter-spaced), line 2 the amount (`font.button`): "×1", "×10", "MAX".
- ×1 (default): `bg.slate` fill, white text with stroke. ×10 / MAX: `card` cream fill, `text.dark`, so a
  non-default mode is visible at a glance.
- Tap: cycles ×1 → ×10 → MAX → ×1. Press (`t.press`), new label pops (`t.pop`); every Level-up button's
  title/price updates in the same frame. Sound hook `sfx.toggle` (silent until M10).
- The level-up button shows the count it will buy: "Level up ×10"; MAX shows the affordable count
  ("Level up ×7"); MAX with nothing affordable shows the ×1 price, disabled.
- The choice is a UI preference: saved with the game is fine, but it never changes rules.

## 7. Bottom nav (y 1152–1280)

- `bg.slate` bar with a 4 gu top outline. 5 slots, each 128×112 (x centers 88, 224, 360, 496, 632).
- Slot = icon (56×56) + label (`font.tiny`) under it.
- **M1:** only **Shop** (slot 1). Unused slots are not drawn (no "coming soon" teasers in M1, they confuse
  testers). Shop stays at slot 1 forever, so muscle memory survives later milestones.
- Shop badge: green circle 36×36 at the icon's top-right with the number of affordable, not-owned items.
  Pops (`t.pop`) when the count goes up.
- **Raid (M5)** is the center slot, drawn bigger: a 144×144 round button rising 32 gu above the bar.
- Pressed slot: icon moves down 4 gu, `t.press`.

## 8. Shop panel (bottom sheet)

### 8.1 Layout

The sheet slides up and covers y 184–1280. **The HUD stays visible above it** so the player sees coins (and
coins keep rising) while shopping. The rest of the screen is dimmed 50%.

```
  +----------------------------------------------------------+ y 0
  |                        GARAGE                            |
  |                     (o) $12.3K                           |  HUD stays visible
  |                      +$45.6/s                            |
  +==========================================================+ y 184  sheet top
  |  Shop                                         +------+   |
  |  One-time upgrades · 3/10 owned               |  ✕   |   |  close 80×80
  |                                               +------+   | y 280
  |----------------------------------------------------------|
  | +-------+  Pro Wrench                   +-------------+  | row 112 tall
  | | icon  |  Bicycle pay ×2               |  Buy        |  |
  | | 88×88 |  [Bicycle]                    |  (o) $250   |  |  green: affordable
  | +-------+                               +-------------+  |
  |----------------------------------------------------------|
  | +-------+  Fast Pump                    +-------------+  |
  | | icon  |  Scooter speed ×2             |  (o) $2K    |  |  grey + fill:
  | |       |  [Scooter]                    |  ████░░░░░  |  |  too expensive
  | +-------+                               +-------------+  |
  |----------------------------------------------------------|
  | +-------+  Garage Lights                +-------------+  |
  | | icon  |  All lines pay ×3             |  (o) $25K   |  |
  | +-------+  [All lines]                  +-------------+  |
  |----------------------------------------------------------|
  |   ...  (scrolls; ~8 rows visible)                    ▐   |  scroll indicator
  |----------------------------------------------------------|
  |  OWNED                                                   |  owned group header
  | +-------+  Tap Gloves                    OWNED ✓         |  dimmed row
  | | icon  |  Tap power ×2                                  |
  | +-------+                                                |
  +----------------------------------------------------------+ y 1280
```

### 8.2 Sheet geometry

| Element | Box | Notes |
|---|---|---|
| Sheet | x 0–720, y 184–1280 | `card` cream, top corners radius 32, 4 gu outline |
| Title "Shop" | x 40, y 204 | `font.title`, `text.dark` |
| Subtitle | x 40, y 252 | `font.small`, `text.muted`: "One-time upgrades · 3/10 owned" |
| Close ✕ | x 616–696, y 196–276 | 80×80, `disabled`-style round button with ✕ |
| List viewport | x 16–704, y 288–1264 | Masked scroll container. Rows 112 + 8 gap = 120 → 8 rows visible |
| Row | 688×112 | Icon 88×88 at x 12; text x 116–464; buy button 208×88 at x 468–676 |
| Target tag | chip under the effect text | "Bicycle", "Scooter", "All lines", "Taps": tells which card the item affects |

### 8.3 Row states

| State | Look | Tap on button |
|---|---|---|
| Affordable | Buy button `buy` green: "Buy" / "(o) $250" | Buys (§9) |
| Too expensive | Button `disabled` + coins/price fill, price only | Nope shake |
| Not available (target line still locked) | Button replaced by padlock + "Unlock Scooter first" (`font.small`) | Toast | 
| Owned | Row on `card.dim`, icon desaturated, "OWNED ✓" chip in place of the button. Sorted into the "Owned" group at the bottom | — |

"Not available" only applies if the rules say items for locked lines can't be bought (question for the
architect / user). Otherwise those items are simply buyable.

Sorting: not-owned items by price ascending, then owned items. A row bought while the sheet is open stays
in place (stamped OWNED) until the sheet is reopened — rows jumping under the finger cause mis-taps.

### 8.4 Interaction

- Open: Shop nav slot. `t.sheet` slide-up, backdrop fades to 50%.
- Close: ✕, tap on the dimmed area, drag the header down > 120 gu, Android back (M10).
- Scroll: drag with momentum; buttons fire on `pointerup` only if the finger moved < 12 gu.
- Open from the goal strip (goal is a Shop item): opens scrolled to that row, the row flashes `goal` orange.

## 9. Feedback ("juice") list for M1

Every action gets a visual **and** a sound hook (see style guide §9). Timings from style guide §8.

| # | Action / event | Visual | Sound | Notes |
|---|---|---|---|---|
| 1 | Tap vehicle, starts a manual repair | Vehicle squash 1 → 0.9/1.08 → 1 (`t.press` + 120 ms back); 4–6 spark particles at the finger; bar starts | `sfx.tap` | Tap reacts on pointerdown |
| 2 | Tap vehicle during a repair (manual or automated) | Same squash; bar **jumps** forward with a white flash on the leading edge; small wrench icon at the finger | `sfx.tap`, pitch +1 semitone per fast tap (max +6), resets after 0.5 s | Taps over the 10/s limit: squash only, no spark, no jump (don't show progress that didn't happen) |
| 3 | Repair finished | Coin pop "+$40" (`font.pop`, `coin` color, stroke) rises 64 gu from the stage and fades (`t.float`); 1–3 coin sprites fly to the HUD coin icon (manual lines only) | `sfx.repairDone` + `sfx.coin` | Automated lines: pop only, no flying coins; fast mode: combined pops every 0.5 s |
| 4 | Coins go up | Counter rolls up to the new value (`t.count`), never above the real value; HUD coin icon bounces (scale 1.15, 120 ms), at most 4×/s | — | Big jumps (> 25% of balance) also pulse the number 1.08 |
| 5 | Coins go down (purchase) | Counter rolls down quickly (150 ms); a "−$1.2K" ghost text rises 32 gu from the **pressed button** (above its price) and fades (`t.float`) | — | `font.small`, white with the dark outline stroke (v0.2.1: muted grey was unreadable where it starts, on the grey repair bar and next to the Shop close button), never red. Not under the HUD coins: there it covered the income/s line |
| 6 | Income/s changes | Label flashes `income` green brighter, a "▲" appears for 1 s | — | Only on increases |
| 7 | Level up (affordable) | Button press (`t.press`); Lv chip pops (`t.pop`) with new number; "+1 Lv" float from the chip; pay line flashes green with the new value | `sfx.buy` | Hold-to-repeat: same, lighter (no float text after the 3rd repeat, just chip ticks) |
| 8 | Level up / any buy, too expensive | Button shakes ±6 gu horizontally ×3 (200 ms); price text flashes `text.dark` → `goal` orange | `sfx.nope` | No toast (the price is visible already) |
| 9 | Button becomes affordable | Disabled → buy color, shine sweep across the face (300 ms), one scale pulse 1.06 | none (too frequent) | Not repeated while it stays affordable, except mechanic and goal (pulse) |
| 10 | Milestone reached (Lv 10/25/50/100/200) | Banner "SPEED ×2!" (×4, ×8 when one purchase passes several milestones; `font.hero`, stroked) stamps over the card (scale 1.4 → 1, `Back.out`), star burst from the Lv chip, repair bar flashes, milestone bar empties and refills to the new range | `sfx.milestone` | Doesn't block input; banner gone after `t.celebrate` |
| 11 | Mechanic hired | Mechanic character slides in from the right onto the stage, "AUTO" chip pops in where the button was, blue burst; first time only: toast "Your mechanic repairs this line for you" | `sfx.hire` | Bar starts looping right away |
| 12 | Line unlocked | Padlock shakes (2 × 80 ms) and breaks into 3–4 pieces that fall; silhouette tweens to full color (400 ms); white flash; confetti in the line's color; card bounces 1.04 | `sfx.unlock` | Then: next card reveals (Locked-later → Locked-next, silhouette slides in, price fades in), goal strip slides to the new goal (old text slides left out, new slides in) |
| 13 | Goal becomes affordable | Goal strip fills orange (§6), glow pulse every 1.5 s; the target card's button pulses in sync | — | Stops when bought or no longer affordable |
| 14 | Shop open / close | Sheet slides (`t.sheet`), backdrop dims; rows stagger in 30 ms apart | `sfx.sheetOpen` / `sfx.sheetClose` | — |
| 15 | Shop item bought | Button press; "OWNED ✓" stamp (scale 1.6 → 1, slight rotation); effect text ("×2") detaches and flies toward the target (HUD income for "all lines", nav for others) | `sfx.buy` | When the sheet closes, the affected card(s) flash and their pay/time line pops — shows cause and effect |
| 16 | Shop badge count goes up | Badge pops (`t.pop`) | — | — |
| 17 | Disabled control tapped (mechanic before Lv 5, locked-later card) | Nope shake + toast with the reason | `sfx.nope` | — |
| 18 | Game loaded (M1 save) | Coins count up from 0 to the saved value (600 ms) on start | — | From M2: skipped when the return modal shows (`deposit-and-return.md` §2) |

Throttling rules: at most 6 floating texts per card at once (extra ones merge into the newest); particles
capped at ~60 on screen; sounds of the same hook at most every 50 ms.

## 10. Reserved for later milestones (not part of M1)

| Milestone | Feature | Where | Notes for the implementer now |
|---|---|---|---|
| M2 | Deposit chip + "Collect" | HUD left, x 16–176, y 96–160 | Designed: `deposit-and-return.md` §4 |
| M2 | Return modal ("Collect" / "Watch ad: collect ×2") | Modal layer (depth 50), x 60–660, bottom anchored at y 1000, grows upward | Designed: `deposit-and-return.md` §3 |
| M2 | Deposit sheet (cap upgrade) | Half sheet y 600–1280 | Designed: `deposit-and-return.md` §5 |
| M2 | Another-tab banner | Takes over the goal strip | Designed: `deposit-and-return.md` §9.1 |
| M4a | Era goal, Blueprints count, "Your journey" | Goal strip (§6), era button (§4) | Built |
| M5 | Energy chip | HUD right, x 544–704, y 32–88 | — |
| M5 | Raid button | Bottom nav center, 144×144, raised | Nav must support slots being added without moving Shop |
| M6 | Shields | HUD right, x 560–704, y 100–148 | — |
| M6 | Damaged card + Repair button | Card secondary slot | Secondary slot must be a swappable component |
| M6 | Raid log (revenge badge) | Nav slot 5 | — |
| M7 | Turbo meter | y 264–296 full width, tap fills it; full = card picker modal | Keep the 32 gu gap in M1 |
| M7 | Daily (login + missions) | Nav slot 4 | — |
| M8 | Boosts (2× income ad, etc.) | Nav slot 2; ad buttons in the `ad` color | — |

## 11. Requests to the architect (data the UI needs from `core/`)

The UI only reads; it must not recompute rules. M1 needs per line: state (locked-next, locked-later, manual,
automated), level, pay per repair, repair time, repair progress (0–1), next level price and pay, next milestone
level and the previous one, mechanic availability / price / hired. Globally: coins, income per second, shop items
with price / owned / available, the current goal (or enough to pick it). A preview of "pay after this level up"
is the one most likely to be forgotten.

## 12. Built in a simpler form in M1, finish later

| Item | Status after M1 | When |
|---|---|---|
| Card list scroll container | 3 cards fit exactly, no scroll | The first era with a 4th line (none in M4a). The list must then be masked between y 304 and 1144 |
| Shop list mask | Opaque header/footer drawn over the list; taps under the header don't reach rows (checked) | Replace with a real mask when the sheet gets transparent parts or art (M10) |
| Render scale on resize / rotation | Chosen once at start; growing the window afterwards is blurry | M10 at the latest (Capacitor portrait lock); earlier if cheap: on resize, if the needed scale grows, save and restart the scene with the new scale |
| Unlock effect | White flash, card bounce, confetti; no padlock break, no silhouette-to-color tween | M10 with real art |
