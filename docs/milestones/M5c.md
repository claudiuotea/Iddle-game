# M5c: the Orbit capsule

A short plan for a small step, the last one of M5. The idea was chosen by the user in M4a (`M4-numbers.md` §6.2, idea A): before leaving, the player
sends a capsule away and it comes back with a reward that was shown before.

## 1. Rules

1. Open from **Orbit** on, also in every Galaxy.
2. Three flights; one capsule, so one flight at a time:

| Flight | Reward | At most | Per hour away |
|---|---|---|---|
| 2 h | 10 min of income | 2.5% of the era goal | 5 min |
| 4 h | 18 min | 4.5% | 4.5 min |
| 8 h | 30 min | 7.5% | 3.75 min |

   Short flights pay a little more per hour, because they need more visits. "Income" is the normal income, without a Turbo boost, as for raids and the coin bag.
   The numbers are first guesses until M9 (`capsule` in `src/content/constants.ts`).
3. The reward is fixed and saved at the start. It is exactly what the button showed, and later purchases don't change it.
4. The flight takes game time, so it goes on while the player is away, under the same clock rules as the deposit. After landing it waits forever.
5. The money goes into the coins when the player collects it, and counts as earned in this run.
6. **Era change (confirmed by the user, 2026-12-12):** like the deposit, the capsule is brought in first. A landed one counts in full, one that is
   still flying counts for the part of the flight it has done. It counts for Blueprints and for the money that moves along. The new run starts with the capsule at home.
7. No random numbers, no speeding up, nothing for sale. A possible ad ("+50% cargo") is a question for M8.

## 2. Screen (function now, looks in M10)

- **CAPSULE** in the fourth place of the bottom bar. It shows the time left while flying, "BACK!" after landing, and a "!" when there is something to do.
- A low sheet: three buttons (hours, reward); while flying the time left, a bar and the reward; after landing the collect button. After collecting, the next
  flight can be chosen right there.
- A change of the sheet's content ignores taps for half a second, so that a double tap never chooses a flight by accident.
- With the raid log (M6, fifth place) the bar is full, and the daily missions (M7) were meant for the fourth place. The places are arranged in M10 (user decision).

## 3. Acceptance criteria

1. Before Orbit there is no button and no flight; from Orbit on, in every later era and run, there is.
2. Collecting pays exactly what was shown when the flight was chosen, once, whatever was bought or boosted in between.
3. Play and time away count the same: a flight lands after the same game time however the time is split. Turning the clock back never helps.
4. A landed capsule waits without limit; a second flight can't start before it is collected.
5. Closing or reloading at any moment neither loses nor doubles anything.
6. An era change pays the flown part as in §1.6, with the preview showing exactly what happens. Sending a capsule just before the change gains nothing.
7. Version 7 saves (and older ones) load with everything they had; broken capsule data never breaks the game.
8. No serious problem S1-S4 until Galaxy or over 90 days with players who use the capsule; `--compare` passes for Orbit and Galaxy.
9. Usable at 320×568, 360×640 and 390×844, nothing cut off, no console errors; a double tap never starts a flight by accident.

## 4. Steps

1. Core, content, save 8, simulator, tests, numbers check → commit
2. Button and sheet, headless check at three sizes → commit
3. One independent `qa-tester`, fixes, documents, merge

## 5. As built and checked (2026-12-12)

**Numbers check:** no serious problem until Galaxy or over 90 days; `--compare` holds for Orbit and Galaxy. The capsule is 1.1% to 2.7% of the income from Orbit on.

**Independent check (`qa-tester`):** no money or save bugs; all criteria it checked passed except one point on the screen (criterion 8 is the numbers check above).

| Finding | Result |
|---|---|
| The message "Your capsule is back!" covered the collect button when the sheet was open | Fixed: no message while the sheet is open |
| The same message can appear under "Welcome back" and be gone before the player can tap | M10; the button still shows "BACK!" and a "!" |
| Capsule data of the wrong type rejects the whole save (a backup is kept) | Kept: the same rule as for raids, energy and Turbo; normal play can't cause it |
| The moving screen doesn't say that the rest of a flight's reward is given up | M10, wording |
