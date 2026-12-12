# M5a: Raids you can play (plan, approved by the user on 2026-12-12)

Design: `docs/GDD.md` §7-8. Where this plan differs, it wins, and the GDD is updated at the end.

## 1. The split of M5

| Step | Content | Size |
|---|---|---|
| **M5a** | Energy, raid rules, save, simulator, a **plain but complete** raid screen | about like M4b |
| **M5b** | The raid becomes a show: targets with names and looks, safe-opening animations, tension before "one more", result screen. Turbo card "+1 energy" (3 cards drawn from 4, the draw is saved) | about like M4b |
| **M5c** | Orbit capsule: sent away for 2, 4 or 8 hours, returns with a fixed reward that is shown before | small |
| M6 | Being raided, shields, damage, repair, raid log, **revenge** | large |
| M10 | Director mode (moved from M5), because the clips need the final art | |

## 2. Decided by the user (2026-12-12)

1. Revenge moves to M6, where players can be raided. Until shields exist, safes hold energy instead.
2. After each safe the player chooses: **stop and keep the loot, or open one more and risk all of it.**
3. About **5 minutes of income per energy**, with a limit per raid.

## 3. Rules (first numbers)

### 3.1 Energy
- Opens with raids in the **Workshop** and stays. The player starts with 5.
- +1 every 20 minutes, also while away, up to 10. Rewards can go above 10 (at most 50); then the refill pauses.
- An era change keeps energy and the refill. Energy is never sold.

### 3.2 A raid
1. Choose a level. What is in its 9 safes is shown before paying.
2. Pay the energy. **The unit of loot is fixed now:** U = 1 minute of normal income (no boost), at most 0.25% of the era goal. So the shown amounts are what the safes pay, and no limit cuts them later.
3. Open up to 3 safes. After the first and the second: **Stop** or **One more**. The third ends the raid.
4. An alarm ends the raid, and the loot of this raid is lost. Coins, deposit and everything else are never touched.
5. At the end the other safes are shown.

| Level | Energy | The 9 safes | Alarm, if all 3 are opened | Average per energy with good play | Best possible |
|---|---|---|---|---|---|
| Safe | 1 | 6 × 2.5U, 3 empty | never | 5.0U | 7.5U |
| Bold | 2 | 3 × 7U, 3 × 3U, 1 × "+2 energy", 1 empty, 1 alarm | 33% | 5.0U (the 2 energy counted as 10U) | 24U |
| Reckless | 3 | 2 × 25U, 3 × 8U, 2 × 3U, 2 alarms | 58% (50% with good play) | 5.0U | 58U |

Calculated exactly, not simulated. On Reckless, stopping at the right moment is worth a little: 5.0U instead of 4.8U. On Bold going on always pays more on average, so stopping there is only a matter of nerves.

- The energy safe is part of the loot: an alarm loses it too.
- Loot counts as income, also for Blueprints, like all other money.

### 3.3 Closing the game, and tricks
- Energy is paid and the 9 safes are fixed and saved **when the raid starts**; every opened safe is saved at once. Closing or reloading brings back the same raid at the same point, so nothing can be rolled again.
- An open raid waits as long as it must. The era can't change while one is open.
- Rolling the device clock back can win at most a full refill of energy; it is the known clock trick (`docs/STATUS.md`), closed with server time.

## 4. Core and content

- `content.raids`: era, energy numbers, unit limit, levels with their safes. No raid number in core or UI.
- `state.energy {amount, secondsToNext}` and `state.raid {levelId, unit, safes, opened} | null`; save version 6 with a migration; `PRESTIGE_RULES`, `validate` and `normalize` for every field.
- `src/core/energy.ts`, `src/core/raid.ts`: `startRaid`, `openSafe`, `stopRaid`, `getRaid`. The view never contains what is in a closed safe.
- Randomness only from the saved `rngState`. The target comes through a small `TargetProvider` interface (computer-controlled now, real players later).
- Events and analytics: `raid_started`, `raid_ended` (level, safes opened, stopped / finished / alarm, loot in U). `raid_ended` carries the seed and the picks, so a raid can be replayed later (highlight log).

## 5. Screens

- Energy on the right of the HUD: "7/10", and the time to the next one on tap.
- RAID button in the third place of the bottom bar, with a badge when energy is full. Nothing is drawn before the Workshop.
- Raid sheet: three levels with contents and energy price. Then 3 × 3 safes, the loot so far, **Stop and keep $X** and, for the next safe, its chance of an alarm ("Alarm: 2 of 8").
- M5a uses simple drawings and few animations; M5b makes it exciting.

## 6. Steps

1. Core, content, save, tests → commit
2. Simulator: traits for risk and use of energy; raids' share of income; extra type that saves its energy for the end of an era; `--compare` for all eras → commit
3. Numbers check on one seed: only serious problems are fixed, plus the payout if raids are worth far more or less than planned
4. Screens, checked in a headless browser at three phone sizes → commit
5. One independent `qa-tester` and one `exploit-hunter` (raids are on the list of risky parts in `CLAUDE.md`), fixes, final review, merge

## 7. Acceptance criteria

1. No energy and no raids before the Workshop; old saves load, and players already past it get the starting energy.
2. Energy refills the same in one long step and in many short ones, in play and away, and never above 10 by itself.
3. A raid costs its energy once and pays the shown loot once, also after closing the game at any point of it.
4. Reloading never changes what is in a safe.
5. Over many raids each level pays what §3.2 says, with each way of playing.
6. An alarm takes the loot of this raid and nothing else.
7. A boost doesn't change the loot; the unit never exceeds its limit.
8. No era change while a raid is open; energy survives an era change.
9. Edited saves (unknown level, 10 opened safes, huge unit) load clamped or without the raid; money stays finite.
10. Raids' share of income is reported per player type; no serious problem S1-S4 until Galaxy or over 90 days; the Garage is unchanged.
11. Saving energy for the end of an era is at most 5% faster than using it.
12. The chance of an alarm on screen is the real one.
13. Nothing is cut off at 320×568, 360×640 and 390×844; no console errors.

## 8. As built (2026-12-12)

**Different from the plan**
- `state.energy` is `{amount, refillSeconds}` (time since the last one, not until the next one). `state.raid` is `{levelId, targetId, unit, safes, seed, opened}`.
- No `TargetProvider` interface: the target is rolled in one place, `rollRaid` in `raid.ts`, where real players can come in later.
- An open raid can be closed and continued with the RAID button; the badge shows that one waits. Trying to change era opens it.
- Energy has a battery icon, because the lightning bolt is the Turbo's.
- One message when the Workshop's second line is unlocked: "New: raids! Tap RAID and open someone's safes." The moving screen says "New here: raids".

**Numbers check** (seed 1, 100 players per type, until Galaxy and 90 days): no serious problem, 0 of 24 rules missed, 0 of 25 guidelines outside.
Fast and exact simulation agree in all six eras.

| Type | Raids' share of income | First Galaxy finished (before M5a) |
|---|---|---|
| Casual | 4.7% | day 8.3 (9.0) |
| Active | 9.0% | 4.5 (4.9) |
| Slow and steady | 3.0% | 11.1 |
| Idle | 3.6% | 26.9 (28.3) |
| Optimizer | 9.6% | 2.2 (2.5) |
| Impulsive | 9.2% | 5.4 (6.2) |
| Never saves | 7.0% | 6.8 (7.5) |

Saving energy for the end of an era is 6% **slower** than using it. For M9: active players get 9% from raids, GDD §14 aims for 10-25%; refill time and limit were never compared with others.

**Checks:** an independent `qa-tester` (all 13 criteria pass) and an `exploit-hunter`. Found and fixed:
- **Two tabs:** a tab that no longer saves could be used to look into the safes. Such a tab now refuses raids, like an era change (`GameSession.runIfSaving`).
- **An update of the game could change an open raid:** the save held only the seed. Now the nine safes and the target are saved too (user: freeze them).
- Tapping on and on got past the pause between two pages of the sheet; messages covered part of the sheet; a wrong "You need 3 energy" after several taps at once.

Not checked: real phones and several fingers. A crash of the whole browser right after an alarm can undo it (M10, native storage, `docs/STATUS.md`).
