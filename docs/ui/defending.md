# Defending: being raided, shields, damage and repair, raid log, revenge (M6b screens)

Status: design for the M6b plan (`docs/milestones/M6b.md`), 2026-12-15. Owner: ui-designer.
Rules come from the user's decisions in `docs/STATUS.md` ("Resume here", 2026-12-14) and GDD §8.3, §9. This file only says how they look and read;
every number on screen (amounts, prices, counts, times, "+50%") comes from the view. Sizes are game units (gu) of the 720×1280 canvas; colors, fonts
and motion tokens are from `style-guide.md`.

**Function first, polish in M10.** Everything reuses what exists: the return modal (`ReturnModal.ts`, `deposit-and-return.md` §3), the line card's
secondary slot (`LineCard.ts`, `garage-screen.md` §5), the bottom sheet and the raid sheet (`RaidSheet.ts`, `raid-stake-and-rest.md`), nav slots
(`BottomNav.ts`), chips like the energy chip (`EnergyChip.ts`), the raiders' faces (`raidFace.ts`). The user's M5a remark ("buttons too small, things
too tight") is followed where it costs nothing: every new button in a modal or sheet is **96 gu tall**, with 16-24 gu between targets.

This file **replaces** the M6 reservations in `deposit-and-return.md` §3.5 and `garage-screen.md` §5.2 "Damaged" where they differ (reasons given).

---

## 1. What the player must understand

1. **A raid is a cartoon setback with a clear answer.** Every piece of bad news on screen is followed, on the same screen, by what to do: **Repair** and **Revenge**.
2. **A blocked raid is a win.** "Your shield stopped Rex!" is shown as a success (shield blue, a bonk, a happy sound), never as a near miss.
3. **Raids only happen while you're away, and rarely.** Frequent players are never punished for playing; the rule is said in plain words where it helps
   (the log, the first message), so being online feels safe.
4. **What is damaged is obvious and fixable:** one card, marked in red, with a Repair button on it, until repaired.
5. **Shields are a count you can see at a glance**, next to the energy.

Words used everywhere (one word for one thing): **raid / raider**, **stole**, **damaged**, **Repair** (see open choice D1), **Revenge**, **shield**,
**bag size** (M6a). Never "attack", "destroyed", "lost everything", "punish". The raiders are the same cartoon cast as in the player's own raids.

---

## 2. "Welcome back" with raid news

### 2.1 When it opens

| Situation (away ≥ 30 min; raids can't happen sooner, grace period) | Modal | Deposit part | Main button |
|---|---|---|---|
| Deposit > 0, no raid news | Yes (M2 layout, unchanged) | Big jar (M2) | `COLLECT $X` |
| Deposit > 0, raid news | Yes, **news layout** (§2.2) | Compact (§2.3) | `COLLECT $X` (the amount left after a theft) |
| Deposit = 0, raid news (e.g. a blocked raid, no mechanics yet) | **Yes** (requirement) | One line: `Nothing in the deposit this time.` | `OK` (`buy` green, same size) |
| Deposit = 0, only "rest ended" | No (see open choice D6). The RAID button's badge says it | — | — |
| Away < 30 min | No raids possible; as today | — | — |

- The raid news must be **saved until seen** (closing the game during the modal shows it again on the next start). Request to the architect, §8.
- The modal still opens on `visibilitychange` (tab back) like today.

### 2.2 News layout (box anchored at the bottom, y 1000; grows upward)

Worst case: a theft, a blocked raid and the rest line. Box x 60-660, top at y 96.

```
x 60                                                          660
  +------------------------------------------------------------+ y 96   (top = 776 − stack height, §2.4)
  |                     WELCOME BACK!                          | y 124  font.title, white, stroke
  |                 You were away 6h 05m                       | y 172  font.body, lightMuted
  |                                                            |
  |        [jar]   (o) $36.1K                                  | y 200-272  amount row: jar 64×72 + font.hero amount
  |              left after the raid                           | y 296  font.small, lightMuted
  |     [#########################-------------]  4h / 6h      | y 320-352  cap bar 480×32 (as M2)
  |                                                            |
  |  +=|======================================================+ | y 384  THEFT CARD 552×232, cream,
  |  | |  .----.   Rocket Rita stole $12.4K                   | |         danger stripe 12 gu on the left
  |  | | ( face )  and damaged your Jet!                      | |  font.body, text.dark
  |  | |  '----'   Your Jet earns half until repaired.        | |  font.small, text.muted
  |  | | +----------------------+  +-----------------------+  | | y 504
  |  | | |  REPAIR              |  |  REVENGE              |  | |  252×96 each, gap 16
  |  | | |  (o) $1.2T           |  |  +50% loot            |  | |  buy green | energy cyan, dark text
  |  | | +----------------------+  +-----------------------+  | | y 600
  |  +=|======================================================+ | y 616
  |  +--------------------------------------------------------+ | y 632  BLOCKED ROW 552×72, shield blue
  |  | (◆*)  Your shield stopped Rex!              ◆ ◆ ◇      | |  white text, stroke; pips = shields left
  |  +--------------------------------------------------------+ | y 704
  |  +--------------------------------------------------------+ | y 720  REST LINE 552×56, energy outline
  |  |  (Zz)  Rested! Time for a raid                      ›  | |  text button, font.body white
  |  +--------------------------------------------------------+ | y 776
  |  +--------------------------------------------------------+ | y 800  (fixed, as M2)
  |  |                 COLLECT   (o) $36.1K                   | |  528×96, buy green, pulses
  |  +--------------------------------------------------------+ | y 896
  |                    Bigger deposit  ›                        | y 920-984 (as M2)
  +------------------------------------------------------------+ y 1000
```

Order (top to bottom): deposit, then the news, then the rest line, then the buttons. It follows the animation (§2.6): the money counts up,
a raider comes and takes a part, the card explaining it slides in under it, with the answer (Repair, Revenge) right under the bad news and in thumb reach.
The alternative (news first) is open choice D8.

### 2.3 Compact deposit block (news layout only), 168 tall

| Part | Position (block-local, block x 60-660) | Notes |
|---|---|---|
| Jar | 64×72, left of the amount, 16 gu gap; amount row y 0-72 | Same `drawJar` as M2, smaller. FULL: the jar overflows; no stamp (no room) |
| Amount | font.hero (72), coin, stroke 6, centered with the jar as a group on x 360 | Counts up to the earned value, then down to what is left (§2.6). Rounds down |
| Sub line | center y 96, font.small, lightMuted | During the count-up: `earned by your mechanics` (M2 text). After a theft: `left after the raid` |
| Cap bar | x 120-600, y 120-152, as M2 | Label as M2 (`4h / 6h`, `FULL · 6h`). The "not stored" note of M2 is **dropped in the news layout** (no room; the bar already says FULL) |

### 2.4 How the box grows

Blocks are stacked upward from y 776 (24 gu above COLLECT), each with a 16 gu gap:

| Block | Height | When |
|---|---|---|
| Rest line | 56 | The player's raid rest ended while away and energy ≥ 3 now (§2.5) |
| Blocked row | 72 | Raids stopped by shields in this absence: **one row**, also for several ("Your shields stopped 2 raids!") |
| Theft card | 232 | One or more thefts in this absence: one card for all of them (user decision 2026-12-15, §7.1) |
| Deposit block | 168, or 48 when the deposit is 0 (the one line) | Always |
| Header (title + away line) | 104 | Always |

Box top = 776 − (sum of blocks and gaps) − 0; with everything it is y 96, which stays clear of the 24 gu top margin. Rows appear in the order the raids
happened (top = first). If the plan ever allows more raid rows, the blocked ones merge (above), so the box can't grow past this.

### 2.5 The parts

**Theft card** (x 84-636, 552×232; cream `card`, 4 gu outline, radius 20, 12 gu `danger` stripe on the left edge; card-local coordinates):

| Part | Position | Look |
|---|---|---|
| Raider face | 96×96 at x 28, y 16 | `raidFace.ts` scaled to 96, moment `"smug"` (new, M10 art; placeholder: the `"found"` face) |
| Line 1 | x 140, center y 32, max width 396 | `font.body`, `text.dark`, bold: `Rocket Rita stole $12.4K` (`fitWidth`) |
| Line 2 | x 140, center y 66 | `font.body`, `text.dark`: `and damaged your Jet!` |
| Line 3 | x 140, center y 98 | `font.small`, `text.muted`: `Your Jet earns half until repaired.` |
| Repair button | x 16, y 120, 252×96 | §2.7 |
| Revenge button | x 284, y 120, 252×96 | §2.7 |

The danger color is only the thin stripe and the "−$" float: the card itself is cream and friendly. The raider is named and pictured so there is
somebody to be cross with (and to take revenge on), not an anonymous loss.

**Blocked row** (x 84-636, 552×72, `shield` fill, 4 gu outline, radius 20): a shield icon 48×48 at x 16 with a small star; text x 80, `font.body`,
white with stroke; on the right the shields **left now** as 3 pips 24×28 (filled = `card` cream on blue, empty = outline only). No buttons
(revenge for blocked raids: question Q2; if the plan allows it, the row gets a REVENGE button and grows to the theft card's button height).

**Rest line** (x 84-636, 552×56, no fill, 3 gu `energy` outline, fully rounded): a 40 gu Zz badge (as on the RAID button), text `font.body` white with
stroke, `›` at the right. The whole line is the hit area (552×56 + 8 gu up and down, never overlapping its neighbours). Tap: collect, then open the
raid sheet. Shown only if energy is ≥ 3 now (otherwise there is nothing to do yet, and the RAID button says when).

### 2.6 Opening sequence (≤ 2.6 s, every part skippable by one tap)

| t (ms) | What happens | Sound |
|---|---|---|
| 0-1050 | As M2 §3.4: pop-in, jar bounce, amount counts up to the **earned** value, cap bar fills | `sfx.welcome`, `sfx.coinTick` |
| +0 (per blocked raid, first if it came first) | The raider's face (64) slides in from the right edge to the jar (200 ms); a blue shield dome pops over the jar (`t.pop`); the face bonks, spins away with 3 stars (250 ms); `BLOCKED!` stamp in shield blue lands on the jar like the FULL stamp (scale 1.6 → 1, −8°); the blocked row slides up into place (200 ms) | `sfx.shieldBlock` (bright "bonk" + chime) |
| +0 (the theft) | The face slides in (200 ms) and grabs: the amount counts **down** to what is left (400 ms, `Cubic.out`), a `−$12.4K` float in `danger` rises from the amount, the jar shakes (3 × 4 gu); the face runs off right with a coin bag (250 ms); the theft card slides up (250 ms); a small crack icon pops after "damaged" | `sfx.stolen` |
| last | Rest line fades in (200 ms); COLLECT pops and starts its pulse | — |

- **One tap anywhere during the sequence skips to the end state** (as M2: the first tap never collects). The REPAIR, REVENGE and COLLECT buttons act at
  once even during the sequence, but are only drawn once their card is in place.
- Nothing flashes the whole screen red. The shake is small. The "−$" float is the only red text.

### 2.7 Buttons in the modal

| Button | Line 1 / line 2 | States | Tap |
|---|---|---|---|
| **REPAIR** (252×96) | `REPAIR` (font.button) / coin + price (font.small, rounds up) | Affordable **after collecting** (coins + deposit ≥ price): `buy` green, white stroked text. Not affordable: `disabled` + progress fill = (coins + deposit) / price, dark text. The damaged line was already repaired (can't happen inside the modal): hidden | Collect first, then repair (§6 #5). Not affordable: `nope` shake + toast `Repair needs $1.2T. About 4m to go.` (modal stays) |
| **REVENGE** (252×96) | `REVENGE` / `+50% loot` (from the view) | Can start: `energy` fill, `text.dark` (energy color = it costs energy; not a second green next to COLLECT, open choice D7). Energy < 3: `disabled` + fill = energy / 3, line 2 `[b] 2/3 energy`. A raid of the player's own is open: `disabled`, line 2 `Raid open` | Collect, close, open the raid sheet in revenge mode (§5). Disabled: `nope` + toast (§7.3); modal stays |
| **COLLECT** / **OK** | as M2 / `OK` | as M2 | as M2. Every way out collects |
| Rest line | — | — | Collect, then open the raid sheet |

Revenge **doesn't** pulse and Repair doesn't pulse in the modal: one pulsing button per screen (COLLECT). On the card in the game, Repair pulses (§3).

### 2.8 After the modal closes

1. Coins fly to the HUD as today.
2. If a line was damaged in this absence: its card shakes (3 × 6 gu, 300 ms), flashes `danger` at 30% twice, and puffs smoke once (600 ms). Once only.
3. If shields were used: the shield chip's pips empty one by one with a small sparkle (`t.pop`, 150 ms apart). Not a crack: the shield did its job.
4. A one-time hint after the **first** theft ever (toast): `Raiders only come while you're away. Shields stop them!`

---

## 3. The damaged line on its card

Card 688×272 as today (`garage-screen.md` §5.1). Only the damaged line changes; at most one line is damaged at a time (GDD §9.2).

```
 0    12                 228 244                                 676  688
 +=====================================================================+  0   4 gu DANGER outline (instead of the dark one)
 |    +-----------------+   Jet                             [Lv 42]   |  12-52
 |    |   (jet art)  ⚡ |   $1.1T / repair (half) · 2.0 s             |  56-88  pay in danger-dark text
 |    |  ~~ crack ~~    |   Speed ×2 at Lv 50          42/50          |  96-116
 |    |[ DAMAGED · 50% ]|   [###########-------------]                |  ribbon 216×32 at y 108-140
 |    +-----------------+                                             |  140
 |    [====== REPAIR BAR (fills at half pay, core) =======]  2.0 s     |  148-176
 |    +--------- LEVEL UP 424 × 80 --------+ +- REPAIR 224 × 80 -+   |  184-264
 |    | Level up              (o) $4.5T    | |  🔧 Repair         |   |  buy green, pulses
 |    | +$3.2B/s                           | |  (o) $1.2T         |   |  (replaces AUTO / Hire)
 |    +------------------------------------+ +-------------------+   |
 +=====================================================================+  272
```

| Part | Look | Notes |
|---|---|---|
| Card outline | 4 gu `danger` (`#E5484D`) instead of `outline` | Color is not the only signal: ribbon, crack, smoke and text also change |
| Art stage | `danger` tint at 20% over the stage; a dark zig-zag crack across the vehicle; 2 small grey smoke puffs rising from it, one every 1.5 s | Smoke is an allowed loop (it asks for an action, like the FULL glint); it stops at repair. "Reduce motion" (M10) turns it off |
| Ribbon | x 12-228, y 108-140 (bottom of the stage), `danger` fill, white stroked `font.tiny`: `DAMAGED · 50%` | The "50%" comes from the view (the damage factor); the text function formats it |
| Pay line | The view's halved pay, then ` (half)`; text in `#A3262B` | Automated fast lines: `$1.1T/s (half)` |
| Repair bar | No visual change; it fills as the core says | — |
| Level up | Unchanged (leveling a damaged line is allowed; the gain shown is the view's, i.e. halved too) | — |
| Secondary slot | **Repair button** 224×80 replaces the AUTO chip or the Hire button until repaired | Line 1 wrench icon + `Repair` (font.button), line 2 coin + price (font.small, rounds up) |
| Tap on the card above the buttons | Taps the vehicle as always | The Repair button is **outside** the tap area (it is in the button row), so fast tapping never buys a repair by accident |

**Repair button states**

| State | Look | Tap |
|---|---|---|
| Affordable | `buy` green, white stroked text; **pulses** gently (like the affordable mechanic: it is the most useful purchase now) | Repairs (§6 #6) |
| Too expensive | `disabled` + progress fill (coins / price), dark text | `nope` shake + toast `Repair needs $1.2T. About 4m to go.` (the wait from the view; without one: `Repair needs $1.2T.`) |
| Just became affordable | shine sweep + scale pulse (style guide §6.1) | — |
| M8 | room for the ad: see open choice D5 | — |

Why green and not red (the M2 reservation said `danger`): red means "something bad happened to you", and the button is the *fix*. A red button reads
like a warning or a "don't press". The damage is red; the way out is green like every affordable purchase. (Open choice D4.)

**After a repair:** the crack fades (200 ms), the tint and ribbon fall off the stage (ribbon drops 24 gu and fades), the outline turns dark again,
a burst of 6 sparks and a `FIXED!` pop (`font.pop`, `buy` green, stroke) rise over the stage, the AUTO chip (or Hire button) pops back into the slot
(`t.pop`), the HUD income line flashes with its ▲ (`incomeUp`). The coins spent float from the button as every purchase. Sound `sfx.fixed`.

---

## 4. Shields in the HUD

### 4.1 The shield chip

Under the energy chip, in the place reserved since M1 (`garage-screen.md` §4), same shape as the energy chip.

```
 x 560                    704
  +------------------------+ y 24
  |  [b]  7/10             |      energy chip (M5, unchanged)
  +------------------------+ y 72
  +------------------------+ y 88
  |   (◆)   (◆)   (◇)      |      shield chip 144×48, panel fill, 3 gu outline, radius 24
  +------------------------+ y 136
                                  goal strip starts at y 176 (40 gu free)
```

| Part | Look |
|---|---|
| Chip | x 560-704, y 88-136, era `panel` fill, 3 gu `outline`, fully rounded. Hidden before the Launch Pad, like the energy chip before the Workshop |
| Pips | 3 shield icons 32×36, centers x 596 / 632 / 668, y 112. Owned: `shield` fill, 3 gu outline, small white shine. Empty: outline only at 50% alpha, no fill |
| Hit area | chip + 8 gu on every side (y 80-144): it meets the energy chip's hit area (ends at y 80) without overlapping it |
| Above the max (VIP 4, later) | pips shrink to 4 × 28 (fit 120 gu); above 4: `◆ 5/5` text like energy |

- Pips, not "2/3": the max is small and fixed, and a row of shields is readable at a glance, also for players who don't read numbers.
- No red at 0 shields: being without shields is not something that happened to the player. The chip just shows three empty outlines.
- The income line (centered on x 360, ends by x 552) and the "▲" stay clear of it, as already planned.

### 4.2 Tap and feedback

| Moment | What happens | Sound |
|---|---|---|
| Tap the chip | Toast: `Shields stop raids while you're away: 2 of 3.` second sentence where shields come from (from content, see Q3): `Find more in Bold and Reckless safes.` At 3: `Shields stop raids while you're away: 3 of 3, full.` | `sfx.tap` (soft) |
| Shield gained (safe, later login, ad) | A shield icon flies from where it was found to the next empty pip (500 ms, arc); the pip fills with `t.pop` and a sparkle | `sfx.shieldGain` |
| Shield used (seen after "Welcome back") | §2.8 #3 | none (the modal had the sound) |
| Shield found while full | Rule question Q3. If it is kept as something else, the safe says so; if it is lost, the safe label must say `Shields full` before it's opened (no surprise loss) | — |

### 4.3 Shield in a safe (raid sheet, M6a pages)

A safe kind `shield`: face `shield` blue (dark text), label `+1 shield` (with a bag: what the view says, e.g. `+2 shields`). In the level rows' "others"
line: `1 with a shield` (like `1 with 2 energy`). When the raid ends, the found shield flies to the HUD chip after the sheet closes (the chip is
under the sheet while it is open).

---

## 5. Revenge

### 5.1 Where it starts

From three places, all leading to the same thing: the raid sheet in **revenge mode** for one raider.
1. **REVENGE** in "Welcome back" (§2.7).
2. **REVENGE** in a raid log entry (§6).
3. The link in the rest panel (§5.4), so a resting player sees that revenge doesn't wait.

### 5.2 The raid sheet in revenge mode

Same sheet, same levels page as M6a (bag sizes, nothing preselected, three level rows), with these differences:

```
 y (sheet)
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  20 │ (face48) Revenge on Rocket Rita                                   [ ✕ ]  │ title font.title; face 48×48 left of it
  68 │  +50% loot. Your energy: 7/10, next in 12:30                             │ subtitle font.small (fitWidth)
 108 │  Bag size                                                                │ as M6a
 136 │ [ Small bag ×1 ]  [ Big bag ×2 ]  [ Huge bag ×3 ]                        │ as M6a, ALWAYS shown (also during a rest)
 248 │  Pick a bag size. A bigger bag holds more loot.                          │ bag note as M6a
 296 │ ┌ Safe ───────────────────────────────────────────── [ REVENGE ] ┐       │ rows as M6a; amounts already +50% (view)
 532 │ ┌ Bold ───────────────────────────────────────────── [ REVENGE ] ┐       │ button line 1 "REVENGE" / "REVENGE ×2"
 768 │ ┌ Reckless ───────────────────────────────────────── [ REVENGE ] ┐       │ line 2 battery + energy, as RAID
     └──────────────────────────────────────────────────────────────────────────┘
```

| Place | Normal raid (M6a) | Revenge |
|---|---|---|
| Title | `Choose a raid` | `Revenge on Rocket Rita` (fitWidth 480 after the face) |
| Subtitle | `Your energy: 7/10, next in 12:30` | `+50% loot. Your energy: 7/10, next in 12:30` |
| Rest | rest panel replaces the bag sizes | **no rest panel**: revenge doesn't wait. The bag sizes and rows are active |
| Row amounts | the bag's | the bag's, with the revenge bonus, from the view (the UI never multiplies) |
| Row button | `RAID` / `RAID ×2` | `REVENGE` / `REVENGE ×2` (fitWidth 156) |
| Before a bag is picked | `Pick a bag` | same |
| Running page title | `Raid ×3: Rex` | `Revenge ×3: Rita` (×1: `Revenge: Rita`) |
| Target's first line | their `hello` | `You again?!` (one shared line in M6b; one per character in M10, `raidCast.ts`) |
| Target, robbed | their `robbed` | same |
| End headline, loot | `You got $36K!` | `Revenge! You got $36K back!` |
| End headline, alarm | `Alarm! You had to run.` | `Alarm! Rita gets away this time.` |
| End rest line | `Lying low for 1h. Energy keeps filling.` | No rest running: `No rest after revenge. Raid whenever you like.` A rest running: `Your rest goes on: next raid in 32m.` (assumes "no rest after revenge", Q1) |
| ✕ before starting | closes | closes; the revenge stays in the log until it expires |

Shields of the target don't exist on screen today (bots); "gets past the raider's shields" (GDD §8.3) needs no UI until real players.

### 5.3 Can't start

| Reason (from `startRevenge`) | Button look | Toast |
|---|---|---|
| Energy below the chosen bag | as M6a (disabled + fill) | `Revenge needs 6 energy. You have 4: ready in 40m.` |
| A raid of the player's own is open | REVENGE buttons in the log/modal disabled with line 2 `Raid open` | `Finish your open raid first.` |
| Expired while the sheet was open | sheet goes back to the log page | `Too late: Rita's trail went cold.` |
| Already taken | (can't be tapped: the entry shows "Revenge taken") | — |

### 5.4 Revenge link in the rest panel (normal mode, resting)

The rest panel (M6a §3.2, 672×168) gets its 4th line replaced while a revenge is open:
`Revenge on Rocket Rita doesn't wait  ›` (`font.small`, energy-dark text `#16919A`). Hit area: x 24-696, the panel's lower 64 gu (y 212-276 sheet),
which opens revenge mode for the newest open revenge. Without a revenge the energy line of M6a is shown as today.

---

## 6. The raid log

### 6.1 Where (for now)

**Nav slot 5** (x 632, index 4), reserved for the Log since M1 and still free: in the Launch Pad the bar is Shop, Turbo, Raid, (Capsule from Orbit), Log.
This is the "place that works for now"; it means M7's daily missions need another place (the known M10 item). Alternatives: open choice D2.

| Slot state | When | Icon | Label | Badge |
|---|---|---|---|---|
| Hidden | before the Launch Pad | — | — | — |
| Normal | from the Launch Pad | a clipboard with a small mask (placeholder: cream sheet, 3 lines, outline) | `LOG` | none |
| Revenge open | ≥ 1 revenge can be taken | same | `LOG` | `goal` orange circle r 18 with the number (white, stroke), like the Shop's count; pops when it rises |

The badge counts revenges that can be taken (not yet taken, not expired), not unread entries: it says "there is something to do", and goes away by itself.

### 6.2 The log sheet

Bottom sheet like the raid sheet (top y 264, 720×1016, close ✕ 80×80, tap outside closes). Sheet-local coordinates.

```
 y (sheet)
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  20 │  Raids on you                                                     [ ✕ ]  │ font.title
  68 │  Raiders only come while you're away, at most 2 a day.                   │ font.small, muted
 108 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │  (◆) (◆) (◇)    2 of 3 shields                                       │ │ shield panel 672×88, cream
     │ │                 Each one stops a raid.                               │ │ pips 40×44
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 196
 212 │  Revenge: +50% loot, for 24h after a raid. It doesn't wait for a rest.   │ font.small, muted (fitWidth)
 260 │ ┌─┬──────────────────────────────────────────────────────────────────────┐ │ ENTRY 672×168
     │ │▌│ .----.  Rocket Rita · 2h ago                    ┌────────────────┐ │ │ name font.body bold; time muted
     │ │▌│( face )  Stole $12.4K                           │    REVENGE     │ │ │ font.body
     │ │▌│ '----'   Damaged your Jet                       │    18h left    │ │ │ button 184×112, energy cyan
     │ │▌│                                                 └────────────────┘ │ │
     │ └─┴──────────────────────────────────────────────────────────────────────┘ │ y 428
 444 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │◆│ (face)  Captain Countdown · 9h ago                 Blocked ◆       │ │ blocked entry, shield stripe
     │ │ │         Stopped by your shield                                     │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 612
 628 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │▌│ (face)  Rusty Rex · 1d 3h ago                   ┌──────────────┐   │ │ revenge taken: chip, no button
     │ │ │         Stole $9.8K                             │ Revenge ✓    │   │ │
     │ │ │         You got $15.1K back                     └──────────────┘   │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 796
 812 │  (4th entry, 812-980)                                                    │
     └──────────────────────────────────────────────────────────────────────────┘
```

- **Up to 4 entries**, newest first, no scrolling (4 × 168 + 3 × 16 = 720, fits y 260-980). With 2 raids a day that is about two days; the 24 h
  revenge window fits in it. How many are kept is a rule (Q5); more than 4 needs a scroll list (M10).
- Entry geometry: x 24, y 260 + i × 184, 672×168, cream, 4 gu outline, radius 20, 12 gu stripe on the left (`danger` for a theft, `shield` for a block).
  Face 96×96 at x 28, y 36. Texts at x 140: line 1 y 32 (`font.body` bold + ` · 2h ago` in `text.muted`), line 2 y 72, line 3 y 108 (`font.body` /
  `font.small`), max width 300 (`fitWidth`). Button 184×112 at x 472, y 28 (same as the RAID buttons, the user asked for big buttons).

**Entry states**

| State | Lines 2 / 3 | Right side | Tap |
|---|---|---|---|
| Theft, revenge open | `Stole $12.4K` / `Damaged your Jet` (or nothing if no damage) | **REVENGE** button, `energy` fill, dark text, line 2 `18h left` (under 1 h: `45m left`) | Opens revenge mode (sheet page changes in place; ✕ closes all) |
| Theft, revenge open, can't start | same | button `disabled` + fill (energy / 3), line 2 `[b] 2/3`, or `Raid open` | `nope` + toast §5.3 |
| Theft, revenge taken, with loot | `Stole $9.8K` / `You got $15.1K back` (`buy` green text `#2E8B3A`) | chip `Revenge ✓` (cream, `buy` outline, 160×56) | none |
| Theft, revenge taken, alarm | `Stole $9.8K` / `Revenge: the alarm went off` (muted) | chip `Revenge ✓` | none |
| Theft, too late | `Stole $9.8K` / `Too late for revenge` (muted) | nothing; the entry at 60% alpha (texts at full alpha, as locked cards) | none |
| Blocked | `Stopped by your shield` | small chip `Blocked` with a shield icon, `shield` outline | none (Q2) |
| Empty log | — | — | — |

**Empty log** (before the first raid): a 160 gu shield picture centered at y 360 and the text, centered, `font.body`:
`No raids on you yet.` / `Raiders only come while you're away, at most 2 a day. Shields stop them.`

**Times**: `just now` (< 1 min), `35m ago`, `2h ago`, `1d 3h ago` (`formatTimeMinutes` / `formatTime` style, from the view's timestamps). Revenge time left:
`18h left`, `45m left`.

### 6.3 Opening

`t.sheet` like the other sheets; `sfx.sheetOpen`. Entries appear at once (no stagger: it's a list to read). An entry whose revenge expires while the sheet is open
changes to "Too late for revenge" without animation.

---

## 7. Texts (exact wording; all in pure text functions, e.g. `defenseTexts.ts`)

### 7.1 "Welcome back"

| Where | Text |
|---|---|
| Theft line 1 | `{Raiders} stole {$X}`: the **total** of the unseen thefts. `{Raiders}`: the newest thief's name, then `and 1 other` / `and {n} others` (distinct raiders); one raider several times: `{Raider} stole {$X} in {n} raids` |
| Theft line 2, new damage | `and damaged your {Line}!` |
| Theft line 2, a line was already damaged (no new damage) | `Your {Line} is still damaged.` |
| Theft line 3 | `Your {Line} earns half until repaired.` (the "half" from the view's factor: 50% → `half`, else `{n}%`) |
| Theft from an empty deposit (if the rule allows it, Q4) | line 1 `{Raiders} found your deposit empty,` line 2 `but damaged your {Line}!` |

**One card for the whole absence (user decision 2026-12-15).** With up to 3 raids per absence, the theft card sums every unseen theft (the core's
`DefenseView.thefts`: count, total, raiders, the line damaged), so the player sees all that was lost while away. Face, and REVENGE, are the newest
thief's; the others are avenged from the log. Blocked raids keep their own row. Line 1 can get long ("Captain Countdown and 2 others stole $1.23M");
`fitWidth` shrinks it to 396 gu. Not checked in a browser yet. The damage starts at the return, so "earns half until fixed" is true from then on.
| Blocked row, one | `Your shield stopped {Raider first name}!` (e.g. "Rex", "Rita"; the cast gets a `short` name in content) |
| Blocked row, several | `Your shields stopped {n} raids!` |
| Blocked row, right side | pips of shields left; at 0: text `none left` (muted, not red) |
| Sub line under the amount | `earned by your mechanics` → after a theft `left after the raid` |
| Deposit empty | `Nothing in the deposit this time.` |
| Main button, deposit empty | `OK` |
| Rest line | `Rested! Time for a raid` |
| Repair button | `REPAIR` / price |
| Revenge button | `REVENGE` / `+50% loot`; can't: `[b] 2/3 energy` or `Raid open` |
| Float | `−$12.4K` |

### 7.2 Card, HUD, log

| Where | Text |
|---|---|
| Card ribbon | `DAMAGED · 50%` |
| Card pay line | `{pay} / repair (half) · {time}`; fast: `{rate} (half)` |
| Card button | `Repair` / price |
| Repaired pop | `FIXED!` |
| Log title / subtitle | `Raids on you` / `Raiders only come while you're away, at most 2 a day.` (the "2" from content) |
| Log shield panel | `2 of 3 shields` / `Each one stops a raid.` (full: `3 of 3 shields, full`) |
| Log revenge note | `Revenge: +50% loot, for 24h after a raid. It doesn't wait for a rest.` |
| Log entries | §6.2 |
| Nav label | `LOG` |
| Era news (era change screen, `eraTexts.newsText`) | `New here: shields and revenge, deposit up to {n}h` (instead of "raids"; never "raiders" in a happy preview) |
| First arrival in the Launch Pad (one-time message after the era title) | `New: raiders may visit while you're away. Shields stop them!` |

### 7.3 Toasts

| Trigger | Text |
|---|---|
| Repair too expensive | `Repair needs $1.2T. About 4m to go.` / without an estimate `Repair needs $1.2T.` |
| Revenge, too little energy | `Revenge needs {n} energy. You have {m}: ready in 40m.` (same form as M6a's bag toast) |
| Revenge, a raid is open | `Finish your open raid first.` |
| Revenge expired | `Too late: {first name}'s trail went cold.` |
| Shield chip | §4.2 |
| First theft ever (after the modal) | `Raiders only come while you're away. Shields stop them!` |

No exclamation marks in losses ("stole $12.4K" is a plain statement); the exclamations go to the good news (blocked, fixed, revenge, rested).

---

## 8. Feedback list for M6b (sounds are hooks, files in M10)

| # | Moment | Visual | Sound |
|---|---|---|---|
| 1 | Blocked raid in "Welcome back" | §2.6: face bonks on a shield dome, `BLOCKED!` stamp, blue row | `sfx.shieldBlock` (new) |
| 2 | Theft in "Welcome back" | §2.6: amount counts down, red `−$` float, jar shake, face runs off with a bag | `sfx.stolen` (reserved since M2) |
| 3 | Damage named | crack icon pops in the theft card | — |
| 4 | Modal closed after a theft | §2.8: damaged card shakes, flashes, smoke burst | `sfx.damage` (new, cartoon "clonk"; not an alarm) |
| 5 | Repair from the modal | collect sequence, then #6 on the card | `sfx.collect`, then `sfx.fixed` |
| 6 | Repair on the card | §3 "After a repair": crack fades, ribbon drops, sparks, `FIXED!`, slot pops back, income ▲ | `sfx.buy` + `sfx.fixed` (new) |
| 7 | Repair too expensive | `nope` shake | `sfx.nope` |
| 8 | Repair becomes affordable | shine sweep + pulse starts | — |
| 9 | Shield gained | §4.2: flies to the chip, pip pops, sparkle | `sfx.shieldGain` (new) |
| 10 | Shields used (after modal) | §2.8 #3 | — |
| 11 | Revenge opened | sheet opens in revenge mode; the face in the title pops (`t.pop`) | `sfx.sheetOpen` |
| 12 | Revenge started | as RAID (`sfx.raidStart`); title shows `Revenge` | `sfx.raidStart` |
| 13 | Revenge won | end page as today, headline `Revenge! …`; log entry turns to `Revenge ✓` with the amount | `sfx.revengeWin` (new; or reuse the jackpot sound) |
| 14 | Log badge rises | badge pops (scale 1.4 → 1) | — |
| 15 | Rest line tapped | collect, then the raid sheet opens | as collect |

Nothing new loops except the smoke on a damaged card (it asks for an action and stops at repair).

New sound hooks for `SfxHook`: `sfx.shieldBlock`, `sfx.shieldGain`, `sfx.damage`, `sfx.fixed`, `sfx.revengeWin`. Reserved since M2 and used now: `sfx.stolen`.

---

## 9. Data the screens need (requests to the architect; display only)

1. **Return report** gets `raids: { raiderId, raiderName, raiderShort, at, kind: "blocked" | "theft", stolen, damagedLineId | null, lineAlreadyDamaged }[]`
   in the order they happened, `shieldsLeft`, `restEndedWhileAway: boolean`, and the **earned** amount before the theft (for the count-up and count-down).
   The news is saved until seen (a flag cleared when the modal closes), and `shouldShowReturn` is true for raid news with an empty deposit.
2. **Damage in `LineView`:** `damaged: { factor: number; repairCost: number; canRepair: boolean; etaSeconds: number | null } | null`; the pay, rate and
   level gain already include the factor. `repair(state, lineId)` action with a reason when it can't.
3. **Repair after collect:** `canRepairAfterCollect` and its fill (coins + deposit vs price), or a pure helper, so the modal's REPAIR state isn't computed in `src/game/`.
4. **Shields:** `shields: { amount, max }` in the view; a `shieldGained` event with its source (safe, later login/ad) for the fly-in; the safe kind `shield` in
   raid safes and level previews (`others` line).
5. **Raid log view:** up to 4 entries `{ id, raiderId, raiderName, at, kind, stolen, damagedLineName | null, revenge: "open" | "taken" | "expired" | "none",
   revengeSecondsLeft, revengeLoot | null, revengeAlarm: boolean }`, newest first, and `openRevenges` (count, for the badge).
6. **Revenge:** `startRevenge(state, entryId, stake)` with reasons `notEnoughEnergy`, `raidOpen`, `expired`, `taken`; a levels view for revenge mode with the bonus
   in the amounts (and the loot cap applied); `RunningRaidView.kind` and the `raidEnded` event's kind for titles and end texts; the bonus as a number for "+50%".
7. **Rest:** whether a rest is running after a revenge (Q1) is in the view as today (`rest`); the end page's rest line reads it.
8. **Cast:** a short first name per raider (`Rex`, `Rita`, `Countdown`…) in content, for "Your shield stopped Rex!".

---

## 10. Questions for the plan (rules; not mine to settle)

- **Q1.** Does a revenge start a rest? Recommended already: no, and it never resets a running one (M6a review). The texts in §5.2 have both cases.
- **Q2.** Is revenge offered after a **blocked** raid too? For: frequent, well-shielded players (the ones we value most) get revenge to play as well, and a blocked
  raid becomes doubly good. Against: more revenges overall (more loot in the economy; M9 can tune the bonus). The UI handles both (§2.5, §6.2).
- **Q3.** Where shields come from in M6b (safes only? a Turbo shield card? a gift on arriving in the Launch Pad?), and what a shield found while full becomes.
- **Q4.** A theft from an **empty** deposit: does it happen (damage only) or does the raider skip the player? Skipping is kinder and needs no text; damage only
  needs the text in §7.1.
- **Q5.** How many log entries are kept (4 fit without scrolling), and what an era change does to the log, open revenges and the damage (lines reset).
- **Q6.** Which line is damaged (the best earner, a random unlocked one, never a locked one)? The card design works for any.
- **Q7.** First impression: a starting shield (or the first raid always blocked) would make the very first raid news a *win*, which teaches shields without a loss.
  Fits the user's principle; it is a rule and a number, so it's the plan's and the user's call.

---

## 11. Open choices (for the user; recommendations only)

**D1. The word for fixing the damage**
- A. **Repair** (the user's word, GDD). Pros: what the user asked for; clear on its own. Cons: "repair" already means the vehicle jobs that earn money: "Tap to repair",
  "$40 / repair", the repair bar. A "Repair" button on a card whose pay line says "/ repair" can be read as "do a repair job".
- B. **Fix** ("Fix", "FIXED!", "earns half until fixed"). Pros: no clash with the core loop's word, short (fits 224 gu easily). Cons: differs from the GDD's wording.
- **Recommendation: B**, but A is written above because it is the user's word; the texts are in one pure file, so it's a one-line change either way.

**D2. Where the raid log lives (bottom bar is full after this)**
- A. **Nav slot 5** (this design). Pros: reserved since M1, nothing else moves, the badge is always visible. Cons: no place left for M7's daily missions.
- B. A second page of the raid sheet ("Raid" | "Raids on you" tabs in place of its title). Pros: revenge is a raid, so it sits with raiding; frees slot 5 for M7.
  Cons: changes the M6a sheet's top (title row becomes tabs), one more tap to reach the log, the RAID button needs a revenge badge on top of its rest/energy badges.
- C. Behind the **shield chip** in the HUD (tap shields → a "Defense" sheet with shields and the log). Pros: shields and raids on you together, frees slot 5.
  Cons: top-right is out of thumb reach, and a chip that opens a sheet is less discoverable than a nav slot.
- **Recommendation: A for M6b** (the user asked for "a place that works for now"); weigh B against M7's needs in the M10 arrangement.

**D3. Where the shield count is shown**
- A. **HUD chip under the energy** (this design). Pros: reserved spot, at a glance, next to energy (the other raid resource). Cons: the HUD's right side gets as
  tight as its left, which the user already found tight (M10 item).
- B. Only in the log and the raid sheet. Pros: calmer HUD. Cons: shields are invisible exactly when they matter (before leaving the game).
- C. On the deposit chip (a shield ring around the jar). Pros: shows *what* they protect. Cons: the deposit chip is already full; hard to show 3 counts there.
- **Recommendation: A.**

**D4. Color of the Repair button**
- A. **`buy` green** when affordable (this design). Pros: green = "you can buy this", same as every purchase; the red stays on the damage. Cons: changes the M1 reservation.
- B. `danger` red (the M1 reservation). Pros: matches the damage, very visible. Cons: red means "bad happened / don't"; a red button invites hesitation.
- **Recommendation: A.**

**D5. Room for the repair ad (M8)**
- A. While an ad is available, a tap on Repair opens a small panel above the slot: `Pay (o) $1.2T` | `▶ Watch ad: free` (equal size, 96 tall). Without ads, one tap repairs as in M6b.
  Pros: the card layout doesn't change, the ad never looks like the only way. Cons: one more tap when ads exist.
- B. While damaged, Level up narrows and the row has three buttons (Level up, Repair, ▶). Pros: one tap. Cons: three buttons in 664 gu are too small (the user's complaint).
- C. A `▶ Free` chip on the stage's DAMAGED ribbon. Pros: one tap, visible. Cons: inside the vehicle tap area, so fast tapping could start an ad by accident.
- **Recommendation: A** (decide in M8; nothing in M6b blocks it).

**D6. Does "rest ended while away" open "Welcome back" by itself?**
- A. **No**: the line is only added when the modal opens anyway (deposit or raid news); otherwise the RAID button badge says it (this design). Pros: no extra modal
  for frequent players, who would get it after almost every hour away. Cons: a player with no deposit (rare by then) misses the line.
- B. Yes. Pros: the strongest "come back and raid" pull. Cons: a modal with only one line feels like nagging.
- **Recommendation: A.**

**D7. Color of the Revenge button**
- A. **`energy` cyan** with dark text (this design). Pros: says "costs energy", differs from COLLECT and Repair (both green). Cons: cyan is not "action" in our palette.
- B. `buy` green like RAID. Pros: consistent with the raid sheet. Cons: three greens in the modal, no hierarchy.
- C. `goal` orange. Pros: fiery, stands out. Cons: orange already means "the next goal" (goal strip, FULL).
- **Recommendation: A** (inside the raid sheet's revenge mode the row buttons stay green like RAID).

**D8. Order in "Welcome back"**
- A. **Deposit first, then the news** (this design). Pros: the animation reads like a story (earned, then taken), the buttons stay near the thumb. Cons: the news is
  lower on screen.
- B. News first, deposit under it. Pros: the headline is the raid. Cons: the count-down happens below the card that explains it; Repair/Revenge move up out of thumb reach.
- **Recommendation: A.**

**D9. Saying the limits out loud ("at most 2 a day, only while you're away")**
- A. **Yes**, in the log, the empty log and the first-theft toast (this design). Pros: frequent players learn that playing is safe, which is the user's principle;
  fairness builds trust. Cons: players learn that after 2 raids they're safe for the day, so shields matter a little less then.
- B. Only "only while you're away", without the number. Pros: keeps some suspense. Cons: less reassuring; the number may change in M9 anyway.
- **Recommendation: A** (the number comes from content, so M9 changes it in one place).

## Decisions by the user (2026-12-15) — these override anything above
- D1-D8 as recommended, except **D7:** revenge uses a red that is not too intense (distinct from the alarm/danger red) with a bold, angry comic font; no blood; flames/fist art in M10.
- **D9:** no limits on screen; drop "at most 2 a day, only while you're away". At most "Shields protect you while you're away".
- **Bottom bar order by priority:** Shop, Raid, Turbo, Capsule, Log.

## Check after the build (ui-designer, 2026-12-15; headless Chrome at 320×568, 360×640, 390×844)
Only what is broken or confusing; polish waits for M10. Screenshots in `.tmp/ui-m6/` (not committed).
1. **Theft card, line 1 too small with several raiders** ("Captain Countdown and 2 others stole $1.43ab"): `fitWidth(396)` shrinks font.body to
   about 70%, about 8 CSS px at 320 wide, smaller than lines 2 and 3. Proposal: with 2+ raiders say `{n} raiders stole {$X}` (the face is the newest
   thief's, the log names them all); one raider several times keeps `{Raider} stole {$X} in {n} raids` (fits).
2. **Theft card with the revenge expired** (an absence longer than the revenge window): the REVENGE half of the button row is empty, so the card
   looks broken and doesn't say why there is no revenge. Proposal: in that slot a muted chip `Too late for revenge` (cream, outline, not tappable),
   same 252×96 place; Fix stays left.
3. **Raid sheet with energy below the Small bag:** the note still says "Pick a bag size…" and every row says "Pick a bag", but every bag refuses.
   Proposal: note `Not enough energy: a Small bag ×1 in 39m` (muted), row buttons `Need energy` / `39m` disabled (the M6a "low energy" state).
4. **Bag full:** the opened safes show their full amounts ($1.63M + $702K) while the loot says $2M; the difference is not explained.
   Proposal: the safe that hit the cap shows what went into the bag (`+$370K`, or its amount struck through with `Bag full`).
5. Low: the `Fix` word on the card uses font.small (smaller than its price line); use font.button as §3 says.
6. Low: the revenge target's first line is the normal hello, not `You again?!` (§5.2).
