# M4a: Six eras, the era change, Blueprints and the goal button

Status: **done, merged into `main` on 2026-12-12.** Approved by the user on 2026-12-10 (decisions in §12). Final review: [M4a-review.md](M4a-review.md).
Inputs: [M4-numbers.md](M4-numbers.md) (numbers), [era-change.md](../ui/era-change.md) (screens, Part A), [M3-review.md](M3-review.md) §M4.
**Where those two documents disagree with each other or with this plan, this plan wins** (§3). The user approved the plan; the recommendations
marked [D1]-[D6] are settled in §12. **Rough numbers until M9** (user decision, `CLAUDE.md` "How deep to check"): the numbers are used as proposed, and only serious problems are fixed (§7). **[D1]-[D6]** marks everything that changes if the user decides otherwise.

## 1. Goal

A player who can pay "Move to the Workshop" moves there with one button, gets Blueprints (+5% income each, forever), takes some money along, and goes on
through Factory, Launch Pad, Orbit and Galaxy, which can be repeated forever. The goal strip always shows the next thing, also at the end of an era.
The simulator plays all six eras, so serious problems show up now and M9 can do the fine tuning.

GDD: §4, §4.1-4.3, §5, §6 (cap prices), §14, §15 (M4), and the M4 items in `STATUS.md`.

## 2. Scope

**In scope**
- Content for 6 eras with 3 lines each **[D1]**; pay bonuses at high levels **[D4]**; deposit caps that open era by era.
- One core action for the era change, its preview, Blueprints **[D2]**, moved money **[D3]**, repeated Galaxy runs.
- `SAVE_VERSION` 4 with a migration. Money clamped so it can never become infinite. Letters K, M, B, T, aa, ab, …
- Goal strip with the era goal, moving screen, move animation, era button, "Your journey", locked deposit levels, era colors, placeholder vehicles.
- Income of lines without a mechanic ("by hand"), waiting times that include it, "+$X/s" on level buttons of automated lines.
- Simulator for 6 eras, fast against exact per era, 90 days with repeated Galaxy runs. One short check of the numbers, no tuning loop.

**Out of scope**
- Tuning eras 2-6, near misses, sensitivity runs, pacing guidelines for eras 2-6 as pass conditions: M9. UI polish: M10.
- M4b: hint, rush order, Turbo meter, discount, timed effects. M4a doesn't build fields or hooks for them; M4b gets its own save version.
- Raids, ads, purchases, login rewards. Any era's own feature **[D6]**: M4a only shows which deposit level is new in an era.
- More than 3 lines per era, scrolling cards, a big-number format, the "Scientific numbers" setting (M10), final art and sound (M10).
- **Highlight log** (GDD §15.1, "M4-M5"): moves to M5. Nothing reads it before director mode, and an era change has no randomness to replay.
- The row "Get the 3h deposit first, it moves too" (era-change.md §3.3): dropped. A skipped level stays open and is nearly free in the next era.
- A saved "hints already shown" list (era-change.md §9.2): not needed (§5.5).

**What M4a already does for M4b:** purchases of every era go through `purchaseOptions` and one price function each, "meaningful purchase" stays one function in the simulator
(M4b moves it to core), the preview and the goal's waiting time use one income value from core, and screen code gets a place outside the scene.

## 3. Conflicts between the two proposals, and checks against the code

| # | Conflict or claim | Resolution |
|---|---|---|
| 1 | **Price scale.** Screens assume ×500 per era, numbers use "first upgrade ≈ 1/3,000 of the goal just bought" | The numbers' scale. All sample amounts in era-change.md are examples only |
| 2 | **First letters.** Screens: Launch Pad or Orbit. Numbers: Factory | **Factory** (a Shop item costs $4aa). Highest money in 90 days about 3e43-3e46, so "aj" or "ak". The screens' worst case "$99.9am" still covers it |
| 3 | **Money limit.** Screens use $2M as an example, numbers 1% = $150K after the Garage | 1% as the working value **[D3]**. Limit = `carryShare × base goal price of the era before the new one`. That one formula also gives Galaxy → Galaxy the Orbit-based limit the numbers ask for, without a special case |
| 4 | **Second line.** Screens: the limit should pay the first mechanic, not the second line. Numbers: it can pay the Pickup ($75K) instead. The same is true in Orbit ($2.6e24 against a limit of $3e24) | The numbers stay. In both eras the limit pays the first mechanic with its levels **or** the second line, never both, so the start stays calm. The screens' wish goes to M9 |
| 5 | **"At least 5 Blueprints"** is promised by both. With the plain formula it can fail: moved money isn't "earned in this run", so earned can be just under the goal price and `floor` gives 4. An old v1 save has earned 0 | The formula uses `max(1, earned / goal)`. Test in AC 6 |
| 6 | **Waiting text** ("Time to go!" / "far off" after a 15-minute limit) needs an extra balance number | Two texts only: "All Garage Blueprints earned. Time to go!" at the highest number, otherwise "Next Blueprint in about 3h 10m. Or go now!" with the real time. Honest only with a highest number **[D2]** |
| 7 | **Bonus levels.** Numbers add "pay ×2" at level 75 and up; the screens only know "Speed ×2" | One list of milestones with a kind. The card says "Pay ×2 at Lv 75", the banner "PAY ×2!" **[D4]** |
| 8 | **Paying the goal:** coins only, or also from the deposit? Open in the screens, not mentioned in the numbers | **Coins only,** as every other price. The deposit is one tap away, and it counts fully for Blueprints and the moved money |
| 9 | **What is new in an era** | Only the deposit level in M4a (4h Workshop, 5h Factory, 6h Launch Pad, 8h Orbit). Galaxy: "The last stop. Or is it?" |

**Checked in the code or by running it**
- `roundPrice` changes 10 of the proposed prices by the last binary digit (9.8e33 becomes 9.799999999999999e33), so the test "prices in the files are what players pay" would fail. Fix in step 1.
  `formatMoney` and `roundPrice` agree on 200,000 random amounts up to 1e300.
- **An independent run confirms the numbers' main claims:** Workshop and Orbit played alone in the real M3 simulator, 60 players per type, without the new milestones. Workshop Casual 28.5 h (their chain: 26-32 h).
  Orbit Casual 5.9 days with 57% empty visits, and the median Impulsive player wasn't finished after 7 days. So the "wall without extra milestones" is real.
- `payGain` in `view.ts` multiplies the pay of one level. A pay milestone would make the level button wrong; it must compare before and after (step 4).
- `feedbackFromChanges` in `GarageScene` compares lines by position, and `LineCard` has delayed calls on its own texts. Swapping cards in place would show false effects or crash on destroyed texts. §5.4 avoids both.
- `toAnalytics` sends `first_mechanic` whenever a run hires its first mechanic. It must be limited to the Garage.

## 4. Core and content

### 4.1 Content (`src/content/`)
New files `workshop.ts`, `factory.ts`, `launchPad.ts`, `orbit.ts`, `galaxy.ts` next to `garage.ts`, same form; `index.ts` lists them in order.
```ts
interface EraDef {
  // as today, plus the words for sentences on screen:
  phrase: { the: string; in: string };            // "the Workshop", "in the Workshop" / "Orbit", "in Orbit"
  goal: { name: string; cost: number };           // Galaxy: "Jump to Galaxy"; the view adds the run number
}
type Milestone = { level: number; stat: "speed" | "pay"; multiplier: number };   // replaces speedMilestones + milestoneSpeedMultiplier
interface Content {
  lines: { mechanicLevel: number; milestones: Milestone[] };                      // ascending levels
  deposit: { capLevels: { hours: number; cost: number; era: string }[] };         // era id from which it can be bought
  prestige: {
    incomePerBlueprint: number;        // 0.05
    blueprintsAtGoal: number;          // 5: the guaranteed minimum
    blueprintPower: number;            // 0.5                                      [D2]
    maxPerChange: number | null;       // 10; the last era never has a limit       [D2]
    carryShare: number;                // 0.01                                     [D3]
    repeatGoalGrowth: number;          // 0.15 of the first goal per finished run of the last era
  };
  saveLimits: { …; maxBlueprints: number };       // 1e6, so an edited save can't overflow
}
```
- First values: M4-numbers.md §3, §4, §5 and §7 exactly as they are. Garage numbers stay. Shop items get short English names; descriptions follow today's pattern ("Bus pay ×2").
- **Line and Shop ids are unique over all eras** (analytics uses them alone).
- `fixture.ts`: the Garage numbers stay frozen; it takes the new shape (same 5 speed milestones, caps open in the Garage) plus two tiny eras, so core tests don't depend on tuning. The last one is the repeatable one.

### 4.2 State and save (`state.ts`, `save.ts`)
```ts
interface GameState { …; blueprints: number; /** Finished runs of the last era (0 in "Galaxy", 1 in "Galaxy 2"). */ lastEraRuns: number }
export function freshLines(eraIndex: number, content?: Content): Record<LineId, LineState>;   // used by createInitialState, startEra, normalize
/** A new run: everything PRESTIGE_RULES calls "reset" starts over, the rest is kept. */
export function startEra(state: GameState, next: { eraIndex: number; lastEraRuns: number; blueprints: number; coins: number }, content?: Content): GameState;
```
- Both fields are "kept" in `PRESTIGE_RULES` (the era change sets them). `startEra` keeps or resets **from that table**, and a test changes every field and checks the result, so a later field can't be forgotten.
- `SAVE_VERSION` 4. Migration 3 → 4 adds `blueprints: 0`, `lastEraRuns: 0`. `validate` reads both, `normalize` floors and clamps them, and sets `lastEraRuns` to 0 outside the last era. `normalize` builds missing lines for the save's own era.
- **Old saves (v1-v3)** all load into the Garage with coins, levels and deposit as they were. Many are far too rich for today's prices. No special rule: with D2 and D3 the most they can gain is 10 Blueprints and $150K.
  Deposit levels bought earlier than the new era lock allows stay owned. An older game version opening a v4 save shows the existing "Please update" message.
- `addEarnings(state, earned, content)` and the deposit clamp at `saveLimits.maxCoins`. Infinite money would stop saving.
- Cleanup: remove `shiftGameTime` (only tests use it).

### 4.3 Era change (`src/core/eraChange.ts`, new)
```ts
export interface EraChangePreview {
  canChange: boolean; cost: number; missingCoins: number; etaSeconds: number | null;
  from: EraRef; to: EraRef;                         // { index, id, run }, run = 1, 2, 3 … (always 1 before the last era)
  blueprints: number; minBlueprints: number; maxBlueprints: number | null;
  blueprintsAfter: number; bonusBefore: number; bonusAfter: number;     // 0.3 = +30%
  nextBlueprintSeconds: number | null;              // at the current income; null at the highest number or without income
  leftover: number; carryLimit: number; carried: number;                // after paying; coins + deposit
}
export function previewEraChange(state: GameState, content?: Content): EraChangePreview;
export function changeEra(state: GameState, content?: Content): ActionResult;
```
One private function calculates the result; both use it. Rules:
1. Fails with the normal `cannotPay` reasons when **coins** don't cover `eraGoalCost`. Nothing else is required (Shop items and levels don't matter).
2. Earned = `coinsEarnedThisRun` + uncollected deposit. Blueprints = `floor(blueprintsAtGoal × max(1, earned / cost) ^ blueprintPower)`, limited by `maxPerChange` except in the last era, and by `maxBlueprints` in total.
3. Leftover = coins + deposit − cost. `carried = min(leftover, carryLimit)`. The same result whether the deposit was collected before or not.
4. `startEra` with the carried coins. They don't go through `addEarnings`: they were already counted in the old run.
5. From the last era: same era again, `lastEraRuns + 1`.

Other changes:
- `eraGoalCost`: in the last era `roundPrice(cost × (1 + repeatGoalGrowth × lastEraRuns))`. Its input type widens to include `lastEraRuns`.
- `activeModifiers` adds one "all lines pay" modifier for Blueprints: `1 + incomePerBlueprint × blueprints`. Pay milestones go into `payMultiplier`, speed milestones stay in `speedMultiplier`.
  So taps, deposit, screen and simulator all use the same pay.
- `buyDepositCap` fails with `"eraLocked"`; `purchaseOptions` leaves a locked cap out.
- Event `eraChanged { from, to, cost, earned, blueprints, blueprintsAfter, carried, leftBehind }`. Analytics `era_changed` (`era`, `run`, `blueprints`, `game_minutes`); `first_mechanic` only in the Garage.
- The era change is **not** in `purchaseOptions`: a simulated "mistake" must never change era.

### 4.4 What the screen reads (`view.ts`, `production.ts`)
- `getGoal` order: next locked line; **era goal if affordable**; cheapest available Shop item below the goal price; era goal. Kind `"none"` disappears.
- `GarageView` gains `era` (index, count, name, phrases, run), `blueprints`, `incomeBonus`, `handIncomePerSecond`. The moving screen calls `previewEraChange` directly while it is open, not every frame otherwise.
- `handIncomePerSecond(state)`: pay ÷ repair time of unlocked lines without a mechanic, as if kept running. Waiting times use both incomes. Deposit values keep using automated income only.
- `LineView`: `nextMilestone: Milestone | null`, `incomeGain` (automated lines), and `payGain` as a real before/after difference, milestones included.
- `DepositView`: `nextCapOpensIn: string | null` ("in the Workshop"). While locked, `canUpgrade` is false and `nextCapCost` null.
- `format.ts`: named suffixes end at T; Blueprint counts; percentages up to +999%, then "×11".

## 5. Simulator and screens

### 5.1 Simulator: results per era (first, with unchanged Garage output)
- `RunMetrics.eras: EraMetrics[]`: today's goal, timeline, stall, visit, income and deposit values, measured from the start of that era, plus Blueprints gained, money carried, earned ÷ goal and the longest run of empty visits. From Galaxy 2 on only a short record per run is kept (length, visits, empty visits, Blueprints), so 90 days stay small.
- `"scooter"`, `"motorbike"` and `eras[0]` leave `targets.ts`, `compare.ts`, `run.ts`: line 2 and line 3 of the judged era.
- **Proof for this step:** `npm run sim` on seed 1 gives the same Garage tables as before.

### 5.2 Simulator: playing on
- `SimOptions.until`: `{ kind: "era"; era: string }` (default `garage`, as today) or `{ kind: "days" }`. `SimOptions.start?: { era: string; blueprints: number; coins: number }` starts in a later era through `startEra`. Later eras get their own limit of 30 days each (the Garage keeps 3 h active, 7 days).
- The player calls `changeEra` at the first look at which it is affordable. An era change ends a "one sitting" visit after at least 3 more minutes. The visit counts as worth it for the old era and as the first visit of the new one.
- New traits: `savesBetweenVisits` (chance to keep the money for a goal the next return will pay: Casual, Active, Idle 1; Impulsive 0.25; planners decide by value) and `waitsForReturn` (0; 1 = changes era one absence later).
- Two extra types, only played when named with `--preset`, outside the mix and the M3 Garage rules: `neverSaves` (*Active* without planning and saving) and `activeWaits` (*Active* with `waitsForReturn` 1).
- From the Workshop on, players buy up to 10 levels or to the next milestone in one step when that costs at most 10% of their coins. The Garage keeps single levels, so its tuned results stay.
- Fast mode: every era is played exactly until its first mechanic, but at most 10 minutes of active time.
- Accounting: coins + spent + left behind = earned + start coins.
- Commands: `--until galaxy`, `--era factory` (start there), `--blueprints <n>`, `--compare --era factory`, and `--save-eras <dir>`: one normal save file per era start, so testers and the user can look at
  any era without playing for days. The files have no wall-clock stamp, so loading one pays no absence.

### 5.3 Fast against exact, era by era
Players start at the beginning of the era (`start`), with 5 Blueprints per era before it plus 5, and the full carried money. 200 players per type, seeds as in M3.

| Value, per era and type | Allowed difference (first guess) |
|---|---|
| Era length, active: median / p10 and p90 | 3% / 6% |
| Era length, elapsed: median / p10 and p90 | 5% / 10% |
| First mechanic | identical, unless it came after the 10 exact minutes |
| Unlock of lines 2 and 3, median | 5% or 5 s |
| Share of visits without a purchase; share of income from taps | 2 points; 1 point |

The Garage keeps the M3 limits. Later eras are measured in returns, so one missed second can mean another visit. If a limit fails, fast mode is fixed; wider limits need the user.
A small version (Workshop and Orbit, 3 types, 40 players) runs in `npm test`.

### 5.4 Scene split and rebuild
- **`src/game/GameSession.ts`** (new, no Phaser, unit-tested): owns state, `SaveSlot`, clock and analytics. `start()`, `tick(seconds)`, `comeBack()`, `run(action, { save })`, `changeEra()`, `save()`, `reset()`. `changeEra` first checks `slot.changedOutside()`,
  then runs the core action and saves right away.
- **`src/game/ui/CoinFx.ts`**: flying coins and the collect burst. **`src/game/ui/EraMove.ts`**: the animation. `GarageScene` keeps wiring, input and rendering; target about 500 lines, although it gains the new screens.
- **Rebuild:** the session lives outside the scene. The animation's curtain (in the new era's color) covers the screen, then `this.scene.restart({ arrival })` builds everything new for the new era, and the curtain opens. Phaser removes all old cards,
  tweens, timers and listeners itself; "Reset save" already uses this path. The state is never reloaded from storage, so nothing is lost if saving fails. No `destroy()` code for a dozen components, and all colors are right at once.

### 5.5 Screens
As `era-change.md` §2-§8, with §3 of this plan applied. Defaults I chose, so the user doesn't have to: the strip opens the screen, one button confirms after a 600 ms pause (no holding); money that doesn't fit is shown openly; two-part income;
"+$X/s" on automated lines; "Your journey"; the moving van; "GALAXY 2".
- `theme.ts`: `ERA_LOOK` by era id, read when components are built; page edge through `document.body`. `lineArt.ts` (new): color and simple shape per line id. A test checks that every era and line has an entry.
- Buy amount back to ×1 after a move.
- **Two one-time messages without saved flags:** "Next: the Workshop! Tap GARAGE to see it." when the last Garage line is unlocked; the letters message when the run's earnings pass 1aa in the first era whose goal is that large.

## 6. Phases

One agent at a time until phase 5. Every phase ends with typecheck, all tests, build and a checkpoint commit. Sizes: lines of code / lines of tests, rough. Agents use their own `TMPDIR` in `.tmp/`.

**Phase 1, core and content on provisional numbers** (`implementer`, large: about 900 / 700)
1. `roundPrice` exact for large amounts (build the number from digits and exponent above 1e22); letters after T; clamps; `architecture.test.ts` also takes the line rules (cleanup 2), with named unit constants where ordinary numbers collide.
2. Milestone list in content, core, view and simulator. Garage behavior is unchanged below level 75.
3. Content types, six era files, `prestige`, era of each cap level, fixture, `content.test.ts` for all eras.
4. `freshLines`, `startEra`, save version 4. Blueprint bonus, `eraChange.ts`, goal order, cap lock, view fields, events, analytics.
→ The Garage in the browser plays as before; the strip's goal has no screen yet, so the era goal shows as plain text without a tap.

**Phase 2, simulator** (`implementer`, medium to large: about 550 / 350)
5. Results per era, unchanged output. → own commit
6. Playing on, traits, commands, saves per era. 7. Compare per era; the blocking checks of §7 and one table per era (lengths, visits, empty visits); speed; a small `eras.balance.test.ts` with the same blocking checks.

**Phase 3, one short check of the numbers** (`balance-designer`, small)
8. One run until Galaxy and one over 90 days on seed 1, plus the two extra types. Only a serious problem (§7) changes a number, with the smallest change that removes it, and one more run on seed 2 to confirm.
   A simulator fault goes back to the `implementer`. Results and near misses: a short section added to `M4-numbers.md`; near misses also in the report, for the "Put off" list. GDD §4-§6 and §14 get the decided rules and the rough numbers, marked "rough until M9".

**Phase 4, screens** (`implementer`, large: about 1,500 / 250)
9. `GameSession` and the split, nothing visible changes. → own commit, so a fault is easy to find
10. Era looks, placeholder vehicles, income line, level buttons, locked deposit levels.
11. Goal strip, moving screen, era change with scene rebuild. 12. Animation, era button, "Your journey", one-time messages.
→ **The whole game can be played from here on.**

**Phase 5, checks and fixes** (small to medium)
13. In parallel: `qa-tester` in full (all criteria, all six eras); `exploit-hunter` on the **era change and saves only** (double taps, second tab, clock and deposit around a move, edited and old saves);
    `ui-designer` only for what is **broken or confusing** (polish is noted for M10). No second balance check.
    Restart the dev server first; each checker uses the saves from `--save-eras`.
14. Fixes by one `implementer`, the `architect`'s final review, a playtest by the user (Garage to Factory, with a save file if wanted), STATUS with the "Put off" list, merge. Then the web host (STATUS).

If the milestone has to be cut: phases 1, 2 and 4 are needed together; "Your journey", "+$X/s" and the long animation can wait.

## 7. What blocks, and what is only reported

The Garage keeps its M3 targets and tests unchanged. For eras 2-6 **only serious problems block:**

| # | Serious problem | It blocks when |
|---|---|---|
| S1 | A player gets stuck | Any simulated player, `neverSaves` included, needs more than 30 days for one era, or more than 5% of a type leave an era's first visit without a mechanic |
| S2 | A trick pays | `activeWaits` finishes the first Galaxy more than 5% sooner than Active (median) **[D2]** |
| S3 | An era or its visits have nothing to do | In one era, more than 40% of a type's visits have no meaningful purchase, or 1 in 100 players has more than 6 such visits in a row |
| S4 | A broken rule | Money doesn't add up, isn't finite or goes above 1e100 in 90 days, a purchase is free, or a screen promise isn't kept |

- The limits are coarse on purpose. The proposal's own results are well inside them (at most 29% empty visits, 4 in a row, 0% for waiting).
- **Everything else is reported, not judged:** era lengths, visits per era, empty visits, Blueprints, highest money. E1-E17 of M4-numbers.md §9 are input for M9 and aren't built as targets now.
- The known misses (Active and Idle in the Workshop, Impulsive in Orbit) stay as they are: STATUS, "Put off", M9.
- If a serious problem can't be removed by changing a few numbers in eras 2-6, the user decides. Garage numbers, formulas and D1-D6 don't change.

## 8. Acceptance criteria

**Era change (fixture numbers)**
1. With exactly the goal price in coins `changeEra` succeeds; with $1 less it fails and nothing changes. Coins below the price plus a full deposit: fails; after collecting: succeeds.
2. After it: next era, first line level 1, the others locked, no mechanics, no Shop items, deposit empty, run earnings 0. Kept: cap level, taps, game time, clock stamps. Every field follows `PRESTIGE_RULES`.
3. For random reachable states, everything in `previewEraChange` equals what `changeEra` then gives, to the last digit. The input state is never changed.
4. The same state with the deposit collected or not gives the same Blueprints and the same coins.
5. Carried money never exceeds the limit and doesn't count in the new run's earnings. Leftover below the limit moves completely; $0 left gives $0.
6. Blueprints: earned = goal → 5; 4 times the goal → 10; 100 times → 10 in eras 1-5 and 50 in Galaxy. Never below 5, also for an old save with earned 0. **[D2]**
7. 6 Blueprints raise every line's pay, tap value and deposit income by exactly 30%, and no price.
8. Galaxy → "Galaxy 2": same era, count +1, goal 15% of the first goal higher, other prices unchanged, carry limit still 1% of the Orbit goal.

**Rules around it**
9. Buying level 75 doubles the line's pay, level 100 its speed; the level button's promised gain equals the real change. **[D4]**
10. The 4h deposit can't be bought in the Garage by any path, can be in the Workshop, and a skipped 3h can still be bought there. The green "+" never shows for a closed level.
11. The goal strip never shows "none": next line, affordable era goal, Shop item, era goal, in this order.
12. Analytics sends `era_changed` once per change and `first_mechanic` only once per player.

**Saves and large numbers**
13. v1, v2 and v3 saves load with money, levels, deposit and cap unchanged, 0 Blueprints. A v4 save with every field non-default, in each of the 6 eras, comes back identical.
14. Edited saves (Blueprints 1e300, `lastEraRuns` in the Garage, lines of another era) load clamped, and pay and money stay finite.
15. Money never goes above the clamp, and the state can always be saved. `999T` is followed by `1aa`; prices and labels agree up to 1e300; every fixed price in content equals `roundPrice` of itself.

**Simulator**
16. Step 5 leaves the Garage tables of seed 1 unchanged; after phase 2 all M3 Garage rules still pass.
17. Same arguments give the same output, for 1, 4 and 8 workers. The money adds up in every run, with left-behind money counted.
18. `--compare --era <each of 6>` holds every §5.3 limit for the six M3 types.
19. Speed on the development machine: default run at most 60 s (as M3); `--days 90 --mix standard --runs 200` at most 3 minutes, with the cost per player printed for M9. `npm test` stays under 45 s.
20. `--save-eras` files load in the game, each at the start of its era, without a "Welcome back" screen.

**Numbers (phase 3)**
21. None of S1-S4 on seed 1, and on seed 2 if a number was changed. Near misses are listed for M9 and fail nothing.
22. Eras 2-6 show exactly the numbers of M4-numbers.md, except changes made for a serious problem, each with its reason.
23. All M3 Garage targets and tests pass unchanged.
24. `eras.balance.test.ts` fails when an era gets far too long (checked once with the Orbit goal ×30).
25. GDD and `src/content/` show the same numbers.

**In the game**
26. Blueprints and money shown right before the tap are what the player has after it (within one frame of income).
27. Double and triple taps on the strip never change era. The confirm button does nothing in its first 600 ms. No other way out of the screen confirms.
28. Reload or close at any moment of the animation: the new era, nothing lost or doubled. Taps during the animation buy nothing.
29. A second tab that took over the save: the first one can't change era. "Welcome back" closes an open moving screen, and the money shown is right when it is opened again.
30. All six eras and Galaxy 2 on 320×568, 360×640 and 390×844: own colors, page edge and vehicles, nothing cut off. Ten era changes in a row leave no leftovers (same number of objects and listeners) and no console error.
31. `GameSession` has no Phaser import; `src/game` holds no Blueprint, carry or goal formula; only `clock.ts` reads the clock.

## 9. Test plan

- **Unit tests** next to the code: `eraChange`, `state`, `save`, `modifiers`, `view`, `deposit`, `format`, `GameSession` (with `MemorySaveStorage` and a fake clock). Property tests for AC 3-5 with random states.
- **Existing tests that change on purpose:** milestone shape, `SAVE_VERSION`, goal "none", `first_mechanic`, letters after T, result shape of the simulator. The implementer lists every changed expectation. Garage amounts don't change.
- **Balance tests** (live content): the Garage test stays; `eras.balance.test.ts` plays four types through the first Galaxy run, about 25 players each, under 15 s, and checks only S1 and S3.
- **By hand:** AC 19, 26-30, the full §5.3 comparison, and the feel: is the first minute of the Workshop fun, do eras feel different, is "10 of 10" a reward?

## 10. Risks

1. **Size.** This is larger than M3. The phases and the two separate commits for pure restructuring (steps 5 and 9) are the protection.
2. **The proposed numbers come from a throwaway simulator** that no longer exists. Phase 3 runs them in the real one for the first time; if the results are far off, a few numbers must change. My check covers two eras, without the new milestones. **Until M9 the later eras can feel uneven;** that is accepted.
3. **Galaxy may get boring.** From about day 10 a Casual player repeats the same era every 1.5-2 days, about 60 times in 90 days. Raids and daily systems come later; whether run 10 is fun can't be simulated.
4. **Simulated players never get bored or quit.** They show empty visits and waits, not how many people come back.
5. **Fast mode in later eras:** results there depend on returns, so small errors can grow. §5.3 checks every era.
6. **Turbo and raids will make eras faster.** The numbers stay rough until M9. M4b has no retuning, only a short check that Turbo doesn't break the pace.
7. **Scene rebuild** may cause a short hitch on slow phones. It happens behind the curtain; check it on a real phone once the web host exists.
8. **Old test saves** are too rich to judge the pace. Use Settings → Reset save, or a `--save-eras` file.

## 11. Open decisions for the user

Small things are settled in §5.5; say so if you dislike one. These six shape the game:

**D1. How long should the six eras last?** The old plan was 4-5 weeks for a casual player. The simulator says that with 3 vehicles per era there isn't enough to buy for that.

| Option | For | Against |
|---|---|---|
| **A. About 2 days per era, 3 vehicles (recommended)** | Almost every visit has something to buy; a new world every 2 days; fits the planned art | A casual player has seen all eras after about 8-10 days, then repeats Galaxy |
| B. 5 vehicles in Orbit and Galaxy | 2-3 days more, visits stay full | 4 more drawings, a scrolling screen, more numbers to work out now |
| C. Keep 4-5 weeks with 3 vehicles | Lasts longer on paper | A third or more of the visits have nothing to buy; some players get stuck |

A can grow into B later. Best moment to look again: after raids exist (M6). *B changes content, screens and simulator speed; C only prices.*

**D2. How many Blueprints can one era change give?** At least 5 each time. Without a limit, coming back once before leaving the Garage gives 38 instead of 6.

| Option | For | Against |
|---|---|---|
| **A. At most 10 in eras 1-5, no limit in Galaxy (recommended)** | "Go now" is always right; play styles stay close; later ads stay a nice extra | Money above 4 times the goal is counted but gives nothing more |
| B. No limit | Biggest reward for coming back | Waiting one absence makes you 31% faster overall, so leaving right away feels wrong; luck matters a lot |
| C. Limit 15 | Bigger first reward | Waiting still pays a little (4%) |
| D. Normal up to 10, then +3 for every 10 times more money | All money always gives something | Harder to explain; waiting pays 4% |

You said all leftover money should count. With A it does count, but most casual players hit the limit in the Garage. If that bothers you, D is the closest fit.
Simulations can't show which option brings more people back. *B and C are one number; D needs a little more code. B and D also change the "Time to go!" text.*

**D3. How much money moves with you?** The pace is the same in every case; only the first minute feels different.

| Option | For | Against |
|---|---|---|
| **A. 1% of the goal, $150K after the Garage (recommended)** | Pays the first mechanic or the second vehicle, then you buy one thing after the other | "$150K of your $862M fits in the van" can look stingy |
| B. 10%, $1.5M | Feels more generous | Both at once, so less to do in the first minute |
| C. 100%, $15M | A big, generous start | About 7 purchases before you have looked around |

*One number, easy to change later.* Try A in the playtest.

**D4. More bonuses at high levels?** Today a vehicle's last bonus is at level 200, and between 50 and 200 there is only one, at 100.

| Option | For | Against |
|---|---|---|
| **A. Add "pay ×2" at 75, 125, 150, 175, 250, then every 50 up to 500 (recommended)** | Always a next bonus close by; removes the worst waiting in Orbit | One more kind of bonus to explain |
| B. Keep today's five | Nothing new | Orbit takes casual players about a week, with most visits empty, unless all later prices are redone |

The Garage stays practically the same. *With B the proposed numbers can't be used as they are: Orbit would have the serious problem S3 and needs new prices now.*

**D5. How should repeated Galaxy runs get harder?**

| Option | For | Against |
|---|---|---|
| **A. Only the goal rises, by 15% of the first goal each time (recommended)** | Runs stay at about 1.5-2 days; numbers stay safe | It is the same Galaxy each time, apart from colors and the number |
| B. Goal ×1.25 each time | Feels harder | Runs get longer and longer, then nobody finishes one |

*One number for A; B needs a small formula change.* Something that makes runs different can follow when the rest exists.

**D6. Which feature belongs to which era?** You decided that each era has one. M4a builds none of them, but M4b and M5 need the order.

| Option | For | Against |
|---|---|---|
| **A. Workshop: raids. Factory: Turbo meter. Launch Pad: being raided, shields, revenge. Orbit: decide later. Galaxy: endless runs (recommended)** | One new thing about every two days for casual players; raids arrive when the first visits get quieter | Once-a-day players wait 5-7 days between features, so login rewards must not wait for an era |
| B. Turbo in the Workshop, raids in the Factory | Turbo is built first (M4b), so it is seen sooner | Raids, the bigger reason to come back, arrive a day later |

For Orbit there is a good idea: send a capsule away for 2, 4 or 8 hours, and it returns with a fixed, visible reward. It can wait until the M5 or M6 plan.
*No effect on M4a.*

## 12. Decisions (approved by the user, 2026-12-10)

These override anything above that disagrees.

1. **Era length:** start with the proposed numbers and 3 vehicles per era. How long eras finally last is settled by the `balance-designer` in M9.
2. **Blueprints:** at most 10 per era change in eras 1-5, no limit in Galaxy (option A).
3. **Money that moves along:** "just enough to keep you engaged": 1% of the goal (option A), looked at again in the playtest and M9.
4. **Bonuses at high levels:** yes, "pay ×2" from level 75 up. The numbers check (phase 3) and M9 make sure they don't break the pace.
5. **Repeated Galaxy runs:** option A, the goal rises by 15% of the first goal per run (confirmed after looking at other games). Later each Galaxy gets its own
   twist, shown before the jump; designed after M6, not in M4a.
6. **Features:** every era brings something new, in the order of option A. **Orbit gets the capsule:** send it away for 2, 4 or 8 hours and it returns with a
   fixed reward that is shown before. Planned with M5 or M6, not built in M4a.
