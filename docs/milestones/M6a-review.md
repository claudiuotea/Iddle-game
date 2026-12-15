# M6a: short architect review (2026-12-14)

Diff `789007d..HEAD` (commits `e5204a4..5958ec3`) against `M6a.md` (§8 overrides, §9 as built). `npm test` (984 passed, 1 expected
fail), `npm run typecheck` and `npm run build` pass.

## Verdict
**Nothing blocks the qa-tester's brief check or M6b.** The user's decisions are built as asked. Two notes below must go into the M6b plan,
and a few small items can wait.

## What was checked and holds
- **One place for the bag size and the cap:** `safeLoot` in `src/core/raid.ts:343` is the only place that multiplies by `lootFactor` and
  applies `min(maxCoins, …)`. `getRaids` (level view and running view), `raidContents`, `endRaid` and a reload all go through it. No other
  `* stake` on loot in `src/`. Energy loot is not capped (decision H). The test at `raid.test.ts:397` covers a 3× Reckless raid at the
  unit limit, reloaded halfway.
- **The rest:** `endRaid` sets it after every outcome (`raid.ts:261`). `advanceGameTime` counts it down with the same noise limit as the
  capsule (`production.ts:273`), so `tickWithPlay` and both `returnFromAway` paths count it. `PRESTIGE_RULES.raidRestSeconds = "kept"`, and
  a test checks this. `normalizeRaidRest` clamps it.
- **Save:** `SAVE_VERSION = 9`, and the migration 8→9 (`save.ts:83`) gives an open raid `stake: 1, kind: "normal"` and sets the rest to 0.
  Tests cover v8 raids with 0/1/2 opened safes, tampered values and the round trip.
- **Screens:** nothing is preselected (`RaidFlow.open` and the raid start set `chosen = null`). The bags are called "Small/Big/Huge bag ×n".
  No on-screen string uses "stake", "bet" or "gamble". The screens never multiply loot; they show the view's amounts.
- **Core stays pure:** `src/core` has no screen or browser code, and `architecture.test.ts` passes. The simulator plays through `getRaids`
  and `startRaid` and records a refused start as a broken rule.

## Findings

### Must go into the M6b plan (not code fixes now)
1. **`endRaid` always sets a full rest** (`raid.ts:261`). Once revenge exists, a revenge raid that ends during a normal rest would reset that
   rest to 3600 s, or start a new one. M6b: set the rest only for `kind === "normal"`, and keep a rest that is already running. Add a test.
2. **The kind is fixed inside `startRaid`** (`raid.ts:451`, `const kind = "normal"`), and the signature already has 4 positional
   parameters. M6b: don't add a 5th positional `kind`. Instead, split a private `beginRaid(state, level, stake, kind, …)` and add a separate
   `startRevenge(state, logEntryId, stake, content)` that checks the log entry. `startRaid` keeps its signature. For `normalizeRaid`:
   when `"revenge"` joins `RAID_KINDS`, a loaded revenge raid also has to be valid against the log. The v10 migration adds nothing to
   open raids.

### Can wait
3. **The loot cap is not frozen in the raid** (`raid.ts:334`, read from the state at the end). The `RaidState` comment (`state.ts:84`) says
   "neither a reload nor an update of the game can change it". If an update changes `lootMaxGoalShare` or an era goal, an open raid's
   payout changes. This is harmless today, since nothing ships between versions. Fix in M6b's v10 (store `maxCoins` in `RaidState`, and
   have the migration compute it from the state), or reword the comment. **When: M6b**, because it is a save format change and v10 is
   coming anyway.
4. **The bag row reads its costs from `levels[0]`** (`raidTexts.ts:53`, `bagsOf`). This is right only while every level costs 3. The core
   view supports levels with different costs. **When: M9**, if tuning gives levels different costs. Add it to the "Put off" list.
5. **`RaidFlow.ts:193` computes `level.energy * stake`** for the "not enough energy" message. This is a small piece of rule logic in the
   screen. Use the level's `stakes[].energy` from the view. **When:** any small fix before the M6 final review.

### Deviations in §9: all accepted
- `safeLoot(safes, raid, maxCoins)` with `raidLootCap` and `RunningRaidView.maxCoins`: a clean way to build decision H.
- A non-number or missing stake, or a non-string kind, is read as NaN/"" and drops only the raid. This matches AC 8; the plan's text was wrong there.
- The extra view fields (`rest.length`, `rest.energyAtEnd`, `secondsToEnergy`, `secondsUntilEnergy`) are computed in core, so they are fine.
- `raidEnded.units` stays the plain units, and the coins and energy are what was paid. This is fine for analytics.
- The simulator records a refused start as a broken rule instead of throwing. This is better for AC 12.
- The checkers' older tests were updated to the new rules. This is needed, and the M5b checksum still runs on a copy of the M5a levels.

## Open decisions (the user decides)

**1. How capped amounts are shown.** When the cap applies (2 jackpots at ×2 or ×3 near the unit limit), each safe shows the capped amount,
so the amounts on screen add up to more than one raid pays.
- *a. Each amount capped (built):* no number on screen is above what can be paid. But two jackpots show the same number, and the
  amounts don't add up.
- *b. Uncapped safe amounts, plus "At most $Y per raid"* on the level row and the running raid. Honest and adds up. But it shows numbers
  bigger than any single payout, and it needs one more line on a small screen.
- *c. Like b, but with the bag picture:* uncapped safe amounts, and when the total reaches the cap the running raid shows "Bag full" (at
  $Y). It fits the "Bag size" wording, so the cap reads as part of the game and not as a hidden rule.
- **Recommendation: keep (a) for now, build (c) in M10.** The cap only matters for big bags near the unit limit. Put it on the "Put off"
  list for M10.

**2. When the chosen bag is cleared.** `open()` already clears it every time the sheet opens. The only difference is a sheet that stays
open through the whole hour of rest.
- *Clear when a raid starts (built):* matches decision C2, "the player picks every time".
- *Keep it while the sheet stays open:* saves one tap in a rare case, but it is a quiet preselection that goes against C2.
- **Recommendation: keep as built.**
