# M1 final review: notes for later milestones

Reviewed 2026-12-10 on branch `m1-garage-economy` (`git diff main...m1-garage-economy`) against `M1.md`
(§7 Decisions), GDD §4, §5, §9, §13, §14.1, §15.1 and `docs/ui/garage-screen.md` v0.2.1.
Verdict: ready to merge. Nothing below blocks M1. The planner of each milestone takes over its section.

## M2: offline time and deposit

Done in M2, see [M2-review.md](M2-review.md).

1. **Loader must accept everything the game can write** (the accepted `it.fails` in
   `src/core/save.exploit.test.ts:92`). Rejecting a save throws away the player's progress, the worst
   possible outcome. Rule for M2 and later: `validate()` rejects only broken structure (wrong types, NaN, unknown
   era); out-of-range numbers are **clamped or rebased in `normalize()`**, never rejected. For `elapsedSeconds`:
   either drop the upper bound (keep finite and >= 0; past ~1e15 only the tamperer is hurt), or rebase on load
   (subtract the same offset from `elapsedSeconds`, `recentTapTimes` and any future game-time stamps). Add a
   property test: for random reachable states `s`, `parseSave(serializeSave(tick(s, dt))).ok` is always true.
   The same applies to `coins`/`coinsEarnedThisRun` at `maxCoins` (`src/core/save.ts:150,156`).
2. **Two clocks, defined once.** `elapsedSeconds` is game time (tap window now; boosts and energy later).
   M2 adds a wall-clock stamp (e.g. `lastSeenWallMs`) passed in from `src/game/`, never read in core.
   Decide and write down: does offline time advance `elapsedSeconds`? (Recommended yes, so timers like energy
   refill and boost expiry use one clock.) Clock rollback (wall time going backwards) earns nothing.
3. **Offline catch-up reuses `advanceProduction`** with `dt = min(away, depositCap)`, adding `earned` to the
   deposit instead of coins (it already does not touch coins). Do not use `incomePerSecond × dt`: manual lines
   that were mid-repair would be missed. Decide whether a mid-repair manual line finishes into the deposit (one
   repair) or into coins.
4. **When does run earnings count?** `stats.coinsEarnedThisRun` feeds Blueprints (M4). Recommend counting
   deposit money when it is **collected** (call `addEarnings` at collect), so stolen money (M6) never counts.
5. **First persistent field.** The deposit cap upgrade survives prestige (GDD §5). Add a test that lists every
   `GameState` key as "kept on prestige" or "reset on prestige", so each new field must be classified. Cheaper
   than restructuring the state into run/meta now.
6. `GarageScene` (`src/game/scenes/GarageScene.ts:132-143`) clamps frames to 0.25 s; M2 replaces the hidden-tab
   gap with the offline path on `visibilitychange` to visible, not with a larger clamp.
7. **Analytics interface (GDD §15.1):** the cleanest source of events is core itself. Consider letting `tick`
   and the actions report what happened (repairs completed and money per line), which also lets the UI drop its
   `done × payPerRepair` estimate (`GarageScene.ts:230,236`), slightly wrong when a level is bought in the same frame.
8. Another-tab banner (STATUS.md follow-up) belongs here.

## M3: simulator v1 and tuning

1. **Charge rounded prices (GDD §4.2).** The rounding rule now lives only in `src/game/format.ts`
   (`formatMoney(..., "up")`). Move it to core (e.g. `core/price.ts: roundPrice(n)`), make `formatMoney` use it
   for prices, and route every price through one function: unlock, mechanic, shop item, `levelCost`. Decide
   ×10/Max: charge `roundPrice(sum)` (recommended, matches what the button shows), and make
   `maxAffordableLevels` use the same rounded total. AC 6 of M1 changes ($5.40 becomes $6).
2. **One source of "can buy".** `src/core/view.ts:117,128,135,153,173,179` recompute affordability with
   `state.coins >= cost`, separately from the actions' `cannotPay`; `src/sim/run.ts:40-61` re-implements
   availability (mechanic level, locked shop items) a third time. Before rounding lands, add a core function such as
   `purchaseOptions(state, content): { kind, id, cost, available, affordable }[]` used by the view, the sim and
   (via `cannotPay`) the actions, so the screen and the rules cannot drift.
3. **Content injection.** `run.ts` calls everything with the default `CONTENT`. The M3 simulator must thread
   `content` through every call; add the test from M1 risk 6 (a sweep with changed content changes the result).
4. **Event jumping with manual lines.** `incomePerSecond` is 0 for manual lines, so "time until affordable" is
   undefined early on. The sim needs a tap model (taps/s × progressPerTap × tapPower → repairs/s) per player type.
5. Retuning `mechanicLevel` or shop items will make `normalize()` revoke mechanics/items in old dev saves
   (see M10 note); fine before launch.

## M4: eras and prestige

1. `createInitialState` (`src/core/state.ts:46`) is hard-wired to era 0. Extract `freshLines(era)` and add
   `startEra(state, eraIndex, content)` that applies the kept/reset list (M2 note 5).
2. `state.lines` and `state.shopOwned` only hold the current era; prestige replaces them. Line ids therefore
   only need to be unique within an era. Keep it that way.
3. Era factor ×500: generate later eras' numbers **in `src/content/`** (a builder over a template plus overrides),
   never scale in core.
4. Blueprints: a new source in `activeModifiers` (`src/core/modifiers.ts:8`) as `{pay, all, 1 + 0.05 n}`, as planned.
   GDD says "+5% to all income"; with a pay modifier this also raises tap payouts, which is fine but say so.
5. Goal strip: `getGoal` (`src/core/view.ts:163`) gets the era goal as the last fallback (M1 decision 5).
6. Highlight log (GDD §15.1): actions are pure and taps carry game time, so storing seed + action list is
   enough to replay; keep every player input as an action call.

## M5-M6: raids, damage, save migration

1. **Damage size conflict:** GDD §9 says a damaged business "produces at 50%", but `docs/ui/garage-screen.md`
   (Damaged row) shows the pay halved **and** the bar filling at half speed, which would be 25%. Use one
   modifier, `{pay, line, 0.5}` as planned, and fix the UI doc's row (bar at normal speed).
2. Damage must not be stored as `level = 0` or anything that looks "locked": `normalize()` drops shop items for
   locked lines. Add `damaged: boolean` to `LineState` (save v3+ migration: default false).
3. Raids steal from the deposit only; keep `coins` and `deposit` separate fields so the raid code never touches coins.
4. Raid targets behind an interface with a fake for dev and the sim (architecture rule).

## M7-M8: timed effects

1. Boosts with expiry in game time are modifiers; the sim must never jump past an expiry (M1.md §3.4). Expose
   `nextEventTime(state)` from core when the first timed effect lands.

## M10: release hardening

1. `normalize()` enforces current content rules retroactively (removes a mechanic below `mechanicLevel`, drops
   shop items whose line is locked; `src/core/save.ts:360,366-369`). Once real players exist, content updates
   must grandfather purchases instead of revoking them.
2. A rejected save is backed up (`g2g.save.bad*`) but there is no way back. Add a recovery path (support tool or
   "restore backup" once the loader is fixed) before launch.

## Simplification candidates (optional, any time)

- `SaveSlot` external-change guard and 3 backup slots are browser-only concerns; keep them, but on Capacitor (M10)
  re-check whether the external-change guard is still needed.
- `ActionFailure "costNotFinite"` only exists for tampered states; it can fold into `notEnoughCoins` once the loader
  clamps (M2 note 1). Not worth a change on its own.
