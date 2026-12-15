# M6: final architect review (2026-12-15)

Diff `main..HEAD` on `m6-raids-defense` (M6a + M6b + the fixes `08e350f..a34859c`), checked against `M6a.md`, `M6b.md` (the "Decisions by the
user" and "As built" sections override earlier text), `M6a-review.md`, `M6-sim.md`, GDD §8-9 and the architecture rules.
`npm run typecheck`, `npm test` (1218 passed, 2 expected fails), `npm run build` and `npm run build:test` pass.

## Verdict
**Ready to merge.** Nothing blocks. One docs item (STATUS) should be done with the merge commit, as the workflow requires anyway. The rest can wait.

## What holds
- **The user's decisions are built as recorded:** bag sizes with nothing preselected, a 1 h rest after normal raids only, a loot cap of 15% of the
  era goal stored in the raid, "Bag full"; incoming raids from the Launch Pad with a 30 min grace and a 2 h counter, at most 3 per absence and
  3 per 24 h of game time (shielded ones included), one theft cap (20-30%) until the next collect, only the deposit stolen, damage from the return
  on, Fix at 15 min of normal income, revenge for 24 h at +50% (coins only) without a rest, a visit = a collect or 60 s of play, no limits
  shown on screen, no betting words, bar order Shop/Raid/Turbo/Capsule/Log.
- **Core stays pure:** `architecture.test.ts` passes, and every rule is in `src/core` with numbers in `content.defense` / `content.shields`.
  The screens read the view (finding 5 of the M6a review is fixed: `RaidFlow.ts:258` takes the bag's energy from the view).
- **One place per money rule:** loot (bag size, revenge bonus, cap) only in `safeLoot`/`lootFactor` (`raid.ts`); the amounts for normal and
  revenge raids from one `levelViews`; theft in `raidNow` + the budget in `creditAwayWithRaids` (`defense.ts`); damage only as a modifier
  (`modifiers.ts`); rewards and prices through `normalState` (raid unit, capsule, Turbo, help, repair, analytics), waiting times and the deposit
  through `withoutBoosts` (as decided, I); the absence and the theft cap end in `collectDeposit`, `startEra` and `advancePlayTime` only.
- **M6a review findings:** 1 (revenge never touches the rest), 2 (`beginRaid` + `startRevenge`, `startRaid` signature kept), 3 (cap frozen in
  `RaidState.maxCoins`, filled by the v10 migration) and 5 are done; 4 is in "Put off" for M9.
- **Saves:** migrations 8→9 and 9→10 tested with open raids at every state; tampered values clamped or the raid dropped; log stamps rebased;
  `PRESTIGE_RULES` covers every new field (`state.test.ts`).
- **Simulator:** default players face raids through `returnFromAway`, repair, take revenge; `checkRaidRules` flags broken limits (0 found).

## Save format: `absence`, `theft`, `revengeEntryId` inside v10 without a bump
**Accepted.** `main` and the website are still at v8, so no player outside development has a v10 save. The only v10 saves without the fields are
the user's and checkers' local ones, and `validate` reads a missing field as `null`/absent, which is exactly the state after a collect. Bumping to
v11 now would add a migration for a version nobody has.
From the merge on, v10 is public: **any change to the save shape after this needs v11 and a migration** (no more "optional in the same version").
The tolerant reads (`save.ts` `optional(...)`, the `revengeEntryId === undefined` lookup in `raid.ts:420`) stay harmless; they can be removed
together with the next version bump.

## Findings

### Before the merge (docs only)
1. **`docs/STATUS.md` is stale in several places** (it is read first when work resumes):
   - Header says "M6b built, before its brief check"; "Resume here" still opens with "M5c ... Next: M6, starting with a plan".
   - The bullet "M6b: at most **1** raid that steals per absence ... at most **2 raids a day**" contradicts the rule as built (3/3, theft cap).
   - "Put off" still lists done items: "From M6a → M6b" (all built), "Before the full M6 check" (finding 5, fixed), "M6 full check
     (exploit-hunter)" (done), and "M6, losing too much" (handled). Remove them so the list that must be empty before launch is accurate.
   **Fix:** rewrite "Resume here" as "M6 merged; next: M7 plan", move the M6 decisions into the GDD reference, and drop the done items. Keep the
   M9/M10 items from M6b.

### Can wait
2. **The daily window reads the raid log** (`defense.ts` `windowFreeAt`), so it only works while `defense.logSize >= maxRaidsPerWindow`. No
   content test says so; if M9 raises the window limit above 10 or shrinks the log, the limit silently weakens. **Fix:** one line in
   `content.test.ts` (`expect(defense.logSize).toBeGreaterThanOrEqual(defense.maxRaidsPerWindow)`). **When:** M7 (first small change), at the
   latest M9.
3. **Shields are added in three places with their own clamp:** `startEra` (`state.ts`, at unlock), `shieldsGained` (`raid.ts`, safes) and the
   v10 migration. M7 adds the daily login shield and M8 the ad shield. **Fix in M7:** one exported `addShields(state, n, source, content)` in
   `defense.ts` (clamp to `shields.max`, `eraReached` check, `shieldsGained` event) used by all sources; put it in the M7 plan.
4. **For M8 (put in the M8 plan):**
   - The "deposit collected ×2" ad must go **through `collectDeposit`** (e.g. a `multiplier` option), not a second action that calls
     `addEarnings`, or it would skip ending the absence and the theft cap (the user's rule: collecting with the ad counts as a visit).
   - Fix by ad: add the `free` option to `repairLine` (`defense.ts:73`), as planned; no second repair path.
   - An ad shield uses finding 3's `addShields`.
5. **`absenceTheftCap` is now a cap "until the next collect"**, not per absence (name in `content/types.ts`, `constants.ts`). Rename when M9
   touches these numbers (e.g. `theftCapShare`); no save impact.
6. **`offline.ts` and `defense.ts` import each other** (`creditAwayWithRaids` / `creditAway`). It works (functions only, no top-level use) but a
   cycle is fragile. **When:** if either file gets a top-level constant that uses the other; otherwise leave it.
7. **Raid replays (`raidEnded` "enough to show the raid again"):** since the shield safe is empty before the Launch Pad, `raidLayout` needs the
   era (`raid.ts`, optional `state`), which the event doesn't carry. **When:** the milestone that builds the highlight log; store the safes or
   the era in the event then.

### Known and accepted (no action now)
- Idle players lose about 22-24% of offline income to thefts (aim 15% in GDD §14, "no longer a hard target" per the user); in "Put off" for M9.
- `it.fails` in `m6.exploit.test.ts`: clock steps under the grace with a collect at each step dodge raids. A collect is a real visit by the user's
  rule; the clock part is the known rollback issue (server time, with the backend).

## Open decisions for the user
None new. Notes for plans: findings 2-3 go into the M7 plan, finding 4 into the M8 plan, finding 5 into M9.
