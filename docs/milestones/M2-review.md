# M2 final review: notes for later milestones

Reviewed 2026-12-10 on branch `m2-offline-deposit` (`git diff main...m2-offline-deposit`, 6 commits) against
`M2.md` (§7 Decisions override), `M1-review.md` §M2, GDD §2, §5, §6, §9, §13, §15, `docs/ui/deposit-and-return.md`
(incl. §11) and the architecture rules. Checks run: `npm test` (311 pass + 1 intentional `it.fails`, the
clock-rollback trick), `npm run typecheck`, `npm run build`, `npm run sim` twice (identical stdout).

**Verdict: ready to merge.** Nothing blocking. All eight M1-review §M2 notes are done (loader clamps/rebases,
two clocks, offline via `advanceProduction`, earnings counted on collect, `PRESTIGE_RULES` test, frame clamp kept
and hidden time goes through `returnFromAway`, events from core, another-tab banner). The planner of each
milestone takes over its section below.

## Small cleanups (any time; none blocks)

1. **Done before the merge.** `src/game/scenes/GarageScene.ts:689` reads `Date.now()` for the reset seed, outside `src/game/clock.ts`.
   Use `wallClock.now()` (as `create()` already does for `slot.load`), then tighten `src/architecture.test.ts`
   so `Date.now(` is allowed only in `src/game/clock.ts`. Keeps "only that file changes" true for server time.
2. `GarageScene.ts:258-259,265` derives "not stored seconds" and "any mechanic hired" in the scene. Small
   rule-ish logic in `src/game/`: add `notStoredSeconds` to `AwayReport` and `anyMechanic` (or `earnsAway`) to
   `DepositView`.
3. `shiftGameTime` (`src/core/state.ts:120`) is only used by tests; production uses `rebaseGameTime`. Keep it if
   M5+ need it, otherwise remove it with its test.
4. `src/core/save.exploit.test.ts:90-92`: the "Fix (...)" lines describe the old proposal; the comment already
   says FIXED. Trim to one line.

## M3: simulator v1 and tuning

(Done in M3, see [M3-review.md](M3-review.md).)

1. **Extract the clock-free part of `returnFromAway`.** Rule 5 (credit `min(away, cap − filled)`, add to deposit,
   advance game time by `away`) should be `creditAway(state, awaySeconds, content)` in `offline.ts`, with
   `returnFromAway` = `acceptWallClock` + (short ? tick : `creditAway`). Reason: the event-jumping simulator
   wants absences in seconds without a fake wall clock, and M6/M7 need to split one absence into segments.
   `creditAway` is additive (two calls of a and b = one call of a + b); `returnFromAway` is not (a segment under
   60 s goes to coins instead of the deposit), so segments must never go through `returnFromAway`.
2. **One price function for cap levels.** `src/sim/run.ts:74` reads `CONTENT.deposit.capLevels[n].cost`
   directly; `buyDepositCap` and `getDepositView` read it too. Add `depositCapCost(state, level, content)` in
   `deposit.ts` and use it in all three (the sim can use `getDepositView(s).nextCapCost`). Rounded prices (M3) and
   era scaling (M4) then change one function.
3. Player types (GDD §14.1): an "Idle" player who collects once a day sees the cap reached almost every time
   (cap counts since the last collect, decision 2). That is the intended pressure; the sim should report
   "fill time lost to the cap" per player type (the `AwayReport` already has `awaySeconds − creditedSeconds`).
4. Content injection works: every new core function takes `content` last. Keep `src/sim/` from importing
   `CONTENT` for rules (today it does for the cap ladder, see 2).
5. `src/architecture.test.ts` `DEPOSIT_NUMBERS` bans `60`, `2000`, `20000`, ... anywhere in `src/core`.
   M3+ code like `minutes * 60` will trip it. Fine as a guard, but expect to add `SECONDS_PER_MINUTE`-style
   unit constants rather than widening exceptions.

## M4: eras and prestige

1. **Decision 7 (era change collects the deposit) needs one more decision.** Coins are reset on prestige, so
   "collect, then reset" means the deposit only counts towards Blueprints (via `coinsEarnedThisRun`) and is then
   gone. Ask the user: is that the intent, or should collected deposit money carry into the new era's coins? Order
   in `startEra`: collect (ignore `depositEmpty`) -> compute Blueprints -> apply `PRESTIGE_RULES`.
2. `PRESTIGE_RULES` (`state.ts:71`) is the list `startEra` must apply; build `startEra` from it (reset paths take
   the value from `createInitialState` for the new era) so the table is the code, not a comment.
3. Cap prices are fixed coin amounts and survive prestige (M2.md risk 4, decision 8): decide era scaling via the
   `depositCapCost` function (M3 note 2).
4. `mechanicHired.mechanicsOwned` counts the current era's lines (`actions.ts` hireMechanic), so
   `first_mechanic` fires again in every era. Either rename it `first_mechanic_in_era` or add a lifetime stat.

## M5: energy, raids, minigame

1. **Game time includes time away** (up to 30 days per return), so energy refill on game time works offline. It
   also means clock tricks refill energy: a forward jump fills it once; the open clock-rollback trick
   (`offline.exploit.test.ts:58`) moves game time ~2 days per cycle and so refills energy repeatably. Accepted
   while targets are fake (STATUS known issue); the M5 plan should state it.
2. **Every new game-time stamp** (energy refill start, boost end, shield end, raid timers) must go into
   `mapGameTime` (`state.ts:135`) and the stamp list in `state.test.ts:78`. Consider a naming rule (e.g. fields
   ending in `AtGameS`) plus a test that finds them in `createInitialState`, so a missed one fails a test.
   Stamps in the future (expiry times) are legitimate: `normalize()` must not apply the tap-window filter
   (`t <= now`) to them.
3. A laptop sleeping with the tab visible fires no `visibilitychange`: frames stop, the first frame is clamped to
   0.25 s and the next autosave re-stamps the wall clock, so that time is lost (no deposit, no game time, no
   energy). Fix when energy arrives: in `update()`, if the real frame gap is above a few seconds, call the same
   path as `onVisible()` instead of ticking.
4. `GarageScene.ts` is ~690 lines and owns the session lifecycle (boot, visibility, save, tab conflict) plus all
   screens. Before M5 adds energy and raids, move the lifecycle into a small `src/game/session.ts` (no rules,
   just ordering of `returnFromAway` / `noteWallClock` / save) so the next scenes reuse it.

## M6: defending (raids on the deposit, shields, damage)

1. **Raids happen at a time inside the absence.** What a raid can steal at time t is the deposit at t, which
   needs `creditAway` in segments (M3 note 1): credit up to the raid, resolve it, credit the rest. Note the
   credited window is the *start* of the absence (the cap fills first, then the rest is "not stored").
2. **Decide what a steal does to `filledSeconds`.** Recommended: unchanged (stealing does not free cap time;
   otherwise a raid would raise later offline earnings). An emptied deposit already resets `filledSeconds` on
   the next return (`offline.ts:98`).
3. Damaged lines change production mid-absence: same segmenting.
4. The return screen today needs `deposit.amount > 0` (`GarageScene.ts:235`); the UI doc §2 wants the modal even
   when raids emptied it. Move the "show the modal" rule into core (`returnScreenDue(report, raids)`) when raid
   results are added to the report.
5. Absences under 30 min never show the modal; that matches the 30-min raid grace (decision 1), so no raid can
   hide behind a quiet chip fill. Keep the two values linked in content (or a test).

## M7-M8: boosts, daily login, analytics, ads

1. Boost expiry while away: split the credit at the expiry with `creditAway` segments (M2.md risk 7).
2. "Watch ad: collect ×2" (M8): add a `multiplier` parameter to `collectDeposit` (validated by the ad interface
   result), not a second action; the analytics event already has `multiplier: 1`.
3. `session_start` fires for every return of 60 s or more, including tab switches on web; the real provider
   (Firebase) has its own sessions. The monetization agent should decide whether to keep or rename it
   (decision 11).
4. Analytics params `earned`/`amount` are raw floats; round them in `toAnalytics` before a real provider.

## Doc updates at merge (main session)

All done on 2026-12-10.

- `M2.md` status line: "done, merged into `main` on <date>. Final review: [M2-review.md](M2-review.md)."
- `STATUS.md`: remove the known issue "Game time at the save limit" (fixed, test flipped to `it`); remove the
  UI follow-up "Another-tab warning (M2)" (built); keep the clock-rollback known issue; "Where we are": M2 done,
  next M3 using `M2-review.md` §M3; the `npm run sim` row can mention deposit returns and analytics counts.
- `GDD.md` §6: absences under 1 min pay coins; 1-30 min fill the deposit quietly; 30 min or more show the return
  screen; the cap counts fill time since the last Collect; the return screen always collects. Line "Opening the
  game shows Collect and Watch ad" -> "after 30 min or more away". §5/§6: the deposit is collected automatically
  on era change (M2 decision 7, see M4 note 1). §13: the clock rules (rollback earns nothing, 24 h stamp debt,
  30-day max per return).
- `docs/ui/deposit-and-return.md` §2, §4.4, §10 item 2: 5 minutes -> 30 minutes (M2.md decision 1 already
  overrides it; the doc should say so in place).
- `M1-review.md` §M2: add "done in M2, see M2-review.md".
