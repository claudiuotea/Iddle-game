# Daily gifts, visit gifts and missions (M7 screens)

Status: v0.1 (2026-12-15), design for **M7**, written while the architect writes `docs/milestones/M7.md`. Owner: ui-designer.
Read with `style-guide.md`, `garage-screen.md` (HUD §4, nav §7), `deposit-and-return.md` §3 and `defending.md` §2 ("Welcome back"), and GDD §9.3, §11.
All coordinates are game units (gu) on the 720×1280 canvas. Placeholder art until M10; every picture below is a box that real art replaces.

Numbers and rules (what a day gives, how many visit gifts, which missions) belong to the plan, content and the balance-designer. Where this file needs
a rule it says so in §9 and shows the screen for any answer. Words in `{braces}` come from the view or from content.

---

## 1. What the player must understand

1. **"Every day I come, I get a gift, and the week builds up to a big one."** Today's gift is one tap; the next ones are visible, so tomorrow is worth coming back for.
2. **"Coming back again later today is also worth it."** Small visit gifts during the day (the user's idea). They come by themselves, no menu.
3. **"There are three small jobs for today, and they pay."** Missions say what to do, how far along I am, and take me there.
4. **"Nothing here costs money, and nothing goes wrong if I skip a day."** The only thing missed is the gift itself (a mild "I'd miss it"), never a loss of what I own.

Words used everywhere (one word for one thing): **gift** (login calendar, `Day 3 gift`), **visit gift** (the small ones during the day), **mission**, **Claim**.
Never "streak lost", "hurry", "last chance", "don't miss out", a red timer, or anything about paying. Bag sizes stay `Small bag`, `Big bag`, `Huge bag`;
no betting words (GDD §8.1, C4).

---

## 2. Where it lives: the DAILY button

Missions and the gift calendar share **one sheet, "Daily"**, opened by a **DAILY** button. The bottom bar is full (Shop, Raid, Turbo, Capsule, Log), so
this needs a place that works until the M10 arrangement. Options are in open choice **O1**; the design below uses the recommended one (O1-A).

### 2.1 O1-A: a sixth place, DAILY always on the far right

- **Shop stays on the far left, DAILY on the far right; the others fill in between in the user's order** (Raid, Turbo, Capsule, Log), only the open ones, no gaps.
  So the two buttons that exist in every era never move, and the user's order is untouched.
- **Up to 5 buttons:** today's 5 places (128 wide, centers x 88, 224, 360, 496, 632); DAILY always takes **place 5 (x 632)**
  and the others fill places 2-4 from the left. Example Garage: SHOP at 88, DAILY at 632, nothing between. Launch Pad: SHOP, RAID, TURBO, LOG, DAILY = all 5.
- **6 buttons (Orbit and Galaxy):** six places of **120×112**, centers x **60, 180, 300, 420, 540, 660**. Every button keeps its 56 gu icon; the labels
  (`font.tiny`, longest `CAPSULE` ≈ 84 gu) still fit. 120 gu is above our 80 gu floor (style guide §5); 8 gu of dead space is kept by drawing the
  touch areas 112 wide inside each 120 place.
- `arrangeNav`/`navPlaces` get a rule "last button is pinned to the last place"; a pure function, unit-tested like today.

```
 Garage (2 buttons)
 +----------------------------------------------------------------------+ y 1152
 |   [SHOP]                                                    [DAILY]  |
 |    (3)                                                        (1)    |
 +----------------------------------------------------------------------+ y 1280
 Launch Pad (5)
 |   [SHOP]     [RAID]     [TURBO]     [LOG]     [DAILY]                |   x 88 / 224 / 360 / 496 / 632
 Orbit, Galaxy (6)
 |  [SHOP]  [RAID]  [TURBO]  [CAPSULE]  [LOG]  [DAILY]                  |   x 60 / 180 / 300 / 420 / 540 / 660
```

### 2.2 The button

| Part | Look |
|---|---|
| Icon (56×56, placeholder) | A cream calendar page, 4 gu outline, a `goal` orange top band with two rings, a big check on the page. M10: real art |
| Label | `DAILY`, `font.tiny`, white, stroke (as SHOP) |
| Badge | `buy` green circle r 18 at the icon's top right with the **number of things to claim** (today's gift + finished, unclaimed missions). Same look as the Shop badge: green = something good to take. Pops (`t.pop`) when it rises. No badge when there is nothing to claim |
| When shown | From the moment the first gift is offered (§3.5). Before that it is hidden like the others |

No looping animation on the button (style guide §8: only the goal pulses). When the count rises during play it does one bounce (`t.pop`) and the
mission toast (§6.4) comes out of it.

---

## 3. The day's gift (login calendar)

### 3.1 When it shows: order on return (open choice O2, recommended O2-A)

The gift pops up **once a day, on the first real visit of the day, after everything else of the return is done**, never on top of another screen:

| Step | What | Notes |
|---|---|---|
| 1 | "Welcome back" (if due), unchanged | Deposit, raid news, Fix, Revenge |
| 2 | Its closing: coins fly (≈ 800 ms), damaged card shake, shield pips empty (`defending.md` §2.8) | The gift waits for these, so they are seen |
| 3 | **400 ms of calm**, then the **gift popup** (§3.2) | Only if today's gift is unclaimed and the player didn't open anything meanwhile |
| 4 | Its rewards fly to their chips (§3.4) | |
| 5 | Toasts that were waiting: capsule landed, one-time hints | One at a time, as today |

- If "Welcome back" doesn't open (short absence, or a cold start without a deposit), the gift popup comes **800 ms after the game is on screen**
  (after the load count-up of the coins).
- If the player taps something during the 400 ms (a vehicle, a button), the popup **doesn't come by itself** this time: the DAILY badge carries it, and it
  comes at the next return (if still unclaimed). Playing is never interrupted.
- **New day while playing** (local midnight passes in the game): no popup. The DAILY badge rises with a bounce and a toast says `A new day! Your Day 4 gift is ready.`
- A raid, sheet, moving screen or era change in progress: the popup waits until it is closed, then follows the 400 ms rule.
- So on any return the player sees at most "Welcome back" then the gift, and the gift is once a day. Two modals in a row only on the first return of a day,
  with a visible pause and a reason (a new day).

### 3.2 The gift popup

Depth 50 (modal), backdrop `shadow` 60%. Box x 60-660, **bottom anchored at y 1000 like "Welcome back"**, so CLAIM sits where COLLECT was and the thumb
doesn't move. Panel colour (era `panel`), 4 gu outline, radius 20.

```
x 60                                                          660
  +------------------------------------------------------------+ y 448
  |                     DAY 3 GIFT!                            | y 488  font.title, white, stroke
  |                 Thanks for coming back!                    | y 532  font.body, lightMuted
  |                                                            |
  |     +------------+   +------------+   +------------+       | y 568  reward tiles 160×152, cream,
  |     |   (coin)   |   |   (bat)    |   |  (shield)  |       |        4 gu outline, radius 20, gap 24
  |     |    96²     |   |    96²     |   |    96²     |       |        1-3 tiles, centered as a group
  |     |   $1.2M    |   |  +2 energy |   |  +1 shield |       | y 696  font.body, text.dark (fitWidth 144)
  |     +------------+   +------------+   +------------+       | y 720
  |                                                            |
  |   (1✓)(2✓)(3●)(4 )(5 )(6 )( 7★ )                           | y 736-800 week strip: 6 × 64 + day 7 × 96, gap 8
  |              Tomorrow: +3 energy                           | y 828  font.small, lightMuted
  |  +------------------------------------------------------+  | y 856
  |  |                       CLAIM                          |  | 528×96, x 96-624
  |  +------------------------------------------------------+  | y 952
  +------------------------------------------------------------+ y 1000
```

Vertical grid (absolute y): title 488, sub 532, reward tiles 560-712, week strip 736-800, teaser 828, **CLAIM 856-952** (`buy` green, white stroked
`font.button`, pulses), box bottom 1000. Box top 448. CLAIM is 56 gu lower than COLLECT in "Welcome back" (800-896): close enough for the thumb, and the
shorter box can't be mistaken for "Welcome back".

| Part | Look and states |
|---|---|
| Title | `DAY {n} GIFT!`; day 7: `DAY 7: BIG GIFT!` |
| Sub line | First gift ever: `A gift for every day you play.` Otherwise: `Thanks for coming back!` |
| Reward tiles | One per item (coins, energy, shield, free raid). Icons are the HUD chips' icons at 96 so the eye links tile and chip. Coins use the amount the view resolved for this era (never "5 min of income"). A shield while shields are full: the tile shows the rule's answer (§9 R3), e.g. `+1 shield` crossed by a small `Shields full` ribbon and a second line `→ $40K` |
| Week strip | 7 round tokens on one line, centered: claimed days cream with a green ✓; today `goal` orange, 6 gu outline, slightly bigger (72), with the day number; future days panel colour with the number in `text.lightMuted`; day 7 is a 96×64 pill with a star and `7`, always gold (`coin`) so the week has a visible goal |
| Teaser | `Tomorrow: {next day's main item}` (e.g. `Tomorrow: +3 energy`, `Tomorrow: the BIG GIFT!` before day 7). Day 7: `Tomorrow a new week starts.` This is the mild "I'd miss it": a concrete thing tomorrow, no timer, no warning |
| CLAIM | `CLAIM`. The only button. Tap on the dim backdrop also claims (claiming is always good, like Collect). Android back (M10): claims |

No ✕ and no "later": a gift that can't be lost needs no exit that throws it away. The fastest path is one tap.

### 3.3 Before the gift is claimed / after

- Today claimed: the popup never opens again today. The Daily sheet shows the calendar with today ✓ (§5.2).
- Today unclaimed and the popup was skipped (§3.1): the badge says it; the Daily sheet's today tile has its own CLAIM (§5.2).

### 3.4 Claim sequence (≤ 1.2 s, never blocks input after 200 ms)

| t (ms) | What happens | Sound |
|---|---|---|
| 0 | CLAIM press (`t.press`); a ✓ stamp lands on today's token in the week strip (scale 1.6 → 1, −8°, like the FULL stamp) | `sfx.claim` (bright chime) |
| 0-200 | Box fades and scales to 0.9; the reward tiles stay a moment longer and lift off | — |
| 100-900 | Each reward flies in an arc to its place: coins → HUD coin icon (the M2 coin burst, 8-12 coins), energy → energy chip, shield → shield chip (the M6 flight, `defending.md` §4.2), free raid ticket → RAID button (§3.6) | `sfx.coin` / `sfx.energyGain` / `sfx.shieldGain` |
| 300-1100 | HUD coins roll up (`t.collect`), chips pop as items land | — |

Core adds everything **at the tap**, not when the animation ends (as Collect).

### 3.5 A new game

The first gift would interrupt the first seconds of a new player. **The DAILY button and the first gift appear after the player's first Level up** (or the
first 60 s of play, whichever comes first), and that first popup has the sub line `A gift for every day you play.` (timing is a UI choice; if the plan
prefers "at once", the popup works the same).

### 3.6 Day 7: the free raid

GDD §11: day 7 gives a free Reckless raid with no energy cost. On screen it is a **ticket**:

- Tile in the popup: a ticket picture with a raider mask, `Free raid`, second line `Reckless, no energy`.
- After claim the ticket flies to the RAID button, which gets a small gold `FREE` tag (64×28, `coin` fill, dark text) at its top left, opposite its other badges.
- In the raid sheet the Reckless row's button reads `FREE` / `Small bag` (or the bag the rule allows, §9 R4) in `coin` gold with dark text instead of the
  energy price. The other rows are unchanged. A rest that runs: the row says what the rest says (the ticket waits; §9 R4).
- Before raids exist (Garage): the rule gives something else (§9 R2) and the tile shows that instead. The word "raid" never appears to a player who can't raid.

---

## 4. Visit gifts during the day (the user's idea)

Small, frequent and automatic: they make an extra visit feel worth it without a screen to dismiss.

### 4.1 How it shows

- The **first visit of the day is the day's gift** (§3). Later **real visits** (the M6 definition: collect the deposit or play about 60 s) give a **visit gift**,
  up to `{max}` a day, at least `{gap}` apart (rule §9 R5).
- **No modal.** After "Welcome back" (or at the visit, if it doesn't open), a **stamp card** slides up out of the DAILY button into the toast area:

```
            +------------------------------------------------+   y 1056-1128 (toast area, above the nav)
            | (✓) Visit gift 2 of 3          (bat) +1 energy  |   cream card 560×72, 4 gu outline, radius 36
            +------------------------------------------------+   green ✓ circle 48; reward icon 40 + text font.body
```

- It stays 1.8 s (as a toast), the reward then flies from the card to its chip, and the card slides back into the DAILY button.
- It replaces a toast if one is showing (one at a time); it never shows over a sheet or modal (it waits).
- Rewards are small and resolve to the era (coins in the first eras, then energy, a Turbo fill; §9 R5). Never a shield more than once a day (shields
  are the defense economy).

### 4.2 Visit gifts in the Daily sheet

One row under the calendar (§5.1) shows the day's visit gifts as stamps: filled = received, empty = still possible today.

| State | Row text (right part, `font.small`) |
|---|---|
| More possible, waiting for the gap | `Next visit gift in 1h 12m` |
| More possible, ready at the next visit | `Next visit gift: come back later` (it is given on a *visit*, not by staying in the game; see §9 R5) |
| All received | `All visit gifts today!` (green `income` text) |
| Day gift not yet claimed | `Claim today's gift first` (muted) |

The mild "I'd miss it" is the empty stamps and `{k} visit gifts left today`. Nothing is taken away at midnight; the row simply starts empty again.

---

## 5. The Daily sheet

Bottom sheet like the raid log (top y 264, 720×1016, ✕ 80×80 at the top right, tap outside closes, `t.sheet`). Sheet-local y below.
It shows everything daily on one page without scrolling.

### 5.1 Layout

```
 y (sheet)
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  20 │  Daily                                                            [ ✕ ]  │ font.title
  68 │  New gifts and missions in 5h 12m                                        │ font.small, muted (time to local midnight)
 104 │ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                      │ CALENDAR, tiles 160×128, gap 16
     │ │ Day 1  ✓ │ │ Day 2  ✓ │ │ Day 3    │ │ Day 4    │                      │ x 16 / 192 / 368 / 544
     │ │  (coin)  │ │  (bat)   │ │ (shield) │ │  (coin)  │                      │
     │ │  $800K   │ │ +2 energy│ │  CLAIM   │ │  $1.6M   │                      │
     │ └──────────┘ └──────────┘ └──────────┘ └──────────┘                      │ y 232
 248 │ ┌──────────┐ ┌──────────┐ ┌────────────────────────┐                     │ row 2: day 5, day 6, day 7 (336 wide)
     │ │ Day 5    │ │ Day 6    │ │ Day 7    ★  BIG GIFT   │                     │
     │ │  (bat)   │ │  (coin)  │ │ (ticket)(coin)(shield) │                     │
     │ │ +3 energy│ │  $2.4M   │ │ Free raid · $4M        │                     │
     │ └──────────┘ └──────────┘ └────────────────────────┘                     │ y 376
 392 │ ┌──────────────────────────────────────────────────────────────────────┐ │ VISIT GIFTS 688×72, panel-dark inset
     │ │ Visit gifts  (✓)(✓)( )     Next visit gift in 1h 12m                 │ │ stamps 40, font.body / font.small
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 464
 488 │  Missions                                                  2 of 3 done   │ font.body bold white / font.small muted
 528 │ ┌──────────────────────────────────────────────────────────────────────┐ │ MISSION 688×128, cream
     │ │ (icon) Raid with a Big bag                       ┌────────────────┐ │ │ icon 80; text font.body
     │ │  80²   [██████████████████] 1/1                  │     CLAIM      │ │ │ bar 288×24 + font.small
     │ │        (bat) +3 energy   (coin) $600K            │                │ │ │ reward chips font.small
     │ │                                                  └────────────────┘ │ │ button 184×96 at x 488
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 656
 672 │ ┌─ mission 2 ──────────────────────────────────────── [ GO › ] ───────┐ │ y 672-800
 816 │ ┌─ mission 3 ─────────────────────────────────────── [ Done ✓ ] ──────┐ │ y 816-944
 960 │                                                                          │ 56 free (bottom safe area)
     └──────────────────────────────────────────────────────────────────────────┘ 1016
```

Everything a player taps here is ≥ 96 tall (CLAIM/GO 184×96, calendar tiles 160×128), answering the user's "buttons too small" (M5a test); gaps are 16.

### 5.2 Calendar tile states

| State | Look | Tap |
|---|---|---|
| Claimed | Cream at 60% alpha, green ✓ top right, item text muted | Toast with what it gave: `Day 2: +2 energy` |
| **Today, ready** | Cream, 6 gu `buy` green outline, the item text replaced by a green `CLAIM` bar (144×40) at the bottom; gentle pulse (the sheet's one pulse) | Claims (§3.4 from this tile) |
| Today, claimed | As Claimed, plus `Back tomorrow` instead of the item text | Toast `Your next gift comes at midnight.` |
| Future | Cream, `Day n` muted, the item and amount normal | Toast `Day 5: +3 energy. Come back on day 5!` |
| Day 7 | 336 wide, gold `coin` outline 4 gu, star, `BIG GIFT`, up to 3 icons | as above |

Amounts in future tiles are **today's resolved amounts**, shown plain (no "about"). If coin gifts are measured in income, they are recomputed each day and
usually only grow; the tile always shows a dollar amount from the view, never "10 min of income".

### 5.3 Mission rows

Row 688×128 at x 16, cream, 4 gu outline, radius 20; card-local: icon 80×80 at x 16, y 24; text x 112: line 1 `font.body` bold `text.dark` at y 28
(`fitWidth` 360), progress bar 288×24 at y 58 with `font.small` count right of it, rewards at y 100 (`font.small`, icons 28); button 184×96 at x 488, y 16.

| State | Bar | Button / right side | Tap |
|---|---|---|---|
| **In progress** | `progress` green fill on the dark track, `3/5` (levels: `Lv 18/25`) | `GO ›` — cream button, 4 gu outline, `text.dark` `font.button` (not green: it doesn't buy anything) | Closes the sheet and goes to the place (§6.3) |
| **Done, to claim** | Full, flashes once when the sheet opens; `Done!` | `CLAIM` — `buy` green, white stroke; pulses only if the calendar has no ready tile | Claims: rewards fly from the row to their chips (as §3.4), the row turns to Claimed |
| Claimed | Full, 60% alpha | chip `Done ✓` (160×56, cream, `buy` outline) | none |
| Can't be done in this era any more (rule §9 R7) | — | Not shown: the rule replaces such missions | — |

Progress bars tween from the value the sheet last showed to the current one when the sheet opens (300 ms, `Cubic.out`), so progress made while
playing is *seen*.

### 5.4 The "all three" row (only if open choice O6 says yes)

Under the 3rd mission there is no room for a full row; instead the section header on the right changes from `2 of 3 done` to a chip
`All 3: (shield) +1 shield` (cream, `goal` outline, 232×40). When all are claimed it becomes a CLAIM on the header line (184×64 at x 520, y 480).
This pushes the sheet to its limit; if the plan wants it, I'd rather drop the header text `Missions` than shrink anything.

---

## 6. Missions in play

### 6.1 Texts (exact; pure functions in a `dailyTexts.ts`)

One line each, `{n}` from content. All read as plain instructions; none asks for several raids (at most **one raid per mission**, counted over the day).

| Kind | Text | Progress |
|---|---|---|
| One raid | `Raid once` | `0/1` |
| Raid with a bag size | `Raid with a Big bag` / `Raid with a Huge bag` (if bigger counts: `Raid with a Big bag or bigger`) | `0/1` |
| Raid at a level | `Raid at Bold` / `Raid at Reckless` | `0/1` |
| Loot brought home | `Bring home loot from a raid` | `0/1` |
| Revenge (only offered if one is open, rule R7) | `Take revenge` | `0/1` |
| Level ups | `Level up vehicles {n} times` | `12/30` |
| One vehicle's level | `Get the {Scooter} to Lv {25}` | `Lv 18/25` |
| Mechanic | `Hire a mechanic` | `0/1` |
| Unlock | `Unlock a new vehicle` | `0/1` |
| Shop | `Buy a Shop upgrade` | `0/1` |
| Taps | `Tap vehicles {n} times` | `140/200` |
| Deposit | `Collect the deposit {n} times` (`once` for 1) | `1/2` |
| Turbo | `Fill the Turbo meter` / `Pick {n} Turbo cards` | `0/1` |
| Capsule | `Send the capsule` | `0/1` |

Never: anything that needs being raided or damaged, anything with "bet", "stake", "double", "risk it", and no mission that pays more for an alarm.

### 6.2 Feedback while playing

| Moment | What happens | Sound |
|---|---|---|
| Progress on a mission | Nothing on the main screen (it would be noise for every tap and level). | — |
| **A mission is finished** | A mission toast slides out of the DAILY button (style of §4.1, `buy` green ✓): `Mission done: Raid with a Big bag!`; the DAILY badge pops +1 | `sfx.missionDone` (short fanfare, 3 notes) |
| Finished during a raid / sheet / modal | The toast waits until it closes (the raid result is the moment); then it shows | — |
| Two at once | One toast: `2 missions done!` | — |

### 6.3 GO: where it takes the player

| Mission | GO opens |
|---|---|
| Raids (any kind) | The raid sheet (it shows rest or energy itself, as today). Revenge: the raid log |
| Level ups, one vehicle, taps | Closes the sheet and scrolls the card list to that vehicle (or the first unlocked), its card flashes once (`t.flash`) |
| Mechanic, unlock | Scrolls to the card that can do it next |
| Shop | The Shop sheet |
| Deposit | Closes the sheet; the deposit chip does one bounce |
| Turbo | The Turbo button bounces (or opens the cards if the meter is full) |
| Capsule | The capsule sheet |

---

## 7. Feedback list for M7 (sounds are hooks; files in M10)

| # | Moment | Must have in M7 | Polish in M10 |
|---|---|---|---|
| 1 | Gift popup opens | Pop-in (`t.pop`), reward tiles bounce in 80 ms apart, `sfx.giftOpen` | Gift box that bursts open, confetti on day 7 |
| 2 | Claim | ✓ stamp on today's token, items fly to their chips, chips pop, `sfx.claim` | Coin trail, chip glow |
| 3 | Visit gift | Stamp card from the DAILY button, reward flies, `sfx.stamp` | A rubber-stamp art |
| 4 | Mission done | Toast from DAILY + badge pop, `sfx.missionDone` | Small trophy art |
| 5 | Mission claim | Rewards fly from the row, row fades to Claimed | Row flip |
| 6 | Sheet opens | Bars tween to new progress, finished bars flash once | — |
| 7 | New day while playing | Badge bounce + toast `A new day! Your Day 4 gift is ready.`, `sfx.newDay` (soft) | Sunrise sweep over the bar |
| 8 | Free raid ticket | Flies to RAID, gold `FREE` tag pops | Ticket art |
| 9 | Tap on a claimed / future tile | Toast (§5.2), `sfx.tap` | — |

New sound hooks for the style guide: `sfx.giftOpen`, `sfx.claim`, `sfx.stamp`, `sfx.missionDone`, `sfx.newDay`, `sfx.energyGain` (if not there yet).

---

## 8. Data the screens need (requests to the architect; display only)

A `DailyView` from core (all amounts already resolved for the current era; the UI never computes a reward):
- `day` (1-7), `giftReady` (bool), `days[7]`: items `{kind: "coins" | "energy" | "shield" | "freeRaid" | …, amount}` and `claimed`.
- `msToNewDay` (local midnight, through `clock.ts`).
- `visitGifts`: `received`, `max`, `msToNext | null`, `nextItem`, and an event "a visit gift was just given" (to animate once).
- `missions[3]`: `kind`, text parameters (vehicle name, n, bag size, level), `progress`, `target`, `rewards[]`, `state` (`open` / `done` / `claimed`).
- `freeRaidTickets` (count) for the RAID button and raid sheet.
- Whether the first gift is offered yet (§3.5), and "seen" values for the bar tween (UI state, not saved).
- Actions: `claimGift`, `claimMission(id)`; visit gifts are given by core on a visit.

## 9. Questions for the plan (rules; not mine to settle)

- **R1. A missed day:** does the calendar wait (the next visit gives the next day) or start again at day 1? The screens work for both; a reset needs one
  more text in the popup sub line (`A new week begins!`) and must never be shown as a loss.
- **R2. Items not open yet in the era** (energy and raids before the Workshop, shields before the Launch Pad, the free raid in the Garage): what replaces them.
- **R3. A shield while shields are full:** kept above 3? Turned into coins? Waits? The tile shows the answer before the claim (no surprise loss).
- **R4. The free raid ticket:** which bag size, does it wait during a rest, does it start a rest, does it expire, is it kept through an era change?
- **R5. Visit gifts:** how many a day, how far apart, what they give, and does the 60-second play count (or only a collect)? Anything that pays for
  reloading the page or changing the clock is the exploit-hunter's next target.
- **R6. Mission rewards and the "all 3" bonus** (open choice O6).
- **R7. Missions that become impossible** (a named vehicle after an era change, Revenge with nothing to avenge, Capsule before Orbit): replaced at once,
  or never offered? The UI assumes they are never shown impossible.
- **R8. The day's boundary with clock changes:** a clock set back or forward must not give extra gifts (same rules as the deposit, `clock.ts`).

---

## 10. What to check after the build

At 320×568, 360×640 and 390×844: six nav places with all labels readable; the popup's three reward tiles with long amounts (`$999aa`); the 4+3 calendar
with `+50 energy`-long texts; mission line 1 with the longest vehicle name; the order on return (Welcome back with a theft → coins → pause → gift);
a new day while the raid sheet is open; claim on backdrop tap.

---

## 11. Open choices (for the user; recommendations only)

**O1. Where the Daily sheet (gifts and missions) is opened**
- **A. A sixth place in the bottom bar, DAILY pinned to the far right** (this design). Pros: the place the M1 design reserved for "Daily"; a nav slot is where
  players look; the badge is always visible; Shop and DAILY never move, the user's order between them is kept. Cons: 6 places of 120 in Orbit and Galaxy,
  a bit tighter (still above our 80 gu floor); the M10 arrangement may move it again.
- B. **DAILY in the HUD, top left, next to the gear** (80×64 at x 96-176, y 24-88). Pros: the bar stays at 5. Cons: the corner the user already found too tight
  (settings, deposit, goal bar); top left is out of thumb reach; small.
- C. **Inside an existing sheet** (tabs "Shop | Daily" in the Shop). Pros: no new button. Cons: hidden; the Shop's badge would mix "can buy" with "can claim".
- D. **DAILY second, right after SHOP, and the others move one to the right.** Pros: also never moves. Cons: changes the user's priority order (Raid would no longer be second).
- **Recommendation: A** for M7; revisit in M10 with the user's wish for bigger pictures without text.

**O2. The day's gift and "Welcome back"**
- **A. Welcome back first, then after its coins land and a 400 ms pause the gift popup, once a day** (this design). Pros: the deposit and raid news stay the
  first thing; each screen has one job; the pause shows they are separate moments. Cons: two popups on the first return of a day.
- B. **The gift as a row inside "Welcome back"** (COLLECT becomes `COLLECT ALL`). Pros: one modal. Cons: the news layout already reaches y 96 in the worst
  case; no room for the week strip; the gift drowns among raid news; on returns without "Welcome back" a second design is needed anyway.
- C. **No popup:** DAILY badge and a toast `Your Day 3 gift is ready!`; claim in the sheet. Pros: zero modals. Cons: many players never open it, so the
  daily shield is often missed (more thefts for exactly the players who come daily); the gift feels like a chore.
- D. Gift first, then "Welcome back". Pros: the nicest news first. Cons: delays the deposit and the raid news; the gift's items fly under the next modal.
- **Recommendation: A.**

**O3. Visit gifts: given by themselves or claimed**
- **A. Given by themselves on a visit, with the stamp card** (this design). Pros: no screen, no tap; the reward is felt at once; fits "small bonuses". Cons: easy to overlook if the player looks away.
- B. Collected in the Daily sheet (a CLAIM on the visit row). Pros: brings players to the missions. Cons: one more chore; a badge for something tiny.
- **Recommendation: A.**

**O4. The calendar layout**
- **A. 4 + 3 tiles of 160×128, day 7 double wide** (this design). Pros: big, readable, day 7 stands out as the week's goal. Cons: takes 272 gu of the sheet.
- B. 7 tiles in one row (88 wide). Pros: compact, room for more missions. Cons: small texts and targets again (the user's M5a complaint).
- **Recommendation: A.**

**O5. A GO button on unfinished missions**
- **A. Yes, GO takes the player to the place** (this design). Pros: the next goal is one tap away; teaches where things are. Cons: more to build (scroll to a card).
- B. No button; text only. Pros: simpler. Cons: the row's right side is empty, and a player has to find the place alone.
- **Recommendation: A.**

**O6. A bonus for finishing all three missions** (rule + screen)
- A. Yes, a small one (e.g. a shield or energy). Pros: a clear "today's set is done" moment; pulls players back for the third. Cons: another reward to balance; makes the sheet tight (§5.4).
- **B. No** (the GDD has none). Pros: simpler, the sheet breathes. Cons: the third mission feels like the first.
- **Recommendation: B for M7**, try A in M9 if the playtest shows the third mission is left undone.

**O7. A missed day** (rule R1, the user's "mild fear of missing out")
- **A. The calendar waits** (the next visit gives the next day's gift). Pros: rare players are never punished, which fits the user's principle; what is
  missed is only the day itself. Cons: weaker pull to come every day.
- B. Back to day 1 after a missed day. Pros: the classic streak, strong pull. Cons: losing a near-complete week feels like a loss and can make players quit
  (against the user's principle and the "no pressure" rule).
- **Recommendation: A**; the visit gifts and "Tomorrow: …" carry the mild FOMO instead.
