# M6a: One raid at a time, with a stake, then a rest (plan, for the user's approval)

## 1. Goal
The player's own raid changes from "raids in a row until the energy runs out" to **one raid, then a rest**. Every level costs 3 energy. An
optional stake of 2× or 3× costs 6 or 9 energy and pays 2× or 3× the loot. After a raid ends, a 1-hour rest starts. Energy keeps refilling
during the rest, and the rest also runs while the player is away. The loot is scaled so every level pays the same per energy. Levels then
differ only in how risky they are (safes and alarms), and stakes only in how much is at stake. Implements GDD §7 (costs) and §8.1-8.2 (the
M6 changes), and M6 notes 1, 5 and 6 of `docs/milestones/M5-review.md`. User decisions: `docs/STATUS.md`, "Resume here" (2026-12-14).
Numbers: `docs/milestones/M6-sim.md` §2. All numbers are rough and get tuned in M9.

M6a is the first part of M6 and stays on branch `m6-raids-defense`. It gets a **brief check**. The full check (qa-tester, exploit-hunter,
architect) runs once after M6b, before the merge.

## 2. Scope
**In:** costs 3/6/9, the stake, loot scaled per level, the rest, save version 9, view and failure reasons, events and analytics, the raid
sheet as designed in `docs/ui/raid-stake-and-rest.md`, simulator players on the new rules, and the GDD/STATUS updates.

**Out (M6b):** being raided, shields (also shields in safes), damage, repair, raid log, revenge, return-screen news.
M6a only leaves room for revenge: a `kind` field and a rest check that applies to the kind `"normal"` only (§3.3).
**Out (later):** the Turbo card's value and ad energy (M8) beyond what §3.6 says, missions (M7), tuning the refill, limit, payout
and rest (M9), polish and art (M10).

## 3. Design

### 3.1 Content (`src/content/constants.ts`, `types.ts`)
- `raids.levels[*].energy = 3` for all three. **Level ids stay** `safe`, `bold`, `reckless`.
- The loot is scaled **in the safes' units**, so `raid.unit` keeps its meaning (one minute of normal income, at most 0.25% of the goal):
  - Safe: 6 × **7.5U**, 3 empty (×3)
  - Bold: 3 × **10.5U**, 3 × **4.5U**, 1 × **+3 energy**, 1 empty, 1 alarm (×1.5; the energy safe too, see Open decision C)
  - Reckless: unchanged (2 × 25U, 3 × 8U, 2 × 3U, 2 alarms)
  
  So with good play every level pays 15U per plain raid, or 5U per energy. Open v8 raids keep their frozen safes and finish on the old
  terms without any special code.
- New: `raids.stakes: readonly number[] = [1, 2, 3]` (a stake of s costs `s × level.energy` and multiplies all loot by s).
  `raids.restSeconds = 3600`.
- New: `saveLimits.maxRaidStake = 3` (a loaded stake must be a whole number in `[1, maxRaidStake]`, so that a raid stays valid
  even if an update removes a stake from `raids.stakes`. This works like `maxRaidSafes`).
- The "minimum energy" is the cheapest level's plain cost (3). It isn't a separate number.

### 3.2 State and save (`src/core/state.ts`, `save.ts`)
- `RaidState` gets `stake: number` and `kind: RaidKind`, with `type RaidKind = "normal"` (M6b adds `"revenge"`). `unit` stays the
  **plain** unit. It is never multiplied before it is stored.
- `GameState.raidRestSeconds: number`: game seconds until the next normal raid may start. 0 means no rest.
- `PRESTIGE_RULES`: `raidRestSeconds: "kept"` (Open decision E). `createInitialState`: 0.
- `SAVE_VERSION = 9` (Open decision A). Migration 8 → 9: `raid` (if open) gets `stake: 1, kind: "normal"`, and `raidRestSeconds: 0`.
- `validate`: `raid.stake` must be a number and `raid.kind` a string. `raidRestSeconds` must be a number.
- `normalizeRaid`: drop the raid (null) if `stake` isn't a whole number in `[1, saveLimits.maxRaidStake]` or `kind` is unknown. The unit
  clamp stays as it is and still applies to the **plain** unit, which is the point of M5 note 1.
- `normalizeRaidRest` (in `raid.ts`): clamp to `[0, content.raids.restSeconds]`, and 0 before the raids' era.

### 3.3 Rules (`src/core/raid.ts`, `production.ts`)
- **One place for the multiplier:** `lootFactor(raid: Pick<RaidState, "stake" | "kind">): number` returns `stake` (M6b multiplies the
  revenge bonus in here). It is used by one helper, `safeLoot(safe, raid): { coins, energy }` (coins = units × unit × factor,
  energy = energy × factor). `lootOf`, `runningView`, `raidContents`, `endRaid` and the level view all go through `safeLoot`. No other
  code multiplies by the stake.
- `startRaid(state, levelId, stake = 1, content = CONTENT)`. The new parameter comes before `content`, and TypeScript flags every
  caller that has to change. Checks, in order: era (`raidsLocked`), open raid (`raidRunning`), level (`unknownId`), stake in
  `content.raids.stakes` (new: `unknownStake`), rest > 0 (new: `raidResting`), energy < `level.energy × stake` (`notEnoughEnergy`).
  It pays `level.energy × stake` and stores `stake` and `kind: "normal"`.
- `endRaid` (stopped, finished or alarm) sets `raidRestSeconds = content.raids.restSeconds` (Open decision D).
- `advanceGameTime` counts `raidRestSeconds` down to 0 in both play and away time, the same way as `flyOn`. It uses the same small
  noise limit, so one long step and many short steps give the same result.
- The energy refill doesn't change and keeps running during the rest.
- **Hook for M6b:** the rest check in `startRaid` applies to `kind === "normal"`. Revenge (M6b) won't wait for the rest. Whether a
  revenge raid starts a rest is decided in M6b (recommendation: no).

### 3.4 View (`raid.ts`)
- `RaidsView` gets `rest: { secondsLeft: number } | null` and `minEnergy: number`.
- `RaidLevelView.energy` stays the plain cost. New: `stakes: { stake, energy, canStart, safes: { safe, coins, energy, count }[] }[]`,
  with the amounts already multiplied (through `safeLoot`). The screen never multiplies. `canStart` is false during the rest.
- `RunningRaidView` gets `stake` and `kind`. Its `coins` and `energy` already include the stake. The alarm chance doesn't change.

### 3.5 Events and analytics (`events.ts`, `analytics.ts`)
- `raidStarted` and `raidEnded` carry `stake` and `kind`. `raidStarted.energy` is the energy actually paid.
- The analytics events `raid_started` and `raid_ended` get `stake` (and `kind`). The highlight replay (`raidLayout`) doesn't change.

### 3.6 Neighbours: settled here, or left to later milestones
- **Turbo energy card** (M5b): it stays +1, works during the rest, can still go above 10 (up to 50), and never shortens the rest.
  A raid now needs 3, so +1 is worth less (Open decision F, M9).
- **Ad energy (M8):** an ad never skips or shortens the rest. GDD §12.1's "Out of energy: +3" is offered only when energy < 3 and no
  rest runs. This is a note for the M8 plan; nothing is built now.
- **Missions (M7):** a raid mission may not ask for several raids in one visit or in a row (at most 1 per hour is possible).
  It counts over the day, at most 2 raids a day, and "a raid with a stake" is allowed. This is a note for the M7 plan.
- **Long visits get less to do** (a 2-hour session has 2 raids instead of up to 10). Accepted for M6a. The capsule and the M7 missions
  are the places to fill it. It goes on the "Put off" list for M7/M9, together with the user's idea that energy numbers might make the
  rest unnecessary (M9).
- **Revenge doesn't wait for the rest:** this is M6b's job, and the hook is in §3.3.

### 3.7 Screens (`src/game/ui/RaidFlow.ts` and nearby)
The ui-designer owns the layout in `docs/ui/raid-stake-and-rest.md`. Build it from that file. The screens must show:
1. For each level: the plain cost (3), the stake choice (1×, 2×, 3×) with each stake's energy, and what the safes pay **at the chosen
   stake** (from `stakes[].safes`). Stakes the energy can't pay for are shown as unavailable, with the energy that is missing.
2. With less than the minimum energy, it says so and shows the time to the next energy.
3. During the rest: that a rest is running and how long is left (a live countdown), that energy keeps refilling, and that no raid can
   start. The RAID button doesn't show the "energy full" badge as a call to act while the rest runs (how it looks: UI file).
4. A running raid and the result show the stake (e.g. "3× stake"). The loot so far already includes it.
5. Nothing new may hint at what's in a closed safe (M5b acceptance criterion 2 still holds).

### 3.8 Simulator (`src/sim/`)
- The default players play the new rules, because the rules now sit in core. Remove the `ownRaids` study option and the code behind it
  (`stakedContent`, `restEndsAt`, `raidContent` in `simulate.ts`, the own-raid half of `m6study.ts` and its tests). Their results stay
  on record in `M6-sim.md`. Keep `incoming` for M6b.
- New raid trait `stake: "plain" | "biggest"`, and every preset uses `"biggest"`, as in the study: the biggest stake the energy pays
  for. `wantsRaid` asks `getRaids(...).levels[].stakes[].canStart`. `spends: "whenFull"` now means "one raid once energy is full", and
  the "spend it all in this visit" flag goes. `lateInEra` stays.
- Fast mode's wait also stops at the end of the rest (the study's code becomes the default path).
- `RecordedAction` raid start becomes `{ start: levelId, stake }`. Update the replay in `simulate.test.ts`.
- `stopsRaid` doesn't change (the stake scales everything equally). Check that it reads the new safe units from the content.

## 4. Steps (one implementer, in order, commit after each)
1. **Content:** costs 3, scaled safes, `stakes`, `restSeconds`, `maxRaidStake`. Content test: each level pays 5U per energy with good
   play (exact computation, as in M5a §3.2).
2. **State and save:** `stake`, `kind`, `raidRestSeconds`, `PRESTIGE_RULES`, save version 9 with the migration, `validate`,
   `normalizeRaid`, `normalizeRaidRest`. Tests: a v8 save with an open raid at every point (0, 1, 2 safes opened) loads and pays exactly
   what v8 would have paid. Tampered stake, kind or rest gets dropped or clamped. Save round trip.
3. **Rules:** `lootFactor`/`safeLoot`, `startRaid` with stake and rest, the rest in `endRaid` and `advanceGameTime`. Unit tests for
   each acceptance criterion in §5 that core can test.
4. **View, events, analytics:** `rest`, `minEnergy`, `stakes[]`, `RunningRaidView.stake`, event fields. Tests.
5. **Simulator:** §3.8. `npm run sim -- --compare` for the Workshop and one later era. Short run until Galaxy, and the
   `activeSavesEnergy` type.
6. **Screens** from `docs/ui/raid-stake-and-rest.md`, checked in a headless browser at 320×568, 360×640 and 390×844.
7. **Docs:** GDD §7 and §8 (costs, stakes, rest, the new safes table), STATUS "Put off" (the items in §3.6 and §6), and an "As built"
   section here.

Then: checkpoint commit, a short `balance-designer` simulator check (serious problems only), the brief checks (§5.2), fixes, and a short
architect review. Nothing is merged until M6b and the full M6 check are done.

## 5. Acceptance criteria

### 5.1 Criteria
1. Every level costs 3 energy plain, 6 at 2× and 9 at 3×. A stake that isn't offered fails with `unknownStake`. With less energy than
   the stake's cost, it fails with `notEnoughEnergy` and nothing changes.
2. With good play each level pays 5U per energy (exact, content test). A 2× or 3× stake pays exactly 2× or 3× the plain raid for the
   same seed and picks: coins and energy safe both.
3. The amounts that `getRaids` shows for a level and stake are exactly what the opened safes pay.
4. After any end (stop, finish, alarm), a normal raid can't start for 3600 s of game time (`raidResting`). At 3600 s it can. Energy
   refills during the rest exactly as without it.
5. The rest runs out the same way in one long step, in many short steps, while playing and while away (`returnFromAway`, both
   short and deposit absences).
6. A save with an open raid at any point of it, with any stake, reloads to the same raid, the same stake and the same payout. A raid
   whose unit is at the limit (0.25% of the goal), with a 3× stake and reloaded in the middle, still pays 3× the capped unit (M5 note 1).
7. Version 8 saves load: an open v8 raid keeps its safes, stake 1, and pays what it paid under v8. A rest starts when it ends.
   Level ids are unchanged.
8. Edited saves: a stake of 0, 4, 2.5, "x" or a missing stake, or an unknown kind, loads without the raid. A rest below 0 or above
   3600 is clamped. Money stays finite.
9. An era change keeps the rest (or follows Open decision E). No era change happens while a raid is open, as before.
10. The Turbo energy card still gives +1 during the rest and never changes the rest.
11. The screen shows the stake choice with costs and amounts, unavailable stakes, too little energy, and the rest countdown as
    described in §3.7. Nothing is cut off at the three sizes, and there are no console errors.
12. Simulator: the default players never start a raid during a rest or with too little energy (a broken rule otherwise). No serious
    problem S1-S4 until Galaxy. `--compare` passes in the Workshop and one later era. Raids' share of income is roughly the study's
    "rest 1h, stakes" column (Active about 6%, Optimizer about 9%). This is reported, not tuned. Saving energy for the end of an era is
    at most 5% faster than using it.

### 5.2 Brief check for M6a
- `npm test`, `npm run typecheck`, `npm run build`, `npm run build:test`.
- `qa-tester`, short: core criteria 1-10 as `m6a.qa.test.ts`, plus about 10 minutes of play in a Workshop test save (plain, 2× and 3×
  raids, an alarm, a reload in the middle of a 3× raid, the rest countdown, an energy card during the rest, a v8 save with an open raid).
- `architect`: a short review of the diff against this plan.
- Waits for the full M6 check: exploit-hunter (stake and rest tampering, clock), and the UI check beyond "broken or confusing".

## 6. Risks
- **The biggest win per raid triples.** At the unit cap, a 3× Reckless raid can pay up to 174U (about 43% of the era goal) in the rare
  best case, while the average is 45U. Today three Reckless raids in a row can already reach the same, so nothing is new, but it shows
  more in a single raid. The exploit-hunter looks at it in the full M6 check.
- **A loss also triples:** a 3× alarm costs 9 energy. This needs a playtest (`M6-sim.md`, "Needs a human playtest").
- Raids' share of income stays 2-10% (the aim is 10-25%). This is known and waits for M9.
- If `docs/ui/raid-stake-and-rest.md` isn't ready at step 6, steps 1-5 still go ahead, and step 6 waits.

## 7. Open decisions (the user decides)

**A. Save version: M6a takes 9 alone, or M6a and M6b share 9**
- *M6a = 9, M6b = 10:* each part has a clean migration and the rule "every format change bumps the version" holds. Saves made while
  testing M6a (the qa-tester's, the user's, if they try the branch) load in M6b through a normal migration. Con: two short migrations
  instead of one, and players skip from 8 to 10 in one load (the chain already handles that).
- *Shared 9:* one bump for one merge. Con: M6b changes the v9 format after saves of it exist. Any M6a test save then fails to load in
  M6b ("corrupt", or a backup is used), and it breaks the rule above.
- **Recommendation: separate versions (9 for M6a, 10 for M6b).** Version numbers cost nothing, and saves from testing stay safe.

**B. Simulator stake choice:** every preset takes the biggest stake (as in the study), or some types (Casual, Slow) stay plain.
Biggest makes the results comparable with `M6-sim.md`, but it may overstate raids for careful players. **Recommendation: biggest for
all now, and per-type choices in M9.**

**C. Bold's energy safe at the new price:** +3 (the ×1.5 scaling, so Bold pays exactly 5U per energy) or +2 (as the study assumed;
Bold pays a bit less). In both cases a stake multiplies it (+6 or +9 at 3×), because otherwise staked Bold raids pay less per energy.
With one raid per visit, energy is worth less than 5U anyway. **Recommendation: +3, multiplied by the stake.** M9 tunes it.

**D. When the rest starts:** when the raid ends (stop, finish or alarm), or when it starts. *At the end:* a raid left open for an hour
doesn't use up the rest. *At the start:* a raid left open lets the player raid again right after finishing it. **Recommendation: when it
ends, after every outcome, alarm included.**

**E. The rest at an era change:** kept or reset. *Kept:* simplest, and no trick of "raid, change era, raid again" (rare anyway).
*Reset:* a small gift at the era change. **Recommendation: kept.**

**F. The Turbo energy card during the rest:** keep +1 (it still helps the next raid), make it +3 (one plain raid), or let it shorten
the rest. Shortening the rest undoes the reason for having one. **Recommendation: keep +1 in M6a, and look at +3 in M9 with all the
energy sources.**

**G. Ad energy (M8) and the rest:** no ad ever skips the rest, or an ad may skip it once a day. Skipping would give more raids per
visit, which the user just ruled out. **Recommendation: never skip.** It is recorded for the M8 plan.

## 8. Decisions by the user (2026-12-14) — these override anything above
The plan is **approved** with these decisions. Numbers are rough and tuned in M9.
- **A-G:** as recommended in §7 (save version 9 for M6a, 10 for M6b; simulated players take the biggest stake; Bold's energy safe +3, multiplied
  by the stake; the rest starts when the raid ends, after every outcome; the rest keeps running through an era change; Turbo energy card stays +1;
  ad energy in M8 never skips the rest).
- **H, a cap on one raid's loot (new rule):** 43% of an era's goal from one raid is too much. **The coins one raid can bring home are capped at 15% of
  the current era goal** (a content constant, rough). Apply it in core, in the one place that multiplies the stake, so the view, `raidContents`, `endRaid`
  and a reload all agree; the screens never show more than can be paid. Energy loot is not capped. Test: a 3× Reckless raid at the unit limit, reloaded halfway.
- **C1-C8 (screens):** as recommended in `docs/ui/raid-stake-and-rest.md`, except:
  - **C2: nothing is preselected.** The player picks the bag size themselves every time the sheet opens; the RAID buttons stay unavailable ("Pick a bag")
    until a size is picked. Because the player chooses, **there is no confirmation (C3)**.
  - **C4: the word is "Bag size", never "stake"** on screen: "Small bag ×1", "Big bag ×2", "Huge bag ×3" (shortened labels are fine where space is
    tight, keeping the ×1/×2/×3). No betting words anywhere ("stake", "bet", "gamble", "double or nothing"). Code and save field names may stay `stake`.

## 9. As built (2026-12-14, implementer)

Steps 1-7 as planned, one commit each on `m6-raids-defense`. §8 (the user's decisions) is built: the loot cap of 15% of the era goal, nothing
preselected, "Bag size" on screen.

**Different from the plan, or added**
- **Loot cap (decision H):** one helper, `safeLoot(safes, raid, maxCoins)` in `raid.ts`, multiplies by `lootFactor` and caps the coins; the view,
  `raidContents`, `endRaid` and a reload all go through it. `raidLootCap(state)` = era goal × `raids.lootMaxGoalShare` (new content constant, 0.15).
  `raidContents(raid, maxCoins)` takes the cap, and `RunningRaidView.maxCoins` carries it to the screen. A single safe's shown amount is capped too, so
  no number on screen is more than can be paid. A plain raid never reaches the cap (best 58U = 14.5%), so v8 raids pay exactly what they paid.
- **Validation (§3.2 against AC 8):** a stake that isn't a number, or a missing one, or a kind that isn't a string, drops only the raid (it is read as
  NaN / "" and `normalizeRaid` drops it), as AC 8 asks; the plan's "must be a number" would have refused the whole save. `raidRestSeconds` that isn't a
  number still refuses the save, like every other number.
- **View additions** (for the screens, `docs/ui/raid-stake-and-rest.md` §8): `rest` also has `length` and `energyAtEnd`; each `RaidStakeView` has
  `secondsToEnergy` (0, the refill time, or null), from a new `secondsUntilEnergy` in `energy.ts`. `RaidLevelView.safes` are the plain bag's.
- **Events:** `raidEnded.units` stays the plain units (without bag size or cap); `coins` and `energy` are what was paid. Analytics `raid_started` also has
  `energy` (paid).
- **Simulator:** a start that core refuses is recorded as a broken rule instead of stopping the run. `--m6-study own` is gone (`all` and `incoming`
  now run the same). The study's per-era counters `raids` and `energyWasted` stay.
- **Screens:** the bag sizes' costs come from the first level (all levels cost the same). A chosen bag that can no longer be paid for falls back to
  *none* (not ×1, since nothing is preselected), and the choice is cleared when a raid starts, so after the rest the player picks again. Before a pick the
  RAID buttons read "Pick a bag" and a tap says "Pick a bag size first." The bag names are the full ones, fitted to the button. The end page's rest line
  reads "Lying low for 1h." `raidBadge` is replaced by `raidButtonTexts` (the five button states of §7 of the UI file). New sound hook `sfx.restOver`.
- **Left for M10 (polish):** amounts that tick to the new size, the note's cross-fade and alarm lamp icon, the chosen bag's pressed-down face, the Zz art,
  the panel's collapse. Listed in `docs/STATUS.md`.
- **Checkers' tests updated** to the new rules (costs 3, scaled safes, the rest between raids, save version 9, the new `startRaid` and `raidContents`
  parameters): `m1/m2/m3/m4a/m5a/m5b.qa.test.ts`, `raid.exploit.test.ts` (core and game), `game/m5a.qa.test.ts`. The M5b checksum of AC 1 now
  runs on a copy of the M5a levels, so it still proves that the code pays as in M5a.
- **Not checked in a browser** (the implementer doesn't use one): the layout at 320×568, 360×640 and 390×844 and the console are for the qa-tester.

**Numbers check** (step 5, seed 1): `--compare` passes in the Garage, the Workshop and Orbit. Until Galaxy, 100 players per type: no serious problem,
no broken rule. Raids' share of income: Active 5.9%, Optimizer 9.2%, Impulsive 7.4%, Casual 2.9%, Slow 3.2%, Idle 3.4% (the study's "rest 1h, stakes":
about 6% and 9%). Saving energy for the end of an era is 2.7% *slower* than using it (limit: at most 5% faster).

**Open questions (for the user; simplest safe option built)**
- A capped safe on screen: at the cap, two jackpots of a Huge bag show the same amount each, and the level row's "2 × $X" adds up to more than one raid
  can bring home. Built: each amount capped. Alternative: show the amounts uncapped with a line "At most $Y per raid". Decide in M9/M10.
- Clearing the chosen bag when a raid starts (built) or keeping it while the sheet stays open through the rest.

**Fixes after the brief check (2026-12-15)**
- An opened energy safe now carries its energy with the bag size: `raidContents` and `RunningRaidView.safes` give `{ safe, coins, energy }` (new type
  `OpenedSafe`, both from `safeLoot`), and `safeText` shows that `energy`, so a Huge bag's energy safe reads "+9 energy" (was the plain "+3").
- "Not enough energy" uses the bag's energy from the view (`stakes[].energy`) instead of multiplying on screen (review finding 5).
- The line under the bags for ×2/×3 reads "×2 loot for 6 energy. Where there is an alarm, it takes it all." (red), and just "×2 loot for 6 energy."
  (not red) when no level on the list has an alarm. The rows with an alarm still say "Alarm in N of M safes: you lose it all"; the rows without one say
  "No alarm". So the risk is still stated before the RAID tap wherever there is an alarm.

**"Bag full!" (user, 2026-12-15)**
- Rule in core: `RunningRaidView.bagFull` is true once the raid's coins (with the bag size) have reached `raidLootCap` (at least one safe opened).
  `openSafe` then fails with the new `bagFull` and changes nothing; `stopRaid` still pays the cap. It is worked out from the saved raid each time, so it
  holds after a reload and for raids from older saves already at the cap. If the cap's number changes (M9) nothing else changes; without a cap
  (`raidLootCap` = Infinity) the bag never fills.
- **Energy safes left closed are given up:** e.g. Bold ×3 at the unit limit fills after two 10.5U safes, and its +9 energy safe can't be opened any more.
  A Small bag never fills (best 58U = 14.5%); a Huge bag can fill at Bold and Reckless, a Big bag at Reckless.
- Plain screen: the alarm line reads "Bag full! Take the loot and go." (not red), the subtitle "Your bag can't hold any more", only the stop button
  ("Stop and keep $X") is offered, and the closed safes are faded and can't be tapped. Art and animation wait for M10.
- The simulator's players stop when the bag is full (before, they would have opened on). Checkers' tests updated to the rule:
  `m6a.qa.test.ts` (decision H: the second jackpot and the 8U are now refused, stop pays the cap) and `raid.exploit.test.ts` (damaged saves: a full bag
  is taken home).
