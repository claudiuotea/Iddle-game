# Daily gifts, streak, visit gifts and missions (M7 screens)

Status: v0.2 (2026-12-15), design for **M7**, revised after the user's decisions (last section). The architect's plan is `docs/milestones/M7.md`.
Owner: ui-designer. Read with `style-guide.md`, `garage-screen.md` (HUD §4, nav §7), `deposit-and-return.md` §3, `defending.md` §2 and §6 (the raid log),
`raid-stake-and-rest.md` §2 and §7 (raid sheet, RAID button), and GDD §9.3, §11.
All coordinates are game units (gu) on the 720×1280 canvas. Placeholder art until M10; every picture is a box that real art replaces.

Numbers and rules (what a day gives, which perks, the win-back task, which missions) belong to the plan, content and the balance-designer. Where this
file needs a rule it says so in §10 and shows the screen for any answer. Words in `{braces}` come from the view or from content.

---

## 1. What the player must understand

1. **"Every day I come, I get a gift, and my streak grows."** Today's gift is one tap; tomorrow's and the next milestone are visible.
2. **"Long streaks give perks that stay forever."** Day 7, 14, 30 and beyond: each better, never taken away, also if the streak breaks.
3. **"If I miss a day, I can win my streak back."** A setback with a way back, said kindly. Never for money.
4. **"Coming back again later today is also worth it."** Small visit gifts during the day, given by themselves.
5. **"Three small jobs a day pay at once, and all three give a surprise."**

**Airy (user decision):** no screen in this file is crowded. Rules used here: at least 16 gu between any two things, 24 between groups; everything
tapped is ≥ 96 gu tall (the user's M5a "buttons too small"); a page that would not fit with this spacing gets split (tabs, §5), never squeezed.

Words (one word for one thing): **gift** (once a day), **streak** (days in a row), **milestone**, **perk** (forever), **visit gift**, **mission**,
**surprise**, **win back**. Never: "lost", "you'll lose", "last chance", "hurry", "don't miss out", "broken" on screen, a red timer, anything about
paying. Bag sizes stay `Small bag`, `Big bag`, `Huge bag`; no betting words (GDD §8.1, C4).

---

## 2. The bottom bar: at most 5 places (user: airy)

### 2.1 The design (main session's suggestion, open choice N1-A)

- **The raid log moves into the raid sheet** (§3). The LOG button goes away; the **RAID button carries the revenge badge**.
- **DAILY takes the fifth place, after Raid, Turbo and Capsule.** Final order when all are open: **SHOP, RAID, TURBO, CAPSULE, DAILY**.
- Today's 5 places stay: 128×112, centers x 88, 224, 360, 496, 632. The bar never needs a sixth.
- DAILY is open from the start of the game (after the first gift, §4.6). How it is placed while other buttons are still closed is open choice N2:
  - **N2-A (no gaps, the user's rule of 2026-12-15):** only the open ones, from the left. DAILY moves one place right when Raid (Workshop), Turbo
    (Factory) and Capsule (Orbit) open: places 2 → 3 → 4 → 5. It moves only at an era change, when the new button pops in anyway.
  - N2-B (DAILY pinned to place 5): it never moves; early eras have an empty middle.

```
 N2-A                                     N2-B
 Garage     [SHOP] [DAILY]                [SHOP]                         [DAILY]
 Workshop   [SHOP] [RAID] [DAILY]         [SHOP] [RAID]                  [DAILY]
 Factory,   [SHOP] [RAID] [TURBO] [DAILY] [SHOP] [RAID] [TURBO]          [DAILY]
 Launch Pad
 Orbit,     [SHOP] [RAID] [TURBO] [CAPSULE] [DAILY]    (same in both)
 Galaxy
            x 88    224    360     496       632
```

### 2.2 The DAILY button

| Part | Look |
|---|---|
| Icon (56×56, placeholder) | Cream calendar page, 4 gu outline, `goal` orange top band with two rings, a big check. M10: real art |
| Label | `DAILY`, `font.tiny`, white, stroke (as SHOP) |
| Badge | `buy` green circle r 18 at the icon's top right: **`!`** when today's gift is unclaimed (the only thing to *claim*; missions pay at once). No badge otherwise |
| Win-back day | A small unlit flame tag (28×28, `goal` outline) at the icon's top left while the win-back task is open. No count, no timer |

No looping animation (style guide §8). When something happens (new day, mission done) the icon does one bounce (`t.pop`) and the toast comes out of it (§7.2).

### 2.3 The RAID button with the revenge badge

`raid-stake-and-rest.md` §7 keeps its states and its badge at the top right (`!`, `Zz`, battery). **New:** while at least one revenge can be taken,
a second badge at the **top left** of the icon: a circle r 18 in the soft revenge red (user decision D7, not the alarm red) with the number of open
revenges (white, stroke). It pops when it rises and goes away by itself when revenges are taken or run out. Both badges can show at once
(e.g. resting `Zz` + `1` revenge): revenge doesn't wait for the rest (GDD §8.3), so the badge must not hide behind the rest state.

---

## 3. "Raids on you" inside the raid sheet

The log page of `defending.md` §6.2 is kept as it is; only how it is reached changes.

### 3.1 The way in: a button in the title row (not tabs)

Tabs would push the raid sheet down by ~32 gu, and its levels page already ends 32 gu above the screen edge (`raid-stake-and-rest.md` §2.1):
that would crowd it. So the title row gets one button and nothing else moves:

```
 y (sheet)
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  12 │  Choose a raid                         ┌─────────────────────┐   [ ✕ ]  │ title (font.title) left as today
     │                                        │ (mask) Raids on you │(1)       │ button 232×80 at x 376, y 12
  92 │  Your energy: 7/10, next in 12:30      └─────────────────────┘          │ badge: revenge red, r 18, top right
     │  (rest of the levels page unchanged)                                     │
```

| Part | Look |
|---|---|
| `Raids on you` button | 232×80 at sheet x 376-608, y 12-92; era `panel` fill, 3 gu outline, radius 20; a small mask icon 32 + `font.small` white with stroke. Gap to ✕ (x 624) 16 gu. Hit area + 8 gu, never over ✕ |
| Badge | Open revenges, soft revenge red (as on RAID) |
| Shown | From the Launch Pad on (being raided starts there), on every page of the raid sheet that has the title row (levels, rest). Not during a running raid |
| Subtitle (energy line) | Unchanged at y 68; its right end is clipped by `fitWidth` to x 360 so it never runs under the button |

### 3.2 The log page

Tap → the sheet's content changes in place (no new sheet; cross-fade 150 ms). The page is `defending.md` §6.2 unchanged, except the title row:

```
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  12 │  ┌──────────────┐   Raids on you                               [ ✕ ]    │ ‹ Raid: 160×80 at x 16, panel fill
     │  │   ‹  Raid    │                                                         │ title font.title at x 200
  92 │  └──────────────┘                                                         │
     │  (shield panel, entries: as defending.md §6.2, from y 108)                │
```

- `‹ Raid` goes back to the levels page (or the rest page). ✕ closes the sheet. Android back (M10): back to the levels page first.
- **Revenge** on an entry switches to revenge mode in the same sheet (as today). After the revenge raid the sheet returns to the log page.
- Every other way in (Welcome back's REVENGE, the rest panel's revenge link, `defending.md` §5.1) works as before.
- The subtitle `Shields protect you while you're away.` (D9) stays.

---

## 4. The day's gift and the streak

### 4.1 When it shows: order on return (kept, decided)

| Step | What | Notes |
|---|---|---|
| 1 | "Welcome back" (if due), unchanged | Deposit, raid news, Fix, Revenge |
| 2 | Its closing: coins fly (≈ 800 ms), damaged card shake, shield pips empty (`defending.md` §2.8) | The gift waits, so these are seen |
| 3 | **400 ms of calm**, then the **gift popup** | Only if today's gift is unclaimed and the player didn't tap anything meanwhile |
| 4 | Its rewards fly to their chips | |
| 5 | Waiting toasts (visit gift, capsule landed, hints), one at a time | |

- Without "Welcome back": the popup comes 800 ms after the game is on screen.
- A tap during the 400 ms: no popup this time; the DAILY `!` carries it.
- **A new local day while playing:** no popup. DAILY bounces, its `!` appears, toast `A new day! Your gift is ready.`
- A raid, sheet, moving screen or era change open: the popup waits until it is closed.

### 4.2 The gift popup, normal day

Depth 50, backdrop 60%. Box x 60-660, **bottom anchored at y 1000** like "Welcome back"; era `panel`, 4 gu outline, radius 20.

```
x 60                                                          660
  +------------------------------------------------------------+ y 400
  |                      DAY 12 GIFT!                          | y 440  font.title, white, stroke
  |                 (flame) 12-day streak                      | y 488  streak chip 240×48, coin-gold outline
  |                                                            |
  |       +------------+   +------------+   +------------+     | y 536  reward tiles 160×152, gap 24,
  |       |   (coin)   |   |   (bat)    |   |  (shield)  |     |        1-3, centered as a group
  |       |   $1.2M    |   |  +2 energy |   |  +1 shield |     |        font.body, text.dark (fitWidth 144)
  |       +------------+   +------------+   +------------+     | y 688
  |                                                            |
  |   [##########################-------]                      | y 720-752  milestone bar 480×32 (x 120-600)
  |          2 days to Day 14: +5% income forever              | y 780  font.small, white
  |                                                            |
  |  +------------------------------------------------------+  | y 832
  |  |                       CLAIM                          |  | 528×96, buy green, pulses
  |  +------------------------------------------------------+  | y 928
  +------------------------------------------------------------+ y 1000 (72 under CLAIM)
```

| Part | Look and states |
|---|---|
| Title | `DAY {streak} GIFT!` |
| Streak chip | Flame icon 32 + `{n}-day streak`, `font.small`, white; `panel` fill, `coin` gold outline. Day 1 of the first streak: `Your first day!` |
| Reward tiles | One per item; icons are the HUD chips' icons at 96. Amounts resolved for this era by the view. A shield while shields are full: the tile shows the rule's answer before the claim (§10 R5) |
| Milestone bar | From the last milestone (or 0) to the next; `coin` gold fill; label under it `{k} days to Day {m}: {perk}`; one day before: `Tomorrow: Day {m}! {perk}` |
| CLAIM | The only button. A tap on the backdrop also claims (claiming is always good). Android back (M10): claims |

No ✕, no "later". The fastest path is one tap.

### 4.3 The gift popup on a milestone day

Same box, grown upward (bottom stays at 1000): the reward tiles are joined by a **perk card** above them.

```
  +------------------------------------------------------------+ y 216
  |                     14-DAY STREAK!                         | y 256  font.title, coin gold, stroke
  |                (flame) 14 days in a row                    | y 304
  |   +====================================================+   | y 344  PERK CARD 528×184, cream,
  |   |   (perk icon 112)    NEW PERK                      |   |        6 gu coin-gold outline, rays behind (M10)
  |   |                      +5% income                    |   |        font.small muted / font.title dark
  |   |                      Forever, in every era.        |   |        font.small, text.dark
  |   +====================================================+   | y 528
  |       +------------+   +------------+                      | y 552  the day's normal gift tiles
  |       ...                                                  | y 704
  |          Next: Day 30, +30 min deposit                     | y 780
  |  [                     CLAIM                            ]  | y 832-928
  +------------------------------------------------------------+ y 1000
```

- Perk texts are short and concrete: `+5% income`, `Deposit holds 30 min more`, `Energy refills 2 min faster`, `A 4th shield slot` (the real list is
  the plan's, §10 R3). Line 3 is always `Forever, in every era.`
- **Claim:** the perk card flies to what it changes (income → the HUD income line, which shows its ▲ and a `+5%` float; deposit → the deposit chip;
  energy → energy chip; shield slot → a 4th empty pip pops into the shield chip). The Streak tab of the Daily sheet gets a `!` until opened.
- Sound `sfx.milestone` (exists) plus `sfx.claim`.

### 4.4 A missed day: the streak takes a break, and the win-back

A missed local day breaks the streak (user decision). The player gets one chance to win it back on the day they return (task from the plan, §10 R1).
Tone: **a setback with a way back.** No guilt, no "lost", no countdown.

**Popup on the day of return** (same box as §4.2, the milestone bar replaced by a win-back card):

```
  +------------------------------------------------------------+ y 360
  |                     TODAY'S GIFT!                          | y 400
  |          Your 12-day streak is taking a break.             | y 448  font.body, white
  |       +------------+   +------------+                      | y 488  the day's gift tiles (rule §10 R1)
  |       ...                                                  | y 640
  |   +----------------------------------------------------+   | y 672  WIN-BACK CARD 528×136, cream,
  |   | (unlit flame 72)  Win it back today:               |   |        4 gu goal-orange outline
  |   |                   Finish all 3 missions            |   |        font.small muted / font.body bold dark
  |   |                   Your perks stay forever.         |   |        font.small, text.muted
  |   +----------------------------------------------------+   | y 808
  |  [                     CLAIM                            ]  | y 832-928
  +------------------------------------------------------------+ y 1000
```

- CLAIM takes the gift as usual; the task goes into the Daily sheet (§5.2) and DAILY shows its unlit flame tag.
- The task can be anything the plan picks; the card shows its text from content (`Finish all 3 missions`, `Finish 2 missions`, `Visit 2 more times today`, …).
- **M8 (reserved, the plan's call):** a second, equal-size way `▶ Watch an ad` on the card, never the only way; never anything paid (user decision).

**Won back** (the task is done, any time that day): the stamp card of §6.1 comes out of DAILY, bigger (560×120): the flame relights (scale + glow, 400 ms),
text `Streak won back! (flame) 13 days`, `sfx.streakBack` (warm rising chime). The streak chip and the Daily sheet update. No popup.

**Not won back by midnight:** the next first visit's popup says, kindly:

| Part | Text |
|---|---|
| Title | `A FRESH START!` |
| Line 2 | `Day 1 of a new streak.` |
| Streak chip | `(flame) Best: 12 days` (the record stays as something to beat) |
| Line under the tiles | `Your perks stay forever.` |

**What is never shown:** "You lost your streak", "Streak broken", red, a timer to midnight on the win-back, a crossed-out flame, a sad face.

### 4.5 Claim sequence (≤ 1.2 s, input live after 200 ms)

| t (ms) | What happens | Sound |
|---|---|---|
| 0 | CLAIM press; the streak chip's number ticks up with a small flame flare (scale 1 → 1.2 → 1) | `sfx.claim` |
| 0-200 | Box fades and scales to 0.9; tiles (and the perk card) lift off | — |
| 100-900 | Items fly in arcs to their places (coins → HUD coin with the M2 coin burst; energy → energy chip; shield → shield chip, `defending.md` §4.2; perk → §4.3) | `sfx.coin` / `sfx.energyGain` / `sfx.shieldGain` |
| 300-1100 | HUD values roll up, chips pop as items land | — |

Core adds everything **at the tap**.

### 4.6 A new game

The DAILY button and the first gift appear after the first Level up, or after 60 s of play, whichever comes first. First popup: title `DAY 1 GIFT!`,
chip `Your first day!`, the milestone line `6 days to Day 7: {perk}` so the forever-perk is seen on day one.

---

## 5. The Daily sheet: two tabs, Today and Streak

One page held everything in v0.1 only by being tight. With the streak and perks it would be crowded, so the sheet has **two tabs** (open choice N4).
Bottom sheet, top y 264, 720×1016, `t.sheet`, tap outside closes. It opens on **Today**, except right after a new perk (then **Streak**, once).

**Tab row (both tabs), sheet-local:** two tabs 272×80 at x 16 and x 304, y 16-96; ✕ 80×80 at x 624, y 16. Active tab: cream fill, `text.dark`
`font.button`; inactive: `panel` fill, 3 gu outline, `text.lightMuted`. A `!` badge (green, r 16) on **Streak** while a new perk is unseen.

### 5.1 Today tab, normal day

```
 y (sheet)
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  16 │ ┌──────────────────────┐ ┌──────────────────────┐              [ ✕ ]    │ tabs 272×80
     │ │        TODAY         │ │        STREAK        │                        │
  96 │ └──────────────────────┘ └──────────────────────┘                        │
 120 │  (flame) 12-day streak                         New day in 5h 12m         │ font.body white | font.small muted
 184 │ ┌───────────────────┐  ┌───────────────────┐  ┌───────────────────┐     │ 3 cards 216×144, gap 20
     │ │ TODAY          ✓  │  │ TOMORROW          │  │ DAY 14  ★         │     │ x 16 / 252 / 488
     │ │ (coin)(bat)       │  │ (bat)             │  │ (perk icon)       │     │
     │ │ Claimed           │  │ +3 energy         │  │ +5% income        │     │
     │ └───────────────────┘  └───────────────────┘  └───────────────────┘     │ y 328
 352 │ ┌──────────────────────────────────────────────────────────────────────┐ │ VISIT GIFTS 688×72
     │ │ Visit gifts  (✓)(✓)( )        Next visit gift in 1h 12m              │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 424
 448 │  Missions                                  ┌─────────────────────────┐   │ header font.body bold white
     │                                            │ (?) All 3: a surprise   │   │ surprise chip 256×56, x 448, y 440-496
 520 │ ┌──────────────────────────────────────────────────────────────────────┐ │ MISSION 688×128, gap 16
     │ │ (icon) Raid with a Big bag                       ┌────────────────┐ │ │
     │ │  80²   [██████████░░░░░░░░] 0/1                  │      GO ›      │ │ │ button 184×96
     │ │        (bat) +3 energy   (coin) $600K            └────────────────┘ │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 648
 664 │ (mission 2) ................................................ [ GO › ]   │ y 664-792
 808 │ (mission 3) ................................................ [Done ✓]   │ y 808-936
 936 │                                                                          │ 80 gu free
1016 └──────────────────────────────────────────────────────────────────────────┘
```

**Gift cards** (216×144, cream, 4 gu outline, radius 20; icons 48; texts `font.small`/`font.body`):

| Card | States |
|---|---|
| TODAY | Ready: 6 gu `buy` outline, a green `CLAIM` bar 184×48 at the bottom (the whole card is the hit area, 144 tall), gentle pulse. Claimed: green ✓, `Claimed`, 80% alpha |
| TOMORROW | The next day's item(s). Tap: toast `Tomorrow: +3 energy. See you then!` |
| DAY {m} ★ | The next milestone: `coin` gold outline, star, perk icon and short text. Tap: switches to the Streak tab |

### 5.2 Today tab on a win-back day

The streak line (y 120) reads `(unlit flame) Your 12-day streak is taking a break`. The three cards' row becomes **one win-back card and the TODAY card**,
so nothing shifts down:

```
 184 │ ┌──────────────────────────────────────────────────┐ ┌───────────────────┐ │
     │ │ (unlit flame 64)  Win back your 12-day streak    │ │ TODAY          ✓  │ │ win-back 452×144, cream,
     │ │                   Finish all 3 missions          │ │ (coin)(bat)       │ │ 4 gu goal-orange outline
     │ │                   [████████░░░░░░] 1/3           │ │ Claimed           │ │ bar 240×24, coin-gold fill
     │ └──────────────────────────────────────────────────┘ └───────────────────┘ │ y 328
```

- If the task is about missions, each mission row that counts gets a small flame tag (32×32) left of its GO button.
- Won back: the card turns into `Streak won back! (flame) 13 days` with a green ✓ for the rest of the day; then the normal three cards return.
- M8 (reserved): `▶ Watch an ad` as a 184×96 button inside the card's right end (the bar shortens). Never paid.

### 5.3 Streak tab

```
   0 │ (tabs)                                                                    │
 120 │                          (flame 128)                                      │
     │                              12                                           │ font.hero, coin gold, stroke
 296 │                          day streak                                       │ font.body white
 336 │                        Best: 21 days                                      │ font.small muted (hidden until a 2nd streak)
 392 │   (7✓)─────────(14)─────────(30)─────────(60)─────────(100)               │ MILESTONE ROAD, nodes 72, x 88..632
     │   Day 7        Day 14       Day 30       Day 60       Day 100            │ font.tiny under each
     │          (flame marker between 7 and 14)                                  │ y 392-488
 512 │ ┌──────────────────────────────────────────────────────────────────────┐ │ NEXT MILESTONE 688×128
     │ │ (perk icon 80)   Next: Day 14                                         │ │ font.small muted
     │ │                  +5% income, forever                    2 days to go │ │ font.body bold | font.small
     │ └──────────────────────────────────────────────────────────────────────┘ │ y 640
 672 │  Your perks (they stay forever)                                          │ font.body bold white
 712 │ ┌─────────────────────────────────┐ ┌─────────────────────────────────┐  │ PERK TILES 336×96, gap 16
     │ │ (icon 56) +5% income            │ │ (icon 56) Deposit +30 min       │  │ 2 columns, up to 2 rows
     │ │           since Day 7           │ │           since Day 30          │  │
     │ └─────────────────────────────────┘ └─────────────────────────────────┘  │ y 808
 824 │ ┌─────────────────────────────────┐ ┌─────────────────────────────────┐  │ y 824-920
     │ │ ...                             │ │ ...                             │  │
     └──────────────────────────────────────────────────────────────────────────┘ 1016
```

| Part | Look and states |
|---|---|
| Road | Shows 5 milestones: the last passed one or two, then the next ones (scrolls along as the streak grows). Passed: `coin` gold fill, ✓. Next: cream with a 6 gu `goal` outline. Later: `panel` fill, muted number. Track `progress` green up to the flame marker, which sits proportionally between two nodes |
| Beyond the list | When the plan's milestones run out ("and beyond"), the road shows the repeating step from content (e.g. every 30 days) the same way |
| Perk tiles | **Same kind of perk is one tile**, adding up (`+10% income` / `since Day 7 and Day 60`), so there are never more than 4 tiles (income, deposit, energy, shields): 2×2, no scroll. Tap: toast with the full text (`+5% income from Day 7, +5% from Day 60. Forever, in every era.`) |
| No perks yet | One centered line at y 760: `Your first perk comes on Day 7.` |
| During a break (win-back day) | The flame is unlit and the number is the old streak; line under it: `Win it back today on the Today tab.` (a link to the tab) |

---

## 6. Visit gifts during the day (kept)

### 6.1 How it shows

The first visit of the day is the gift (§4). Later **real visits** (M6 definition: collect or about 60 s of play) give a **visit gift**, up to `{max}`
a day, at least `{gap}` apart (rule §10 R6). **No modal:** a stamp card slides up out of the DAILY button into the toast area:

```
            +------------------------------------------------+   y 1056-1128 (above the nav)
            | (✓) Visit gift 2 of 3          (bat) +1 energy  |   cream 560×72, 4 gu outline, radius 36
            +------------------------------------------------+
```

It stays 1.8 s, the reward flies to its chip, the card slides back into DAILY. One at a time (replaces a toast); never over a sheet or modal (it waits).

### 6.2 In the Today tab

The row at y 352 (§5.1): stamps filled = received, empty = still possible today. Right part (`font.small`):
`Next visit gift in 1h 12m` / `Next visit gift: come back later` / `All visit gifts today!` (green) / `Claim today's gift first` (muted).
(As built in M7: `Claim today's gift first` is not used, because visit gifts don't wait for the day's gift (M7 §11); `Next visit gift: in a moment`
shows when the next one is due on the current visit.)

---

## 7. Missions: they pay at once

### 7.1 Row states (688×128; icon 80 at x 16; text x 112, line 1 `font.body` bold at y 28, bar 288×24 at y 58 + count, rewards at y 100; button 184×96 at x 488, y 16)

| State | Bar | Right side | Tap |
|---|---|---|---|
| **In progress** | `progress` fill, `3/5` (`Lv 18/25`) | `GO ›` — cream, 4 gu outline, `text.dark` (it doesn't buy, so not green) | Goes to the place (§7.4) |
| **Done** | Full; the rewards line turns green: `Got +3 energy · $600K` | chip `Done ✓` 184×64, cream, `buy` outline, `buy` text | none |
| Flame tag | On rows that count for the win-back task | 32×32 unlit/lit flame left of the button | — |

There is no CLAIM state: the reward is given the moment the mission is finished (user decision).

### 7.2 The moment a mission is finished

| Moment | What happens | Sound |
|---|---|---|
| Finished while playing | A mission card slides out of DAILY (style of §6.1, `buy` green ✓): `Mission done: Raid with a Big bag!` with the reward icons; after 1 s the rewards fly from the card to their chips | `sfx.missionDone` (3-note fanfare) |
| Finished during a raid, sheet or modal | Core pays at once; the card and the flight wait until it closes (the raid result is the moment) | — |
| Two at once | One card: `2 missions done!` with all rewards | — |
| Progress without finishing | Nothing on the main screen; the bars tween when the Daily sheet opens (300 ms) | — |

### 7.3 The surprise for all three

- **Before:** the chip in the Missions header (§5.1) `(?) All 3: a surprise`: a small gift box with a `?`, cream, `goal` outline, 256×56 (hit area 72 tall).
  Tap: toast `Finish all 3 missions today for a surprise: {coins, energy, a Turbo fill or a shield}.` (the list from content; open choice N6).
- **Won** (the third mission is done): right after the mission card, a **surprise card** comes out of DAILY, 560×160 in the toast area:
  the box shakes (3 × 4 gu, 300 ms), pops open with a burst of stars (`t.celebrate`), the item rises out of it: `Surprise: +1 shield!` (font.body bold).
  After 1.2 s the item flies to its chip. Not a modal: play continues under it. `sfx.surprise` (drum roll 300 ms + chime).
- **After:** the header chip becomes `All 3 done ✓ · +1 shield` (green text). Next day it resets to `(?)`.
- Opened during a raid or sheet: waits like the mission card; the reveal is never skipped (it is the fun part), but one tap anywhere speeds it to the end.

### 7.4 Mission texts (exact; pure functions in a `dailyTexts.ts`) and GO

At most **one raid per mission**, counted over the day.

| Kind | Text | Progress | GO opens |
|---|---|---|---|
| One raid | `Raid once` | `0/1` | Raid sheet |
| Bag size | `Raid with a Big bag` / `Raid with a Huge bag` (if bigger counts: `Raid with a Big bag or bigger`) | `0/1` | Raid sheet |
| Level | `Raid at Bold` / `Raid at Reckless` | `0/1` | Raid sheet |
| Loot home | `Bring home loot from a raid` | `0/1` | Raid sheet |
| Revenge (only if one is open, R8) | `Take revenge` | `0/1` | Raid sheet, "Raids on you" page |
| Level ups | `Level up vehicles {n} times` | `12/30` | Card list, first affordable card flashes |
| One vehicle | `Get the {Scooter} to Lv {25}` | `Lv 18/25` | Scrolls to that card, it flashes (`t.flash`) |
| Mechanic / unlock | `Hire a mechanic` / `Unlock a new vehicle` | `0/1` | Scrolls to the card that can do it next |
| Shop | `Buy a Shop upgrade` | `0/1` | Shop sheet |
| Taps | `Tap vehicles {n} times` | `140/200` | Closes the sheet; the first card's TAP! hint shows once |
| Deposit | `Collect the deposit {n} times` (`once` for 1) | `1/2` | Closes the sheet; the deposit chip bounces |
| Turbo | `Fill the Turbo meter` / `Pick {n} Turbo cards` | `0/1` | Turbo button bounces (opens the cards if full) |
| Capsule | `Send the capsule` | `0/1` | Capsule sheet |

Never: anything that needs being raided or damaged, betting words, a mission that pays more for an alarm.

---

## 8. Feedback list for M7 (sounds are hooks; files in M10)

| # | Moment | Must have in M7 | Polish in M10 |
|---|---|---|---|
| 1 | Gift popup opens | Pop-in, tiles bounce in 80 ms apart, `sfx.giftOpen` | Gift box bursting open |
| 2 | Claim | Streak number ticks with a flame flare, items fly, chips pop, `sfx.claim` | Coin trail |
| 3 | Milestone perk | Perk card flies to what it changes, `+5%` float, Streak tab `!`, `sfx.milestone` | Rays, confetti |
| 4 | Win back | Flame relights on the stamp card, `sfx.streakBack` | Fire art |
| 5 | Visit gift | Stamp card from DAILY, reward flies, `sfx.stamp` | Rubber-stamp art |
| 6 | Mission done | Card from DAILY, rewards fly, `sfx.missionDone` | Trophy art |
| 7 | All 3: surprise | Box shakes, opens, item rises and flies, `sfx.surprise` | Better box, sparkles |
| 8 | Sheet opens | Bars tween, road marker slides to its place | — |
| 9 | New day while playing | DAILY bounce + `!` + toast, `sfx.newDay` | Sunrise sweep |
| 10 | Revenge badge on RAID | Pops when it rises | — |

New hooks for the style guide: `sfx.giftOpen`, `sfx.claim`, `sfx.streakBack`, `sfx.stamp`, `sfx.missionDone`, `sfx.surprise`, `sfx.newDay`, `sfx.energyGain` (if missing).

---

## 9. Data the screens need (requests to the architect; display only)

A `DailyView` from core, amounts already resolved for the era:
- `streak` (days), `best`, `onBreak` (win-back open today) with `winBack: {text params, progress, target, done}`, `freshStart` (the streak restarted today).
- `giftReady`, today's and tomorrow's items `{kind, amount}`, `msToNewDay` (local midnight via `clock.ts`).
- `milestones`: the list (day, perk kind, amount, text params), passed or not; `nextMilestone`; `perks` summed per kind with the days they came from;
  "a perk was just earned / not yet seen".
- `visitGifts: {received, max, msToNext | null, nextItem}` and an event "just given".
- `missions[3]`: kind, text params, progress, target, rewards, `done`, `countsForWinBack`; events "just finished" and "surprise won: {item}".
- `surprisePool` (kinds, for the info toast). `openRevenges` (count, for RAID and the "Raids on you" button).
- Actions: `claimGift`. Everything else is given by core when it happens.

## 10. Questions for the plan (rules; not mine to settle)

- **R1. Win-back:** the task (missions? visits?), for how many missed days it is offered (only one? any gap?), whether today's gift during the break is
  the next streak day or day 1, and whether the won-back streak counts today (12 → 13).
- **R2. The day gifts' cycle** now that day 7 is a milestone: do days repeat in 7s (and what is day 7 when it isn't a milestone, e.g. 21, 28)?
- **R3. Perks and milestones:** the list and values for 7, 14, 30 and beyond (and the repeating step). **"A 4th shield slot" clashes with GDD §9.3
  (the VIP pass raises the limit to 4):** the plan must pick one or make them add up (UI: the chip already shrinks pips for 4, `defending.md` §4.1).
- **R4. Perks and the economy:** do income perks count in loot, Fix price and capsule rewards (which use "normal income")?
- **R5. A shield gift while shields are full.**
- **R6. Visit gifts:** how many, how far apart, what they give; does 60 s of play count or only a collect. Reloads and clock changes are the exploit-hunter's target.
- **R7. The surprise pool:** items, odds (show them? N6), and that it is never bought or boosted by money.
- **R8. Missions that become impossible** (a named vehicle after an era change, Revenge with nothing open, Capsule before Orbit): never offered, or replaced.
- **R9. The day boundary with clock changes** (no extra gifts, no unfair broken streak for a wrong clock or a time-zone trip).

## 11. What to check after the build

At 320×568, 360×640 and 390×844: the bar with 5 buttons and both RAID badges; the raid sheet's title row with "Raids on you" and a long energy line;
the three popups (normal, milestone, win-back) with long amounts (`$999aa`); the Today tab on a win-back day; the Streak tab with 4 perk tiles; mission
line 1 with the longest vehicle name; the order on return (Welcome back with a theft → coins → pause → gift); the surprise card over a moving screen;
spacing: no two things closer than 16 gu.

---

## 12. Open choices (for the user; recommendations only)

**N1. Bottom bar**
- **A. At most 5: the log moves into the raid sheet, DAILY fifth** (main session's suggestion, designed above). Pros: never more than today's 5 places of
  128; revenge sits with raiding; the RAID badge says when revenge is open. Cons: one more tap to the log; RAID carries two badges; still 5 small labels.
- B. **Airier, at most 4:** as A, and the capsule moves into the deposit chip's sheet ("Before you leave": deposit and capsule, both about time away),
  with its landing shown on the deposit chip. Bar: SHOP, RAID, TURBO, DAILY in 4 places of 180 (centers 90, 270, 450, 630), room for the bigger pictures
  without text the user asked for. Pros: the airiest; matches the M10 wish. Cons: the capsule is less visible; the deposit chip (already tight in the
  HUD) must show a landed capsule; more change in M7.
- C. Six places of 120 (v0.1). Pros: nothing moves into sheets. Cons: the most crowded; against the user's "airy".
- **Recommendation: A for M7**; keep B for the M10 arrangement (or now, if the user wants the airiest bar at once).

**N2. Where DAILY sits before every button is open**
- **A. No gaps** (the user's rule of 2026-12-15): DAILY moves right as Raid, Turbo, Capsule open. Pros: follows the agreed rule; it only moves at
  era changes, when a new button pops in. Cons: muscle memory resets three times.
- B. Pinned to place 5. Pros: never moves. Cons: an empty middle in early eras; breaks the "no gaps" rule.
- **Recommendation: A.**

**N3. How "Raids on you" is reached in the raid sheet**
- **A. A button in the title row** (designed). Pros: nothing in the levels page moves (it is already full to 32 gu from the edge). Cons: a little less obvious than tabs.
- B. Two tabs at the top. Pros: very clear. Cons: pushes the levels page down ~32 gu: crowded, against "airy".
- **Recommendation: A.**

**N4. The Daily sheet: two tabs or one scrolling page**
- **A. Tabs Today | Streak** (designed). Pros: both pages airy, no scroll; daily things first. Cons: perks one tap away.
- B. One page with scrolling. Pros: everything in one place. Cons: scrolling sheets are new in the game (planned for M10); missions fall below the fold.
- **Recommendation: A.**

**N5. How the coming days are shown**
- **A. Three cards: Today, Tomorrow, next milestone** (designed). Pros: airy, and the milestone (the forever perk) is always in view. Cons: the week ahead isn't shown.
- B. A 7-day strip (v0.1). Pros: the whole week. Cons: small tiles; the week no longer ends in something special (day 7 is now a milestone only once).
- **Recommendation: A.**

**N6. Saying what the surprise can be**
- **A. Yes, list the possible items in the info toast** (designed), without odds. Pros: honest, sets expectations; nothing is bought, so odds aren't
  required (GDD §12.3), but listing builds trust. Cons: a little less surprise.
- B. List items and odds. Pros: fully open; ready for any store rule. Cons: more text.
- C. Say nothing. Cons: feels like a hidden lottery, even if free.
- **Recommendation: A** (B if the plan's legal check wants odds).

**N7. The words for a missed day**
- **A. "Your 12-day streak is taking a break." / "Win it back today" / "A fresh start!"** (designed). Pros: kind, a way back, no guilt. Cons: soft; some players may not grasp that it ends at midnight.
- B. "You missed a day." / "Win back your streak today". Pros: factual, clear. Cons: a hint of blame.
- **Recommendation: A**; the win-back card's task makes the stakes clear enough without a deadline on screen.

---

## Decisions by the user (2026-12-15) — these override anything above

1. **The layout must feel airy**, no crowding anywhere. Applied: rules in §1, a 5-place bar (§2), "Raids on you" inside the raid sheet (§3), the Daily
   sheet split into two tabs (§5). The bar's final shape is open choice N1.
2. **Streaks:** a missed local day breaks the streak, with a chance to win it back on the day the player returns (task proposed by the architect; maybe an
   ad in M8; never money). Applied: §4.4, §5.2, kind wording (N7).
3. **Streak milestones** at day 7, 14, 30 and beyond, each better, ideally **permanent perks**. Applied: §4.3, §5.3 (road, next milestone, perks that stay forever).
4. **Missions pay at once** (no CLAIM); **all three give a small random bonus, revealed when won**. Applied: §7.
5. **A day is the local calendar day. Day 7's free raid ticket is dropped**; day 7 is a streak milestone. Applied: §4, §9; the ticket design of v0.1 is removed.
6. **Kept from v0.1:** the gift after "Welcome back" (§4.1), visit gifts given by themselves (§6), GO buttons (§7.4), touch targets of at least 96 gu.

## Approval by the user (2026-12-15) — overrides anything above
All recommendations approved (N1-N7, visit gifts automatic), except: **the raid log is dropped as a screen.** No LOG button, no "Raids on you" page.
The raid sheet shows "Revenge" rows at the top only while a revenge is open (24 h); the RAID button carries the revenge count; "Welcome back"
keeps its Revenge button for the newest thief. Bar: Shop, Raid, Turbo, Capsule, Daily.
