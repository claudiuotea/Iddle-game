# M5b: The raid becomes a show (plan, approved by the user on 2026-12-12)

M5a built raids that are correct and complete, with a plain screen. M5b makes them exciting. **The rules, odds and payouts of raids don't change.**
The user tried M5a on the website: the remarks about looks go to M10 (`docs/STATUS.md`, "Put off"). **M5b is about function:** simple drawings, no polish.

## 1. Content

| Part | What the player sees |
|---|---|
| **Characters** | The targets (§2.1) get a face, a color and a line to say: at the start, after a big find, at the alarm and at the end |
| **Opening a safe** | The wheel turns, the door swings open, the content pops out. A jackpot looks bigger than a small find |
| **"One more?"** | After each safe the loot lies in a visible pile, and an alarm lamp shows the chance for the next safe. The target looks more and more suspicious |
| **Alarm** | Red light, the pile falls back, the target laughs. Short, and funny instead of punishing |
| **Result** | A page with the loot counting up, then all safes |
| **Turbo card "+1 energy"** | A fourth card. Each full Turbo offers 3 of the 4 |

**Out:** sound (M10), final art (M10: these are simple drawings in code), new raid rules, shields and revenge (M6), the Orbit capsule (M5c).

## 2. Decided by the user (2026-12-12)

1. **A fixed cast that grows:** 4 characters in the Workshop and 2 more in each later era (6 in the Factory, 8, 10, 12 in the Galaxy). Earlier ones stay. Each era then has new faces,
   and in M6 the same ones raid the player, so revenge is personal.
2. **A safe takes about 1 second to open, and a tap skips it.** The time is the same for every content, so it never gives away what is inside.
3. The Turbo card gives **+1 energy**.

## 3. Rules of the Turbo draw

- When the Turbo gets full, 3 of the 4 cards are drawn from the saved `rngState` and **saved at once**. Closing the game or waiting doesn't draw again.
- A sale that can't be used (nothing left to buy, or one is running) isn't drawn.
- The energy card works above 10, up to 50, like other rewards.
- Save version 7: `turbo.cards` (empty until it is full). A save that is already full gets its draw on loading. The version goes up, because M5a is already on the website.

## 4. How it is built

- Core: the Turbo draw, and each target has the era from which it appears. Nothing else about raids changes; the loot is paid and saved **at the tap**, before any animation, as today. Closing the game in the middle of an animation loses nothing.
- `src/content/`: the characters' lines. `src/game/ui/`: a drawing of each character, the safe's animation, the result page. Texts stay pure and tested.
- Flashes: at most 3 per second and never the whole screen in full red (photosensitive players).
- The simulator's players get the fourth card (who takes it depends on the type, like the other cards).

## 5. Steps

1. Turbo draw, energy card and the growing cast: core, save 7, simulator, short numbers check (only serious problems are fixed) → commit
2. Characters, safe animation, pile and lamp, alarm, result page; headless check at three phone sizes → commit
3. One independent `qa-tester` (the save and the draw in full; on screen only what is broken or confusing). No `exploit-hunter`: the only new risk is the draw, and that is among the criteria. Fixes, documents, merge

Size: about like M4b.

## 6. Acceptance criteria

1. Raids pay exactly what they paid in M5a, for the same seeds and picks.
2. Nothing on screen shows what is in a closed safe before it is opened: not the time, the sound, the face or the lamp.
3. Closing the game at any moment of an animation neither loses nor doubles anything.
4. A tap skips an opening; a skipped tap never opens the next safe.
5. Opening 3 safes and going back to the levels takes at most 6 seconds with skipping.
6. Only characters of the reached eras are raided, each equally often. Each character has its own look and lines, readable at 320×568.
7. A full Turbo offers 3 different cards; reloading, waiting or time away never changes them; each card comes up as often as the others.
8. The energy card gives exactly 1, also above 10, never above 50.
9. Version 6 saves load with everything they had, also with a full Turbo or an open raid.
10. No serious problem S1-S4 until Galaxy or over 90 days; `--compare` passes in all eras.
11. 60 frames per second in the headless browser during an opening; no console errors; nothing cut off at the three sizes.

## 7. As built and checked (2026-12-12)

**Different from the plan**
- The money counts up in the top bar, not on the result page. While a safe opens, the coin counter, energy, deposit, goal bar and messages all wait.
- The simulator's fast mode missed the taps that start repairs by hand, which also fill the Turbo. Fixed; it was wrong before M5b too.
- If neither the sale nor the energy card would do anything (everything bought, 50 energy), the Turbo offers the 2 cards left.

**Numbers check:** no serious problem until Galaxy or over 90 days; `--compare` holds in all six eras. Half-way days until the first Galaxy: Casual 8.8,
Active 4.5, Slow 11.1, Idle 26.5, Optimizer 2.2, Impulsive 5.5.

**Independent check (`qa-tester`):** 9 of 11 criteria passed; the rest was fixed afterwards:

| Finding | Result |
|---|---|
| The coin counter stood still only when the third safe paid, which gave it away | It now stands still for every content; seen in the browser for coins, empty and alarm |
| The Turbo's drawn cards were stored up to 5 s later, so a crash could bring another draw | Stored at once; tested |
| A tap above the sheet during the last opening closed it, and the result was never seen | It now skips the opening, like a tap on the sheet |
| Very fast tapping (more than 5 a second) opens no further safe until a short pause | Kept on purpose: it protects against opening one by accident. Looked at again in M10 |
