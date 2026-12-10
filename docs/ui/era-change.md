# Era change, Blueprints, stuck-player help and Turbo: M4 screens

Status: v0.2. **Part A is built (M4a); where it differs, §9.5 says how.** Part B is a proposal. Owner: ui-designer.

- **After the M4a checks:** the moving screen says "You won't come back here. You start fresh with new vehicles!" (Galaxy: "You start fresh in the next Galaxy!")
  under what stays, and "After paying: $150K of $4.61M fits in the van". Large bonuses show one decimal ("×11.3"), and a small jump shows "+0.7%" instead of "×1".
Read with `style-guide.md`, `garage-screen.md` (§2 zones, §6 goal strip, §10), `deposit-and-return.md` (§5) and `art/STYLE.md` §6.
All coordinates are game units (gu) on the 720×1280 canvas, origin top-left.

- **Part A (§1-9) is M4a. Part B (§10-11) is M4b.**
- **[P] marks a placeholder number.** The real ones come from `docs/milestones/M4-numbers.md` and from core at run time. No number in this
  document may be copied into `src/game/`.
- **(rule)** marks behavior that belongs in core or content, not in the screens.
- Text widths were measured with the game's font (Fredoka 600/700). "Fits" means measured, not guessed. Nothing was checked in a running game.

---

# Part A: M4a

## 1. The idea in five lines

1. **You move house.** The player pays the era goal, a small moving van drives across the screen, and behind it is the new era.
2. **The van explains the money limit.** "$2M of your $862M fits in the van" needs no rule text and isn't a punishment.
3. **The goal strip is the button.** It turns purple when the next era is in reach. Purple is used only for the next era and Blueprints.
4. **What you gain is big, what stays is one quiet line,** on one screen, before anything happens. The numbers shown are the numbers you get.
5. **The era name in the HUD becomes a small button** that always shows the Blueprints and opens "Your journey".

## 2. The era goal on the goal strip (x 16-568, y 176-256)

### 2.1 When it appears (rule, `getGoal`)

Order of goals, first match wins:

| # | Goal | Condition |
|---|---|---|
| 1 | Unlock the next line | A line is still locked |
| 2 | **Era goal, affordable** | All lines unlocked and the goal can be paid, **even if Shop items are left** |
| 3 | Cheapest available Shop item | Items left that cost **less than the era goal** |
| 4 | **Era goal, saving up** | Nothing else left |

- Rule 2 stands above the Shop, so nobody sits on enough money while the strip asks them to buy something smaller.
- If the player then spends below the price, the strip goes back to rule 3 or 4 with the normal slide. That is correct, not a bug.
- "All upgrades bought! Saving up…" (today's dead end) disappears.
- **Seeing the goal earlier:** when the last line of the Garage is unlocked, the era name in the HUD turns into a button (§5.1) and one toast says
  **"Next: the Workshop! Tap GARAGE to see it."** Planners can then save for it on purpose, while the strip still points at the Shop.

### 2.2 How it looks

Saving up (same box as today; the outline, target icon and bar are purple instead of orange and green):

```
+-----------------------------------------------------+  +----------+
| (^)  Next: Move to the Workshop                $15M |  |   BUY    |
|      [#################-----------------]   ~6m 10s |  |    ×1    |
+-----------------------------------------------------+  +----------+
 x 16  88                              456      552 568    584     704
```

Affordable:

```
+=====================================================+  +----------+
| (^)  Move to the Workshop!                        › |  |   BUY    |
|      Tap to see what you get                        |  |    ×1    |
+==(6 gu purple edge: it looks like a button)=========+  +----------+
```

| | Saving up | Affordable |
|---|---|---|
| Fill | Era panel color (§4.2) | `era` `#8E5CF7`, 3D edge `#5B32B8` |
| Outline | 4 gu `era` | 4 gu `outline`, plus a 2 gu white line at 60% inside (the strip must stand out on the violet Galaxy too) |
| Icon | House with an arrow up, 56×56, purple on white (Orbit and Galaxy: rocket) | Same, hops 6 gu on every beat |
| Line 1 | "Next: <goal>", `font.body`, white, price right | "<goal>!", white with stroke |
| Line 2 | Bar in `era`, waiting time right | "Tap to see what you get", `font.small`, white with stroke |
| Motion | None | The existing 1.5 s beat; one shine and 12 purple sparks the first time |
| Sound | None | `sfx.goalReady` once per era |
| Tap | Opens the moving screen as a **preview** (§3.4) | Opens the moving screen (§3) |

- The strip never moves the player by itself. Nothing pops up when the goal becomes affordable: play goes on until the player taps.
- Longest labels in the 360 gu text width: "Next: Move to the Workshop" 330, "Next: Build the Launch Pad" 316, "Next: Jump to Galaxy 12" 284. All fit unscaled.
- 80 gu tall instead of 96 for a large call to action is fine here, because it only opens a screen. The button that does it is 96 tall (§3.2).

## 3. The moving screen

Modal layer (depth 50), dim 60%. Box x 32-688, **y 56-1224**. Income keeps running behind it and every number on it is live.

### 3.1 Wireframe (first era change, everything affordable)

```
x 32                                                              688
  +--------------------------------------------------------------+ y 56
  |                   Move to the Workshop                 ( ✕ ) | y 100  font.title, white
  | +----------------------------------------------------------+ |
  | | +--------------+   +--------------+   +--------------+   | | y 144-340 scene in the NEW era's
  | | |  (hatchback) |   |   (pickup)   |   | (sports car) |   | |       mood color
  | | +--------------+   +--------------+   +--------------+   | |       boxes 176×104, y 156-260
  | |    Hatchback         Pickup truck        Sports car      | | y 284  font.body, white
  | |                New here: deposit up to 4h                | | y 318  font.body, the era's light color
  | +----------------------------------------------------------+ |
  | +==========================================================+ | y 356-544 cream card, purple outline
  | |  +------+                                                | |
  | |  | blue |     +6 Blueprints                              | | y 404  font.title, era.edge #5B32B8
  | |  | print|     All income +30%, forever                   | | y 452  font.body, text.dark
  | |  +------+                                                | |
  | |  All Garage Blueprints earned. Time to go!               | | y 508  font.body, text.muted (§3.3)
  | +==========================================================+ |
  |  COMES WITH YOU                                              | y 580  font.tiny, lightMuted
  |  (o)  Money                                             $2M  | y 620  font.button, coin color
  |       $2M of your $862M fits in the van                      | y 656  font.body, lightMuted
  |  [=] Deposit size                                        3h  | y 704  font.body, white
  |                                                              |
  |  STAYS IN THE GARAGE                                         | y 764  font.tiny, lightMuted
  |       Vehicles, mechanics and Shop upgrades                  | y 800  font.body, lightMuted
  |                                                              |
  |  {Get the 3h deposit first, it moves too                 › } | y 848-920  only when it helps (§3.3)
  |                                                              |
  | +==========================================================+ |
  | |              GET MOVING!              (o) $15M            | | y 976-1072  592×96, era purple
  | +==========================================================+ |
  |                          Not yet                             | y 1112-1184  text button, 72 tall
  +--------------------------------------------------------------+ y 1224
```

### 3.2 Parts

| Part | Box | Notes |
|---|---|---|
| Title | center x 344, y 100 | The goal name from content: "Move to the Workshop", "Open the Factory", "Build the Launch Pad", "Reach Orbit", "Go Galactic", "Jump to Galaxy 2" |
| ✕ | 72×72, x 604-676, y 64-136 | Hit area +8 |
| Scene | x 64-656, y 144-340 | Next era's mood color, its light color as a soft glow, its 3 vehicles in their real paints. **Not** silhouettes: this is the reward picture |
| "New here" line | in the scene | M4: the deposit level that opens there. Later: the era's own feature ("New here: raids" from M5). In Galaxy: "The last stop. Or is it?" One line only |
| Blueprint card | x 64-656, y 356-544 | The largest thing on the screen. Icon 88×88: a rolled blue sheet with white lines on a purple round |
| Comes with you | y 580-720 | Money is **after** paying the price |
| Stays | y 764-816 | Muted, no red, no icons, no list of numbers |
| Confirm | x 64-656, y 976-1072 | `era` purple. Text "GET MOVING!" and the price. In Galaxy: "JUMP!" |
| Not yet | 320×72 centered, y 1112-1184 | 40 gu of space between the buttons |

### 3.3 Exact texts and when they show

**Blueprint card, line 2**

| Case | Text |
|---|---|
| First era change | "All income +30%, forever" |
| Later ones (has 6, gets 8) | "All income +30% → +70%, forever" |

**Blueprint card, line 3: would waiting give more?** Always one clear answer.

| Case | Text | Width (544 available) |
|---|---|---|
| The era's highest number is reached | "All Garage Blueprints earned. Time to go!" | 485; "Launch Pad" 536 |
| More are possible, the next takes 15 minutes or less [P] | "Next Blueprint in about 4m 10s. Or go now!" | 495 |
| More are possible, the next takes longer | "The next Blueprint is far off. Time to go!" | under 500 |
| Galaxy (no highest number) | "Next Blueprint in about 4m 10s. Or go now!" always, with the real time | 502 |

The 15 minutes are a content value (rule). "Time to go" is honest only if the numbers agree, so the balance-designer confirms that staying for
Blueprints really is worse in eras 1-5.

**Money**

| Case | Amount | Text under it |
|---|---|---|
| More money than the limit | the limit, "$2M" | "$2M of your $862M fits in the van" |
| Below the limit | all of it, "$1.2M" | "All of it fits in the van (limit $2M)" |
| Exactly nothing left after the price | "$0" | "The van has room for $2M" |

- "Your" money is coins **plus** the uncollected deposit, after the price (rule). The screen doesn't split the two, because the rule doesn't.
- The text never says "you lose".

**"Get the 3h deposit first, it moves too" ›** shows only when (a) the next deposit level is open in this era, (b) the money left after the goal price
pays for it **and** (c) that money would otherwise not fit in the van. It turns money that would stay behind into something that lasts. Tap: the moving screen closes and
the Deposit sheet opens. It never buys directly. Look: 592×72 row, `coin` outline. For most players with one long return this is the best advice in the game at that moment.

### 3.4 Preview (opened before it is affordable)

The same screen, with these differences:
- Blueprint card: "+5 Blueprints or more" [P], "At least +25% income, forever", no waiting line. If core can't promise a minimum: "You'll get Blueprints", "Each one: +5% to all income, forever".
- Money: "Up to $2M", "The van has room for $2M".
- Confirm button: `disabled` with the coins/price fill and the price, as every "too expensive" button. Tap: nope shake.
- Line above the button, y 944: "You need $4.2M more (about 6m 10s)".
- If it becomes affordable while open: the button turns purple with one shine and the texts change in place. The button then ignores taps for 600 ms (§3.5).

### 3.5 Protection against accidental taps

1. **Two separate places.** The strip is at y 176-256, the confirm button at y 976-1072. A double tap on the strip can't confirm.
2. **The confirm button is dead for 600 ms** after the screen opens or after the button becomes affordable. It fades from 50% to 100% in that time.
3. **The press must start and end on the button** (existing rule: fires on `pointerup`).
4. **No other way confirms.** The dim area, ✕, "Not yet" and Android back all close it without doing anything.
5. The strip is part of the existing input guard after "Welcome back". If that screen opens while the moving screen is open (tab was hidden), the moving screen closes first, as the Shop does.
6. Before acting, the game checks that no other tab took over the save. If so: the screen closes and the banner shows, nothing changes.
7. After confirming, all input is ignored until the new era is on screen (about 1.2 s), so leftover taps buy nothing there.

**Press and hold** (800 ms with a filling ring) is the stricter alternative: question 1 in §12.

### 3.6 The move: about 4.5 s, skippable

The state changes and is saved **at the tap**, in one core action. The animation only tells the story, so closing the app in the middle loses nothing.
It is drawn from the action's result (before and after), never from a second calculation.

| t (ms) | What happens | Sound |
|---|---|---|
| 0 | Button press, the screen's box shrinks away, old era visible. The old cards hop in turn and drop into... | `sfx.buy` |
| 300-1300 | ...**the moving van**, which drives in from the left, too small and overloaded, a bicycle wheel bouncing on its roof. It pulls the new era across the whole screen behind it: left of the van is the new color, right of it the old one | `sfx.van` (a tired horn) |
| 1300 | Title card: small "WELCOME TO THE", big **"WORKSHOP"** (`font.hero`, 387 wide; "LAUNCH PAD" 433) stamps in, confetti in the era's light color, "Era 2 of 6" under it | `sfx.eraStart` |
| 1900 | The blueprint sheet unrolls under the title: **"+6 Blueprints"** counts up, then the stamp **"+30% income, forever"** lands at −6° | `sfx.blueprint`, `sfx.milestone` |
| 2900 | The sheet rolls up and flies to the era button in the HUD, which pops and shows 6. The van's coins fly to the HUD coins, which count up to $2M | `sfx.collect` |
| 3500-4500 | The title rises and fades. The 3 cards drop in one after the other, 120 ms apart. Income starts, hints start (§4.1) | `sfx.unlock` soft |

- **A tap anywhere after 1200 ms skips to the end state** (cards in place, numbers right). Input is live from 3500 at the latest.
- The tone is proud and slightly silly. Never a "reset" or "are you sure" tone, and no list of lost things.
- The texts for the six title cards: "WELCOME TO THE / WORKSHOP", "... THE / FACTORY", "... THE / LAUNCH PAD", "WELCOME TO / ORBIT", "WELCOME TO THE / GALAXY", "WELCOME TO / GALAXY 2".
  The article comes from content.
- **If the app was closed during the animation:** the next start is simply in the new era, without a replay.
- Placeholder: the van is a rounded box, a cab and two circles. Throughout, only tweens and rectangles. M10 may give each era its own vehicle (a rocket for Orbit).

## 4. The new era

### 4.1 The first minute

The risk: the player was earning $120K per second and now has one vehicle that has to be tapped. So the first minute must be dense with easy purchases.

| Time | What the player sees | Why |
|---|---|---|
| 0 s | $2M [P] in the HUD, Hatchback unlocked at level 1 with the "TAP!" hint, its Level up button **already green** | Something to do at once; the moved money is useful right away |
| 0 s | A purple "+30%" flies from the era button to the Hatchback's pay line, which flashes | Shows what Blueprints do, in the first second |
| 5-15 s | First repairs paid: numbers with a K ("+$650") [P] instead of "$1" | Bigger than the last start |
| 10-30 s | A few green level-ups, goal strip: "Next: Unlock Pickup truck" | The known loop |
| about 30-60 s | Level 5 and the mechanic | The first mechanic in under 2 minutes is a GDD target |

- The "TAP!" hint of the first line shows in **every** era until 3 repairs are done (it already works per line).
- The HUD shows "Tap a vehicle to earn!" only until the first repair starts, then the "by hand" income (§7.1). "$0/s" is never shown.
- The buy amount goes back to ×1 on an era change, so a forgotten MAX doesn't spend the moved money in one tap.
- No tutorial, no popup. The only new thing is the deposit level (§6): the green "+" on the deposit chip appears when it is affordable.
- **Wish for the numbers:** the limit should buy roughly the first mechanic and the levels before it, but not the second line. Then the first minute
  works for a player who arrives with the full limit. A player who arrives with $0 needs the normal fast start.

### 4.2 How an era looks different with placeholder art

Four things change per era; buttons, cards and meaning colors stay the same. All of it is one table in `theme.ts` (an `ERA_LOOK` by era id).

| Era | Background (mood) | Panels (strip, nav, chips) | Page edge | Light: era name, glow | Box / floor behind vehicles |
|---|---|---|---|---|---|
| Garage | `#34366B` | `#222346` | `#171830` | `#FFC46B` | `#D6DBF2` / `#B9C0E2` |
| Workshop | `#24545C` | `#17373C` | `#102629` | `#FFE3A6` | `#CFE6E6` / `#AFD0D1` |
| Factory | `#5C3040` | `#3C1F2A` | `#29161D` | `#FF9A5C` | `#F1DACE` / `#DDBDAE` |
| Launch Pad | `#365488` | `#233758` | `#18263D` | `#FFB59A` | `#CFE2F7` / `#AFC9E6` |
| Orbit | `#1A2350` | `#111734` | `#0C1024` | `#7FD8D2` | `#DBDDF0` / `#BCC0DE` |
| Galaxy | `#4B2A78` | `#311B4E` | `#221336` | `#F3A6D8` | `#E6D8F2` / `#CDB9E2` |

- Mood, light and box come from `art/STYLE.md`. Panels are the mood color darkened by 35%, the page edge by 55%.
- **The page edge matters:** on a 390×844 phone the game has about 75 px of empty bar above and below. They must take the era's color too (`body` background),
  otherwise every era but the first looks like a picture on a blue page.
- **Contrast, calculated:** on the mood colors white is at least 7.6, the green income text at least 5.3, muted text at least 4.9. On the panels: 11.9, 8.4, 7.8.
  The era's light color as text is 4.4 at the lowest (Launch Pad), so the era name sits on its panel-colored button (7.0 or more).
- **Glow:** one soft circle in the light color behind the coins (radius 260, at most 18% strong), so the numbers stay readable.
- **Background shapes:** at most 3 flat shapes in the mood color one step lighter, in the corners of y 0-304 (lamp and shelf, window with sun, chimneys, tower, planet, stars).
  The cards cover everything below, so nothing is drawn there before M10.
- **Vehicles:** the pale era box replaces today's strong color per vehicle. Each vehicle gets its paint from STYLE.md §6 and a simple shape of 3 to 6 parts.
  The three shapes in an era must differ in outline, not only in color (Hatchback: short with a high roof; Pickup: long with an open back; Sports car: flat wedge).
- **The letter in the corner of the art goes away:** Space capsule, Satellite and Station module would all show "S", and the name stands right beside it.
- A per-line table (color, shape) in `src/game/`, keyed by line id, with a visible default so a missing entry shows up in a test.

### 4.3 More than 3 lines: scrolling or not

**Recommendation: 3 lines in every era in M4, no scrolling.** Three cards fill y 304-1144 exactly.

| Option for 4-5 lines | For | Against |
|---|---|---|
| A. Stay at 3 | Everything visible at once, every purchase comparable, no new touch problems | Later eras must be interesting through numbers and their own feature |
| B. Scroll the list | Any number of lines | Each swipe starts on a card and counts as a tap; buttons hide below the edge; needs a mask, a scroll hint and "goal is below" help |
| C. Lower cards (4 lines: 200 tall instead of 272) | All visible | Vehicles and text too small on a 320×568 phone (the art is already only 96 px wide there); 5 lines impossible |

If the simulator or a playtest later asks for a fourth line, take B, with these rules: mask y 304-1144; the card that was swiped gets at most one tap, which is harmless; a drag of more than 12 gu
cancels button presses and hold-to-buy; the list scrolls by itself to a newly unlocked line; a tap on the goal strip scrolls to its target; 40 gu of the next card always peek out.

## 5. Where Blueprints can be seen later

### 5.1 The era button in the HUD

The era name (center x 360, y 44) becomes a small button.

```
  Before the last Garage line is unlocked:          After it:

              G A R A G E                          (  GARAGE  ›  )
                                         After the first era change:

                                                (  WORKSHOP  [▤] 6  ›  )
```

- 40 tall, y 24-64, centered on x 360, as wide as its text, at most 304 (x 208-512). "LAUNCH PAD" with a 4-digit count needs about 290. It stays clear of the gear (ends x 80) and the
  future energy chip (starts x 544). Letter spacing 3 instead of 6.
- **Hit area: y 8-72 (64 tall), at least 240 wide.** Nothing else there can be tapped.
- Panel color, 3 gu outline in `era`. Name in the era's light color (`font.tiny`), blueprint icon 24×24, count in white (`font.small`).
- Tap: opens "Your journey". No red dot, no pulse: the strip does the calling.

### 5.2 "Your journey" sheet

Same component family as the Deposit sheet: y 520-1280, HUD visible above, closed by ✕, tap outside, drag, back.

```
  +==========================================================+ y 520
  |  Your journey                                  +------+  |  font.title
  |  Era 2 of 6 · Workshop                         |  ✕   |  |  font.small
  |                                                +------+  | y 616
  | +------------------------------------------------------+ |
  | | [blueprint]   6 Blueprints                           | | y 632-776  purple outline
  | |               +30% income, forever                   | |
  | |  Each Blueprint: +5% to all income, forever          | |
  | +------------------------------------------------------+ |
  |                                                          |
  |    (✓)-----(◎)-----( 3 )-----( 4 )-----( 5 )-----( 6 )   | y 840  nodes 64, as the deposit ladder
  |  Garage Workshop Factory Launch Pad Orbit  Galaxy        | y 896  font.tiny
  |                                                          |
  |  Next stop                                               | y 960
  | +------------------------------------------------------+ |
  | |  Open the Factory                       (o) $7.5B  › | | y 984-1080  opens the moving screen
  | +------------------------------------------------------+ |
  |  You get new Blueprints every time you move.             | y 1128
  +----------------------------------------------------------+ y 1280
```

- Nodes: done = `era` fill and ✓, now = white with `era` outline, later = `disabled` with the number. All six names are visible: the game's title promises the Galaxy anyway,
  and the long road is a reason to stay. The longest name (105) fits the 112 spacing.
- The "Next stop" button opens the same moving screen or preview as the strip. Purple when affordable, otherwise `disabled` with the fill.
- With 0 Blueprints: "No Blueprints yet. The first move brings some."
- Reading the +30% anywhere else isn't needed: pay lines on cards already include it.

### 5.3 Galaxy, again and again

- Galaxies get numbers: "GALAXY", then "GALAXY 2", "GALAXY 3". The goal is "Jump to Galaxy 2". One counter gives the player a score that never ends.
- **The moving screen gets shorter:** the scene shows a starry strip with "GALAXY 2 → GALAXY 3" (144 tall instead of 196). The Blueprint card gets a fourth line,
  **"This jump: all income ×1.25"** [P], the one number that helps to decide between now and later. There is no highest number here, so the waiting line always gives the next time.
- "Comes with you" and "Stays" are the same. "New here" is gone.
- **The animation is 1.8 s** from the second jump on: a star streak instead of the van, "GALAXY 3", "+14 Blueprints", done.
- **Look:** the same violet, with the glow and the stars in another era's light color each time (6 colors, repeating). Cheap and visible.
- Journey sheet: the sixth node shows ∞, and under the ladder "Galaxy 3 · 2 jumps".

## 6. Deposit levels of a later era

In the Deposit sheet (`deposit-and-return.md` §5). The era of each level comes from content, whether it is open comes from core (rule).

```
   (2h)----(3h)----(L 4h)---(L 5h)---(L 6h)---(L 8h)      L = padlock
    ✓       now    Workshop

   Holds           3h
   At your income  $1.32B

  +----------------------------------------------------+
  |  (lock)   4h opens in the Workshop                 |   disabled, no price, no fill
  +----------------------------------------------------+
   Only lines with a mechanic earn while you're away.
```

| Place | Level open, too expensive | Level of a later era |
|---|---|---|
| Ladder node | White, orange outline, "next" | `disabled` fill, small padlock above the hours. Only the **first** locked one gets its era's name under it |
| Holds / At your income | "3h → 4h" | Only the current value |
| Button | Price and fill | Padlock and "4h opens in the Workshop" (347 wide; "6h opens at the Launch Pad" 374; both fit 528). **No price**: a price invites saving for it |
| Tap on the button | Nope shake | Nope shake and toast "Move to the Workshop to get the 4h deposit" |
| HUD chip, green "+" | When affordable | **Never** |
| "Welcome back", full | "▲ Hold up to 3h (o) $500K ›" | "A bigger deposit opens in the Workshop" (`font.small`, muted, not a button; 392 wide, "at the Launch Pad" 413) |
| "Welcome back", not full | "Bigger deposit ›" | Line hidden |

- Skipped levels stay open: a Workshop player with 2h buys 3h first, then 4h. Both are "open", so the sheet works as it does today.
- The preposition differs ("in the Workshop", "in the Factory", "at the Launch Pad", "in Orbit"), so content stores the phrase.

## 7. Income on screen

### 7.1 Lines without a mechanic

Today the HUD counts only lines with a mechanic, so buying the Scooter or leveling it changes nothing at the top of the screen.

| Option | For | Against |
|---|---|---|
| A. One number with everything | Simple; always moves | Untrue when the player stops tapping, and the deposit earns less than it says |
| **B. Two parts: "+$45.6/s  by hand +$2.5/s"** | True; every purchase moves something; shows why a mechanic is worth it | One more text while a line has no mechanic |
| C. The real average of the last 10 seconds | Always true | Jumps all the time, falls when you look at the Shop |

**Recommendation: B.**

```
                     (o) $12.3K
              +$45.6/s   by hand +$2.5/s
```

- "+$45.6/s": as today (`font.income`, green). "by hand +$2.5/s": `font.small`, muted white. "by hand" is what the lines without a mechanic pay **while they are kept running**, from core.
- Only one of them exists: it is centered alone. "by hand" disappears when the last mechanic is hired: the first number then jumps up with the ▲, a real reward.
- Before the first repair: "Tap a vehicle to earn!" (unchanged).
- Worst case "+$99.9am/s" and "by hand +$99.9am/s": 140 + 12 + 196 = 348 gu, x 186-534. Clear of the deposit chip (ends 176) and the shields (start 560). The ▲ shows only if there is room.
- The ▲ also reacts when the "by hand" part grows.
- **Waiting times on the goal strip** use both parts together, assuming the player keeps tapping. This phase is short, and "~40 s" that becomes 50 s is better than no time or twice the time.
- The deposit, coin bags and later raids keep using the first number only (rule).

### 7.2 "+$X/s" on level buttons: yes, on lines with a mechanic

```
  +----------------------------------------+      +----------------------------------------+
  | Level up                   (o) $1.23K  |      | Level up                   (o) $1.23K  |
  | +$135/s                                |      | +$40 / repair                          |
  +--------- line with a mechanic ---------+      +------ line without a mechanic ---------+
```

- Pays per repair can't be compared between a 0.2 s Bicycle and a 10 s Motorbike, so today the cheapest button looks best. Income per second can be compared.
- **It is the real difference, speed bonuses included** (rule): at level 24 the Bicycle's button suddenly says "+$4.1K/s" instead of "+$135/s". This shows the ×2 speed bonus as money. While the purchase
  passes a speed level, the text is in `coin` color with the stroke, and a "×2" mark sits beside it.
- Lines without a mechanic keep "/ repair", because that is how they pay. The mechanic button itself gets no number.
- With ×10 and MAX: the sum of all levels bought.
- Fits: "+$99.9am/s" is 111 wide, "+$99.9am / repair" 172, and about 240 are free beside the longest price.
- Not now: the same number in the Shop. Useful, but the Shop's "×2" is already clear. Look at it in M9.
- It can change how people play (more planners), but not the simulator's results. A playtest will show it.

## 8. Letters for large numbers

K, M, B, T, then aa, ab, … With prices ×500 per era [P], players meet "aa" in the Launch Pad or Orbit. At the limit of normal numbers (1e308) the letters are "dt", so only a to d appear in front.
The widest real amount is "$99.9am", and it is wider than anything today ("$999Qa": 187 against 200 in the coin size).

| Place | Text | Needs | Has |
|---|---|---|---|
| HUD coins (56) | "$99.9am" and coin icon | 256 (x 228-484) | x 184-536: fits |
| HUD income (28) | "+$99.9am/s" | 140 | fits, §7.1 |
| Goal strip price (22) | "$99.9am" | 79 | 104 between label and edge: fits |
| Level button price (30) | "$99.9am" | 107, with "Level up ×100" 181 | fits without shrinking |
| Unlock button | "Unlock Station module" and "$99.9am" | 307 + 150 | 664: fits |
| Deposit chip (22) | "$99.9am" | 79 | 88: fits |
| Return screen (72) | "$99.9am" | about 257 | 528: fits |
| Moving screen | "$99.9am of your $99.9am fits in the van" | under 500 | 592: fits |
| Shop button | "$99.9am" and coin | about 140 | 208: fits |

- `style-guide.md` §3 and §7.1 need the new longest strings ("$99.9am") when this is built.
- Capital K, M, B, T and small aa, ab: keep the small letters, they tell the two systems apart.
- **The first time** the player owns 1aa: one toast, 5 s: "New letters! After T comes aa: 1,000T = 1aa". Once per save (§9).
- Blueprint counts: whole numbers below 1,000, then "1.23K" like money, without "$".
- Percentages: whole up to +999%. From +1,000% on, show the multiplier: "×11 income" (20 Blueprints per +100% make "+12,350%" unreadable in Galaxy).

## 9. Sizes, data and feedback for M4a

### 9.1 Phone sizes

| Phone | Scale | Game area | 22 gu text | 26 gu text | 64 gu target | 96 gu button |
|---|---|---|---|---|---|---|
| 320×568 | 0.444 | 320×568 | 9.8 px | 11.5 px | 28 px | 43 px |
| 360×640 | 0.500 | 360×640 | 11 px | 13 px | 32 px | 48 px |
| 390×844 | 0.542 | 390×693, bars of about 75 px above and below | 11.9 px | 14 px | 35 px | 52 px |

- The layout is the same everywhere (FIT), so nothing can overlap on one phone and not on another. The question is only how small it gets.
- On the moving screen every sentence is therefore **26 gu**; only the two headers are 20. Nothing important is below 11.5 px at 320.
- The confirm button is in thumb reach on all three: its center is 455, 512 and 630 px from the top.
- Weak spot: the era button is 28 px tall to the finger at 320. Accepted: it is rare, and the strip and nav offer the same way in when it matters.

### 9.2 What the screens need from core and content

| Need | Where |
|---|---|
| `getGoal`: kind `eraGoal` with name, price, can pay, waiting time, in the order of §2.1 | Strip |
| **One preview of the era change** that uses the same calculation as the action: can pay, price, missing money; Blueprints now, guaranteed minimum, highest for this era (or none); Blueprints owned; bonus before and after; money left (coins + deposit − price), limit, amount that moves; coins and time until the next Blueprint; next era | Moving screen |
| The era change action returning what it did (Blueprints, money moved, old and new era) | Celebration |
| `eraIndex`, number of eras, Galaxy number, Blueprints, bonus | Era button, journey |
| Per deposit level: open or not, and the era that opens it. `canUpgrade` false while closed | §6 |
| Income by hand, and the goal's waiting time including it | §7.1 |
| `incomeGain` per line for the chosen buy amount, speed bonuses included | §7.2 |
| Content per era: goal name, phrases ("the Workshop", "in the Workshop"), "new here" line | Texts |
| One small saved list of hints already shown (journey toast, letters toast). UI only, but it must survive restarts and the era change | §2.1, §8 |
| Scene: rebuild cards, Shop and goal for the new era's lines without a page reload (today cards are built once) | §3.6 |

Open point for core: can the goal be paid with coins only, or also with the uncollected deposit? **The screens assume coins only.** A player with enough in both sees the gold "COLLECT" chip, and the strip turns purple after collecting.

### 9.3 Feedback list

| # | Event | Visual | Sound |
|---|---|---|---|
| 1 | Era goal becomes affordable | Strip turns purple, shine, sparks, icon hops | `sfx.goalReady` |
| 2 | Moving screen opens / closes | Pop (`t.pop`), vehicles roll in from the right, the Blueprint number counts up (400 ms) | `sfx.sheetOpen` / `sfx.sheetClose` |
| 3 | A Blueprint is gained while it is open | The number pops | `sfx.coinTick` |
| 4 | Confirm too early or too expensive | Nothing in the first 600 ms; after that nope shake | none / `sfx.nope` |
| 5 | Era change | §3.6 | `sfx.van`, `sfx.eraStart`, `sfx.blueprint` |
| 6 | New era starts | "+30%" flies to the first card, cards drop in | `sfx.unlock` |
| 7 | Era button tapped | Press, sheet slides in, nodes fill up to the current era | `sfx.sheetOpen` |
| 8 | Locked deposit level tapped | Nope shake, padlock wiggles, toast | `sfx.nope` |
| 9 | Level button shows a speed bonus | Text turns gold, one pulse | none |

New tokens: `MEANING.era` (fill `#8E5CF7`, edge `#5B32B8`, already in the style guide), `ERA_LOOK` (§4.2), `t.eraMove` 4500 ms, `t.galaxyJump` 1800 ms. Text in purple on dark panels: `#B79CFF` (5.6 on slate), never `#8E5CF7` (about 3).
White on `#8E5CF7` is 4.2, so it always has the stroke.

### 9.4 What to check after building (all three sizes)

1. Double and triple tap on the purple strip never changes the era.
2. The Blueprints and money shown right before the tap equal what the player has right after it (within the income of one frame).
3. Reload in the middle of the animation: new era, nothing lost, nothing doubled.
4. The celebration skips on tap and buys nothing.
5. All 6 eras: name, background, page edge, vehicles, locked vehicles, Shop, deposit sheet, longest names.
6. The deposit "+" never invites buying a closed level.
7. The moving screen with $0 left, with money below, at and far above the limit, and with the deposit hint.
8. Hide the tab for over 30 minutes with the moving screen open: only "Welcome back" shows.

---

### 9.5 As built (M4a)

The plan (`docs/milestones/M4a.md`) wins over this document; these are the differences on screen.

| Where | Built |
|---|---|
| §3.1, §3.3 "Get the 3h deposit first" | Dropped by the plan |
| §3.3 waiting line | Two texts only: "All Garage Blueprints earned. Time to go!" and "Next Blueprint in about …. Or go now!" with the real time. No 15-minute limit. Without any income: "Earn more for another Blueprint. Or go now!" |
| §3.4 preview | Shows the Blueprints that are already certain with the money earned so far (at least the minimum), "or more" |
| §3.4, §9.3 #2 | The button pulses once instead of a shine; the Blueprint number pops instead of counting up |
| §3.6 stamp | Later moves show both: "+30% → +70% income, forever" |
| §3.6, §5.3 | Van for the five moves and the first jump (Galaxy 2), star streak from Galaxy 3 on |
| §4.2 | `ERA_LOOK` is in `src/game/ui/eraLook.ts`, the vehicles in `lineArt.ts`: no Phaser, so tests can check them |
| §5.2, §6 | The sheets close by ✕ or a tap outside, not by dragging |
| §7.2 gold text | Only on lines with a mechanic; for bonus levels of speed and of pay |
| §9.2 saved list of hints | Not needed: both messages hang on a moment that happens once (§2.1, §8). A visible message goes away when the moving screen or "Your journey" opens, and new ones wait until the moving screen is closed |

---

# Part B: M4b (shorter; details when its plan is written)

Rule for everything here: **it waits for the player.** No popup, no countdown, no sound loop, nothing covers a vehicle or a button.

## 10. Help for stuck players

Both steps happen **on the goal strip**, the place that already answers "what now?".

**Step 1: the hint,** after about 3 minutes [P] of active play without a meaningful purchase. Only line 1 changes:

```
| (pig)  Save 2 min for Motorbike!               $3.5K |
|        [######################----------]   ~2m 05s |
```

- It keeps the goal's name, which "Save up: 2 minutes to go!" would hide. Widths: Motorbike 299, "the Workshop" 342, "Station module" 358 of 360. "Save 12 min for the Launch Pad!" (372) shrinks by 3%.
- The minutes are rounded up, and the exact time stays on the right. Below 1 minute: "Almost there: Motorbike!"
- The icon becomes a piggy bank, with one pop and one soft sound (`sfx.hint`), then it is quiet. It stays until the goal is bought or the rules end the hint.
- Level buttons stay green and work as always. The hint advises, it never blocks.
- For a goal more than about 10 minutes [P] away the hint is discouraging. Better go straight to step 2.

**Step 2: the rush order,** if the player is still stuck:

```
+-----------------------------------------------------+
| (!!) Rush order: Scooter               +----------+ |   turns over like a sheet of paper
|      Pays $4.5K                        |  ACCEPT  | |   ACCEPT: 144×56, buy green
+-----------------------------------------------------+   the whole strip is the target (552×80)
                 after the tap
+-----------------------------------------------------+
| (!!) Rush order: Scooter                      $4.5K |
|      [###############--------------------]     12 s |   then: coins fly to the HUD, "+$4.5K"
+-----------------------------------------------------+
```

- The offer stays until it is accepted or the player makes a meaningful purchase. No countdown: a missed offer would punish the player we want to help.
- It runs by itself for about 20 s [P]. Tapping that vehicle moves it forward as well, so tappers have something to do. A "RUSH" ticket hangs on the vehicle's card while it runs.
- After it the strip shows the goal again, with a visible jump of its bar. This is the point of the whole thing.
- The affordable state of any goal (orange or purple) always wins over hint and offer.
- Accepting by mistake costs nothing, so no confirmation is needed.
- The strip hides the goal's price during the offer. Accepted, because it is short and the player has been looking at that price for minutes.

## 11. The Turbo meter

It first appears in the Factory, if the proposed feature order is approved. Before that nothing is drawn.

### 11.1 Where

`garage-screen.md` reserved a 32 gu row (y 264-296). It is fine for looking, but too low for a button: even with the gaps around it only 48 gu (21 px on a small phone).

**Proposal:** the meter is a **ring around an icon in nav slot 2** (center x 224, 128×112 target, right under the thumb), and the reserved row shows **what is running now**.

```
  y 264  (×2 INCOME [=========------] 42 s)   (−20% PRICES [====---] 18 s)      only while something runs

  y 1152 |  SHOP   (( bolt ))   {RAID M5}   {Daily M7}   {Log M6}  |
         |          TURBO                                          |
```

Slot 2 was reserved for "Boosts" (2× income ads, M8). The two belong together: a tap on the slot opens the cards when the ring is full, and from M8 the Boosts sheet otherwise. Alternative: question 7 in §12.

### 11.2 States

| State | Ring and icon | Label | Tap |
|---|---|---|---|
| Filling | Ring 72 wide fills in `turbo` pink, a small kick with every counted tap | "TURBO" | Toast "Tap vehicles to fill the Turbo: 32/50" |
| **Full** | Solid pink disc, white bolt, "!" badge, a hop every 3 s | "READY!" | Opens the cards |
| Resting (limit per hour reached) | Grey, slow clockwise fill | "12m" | Toast "The Turbo needs a rest: 12 minutes" |
| Cards open | Pressed | "TURBO" | Closes them |

- Full the first time: toast "Turbo is ready. Pick a card!" Later only the ring, with one `sfx.turboReady`.
- A full meter waits forever, also after closing the game. Taps while it is full or resting don't count, and the ring shows that by not moving. Vehicle taps themselves work as always.

### 11.3 The choice of 3 cards

A low sheet, y 720-1280. The top two vehicles stay visible, and income goes on.

```
  +==========================================================+ y 720
  |  Pick a card                                   (  ✕  )   |
  | +----------------+ +----------------+ +----------------+ |
  | |     (×2)       | |   (coin bag)   | |     (tag)      | | y 816-1112
  | |   Income ×2    | |   Coin bag     | |  Prices −20%   | | 3 cards of 208×296, 24 apart
  | |   for 60 s     | |    $12.4K      | |   for 60 s     | | all values [P]
  | +----------------+ +----------------+ +----------------+ |
  |      {M8: ▶ Watch ad: take all 3}                        | y 1144-1240 reserved, empty until M8
  +----------------------------------------------------------+ y 1280
```

- Cards lie **face up**: it is a choice, not a draw. One tap picks; the other two drop away; the picked one flies to the coins or to the row at y 264.
- A fast tapper can't pick by accident: the cards ignore taps for 500 ms while they are dealt, and they react on release.
- ✕ or a tap outside closes the sheet. **The same three cards wait** (stored in the save), so closing isn't a reroll and costs nothing.
- Amounts are the exact ones the player will get, from core, including the coin bag.
- The discount card has a small second line: "Not for moving to the next era" (`font.tiny`, two lines).
- **Discount running:** every price shows the lower price in white with a pink "−20%" mark. The shown price is the charged price. The purple strip has no mark.
- **Double income running:** the HUD income turns pink with "×2". The goal's waiting time uses the normal income, otherwise it would jump up when the 60 s end.
- Two effects fit side by side in the row (each 336×32). The same card again while it is running: its time is added (rule, for the plan).
- The last 5 s of an effect: the chip blinks softly twice, with no sound.
- M5 and M6 add energy and shield cards to the same layout. The rare shield card has a shine, not a different size.

---

## 12. Questions for the user

Each has a recommendation; none is settled. 1-6 belong to M4a, 7 to M4b.

| # | Question | Options | For / against | Recommendation |
|---|---|---|---|---|
| 1 | How is the era change confirmed? | **A.** Tap the strip, then one button on a full screen (§3.5) | Quick, like every other button, protected by place and a 600 ms delay / a careless second tap is possible | **A** |
| | | **B.** Hold that button for 0.8 s | Almost no accidents / unusual, needs a hint text, feels like a warning instead of a reward | |
| 2 | When does the strip show the era goal? | **A.** As soon as it can be paid, otherwise after the Shop items; visible in "Your journey" before | Clear order, always a near goal, planners can look ahead / impatient players see it late on the strip | **A** |
| | | **B.** From the moment all lines are unlocked | Strong pull forward / a far goal for a long time, the Shop loses its guide | |
| 3 | Show money that doesn't fit? | **A.** "$2M of your $862M fits in the van" | Honest, friendly, explains the limit / the big number is visible | **A** |
| | | **B.** Show only what moves | No feeling of loss / players compare afterwards and feel tricked | |
| 4 | Income of lines without a mechanic | **A.** Second part "by hand +$2.5/s" · **B.** One number with everything (§7.1) | A is true and explains mechanics / one more text. B is shorter / wrong when not tapping | **A** |
| 5 | "+$X/s" on level buttons of lines with a mechanic | **A.** Yes, speed bonuses included · **B.** Keep "/ repair" | A makes buttons comparable and helps players who buy the cheapest thing / two units while a line has no mechanic | **A** |
| 6 | Lines per era | **A.** 3, no scrolling · **B.** 4-5 in later eras, with scrolling (§4.3) | A keeps everything visible / later eras depend on numbers and features. B gives variety / scrolling and tapping get in each other's way, more balancing | **A** for M4, look again after playtests |
| 7 | Where is the Turbo meter? (M4b) | **A.** Ring in nav slot 2, shared with Boosts later · **B.** Bar in the row above the cards | A is under the thumb with a big target / shares a slot in M8. B is easier to see filling / too low to tap well, far from the thumb | **A** |

Also to approve as part of the plan, not as a question: the moving van as the picture for the era change, "Your journey" as a name, and numbered galaxies.

## 13. Changes to other documents (the M4a ones are done)

- `garage-screen.md`: §4 (era button, income line), §5.2 and §5.5 (level button text), §6 (goal order, purple states, no "All upgrades bought!"), §10 (M4 rows; Turbo in nav slot 2; row y 264 for running effects), §12 (no scroll container in M4).
- `deposit-and-return.md`: §3.2 and §5 (locked levels).
- `style-guide.md`: §2 (era looks; panels per era instead of one `bg.slate`), §3 and §7.1 (longest strings, letters after T), §8 and §9 (new tokens and sounds).
- `docs/GDD.md` §5 and §10: after the user's decisions (balance-designer).
