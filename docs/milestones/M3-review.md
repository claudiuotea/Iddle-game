# M3 final review: notes for later milestones

Reviewed 2026-12-10 on branch `m3-simulator-tuning` (`git diff main...HEAD`, up to `1ae23d1`) against `M3.md` (§11 decisions
override), `M3-balance.md`, `M2-review.md` §M3, GDD §4, §6, §14, §15 and the architecture rules. The last commit (`1ae23d1`, UI fixes
after the checks) got its first independent code review here.

**Verdict: the code is ready to merge; nothing blocks.** One planned step is left before the merge: the **user's playtest** (M3.md decision 5).

## What was run

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run build` | pass |
| `npm test` | 457 pass + 1 intentional `it.fails` (the known clock-rollback trick), 6.9 s |
| `npm run sim`, seeds 1, 2, 3, 4 and 77 | 25 of 25 rules pass, 27 of 27 guidelines in range, on every seed |
| `--exact --seed 2` | the same: 25 of 25, 27 of 27 |
| `--compare`, seeds 1 and 2; also 1,000 players per preset on the slowed test content | every limit holds (AC 17) |
| Seed 1 twice, and with 1, 4 and 8 workers | identical output (AC 10) |
| Speed: default run / mix / mix with 1 worker / 90 days | 3.2 s / 1.1 s / 2.3 s / 3.5 s (limits 60 / 10 / 30 / 120 s; AC 15, 16) |
| Unknown preset, unknown content path | clear message, exit code 1 |

**Not checked here:** anything in a browser. AC 27 and the look of the last commit's fixes rest on the earlier checks and the playtest.

**Rules:** core is headless and deterministic, the wall clock is read only in `src/game/clock.ts`, no balance numbers in core, the simulator pays and
charges only through core, the game can't reach the averaged play, only `sim/run.ts` imports the live content. `SAVE_VERSION` is still 3.
Both M2-review extractions (`creditAway`, `depositCapCost`) are done.

**Last commit:** no rule problems. The speed banner's factor comes from core's repair times, the Shop message only hides itself, and `antialiasGL` is a real Phaser
setting. Measured with the font file, the new locked-line text is at most about 405 of the 432 units available
("+$1.23K per repair with every level"), and the "All upgrades bought!" text is shrunk by 6%.

## Before the merge

1. **The user's playtest** (about 20 minutes, after Settings → Reset save). Also look at the last commit's fixes: no flicker, edges of shapes not too jagged
   (browser smoothing is now off), "SPEED ×4!" when ×10 or MAX passes two milestones, and the goal strip's text once everything is bought.
2. Nothing in the code.

## Small cleanups (any time; none blocks)

1. `src/game/ui/ReturnModal.ts:25`: losses under 60 s are no longer mentioned, but `docs/ui/deposit-and-return.md` (the "Full" state, line 104) doesn't say so. Add it.
2. `src/architecture.test.ts:43`: the balance-number check covers eras, deposit, offline and taps, not `content.lines`, so a hard-coded milestone (25, 50, 200)
   in core isn't caught. Add `c.lines`.
3. `src/core/state.ts:120`: `shiftGameTime` is still used only by tests (M2-review cleanup 3). Remove it if M4 doesn't need it.

## M4: eras, prestige, help and the Turbo meter

### Era change, deposit and Blueprints
1. **The decided deposit rule doesn't do what it was meant to do (open decision 1).** GDD §5 resets *coins* but carries the *uncollected deposit*, "so no money is lost". But
   every exit of the "Welcome back" screen collects first (§5 rule 3), so after 30 minutes or more away the deposit money is already in coins and is **lost**. Only a deposit filled by
   absences of 1-30 minutes is carried. Those add up to the cap, so a player who knows it can carry a full deposit: at the end of the Garage 2 h are about $880M, **about 58 times the goal**.
   With prices ×500 in the Workshop that is about 12% of its goal, and more than most of its shop.
2. **Money at the goal, measured** (seed 1, 300 players each), with the GDD §5 Blueprint formula (open decision 2):

   | Player | Earned / goal price, median (p90) | Coins held / goal price, median | Blueprints, median (p90) |
   |---|---|---|---|
   | Active, Optimizer | 1.9 (1.9) | 1.0 | 6 (6) |
   | Slow and steady | 2.0 (5.4) | 1.0 | 6 (11) |
   | Idle | 5.6 (9.2) | 5.5 | 11 (15) |
   | Impulsive | 13 (35) | 12.5 | 18 (29) |
   | Casual | 60 (89) | 59 | 38 (47) |

   So one extra return is worth +190% income for Casual against +30% for Active, and waiting one more absence before the era change is the best move.
3. **Carried money must not count twice:** it counts towards the old run's Blueprints, so it goes into the new era's coins without `addEarnings` (which raises `coinsEarnedThisRun`). Add a test.
4. Cap prices go through `depositCapCost(state, …)`, which already receives the state. Prices of levels 2-5 are placeholders. A cap survives the era change,
   and a rich Casual player can buy the Workshop's cap in the Garage ($20M against $890M in hand). "One upgrade per era" needs a rule (locked until that era), not only a price.
5. M2-review §M4 notes 1, 2 and 4 still apply: one core action built from `PRESTIGE_RULES`, and `first_mechanic` firing in every era.

### Saves
6. `SAVE_VERSION` 4 with a migration. Every new field needs five places: `createInitialState`, `validate` (it copies fields one by one, so a forgotten field is silently dropped), `normalize`,
   `PRESTIGE_RULES`, and for game-time stamps `mapGameTime`. Extend the existing "every field is covered" test to a save round trip with all fields non-default.
7. `createInitialState` (`state.ts:95`) builds lines for era 0 only. Extract `freshLines(eraIndex, content)` and use it there, in `startEra` and in `normalize`.
   Repeated Galaxy runs keep `eraIndex` 5, so count them in their own field. Keep line ids unique over all eras (add to `content.test.ts`), because analytics uses the bare ids.
8. Save once per milestone version: if the Turbo meter ships later than the eras, it gets its own version and migration.

### Goal button
9. **It must ship in M4.** T7 (visits are worth it) counts reaching the goal as a meaningful purchase, and the third visit of most Casual, Impulsive and Idle players has nothing else.
10. `getGoal` (`view.ts`) needs a third kind, `eraGoal`, with `eraGoalCost`; `GoalStrip` can already show it. Put it in `purchaseOptions` as well, or keep it apart on purpose: a simulated
    "mistake" must never buy an era change.
11. The waiting time on the strip uses `incomePerSecond`, which leaves out manual lines (STATUS). The fix is a value from core, not from the scene.

### Simulator with 6 eras
12. **Cost, measured in the Garage alone for 90 days:** 14 ms per player and 20 µs per decision on 1 thread; 8 workers are 4 times faster. The Optimizer is the most expensive (43 ms), Idle the cheapest (6 ms).
    With up to 10,000 purchases per player (the M3.md §3.9 assumption) that is about 200-250 s per 1,000 players on 1 thread and about 1 minute on 8 workers. This is an estimate and agrees with §3.9.
    The cost per decision grows with lines × shop items × options, so 5 lines per era cost clearly more than 3. Buy levels in ×10/Max steps after big returns; today one decision buys one level or goes to a milestone.
13. **Fast mode is unchecked after the first goal.** `--compare` can't be combined with `--days` and stops at the first goal, and exact mode is too slow for 90 days (100 mixed players didn't finish in
    about 2.5 minutes on 8 workers; stopped). M4 needs an agreement check per era, with few players who start at the beginning of that era.
14. The simulator knows one era: `RunMetrics` has one goal and one timeline that ends there, `eras[0]` is used in `run.ts` and `targets.ts`, "scooter" and "motorbike" are written into `targets.ts` and `compare.ts`, and
    `playVisit` ends a first visit at the first goal. Make results a list per era first, as its own step, with unchanged Garage output as the proof.
15. `architecture.test.ts` takes forbidden numbers from all eras. With 6 eras, ordinary numbers (such as 60, already forbidden) will collide more often: add named unit constants, don't drop the check.

### Large numbers
16. Letters after `T` change only `NAMED_SUFFIXES` in `format.ts`. The M3 test that ties `formatMoney` to `roundPrice` up to 1e30 covers it; extend it to 1e300.
17. **If money ever becomes infinite, the game stops saving:** `addEarnings` has no upper limit, and `serializeSave` refuses non-finite numbers. Loading clamps coins at 1e300, playing doesn't. Clamp in
    `addEarnings` at `saveLimits.maxCoins`.
18. After 90 days in the Garage alone a player has earned at most about 1e13. Five steps of ×500 add about 13-14 digits, so the first visit to Galaxy is far below 1e308. What repeated Galaxy runs
    with Blueprints do isn't measured: report the highest coins per player in `--days` runs.

### Timed effects (Turbo meter, boosts, discount)
19. **A boost's end must split the time step inside core,** not in each caller: frames are at most 0.25 s, but the simulator jumps minutes and an absence is hours. One helper ("seconds until the next
    effect ends") used by `tickWithEvents`, `tickWithPlay` and the absence. `creditAway` is additive, so splitting there is safe.
20. Keep two incomes: with and without temporary boosts. Purchase decisions, deposit forecasts ("what a full deposit holds"), coin bags and later raid loot use the one without.
    `estimateIncome` in `strategy.ts` would otherwise let a 60 s boost decide purchases.
21. Fast mode must also stop its jump when the meter fills (tap counts are whole numbers, so both modes reach it at the same tap). Run `--compare` again (M3.md risk 6).
22. Cards are drawn with the state's `rngState`, which nothing uses yet, and the new generator state must be stored back. Store the three offered cards too, otherwise closing the game rerolls them.
23. A discount belongs inside the price functions, before `roundPrice`, so the screen, the simulator and the charge stay equal. `maxAffordableLevels` estimates from the undiscounted price and then
    corrects one level at a time, so its estimate needs the discount as well. `eraGoalCost` ignores the discount.

### Help for stuck players
24. **Measure the stall in active time.** Game time (`elapsedSeconds`) includes time away, so a stamp in game time would show the hint to everyone who returns. Use a counter of seconds played since the
    last meaningful purchase, raised only by ticks and not by `creditAway`.
25. "Meaningful purchase" is defined only in the simulator (`simulate.ts`, `meaningfulName`). Move it into core as a function over events, and let the simulator use it, so help and targets mean the same.
26. Confirmed: a player who never saves needs about 50 minutes, with a longest stall of 9 minutes (p90 almost 12); always buying the cheapest thing but saving at the end takes 35 and 4. In the mixed crowd the
    longest stall is 1:51 (median) and 3:06 (p99), so a hint after 3 minutes reaches almost only players who are stuck.
27. The "never saves" player is *Active* with `planning: 0` and `saveForGoalSeconds: 0`. Today no preset and no rule covers it, so the help needs its own target.

## M5 and later

- M2-review §M5-M8 still applies. `GarageScene.ts` has grown to 704 lines: move the session lifecycle out (M2-review §M5 note 4) before M4 adds the era change, not in M5.
- M9: the crowds are narrow (±20-30% around each preset), so "0% too slow" says little about real people. Widen the traits or add player types before trusting the tails.
- Android test and every Phaser update: check the flicker again and look at the edges of shapes with `antialiasGL: false` (`src/main.ts:44`).

## Open decisions for the user

Both are about the M4 plan; neither blocks the merge.

**1. What happens to leftover money on an era change?** Now decided: coins reset, the uncollected deposit is carried over. See M4 note 1 for why that gives odd results.

| Option | Pros | Cons |
|---|---|---|
| A. Keep it as decided | Simple, no change | Collecting first loses the money, not collecting keeps it; a full deposit skips a good part of the Workshop |
| B. Carry all leftover coins and the deposit | Nothing is ever lost | The Workshop is nearly free for anyone who returned once; its pacing can't be tuned |
| C. Carry leftover coins and the deposit **together, up to a limit** (for example a small share of the next goal), the same whether collected or not; everything still counts for Blueprints | A friendly head start, no trick, the limit can be tuned | One more number and a line of explanation on the era screen; money above the limit is gone |
| D. Carry nothing, everything counts for Blueprints | Clearest rule, easiest to balance | Changes the "no money is lost" decision |

Recommendation: **C**, with the limit set by the simulator.

**2. How much should offline money count for Blueprints?** Today's formula gives Casual about 38 and Active 6 for the same era.

| Option | Pros | Cons |
|---|---|---|
| A. Keep the formula | Simple; helps players who play less | Waiting one absence before the era change is the best move; Casual then earns about 2.2 times as much as Active |
| B. Flatten it (a smaller power, or a highest number per era change) | All styles stay closer together; changing era right away is fine | Less reward for staying, which Galaxy needs |
| C. Raise the goal prices so returns are worth less | Formula unchanged | Makes the tuned Garage longer, mainly for one-sitting players |

Recommendation: **B, with a highest number per era change in eras 1-5 and the plain formula in Galaxy**; the `balance-designer` tests it before it is decided.

**3. Is M4 one milestone or two?** It now holds the era change, 5 new eras with numbers, the simulator for 6 eras, the goal button, letters for large numbers, help for stuck players and the Turbo meter.

| Option | Pros | Cons |
|---|---|---|
| A. One milestone, Turbo meter last (it can move out) | As discussed; one round of checks | Very large; the eras are tuned before the boosts that change their pace exist |
| B. Two: first the eras, prestige, goal button and simulator; then help and the Turbo meter, followed by a short retuning | Smaller reviews, playable earlier, a save version each | Two rounds of checks; the later eras' numbers are provisional until the second part |

Recommendation: **B**.

## Doc updates at merge (main session)

- `M3.md` status line: "done, merged into `main` on <date>. Final review: [M3-review.md](M3-review.md)."
- `STATUS.md`: "Resume here", "Where we are" (M3 done), the M3 row in "Next milestones", and the `npm run sim` row (it still describes the M2 simulator).
- `M2-review.md` §M3: "done in M3, see M3-review.md".
- `docs/ui/deposit-and-return.md`: cleanup 1.
- `M3-balance.md` §6, first point: "the same money would be carried into the Workshop" is only true for an uncollected deposit (M4 note 1).
