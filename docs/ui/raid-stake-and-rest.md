# The player's own raid: stake and rest (M6a screens)

Status: design for the M6a plan (`docs/milestones/M6a.md`), 2026-12-14. Owner: ui-designer.
Rules come from the user's decisions in `docs/STATUS.md` ("Resume here", 2026-12-14) and the plan. This file only says how they look and read.
All sizes are game units (gu) of the 720×1280 canvas; colors, fonts and motion tokens are from `style-guide.md`.

**Function first, polish in M10.** Everything here reuses what the raid sheet already has (`src/game/ui/RaidSheet.ts`: the bottom sheet at y 264,
level rows with a RAID button, the safes page, the end page). New parts: a stake selector, a rest panel, two new states of the RAID button.
The user's M5a remark ("buttons too small, things too tight", `docs/STATUS.md`, M10 item) is taken into account now where it costs nothing:
every new target is at least 96 gu tall and has 20-24 gu of space around it.

---

## 1. What the player must understand

1. **One raid, then a short rest.** The rest is "come back soon", not a punishment: it always says *when* and *what will be waiting* (energy keeps filling).
2. **The stake is optional.** Plain (×1) is selected every time the sheet opens. A stake costs more energy and multiplies the loot.
3. **An alarm takes everything**, also with a stake: the bigger loot and the energy paid for it bring nothing back. This is said *before* the RAID tap, in red, only when it applies.
4. **What can't be afforded looks unavailable, with the reason and the time until it can.**

Words used everywhere (one word for one thing): **stake** (×1 / ×2 / ×3), **energy**, **loot**, **alarm**, **rest** / "lying low". No "bet", "gamble", "double or nothing" (see open choice C4).

---

## 2. The raid sheet, levels page (no rest)

Sheet content coordinates: origin at the sheet's top left (screen y 264), 720 × 1016.

### 2.1 Layout

```
 y (sheet)                                                        x 0 ............................. 720
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  20 │  Choose a raid                                                    [ ✕ ]  │ title (font.title), close 80×80 as today
  68 │  Your energy: 7/10, next in 12:30                                        │ subtitle (font.small, muted)
     │                                                                          │
 108 │  Stake                                                                   │ label (font.small, muted)
 136 │ ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐         │
     │ │   ×1  Plain   ✓  │  │       ×2         │  │       ×3         │         │ 3 segments 208×96, gap 24
     │ │   [b] 3 energy   │  │   [b] 6 energy   │  │ ░░[b] 9 energy░░ │         │ ×3 too expensive: disabled + fill 7/9
     │ └──────────────────┘  └──────────────────┘  └──────────────────┘         │
 248 │  Plain raid: an alarm takes this raid's loot.                            │ stake note (font.body), 1 line
     │                                                                          │
 296 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │ Safe                                              ┌────────────────┐ │ │ row 672×216 (was 236)
     │ │ No alarm                                          │     RAID       │ │ │ RAID button 176×112
     │ │ 6 × $2.5K                                         │   [b] 3        │ │ │
     │ │ 3 empty                                           └────────────────┘ │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │
 532 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │ Bold                                              ┌────────────────┐ │ │
     │ │ Alarm in 1 of 9 safes                (red)        │     RAID       │ │ │
     │ │ 3 × $7K   3 × $3K                                 │   [b] 3        │ │ │
     │ │ 1 with 2 energy   1 empty                         └────────────────┘ │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │
 768 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │ Reckless                                          ┌────────────────┐ │ │
     │ │ Alarm in 2 of 9 safes                (red)        │     RAID       │ │ │
     │ │ 2 × $25K   3 × $8K   2 × $3K                      │   [b] 3        │ │ │
     │ │                                                   └────────────────┘ │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │
 984 │                                                                          │ 32 gu free above the screen edge
1016 └──────────────────────────────────────────────────────────────────────────┘
 [b] = the battery icon used for energy today (drawBattery)
```

The amounts in the sketch are examples; the real ones come from the view (plan) and are already multiplied by the selected stake.

### 2.2 Geometry (sheet coordinates)

| Part | x, y, w, h | Notes |
|---|---|---|
| Stake label | 24, 108 | `font.small`, `text.muted` |
| Stake segments | x 24 / 256 / 488, y 136, 208 × 96 | gap 24. Hit area = segment + 8 each side, but never overlapping its neighbour (12 each side max) |
| Stake note | 24, 248, width ≤ 672 | `font.body`, one line, `fitWidth` |
| Level rows | x 24, y 296 + i × 236, 672 × 216 | today 236 tall at y 124; 20 gu shorter, same content |
| Row texts | name y 16 (`font.title`), alarms y 72, money y 116 (`font.body`), others y 164 (`font.small`) | as today, moved up by a few gu |
| RAID button in a row | 472, 52, 176 × 112 | today 176 × 116 at y 58 |

At 320×568, 360×640 and 390×844 the sheet scales as a whole (FIT), so nothing new can be cut off; the stake note and the row money lines use `fitWidth` as today.

### 2.3 Stake segments

Each segment is a 3D button (style guide §4, §6.1) with two lines: **"×1  Plain"** / **"×2"** / **"×3"** (`font.button`) and **"[battery] 3 energy"** / **"6 energy"** / **"9 energy"** (`font.small`).

| State | Look | Tap |
|---|---|---|
| Selected | `coin` fill, 6 gu outline, a ✓ at the right end of line 1. Face stays pressed down 4 gu | nothing |
| Available, not selected | `card` fill (cream on cream needs the 4 gu outline), `text.dark` | selects it (§6) |
| Too expensive | `disabled` fill with a lighter **progress fill** = energy / cost (style guide §6.1), line 2 reads **"7/9 energy"** instead of "9 energy" | `nope` shake + toast (§5.3); selection doesn't change |
| Hidden | while resting the selector is replaced by the rest panel (§3) | |

- Color is never the only signal: the selected one has the ✓ and is pressed down; the expensive one shows "7/9".
- If the selected stake becomes too expensive (energy spent elsewhere can't happen today, but a reload or an edit could), the selection falls back to ×1 without a sound.
- Plain is selected **every time the sheet opens** (requirement). Open choice C2.

### 2.4 The rows follow the selected stake

- Money line: amounts are the selected stake's (×2 shows twice the coins). On a change they **tick** to the new values (§6).
- Energy safe line ("1 with 2 energy"): shows whatever the rule gives (see the question in §9).
- RAID button: line 1 **"RAID"** at ×1, **"RAID ×2"** / **"RAID ×3"** with a stake; line 2 the battery and the energy cost of the stake (3 / 6 / 9).
- Alarm line on risky rows, with a stake: **"Alarm in 1 of 9 safes: you lose it all"** (red, `danger` text color on cream = `#A3262B`). Without a stake it reads as today, "Alarm in 1 of 9 safes".
  The Safe row keeps "No alarm" (green): a stake on Safe has no risk, only a bigger energy spend.

### 2.5 The stake note (one line under the selector)

It always describes the selected stake, so the risk is in front of the player when the RAID button is tapped.

| Selected | Text | Color |
|---|---|---|
| ×1 | `Plain raid: an alarm takes this raid's loot.` | `text.muted` |
| ×2 | `×2 loot for 6 energy. Where there is an alarm, it takes it all.` (no alarm on any level: `×2 loot for 6 energy.`, not red) | `danger` text (`#A3262B`) with a small alarm-lamp icon on the left |
| ×3 | `×3 loot for 9 energy. Where there is an alarm, it takes it all.` | same |
| ×2 or ×3 when a stake is too expensive and was tapped | (unchanged; the reason goes into the toast, §5.3) | |

When at least one stake is too expensive and ×1 is selected, the note says when the bigger one comes instead of the plain line:
`Enough for ×3 in 40m` (`text.muted`). The time is when energy reaches that stake's cost by refilling (pure text function, from the view).
Only the next stake that is missing is named (×2 if both are missing).

---

## 3. The rest

### 3.1 Where it starts

The rest begins when the raid is over (stopped, finished or alarm; the plan decides the exact moment, §9). The player first sees the end page as today;
after **OK** the levels page comes back with the rest panel in place of the stake selector (pops in, `t.pop`).

The end page gets one more line so the rest is never a surprise (§4).

### 3.2 Levels page while resting

```
 y (sheet)
   0 ┌──────────────────────────────────────────────────────────────────────────┐
  20 │  Choose a raid                                                    [ ✕ ]  │
  68 │  Your energy: 4/10, next in 12:30                                        │
 108 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │  (Zz)   Lying low after your raid                                    │ │ font.body, muted
     │ │         Next raid in 42m 10s                                         │ │ font.cardTitle, dark
     │ │  [■■■■■■■■■■■■■■■■■■■■■■■■■■■░░░░░░░░░░░░░░░░░░]                      │ │ rest bar, fills up as time passes
     │ │  [b] Energy keeps filling: 7 by then, enough for ×2!                 │ │ font.small, energy-dark text
     │ └──────────────────────────────────────────────────────────────────────┘ │ panel 672 × 168 at x 24, y 108
 296 │ ┌──────────────────────────────────────────────────────────────────────┐ │
     │ │ Safe                                              ┌────────────────┐ │ │ rows as in §2, at 60% alpha
     │ │ No alarm                                          │     REST       │ │ │ buttons: disabled, "REST" / "42m"
     │ │ 6 × $2.5K                                         │      42m       │ │ │
     │ │ 3 empty                                           └────────────────┘ │ │
     │ └──────────────────────────────────────────────────────────────────────┘ │
     │   (Bold, Reckless the same)                                              │
     └──────────────────────────────────────────────────────────────────────────┘
```

- **Rest panel:** cream card (`card`), 4 gu outline, radius 20, at 24, 108, 672 × 168 (fills the space of the selector and note, so the rows don't move).
  Left: a round 72 gu badge in `energy` fill with "Zz" (placeholder moon/Zz art; final art in M10). Not red, not grey: resting is a normal, friendly state.
- **Rest bar:** style guide §6.2, 520 × 24 at x 128, `progress` fill, grows from empty to full as the rest passes (the bar fills toward "ready", it never drains).
- **Rows:** visible but at 60% alpha, so the player can see what waits; rows show plain (×1) amounts. Their buttons: `disabled` fill, line 1 **"REST"**, line 2 the time (`formatTimeMinutes`, "42m").
  A tap: `nope` + the toast in §5.3.
- **Energy line** (the "come back" hook): computed from the energy now, the refill and the rest left (pure text function). Texts in §5.2.

### 3.3 When the rest ends

- **Sheet open:** the panel's bar flashes white (`t.flash`), the panel collapses and the stake selector pops in (`t.pop`), rows go back to full alpha, one soft sound `sfx.restOver`.
  No toast (the change is in front of the player).
- **Sheet closed, in the game:** the RAID button's badge pops (§7) and one toast: **"Rested! Time for a raid."** (only if energy ≥ 3; otherwise the button changes to "low energy" quietly).
- **While away:** nothing extra in M6a; the badge is there on return. (Rest-over notifications and a line on "Welcome back" are open choice C8.)

---

## 4. A running raid and its end, with a stake

Only small additions to the existing pages (`RaidSheet.showRunning` / `showEnd`):

| Place | ×1 (today) | With a stake |
|---|---|---|
| Title | `Raid: Rex` | `Raid ×3: Rex` |
| Safe labels | the coins | the coins already multiplied (from the view) |
| Loot line | `Loot: $12K` | `Loot: $36K` (no extra mark: the title carries the ×3) |
| Risk line | `Alarm: 2 of 8. It takes all the loot!` | unchanged |
| Stop button | `Stop and keep $36K` | unchanged |

### 4.1 End page texts

Headline and note as today (`raidEndTexts`), plus a **rest line** under the note (`font.small`, `text.muted`, at y 846; the OK button moves from y 852 to y 884 and ends at y 980, 36 gu above the bottom):

| Outcome | Headline | Note | Rest line |
|---|---|---|---|
| Stopped / finished, with loot | `You got $36K!` | `This is what was in all the safes.` | `Lying low for 1h. Energy keeps filling.` |
| Nothing found | `Nothing this time` | same | same |
| Alarm, ×1 | `Alarm! You had to run.` | `Left behind: $12K` (or `You had no loot yet.`) | same |
| **Alarm, ×2 / ×3** | `Alarm! You had to run.` | `Left behind: $36K (×3 stake)` / with no loot yet: `Your ×3 stake brought nothing back.` | same |

The rest line uses the real rest length from the view (`formatTime`, "1h 00m" reads as "1h" here: write `Lying low for ${formatTimeMinutes(rest)}`).

### 4.2 What happens on an alarm with a stake (sequence)

Same show as M5b (red lamp, the pile falls back, the target laughs), nothing heavier, because the user wants the alarm "funny instead of punishing":
1. The safe opens as ALARM (`sfx.alarm`), the lamp turns red (≤ 3 flashes a second, never the whole screen red: M5b rule).
2. The pile drops. With a stake the pile is bigger, so the drop is already bigger; no extra effect.
3. End page: headline + note above; the note names the stake so the player connects the loss with the choice. No "you lost 9 energy" line: the energy was paid at the start in every outcome.
4. OK → levels page with the rest panel. Its energy line gives the next goal ("7 by then, enough for ×2!"), so the last thing the player reads after a loss is what comes next.

---

## 5. Texts (exact wording)

### 5.1 Sheet

| Where | Text |
|---|---|
| Title | `Choose a raid` (unchanged) |
| Subtitle | `Your energy: 7/10, next in 12:30` (unchanged; `formatClock`), `Your energy: 10/10` when full |
| Stake label | `Stake` |
| Segments | `×1  Plain` / `×2` / `×3`; line 2 `3 energy` / `6 energy` / `9 energy`; too expensive: `4/6 energy` |
| Stake note | §2.5 |
| RAID button | `RAID`, `RAID ×2`, `RAID ×3`; line 2 the energy cost. Resting: `REST` / `42m`. Too little energy for the selected stake: disabled look, same texts |
| Alarm line with a stake | `Alarm in 1 of 9 safes: you lose it all` |

### 5.2 Rest panel

| Line | Text |
|---|---|
| 1 | `Lying low after your raid` |
| 2 | `Next raid in 42m 10s` (`formatTime`; under 1 minute `Next raid in 45 s`) |
| 4, energy at the end of the rest < 3 (rare) | `Energy keeps filling: 2 by then` |
| 4, enough for ×1 only | `Energy keeps filling: 5 by then` |
| 4, enough for ×2 | `Energy keeps filling: 7 by then, enough for ×2!` |
| 4, enough for ×3, not full | `Energy keeps filling: 9 by then, enough for ×3!` |
| 4, full by then | `Energy keeps filling: full by then, enough for ×3!` |
| 4, already full now | `Energy is full: 10/10, enough for ×3!` |

If the rest ends but energy is still below 3, line 2 is replaced by the low-energy state of §5.3 (the panel goes away; the rows show "need energy").

### 5.3 Toasts (shown above the sheet at y 216, as today)

| Trigger | Text |
|---|---|
| Tap on a too-expensive stake | `×3 needs 9 energy. You have 7: ready in 40m.` |
| Tap on a row RAID while resting | `Lying low: next raid in 42m 10s` |
| Tap on a row RAID with too little energy for the selected stake | today's `You need 6 energy. Next one in 12:30` (`notEnoughEnergy`, with the stake's cost) |
| Tap on the energy chip while resting | `Next energy in 12:30. Next raid in 42m.` (full energy: `Your energy is full. Next raid in 42m.`) |
| Rest ends while in the game, sheet closed, energy ≥ 3 | `Rested! Time for a raid.` |

No exclamation marks or red in rest texts except "enough for ×2!" (a promise, not a warning).

---

## 6. Feedback (minimal; sounds are hooks, files in M10)

| Moment | Animation | Sound hook |
|---|---|---|
| Stake segment tapped (available) | press (`t.press`), the ✓ pops (`t.pop`); row money texts **tick** to the new amounts (`t.count`, 300 ms) and flash `coin` once; RAID labels change at once; the note line cross-fades (150 ms) | `sfx.toggle` (existing) |
| Stake segment too expensive | `nope` shake (existing `Button.nope`) | `sfx.nope` |
| RAID with a stake | as today (`sfx.raidStart`); the title shows `×3` | existing |
| Alarm with a stake | as today (M5b); §4.2 | `sfx.alarm` |
| End page → levels with rest | rest panel pops in (`t.pop`), bar starts at its current fill | none |
| Rest bar | fills continuously (update each frame or each second) | none |
| Rest over, sheet open | bar flashes (`t.flash`), panel swaps to the selector (`t.pop`) | `sfx.restOver` (new, soft) |
| Rest over, sheet closed | badge pop on the RAID button (§7) + toast | `sfx.restOver` |
| RAID button tapped while resting | opens the sheet as usual (no nope: there is something to see) | `sfx.sheetOpen` |

Nothing loops while resting (style guide §8): no pulsing Zz.

---

## 7. The RAID button in the bottom bar (slot 3)

Today: safe icon, label "RAID", green "!" badge when energy is full or a raid waits (`RaidButton.ts`, `raidBadge`).
The button always opens the sheet, in every state (the sheet explains). States, first match wins:

| # | State | When | Icon | Label (`font.tiny`, width ≤ 120) | Badge |
|---|---|---|---|---|---|
| 0 | Hidden | before the Workshop | — | — | — |
| 1 | Raid waiting | a raid is open | full color | `RAID` | green `!` (today) |
| 2 | **Resting** | rest > 0 | 45% alpha (like the flying capsule) | rest left, `formatTimeMinutes`: `42m`, `45 s` | **"Zz"** badge: `energy` fill circle r 16, dark "Zz". Never the green `!`, even with full energy |
| 3 | **Not enough energy** | energy < 3 (the plain cost) | 45% alpha | time to 3 energy: `18m` | small battery badge (`disabled` fill + battery outline) |
| 4 | Ready, energy full | energy ≥ max | full color | `RAID` | green `!` (today: energy is being wasted) |
| 5 | Ready | energy ≥ 3 | full color | `RAID` | none |

- In states 2 and 3 the label is a time, like the capsule and the Turbo already do in their slots, so "come back in 42m" is visible without opening anything.
- State changes 2 → 4/5 and 3 → 4/5: badge pops (`scale 1.4 → 1`, `t.pop`) and the icon goes back to full alpha over 200 ms.
- Rest that ends while energy is below 3 goes from 2 to 3 directly (label changes from the rest time to the energy time).

```
   ready         full energy      resting           low energy
  ┌──────┐       ┌──────┐ (!)     ┌──────┐ (Zz)     ┌──────┐ [b]
  │ SAFE │       │ SAFE │         │ safe │          │ safe │
  └──────┘       └──────┘         └──────┘          └──────┘
    RAID           RAID             42m               18m
                                  (faded)           (faded)
```

Energy chip in the HUD: unchanged ("7/10"); only its tap message gains the rest (§5.3).

---

## 8. Data the screens need (requests to the architect)

Display only; the rules and numbers stay in core/content.
1. `RaidsView.rest: { secondsLeft: number; length: number } | null`.
2. The stakes from content: `{ id, multiplier, energy, canAfford }[]`, ×1 first. No stake number in `src/game/`.
3. Level contents for a given stake (coins already multiplied), e.g. `levelsFor(view, stakeId)` or each level view carrying one entry per stake. The UI never multiplies money itself.
4. The running raid's stake (`RunningRaidView.stake`) for the title, and the stake in the `raidEnded` event for the end note.
5. Energy refill data to compute "N by then" and "ready in 40m": either the existing `secondsToNext` + refill interval + max, or a pure core helper `energyAfter(state, seconds)` / `secondsUntilEnergy(state, amount)` (preferred: one place for the refill rule, including the pause above 10).
6. `startRaid(state, levelId, stakeId)` with reasons `notEnoughEnergy` and `resting`, so a late tap shows the right toast.
7. Text functions stay pure and tested (`raidTexts.ts`): `stakeTexts`, `stakeNote`, `restTexts`, `raidButtonTexts` (returns kind + label, like `capsuleButtonTexts`).

---

## 9. Questions for the plan (rules; not mine to settle)

- **When does the rest start:** at the end of a raid (assumed here) or at its start? If at the start, a raid left open could use up the rest; the end page's rest line would then say the time left.
- **Does the rest follow an alarm too?** Assumed yes ("after a raid"). The texts above are written to be friendly in that case.
- **Does a stake multiply the "+2 energy" safe** (and later shields in safes)? The row shows whatever the view says.
- **Revenge (M6b) and the rest:** STATUS says revenge shouldn't wait for the rest. Then the rest panel needs a line or the raid log a button that stays active; designed with M6b.
- **Raids left open from save version 8:** shown as ×1 (no stake) and followed by a rest or not? The UI only needs `stake: ×1` for them.

---

## 10. Open choices (for the user; recommendations only)

**C1. Where the stake is chosen**
- A. One page: stake selector above the three levels (this design). Pros: one tap less, the amounts of all levels are visible at each stake, small change to today's sheet. Cons: a bit more on one page; the rows get 20 gu shorter.
- B. Two steps: tap a level → a page for that level with the stake choice and a big RAID button. Pros: lots of room, the risk can be said at length right before the tap. Cons: an extra tap every raid, a new page in the sheet with its own guard against double taps, more code.
- **Recommendation: A.** The risk line sits right above the RAID buttons and changes with the choice; B can come in M10 if a playtest shows players don't read it.

**C2. Which stake is selected when the sheet opens**
- A. Always ×1 (this design). Pros: the requirement ("plain is the default"), no accidental ×3 after a past choice. Cons: players who always stake tap once more each raid (once an hour).
- B. The last one used, if affordable. Pros: one tap less for regulars. Cons: a ×3 Reckless could start without the player looking at the stake again.
- **Recommendation: A.**

**C3. Extra confirmation before a staked raid with alarms**
- A. None: the red stake note, the red alarm line on the row and "RAID ×3" on the button (this design). Pros: fast; the risk is on screen before the tap. Cons: a hasty first-time player may still miss it.
- B. Once, the first time a player starts a staked Bold or Reckless raid: a small panel "An alarm takes everything, also the ×3 loot. [Raid ×3] [Cancel]". Pros: nobody loses a 3× stake without having read it once. Cons: one more panel to build and test; a dialog players tap through.
- C. Every time for ×3 on a level with alarms. Pros: safest. Cons: annoying for the players we value most (they raid every hour).
- **Recommendation: A for M6a, look again after the user's playtest** (STATUS already asks "how does a 3× Reckless alarm feel"); B is the fallback if testers say they were surprised.

**C4. The name of the stake**
- A. "Stake" ×1/×2/×3 (this design; the user's word). Pros: clear, short. Cons: sounds a little like betting; store age ratings ask about simulated gambling (the safes with random contents may already count; the word doesn't change that, but it is visible on the store screenshots).
- B. "Bag size": Small / Big / Huge bag, "a bigger bag holds more loot, and you drop it all on an alarm". Pros: fits the cartoon heist theme, no betting word. Cons: less exact (the reader must learn that a bag costs energy), longer texts.
- C. Just "×1 / ×2 / ×3" with no name. Pros: shortest. Cons: the note line has to explain everything.
- **Recommendation: A now** (texts are in one pure file, so renaming in M10 is cheap); ask the user if B appeals for M10.

**C5. The level rows while resting**
- A. Visible, faded, with "REST / 42m" buttons (this design). Pros: the player sees what waits, the layout doesn't jump, a tap explains. Cons: three disabled buttons on screen.
- B. Hidden; only the rest panel, bigger, with a picture. Pros: calmer, the rest is the only message. Cons: the sheet looks empty, the layout jumps when the rest ends.
- **Recommendation: A.**

**C6. The label on the RAID button while resting**
- A. Minutes, "42m" (`formatTimeMinutes`, like the Turbo's rest). Pros: calm, fits 120 gu, same as the other slots. Cons: in the last minute it switches to seconds.
- B. Minutes and seconds, "42m 10s". Pros: exact. Cons: changes every second in the bar, tight at `font.tiny`.
- C. "REST". Pros: says why. Cons: doesn't say when, which is the "come back soon" message.
- **Recommendation: A**, with the "Zz" badge saying why.

**C7. When the stake selector appears for a new player**
- A. From the first raid. Pros: nothing hidden. Cons: the first raid sheet gets more to read just when raids are new.
- B. After the first finished raid (the selector space shows nothing / the rows move up until then). Pros: the first raid stays as simple as today. Cons: one more condition; the layout differs between the first and later raids.
- **Recommendation: A**, because ×1 is preselected and the note says "Plain raid"; the first raid can be done without looking at the selector. Choose B if the M5a playtest shows the first raid is already confusing.

**C8. Telling the player the rest is over while away**
- A. Nothing in M6a; the RAID badge on return (this design). Pros: no new system. Cons: the "come back" pull only works while the game is open.
- B. A line on "Welcome back" ("Your crew is rested: time for a raid!"), built with the M6b return screen. Pros: cheap once M6b touches that screen. Cons: the return screen is already getting the raid news.
- C. A phone notification when the rest is over (Android build). Pros: the real "come back soon" tool. Cons: needs the native build and a notification setting; belongs with M7's daily rewards or later.
- **Recommendation: A now, B in M6b, C noted for when the Android build exists** (the user's M7 idea of bonuses for coming back fits with it).

## Decisions by the user (2026-12-14) — these override anything above
- **C2:** nothing is preselected; the player picks a bag size every time; RAID buttons read "Pick a bag" until then. **C3:** no confirmation.
- **C4:** on screen the stake is called **"Bag size"**: "Small bag ×1", "Big bag ×2", "Huge bag ×3". Replace "stake" in every text above
  (e.g. "Left behind: $36K (Huge bag)"). A catchier name from the game's world can come in M10.
- **New rule:** one raid brings home at most 15% of the era goal in coins; amounts shown already respect it.
- All other choices as recommended.
