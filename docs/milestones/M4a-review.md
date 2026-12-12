# M4a final review: notes for later milestones

Reviewed 2026-12-12 on branch `m4-eras` (`git diff origin/main...HEAD`, up to `d69c42d`) against `M4a.md` (§12 decisions override), `M3-review.md` §M4, GDD §4-§6, `CLAUDE.md`
and the architecture rules. Items on the "Put off" and "Known issues" lists in `STATUS.md` are accepted and not repeated.

**Verdict: nothing blocks the merge.** No bug found that loses, doubles or invents money, Blueprints or saves. One small gap in a safety check (finding 1) should be closed before the next
field is added to the save. Left before the merge: the **user's playtest**, and the browser criteria listed under "Not verified here".

## What was run

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run build` | pass |
| `npm test` | 698 pass + 1 intentional `it.fails` (the known clock-rollback trick), 7 s |
| `npm run sim`, seed 1, against the same run with the code of `origin/main` | all 809 lines identical (AC 16) |
| `--until galaxy`, all 6 types and the 3 extra ones, 300 players each, seeds 1 and 2 | no serious problem (S1-S4) |
| `--days 90`, the same 9 types, 100 players each, seed 1 | no serious problem; highest money 4.3e43, most Blueprints about 1,900 (median Optimizer) |
| `--compare --era` for each of the 6 eras, default sizes | every limit holds (AC 18) |
| The same run with 1, 4 and 8 workers | identical output (AC 17) |
| Speed: default run / 90 days standard mix, 200 players | 2.1 s / 16 s (limits 60 s / 3 min; AC 19) |
| 240 real v3 saves, played and written by the code of `origin/main`, loaded by this branch | all load; every field unchanged, plus 0 Blueprints and 0 Galaxy runs (AC 13) |
| `--save-eras` | 6 files, each loads in core at the start of its era, with no wall-clock stamp |
| Goal, line and Shop numbers printed from the content, compared with `M4-numbers.md` §3.2 | the same (AC 22) |

**Rules:** core is headless and deterministic, the wall clock is read only in `clock.ts`, balance numbers are only in `src/content/`, `SAVE_VERSION` is 4 with a migration, the simulator changes era only
through core's `changeEra`. Preview and action share one calculation. The one small exception is finding 2.

## Findings

**No high or blocking findings.**

### Medium: fix before M4b or M5 adds a field to the state

1. **A new field that starts as an empty map can be wiped by an era change, and no test notices.** `src/core/state.ts:131-139` and `src/core/state.test.ts:10-14`.
   `startEra` should refuse any field that is missing in `PRESTIGE_RULES`. It does for numbers, texts and `null`. For a field whose start value is `{}` or `[]` it goes into the empty value, finds nothing, and returns `{}`:
   the player's content is gone, and a list has even become an object. For lists the classification test still fails, so a developer is warned. **For maps it doesn't:** `statePaths` finds no paths in `{}`.
   Confirmed by running both. Nothing in today's state is affected. It would hit things like `purchases: {}`, `missions: {}` or cooldowns per raid target, which must survive an era change.
   *Fix (a few lines):* in `byPrestigeRules`, throw also when `fresh` is an array or has no keys; in `statePaths`, return the path itself for an object without keys; add `purchases: {}` and `raidLog: []` to the test "a new unclassified field fails".

### Low: any time

2. **A piece of the Blueprint formula is in the screen code** (AC 31). `src/game/eraTexts.ts:61` computes "This jump: all income ×1.25" as `(1 + bonusAfter) / (1 + bonusBefore)`. It is right today, but if Blueprints ever
   work differently (GDD §16 asks that), the screen promises something else than core does. *Fix:* `previewEraChange` returns `incomeFactor`, the text only formats it.
3. **"Next stop" in "Your journey" lies exactly under the confirm button.** `src/game/ui/JourneySheet.ts` (`NEXT`, y 984-1080) and `src/game/ui/MoveScreen.ts` (`CONFIRM`, y 976-1072), the same x and width. `era-change.md` (line 182) counts on
   two separate places as the first protection against an accidental move, but that is only true for the goal strip. From the journey only the 600 ms pause protects: a second tap after it changes era, which can't be undone.
   AC 27 itself holds (it is about the strip and the pause). See open decision 1.
4. **GDD §5.2 rule 3 ("no era change while Welcome back is open") has no automated test,** although the GDD promises one for each rule. The code is right by reading: `ReturnFlow.openModal` closes everything else first, including the moving screen.
   *Fix:* a small test of `ReturnFlow` with fake parts, or say "by hand" in the GDD.

## Acceptance criteria

"Test" = covered by an automated test I read. "Run" = I also ran it myself. "Code" = only by reading the code.

| AC | Status | Where |
|---|---|---|
| 1 Paying the goal | Test | `eraChange.test.ts` "paying the era goal" |
| 2 What is kept and reset | Test | `eraChange.test.ts` "the new run", `state.test.ts` "startEra keeps and resets every field" (gap for future fields: finding 1) |
| 3 Preview = result | Test | random play in `eraChange.test.ts`, independent calculation in `core/m4a.qa.test.ts` |
| 4 Deposit collected or not | Test | the same random play, `eraChange.exploit.test.ts` |
| 5 Carried money | Test | `eraChange.test.ts` "money that moves along" |
| 6 Blueprint numbers | Test | `eraChange.test.ts` "Blueprints", `core/m4a.qa.test.ts` (each step on the live numbers) |
| 7 +30% for 6 Blueprints, no price | Test | `eraChange.test.ts`, `modifiers.test.ts` |
| 8 Galaxy 2 | Test | `eraChange.test.ts`, 100 runs in a row in `core/m4a.qa.test.ts` |
| 9 Levels 75 and 100, promised gain | Test | `view.test.ts`, `core/m4a.qa.test.ts` (every bonus level, every era) |
| 10 Deposit levels per era | Test; the green "+" on screen: not verified | `core/m4a.qa.test.ts`, `eraChange.test.ts`, `view.test.ts` (`canUpgrade` is false) |
| 11 Goal strip order | Test | `view.test.ts`; the kind "none" no longer exists in the type |
| 12 Analytics | Test | `analytics.test.ts`, `core/m4a.qa.test.ts` |
| 13 Old and new saves | Test for v1-v4; run for v3 | `save.test.ts`, `core/m4a.qa.test.ts`, 240 real v3 saves |
| 14 Edited saves | Test | `save.test.ts`; extreme values in every era in `eraChange.exploit.test.ts` |
| 15 Clamp, letters, prices | Test | `save.test.ts`, `price.test.ts`, `format.test.ts`, `content.test.ts`, `core/m4a.qa.test.ts` |
| 16 Garage tables unchanged, M3 rules pass | Run | identical to `origin/main` |
| 17 Same output, money adds up | Run | 1, 4 and 8 workers; S4 "broken rules" is 0 in all runs. Also `eras.test.ts`, `simulate.test.ts` |
| 18 Fast against exact, 6 eras | Run | all limits hold |
| 19 Speed | Run | see above; `npm test` 7 s |
| 20 `--save-eras` files | Test and run in core; loading them in the browser: not verified | `start.test.ts` |
| 21 No S1-S4 | Run, seeds 1 and 2 | near misses: `M4-numbers.md` §12 |
| 22 Numbers as in `M4-numbers.md` | Run, compared by eye | no number was changed for a serious problem |
| 23 M3 targets and tests | Run | changes in the M1-M3 tests are only the planned ones (save version, milestone shape, era goal, waiting time by hand, results per era). No target was loosened |
| 24 Far too long era is noticed | Test | `eras.balance.test.ts`, Orbit goal × 30 |
| 25 GDD = content | Goals, vehicle names, Garage lines and Shop: compared by eye. Deposit prices: `core/m3.qa.test.ts` | the numbers of eras 2-6 are in the content files only; the GDD points there |
| 26 Promise on screen = result | Test for texts and numbers; the real screen: not verified | `game/m4a.qa.test.ts` |
| 27 No accidental era change | The pause: test. Wiring of strip, ✕, "Not yet" and the dark area: code. Real taps: not verified | `confirmGuard.test.ts`, `MoveScreen.ts` (see finding 3) |
| 28 Reload during the animation | Session: test. Taps during the animation: code (`inputGuarded`, a full-screen blocker). In a browser: not verified | `GameSession.test.ts`, both `game/` M4a test files |
| 29 Second tab, "Welcome back" | Second tab: test. Closing the moving screen: code (finding 4) | `game/eraChange.exploit.test.ts`, `ReturnFlow.ts` |
| 30 Three screen sizes, ten changes, no leftovers | **Not verified.** Needs a browser. By reading: page listeners are removed on shutdown, buttons remove theirs when destroyed | `look.test.ts` only checks that every era and vehicle has a look |
| 31 No Phaser in the session, no formula in `src/game`, one clock | Test for Phaser and the clock; formulas: code, one small exception (finding 2) | `architecture.test.ts` |

### Not verified here
- Anything in a browser or on a phone: AC 30, and the screen parts of AC 10, 20, 26, 27, 28 and 29. `STATUS.md` says the M4a screens were checked, but there is no written result per criterion in the repository that I could use.
- The feel: is the first minute of the Workshop fun, do the eras feel different, is "10 of 10" a reward? Only the playtest answers that.
- A hitch on slow phones when the scene is rebuilt (M4a.md risk 7).

## Before the merge

1. **The user's playtest** (Garage to Factory). Please also look at: a move with a full deposit, reload in the middle of the van animation, a second tab, and one Galaxy → Galaxy 2 jump (from the `6-galaxy` save file).
2. Finding 1 is recommended now, because it is a few lines and the next milestones add fields. It may also be the first step of M4b.

## Notes for M4b

1. **`M3-review.md` §M4 notes 19-27 still hold** (timed effects, help for stuck players). "Meaningful purchase" is still defined only in the simulator (`simulate.ts`, `meaningfulName`); move it into core first.
2. **New places that use the income and must not see a temporary boost:** `previewEraChange` (`etaSeconds`, `nextBlueprintSeconds`), `getGoal`, and `nextReturnPaysGoal` in `strategy.ts`. With a 60 s boost in
   `activeModifiers`, "Next Blueprint in about 10m" would be wrong. Decide per place between income with and without boosts.
3. **Features open by era** (Turbo in the Factory, raids in the Workshop). Today only deposit levels do, with the check written inside `depositCapOpen`. Extract one core function ("has the player reached era X", by era id) and put the era of each feature into content.
   Don't add more `eraIndex === 0` checks.
4. Every new field needs a line in `PRESTIGE_RULES`, `validate`, `normalize` and the round-trip test; stamps in game time also in `rebaseGameTime`. Save version 5.

## Notes for M5 and later

1. **`addEarnings` raises coins and the run's earnings together, so every new source of money counts for Blueprints by default:** raid loot, coin bags, doubled deposits. In eras 1-5 the limit of 10 contains it. Galaxy has no limit.
   The M5 plan (raids) and the M8 plan (ads) should each say on purpose whether their money counts, and S2 should then also be checked inside Galaxy.
2. **Eras are saved by position, and "the last era" is the one that repeats.** Adding an era in the middle would move players to another era, and adding one after Galaxy would set their Galaxy count to 0 on loading. Neither is planned. If it ever is, it needs a migration.
3. `GarageScene.ts` has 602 lines (target about 500) and `LineCard.ts` 777. Fine now. Raids should get their own scene or screen files, not more code in these two.

## Open decisions for the user

**1. "Next stop" under the confirm button (finding 3).** Doesn't block the merge.

| Option | Pros | Cons |
|---|---|---|
| A. Leave it, put it on the M10 list | No work now; the screen visibly opens and the 600 ms pause stops a normal double tap | A slow second tap can still change era by accident |
| B. Move "Next stop" higher in the journey sheet | Two separate places again, as the design says | Small layout change, needs a look on three screen sizes |
| C. A longer pause (about 1.2 s) when the screen was opened from the journey | Very small change | The button feels slow there; the overlap stays |

Recommendation: **A**, unless it happens to the user in the playtest; then **B**.

## Doc updates at merge (main session)

- `M4a.md` status line: "done, merged into `main` on <date>. Final review: [M4a-review.md](M4a-review.md)."
- `STATUS.md`: "Last updated", "Resume here", "Where we are" (M4a), the M4a row in "Next milestones". Remove what M4a has done: in "Small UI follow-ups" the three items marked M4 or "M4 or M9" (income by hand, pull at the end of an era, "+$X/s"),
  and in "Large numbers" the letters and the 90-day measurement (highest money 4.3e43, far below 1e308). Add finding 3 to the M10 list if option A is chosen.
- `CLAUDE.md`, "Git": "No remote yet (GitHub comes later)" is out of date; the repository has a GitHub remote.
