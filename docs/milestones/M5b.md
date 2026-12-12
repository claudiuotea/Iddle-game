# M5b: The raid becomes a show (plan, waits for the user's approval)

M5a built raids that are correct and complete, with a plain screen. M5b makes them exciting. **The rules, odds and payouts of raids don't change.**
Feedback from the user's test of M5a goes into this plan before the build.

## 1. Content

| Part | What the player sees |
|---|---|
| **Characters** | The six targets get a face, a color and a line to say: at the start, after a big find, at the alarm and at the end |
| **Opening a safe** | The wheel turns, the door swings open, the content pops out. A jackpot looks bigger than a small find |
| **"One more?"** | After each safe the loot lies in a visible pile, and an alarm lamp shows the chance for the next safe. The target looks more and more suspicious |
| **Alarm** | Red light, the pile falls back, the target laughs. Short, and funny instead of punishing |
| **Result** | A page with the loot counting up, then all safes |
| **Turbo card "+1 energy"** | A fourth card. Each full Turbo offers 3 of the 4 |

**Out:** sound (M10), final art (M10: these are simple drawings in code), new raid rules, shields and revenge (M6), the Orbit capsule (M5c).

## 2. Decisions for the user

### 2.1 Who are the targets?
| | Pros | Cons |
|---|---|---|
| **A. A fixed cast of 6 (recommended)** | Players get to know them; in M6 the same ones raid you, so revenge is personal; good for marketing; little art | They repeat |
| B. Generated names and faces | Endless variety, looks more like real players | Nobody remembers them; more art parts; looks like fake players |

### 2.2 How long does a safe take to open?
Players open up to 30 safes when their energy is full, so this is felt often.
| | Pros | Cons |
|---|---|---|
| A. Fast, 0.4 s | Never annoying | Little tension |
| **B. About 1 s, and a tap skips it (recommended)** | Tension for those who want it, fast for the others | A little more work |
| C. Slow, 2 s or more | Most drama | Gets tiring after a few raids |

The time is the same for every content, so it never gives away what is inside.

### 2.3 How strong is the "+1 energy" card?
The other cards give about 3 minutes of income. One energy is worth about 5 on average, but it takes a raid to get it and can go wrong.
| | Pros | Cons |
|---|---|---|
| **A. +1 energy (recommended)** | A whole number, easy to understand, as in the GDD | Slightly the best card on average |
| B. +2 energy | Feels generous | Clearly the best card: no choice left |

## 3. Rules of the Turbo draw

- When the Turbo gets full, 3 of the 4 cards are drawn from the saved `rngState` and **saved at once**. Closing the game or waiting doesn't draw again.
- A sale that can't be used (nothing left to buy, or one is running) isn't drawn.
- The energy card works above 10, up to 50, like other rewards.
- Save version 7: `turbo.cards` (empty until it is full). A save that is already full gets its draw on loading. The version goes up, because M5a is already on the website.

## 4. How it is built

- Core: only the Turbo draw. Nothing about raids changes; the loot is paid and saved **at the tap**, before any animation, as today. Closing the game in the middle of an animation loses nothing.
- `src/content/`: the characters' lines. `src/game/ui/`: a drawing of each character, the safe's animation, the result page. Texts stay pure and tested.
- Flashes: at most 3 per second and never the whole screen in full red (photosensitive players).
- The simulator's players get the fourth card (who takes it depends on the type, like the other cards).

## 5. Steps

1. Turbo draw and energy card: core, save 7, simulator, short numbers check (only serious problems are fixed) → commit
2. Characters, safe animation, pile and lamp, alarm, result page; headless check at three phone sizes → commit
3. One independent `qa-tester` (the save and the draw in full; on screen only what is broken or confusing). No `exploit-hunter`: the only new risk is the draw, and that is among the criteria. Fixes, documents, merge

Size: about like M4b.

## 6. Acceptance criteria

1. Raids pay exactly what they paid in M5a, for the same seeds and picks.
2. Nothing on screen shows what is in a closed safe before it is opened: not the time, the sound, the face or the lamp.
3. Closing the game at any moment of an animation neither loses nor doubles anything.
4. A tap skips an opening; a skipped tap never opens the next safe.
5. Opening 3 safes and going back to the levels takes at most 6 seconds with skipping.
6. Each character has its own look and lines, readable at 320×568.
7. A full Turbo offers 3 different cards; reloading, waiting or time away never changes them; each card comes up as often as the others.
8. The energy card gives exactly 1, also above 10, never above 50.
9. Version 6 saves load with everything they had, also with a full Turbo or an open raid.
10. No serious problem S1-S4 until Galaxy or over 90 days; `--compare` passes in all eras.
11. 60 frames per second in the headless browser during an opening; no console errors; nothing cut off at the three sizes.
