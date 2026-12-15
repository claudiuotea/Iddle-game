# M6b: Defending — incoming raids, shields, damage and repair, the raid log, revenge (plan, for the user's approval)

## 1. Goal
From the Launch Pad (era 4) on, bots raid the player **while they are away**. A shield blocks a raid. Without a shield, the raider steals 30-50% of
the deposit (all thefts of one absence at most 20-30% of it: user decision 2026-12-15, after the build) and damages one line, which makes 50% until it is repaired for about 15 minutes of income. Every incoming raid goes into the **raid
log**, opens the "Welcome back" screen on its own, and stays news until seen. From the log the player can take **revenge** on that raider within 24 h.
Revenge doesn't wait for the rest and never changes it. Implements GDD §9 and §8.3, the M6b items in `docs/STATUS.md` ("Resume here", 2026-12-14,
and "Put off" → "From M6a"), findings 1-3 of `docs/milestones/M6a-review.md`, and notes 2-4 of `docs/milestones/M5-review.md`.
Numbers: `docs/milestones/M6-sim.md` §1. All numbers are rough and get tuned in M9.

**The principle (user):** players who come back often must never be the most punished. Limits count **by time away and per day, not per visit**,
so many short absences never carry more risk than one long absence of the same total length. Being away long may cost a little, never a lot.

M6b stays on `m6-raids-defense` and gets a **brief check** (§5.2). Then the full M6 check (§5.3), then the merge.

## 2. Scope
**In:** incoming raids inside `returnFromAway`, shields (the max of 3, sources from §7 D), theft, damage, repair with coins, the raid log, the
news on "Welcome back", revenge with its bonus, the loot cap stored in the raid (finding 3), the rest-ended line (C8 B), save version 10, view,
events, analytics, the simulator's default players facing all of it, screens from `docs/ui/defending.md`, GDD/STATUS updates.

**Out:** the daily login shield (M7), ad shields and ad repairs (M8: the repair action is written so an ad can call it later with cost 0),
shield bundles (M8), the Turbo shield card (§7 D), real players and their shields (backend), tuning (M9), polish and art (M10).

## 3. Design

### 3.1 Content (`src/content/constants.ts`, `types.ts`)
New block `defense` (rough until M9):
```
defense: {
  era: "launchPad",
  graceSeconds: 1800,          // no raid in the first 30 min of an absence
  raidEverySeconds: 7200,      // a raid is due after 2 h of counted time away (§3.3)
  windowSeconds: 86400,        // the "day" of the limit below (§7 C)
  maxRaidsPerWindow: 3,        // shielded ones included (was 2; user decision 2026-12-15, after the build)
  maxRaidsPerAbsence: 3,       // shielded ones included (new, same decision; replaces maxTheftsPerWindow: 1 and 1 theft per absence)
  stealShare: [0.3, 0.5],
  absenceTheftCap: [0.2, 0.3], // all thefts of one absence, share of the deposit's coins, drawn once per absence (same decision)
  damagedPay: 0.5,
  repairIncomeSeconds: 900,    // repair = 15 min of normal income
  revengeSeconds: 86400,
  revengeBonus: 1.5,
  logSize: 10,
}
```
- `shields` (exists, `max: 3`) gets `atUnlock: 2` (§7 D).
- `SafeDef` gets `{ kind: "shield" }`. Bold's 1 empty safe becomes 1 shield safe (§7 D). Coins per energy don't change (it replaced an empty one).
  Before the defense era the shield safe is rolled and shown as empty (one helper, `levelSafes(level, state)`, used by `shuffledSafes` and the view).
- `saveLimits.maxRaidLog = 10` (a loaded log is cut to it).

### 3.2 State and save (`state.ts`, `save.ts`)
```ts
type RaidKind = "normal" | "revenge";
interface RaidState { …; maxCoins: number }          // finding 3: frozen loot cap
interface RaidLogEntry {
  id: number; raiderId: string;
  atSeconds: number;                                  // game time of the raid (a stamp: rebaseGameTime maps it)
  outcome: "stolen" | "blocked";
  stolen: number;                                     // 0 when blocked
  damagedLineId: LineId | null;                       // the line it damaged, if any
  revenged: boolean; seen: boolean;
}
interface DefenseState {
  shields: number;
  countedSeconds: number;                             // time away counted towards the next raid, in [0, raidEverySeconds]
  damagedLineId: LineId | null;                       // at most one at a time
  log: RaidLogEntry[];                                // newest first, at most logSize
  nextLogId: number;
}
GameState.defense: DefenseState
```
- `PRESTIGE_RULES`: `defense.shields`, `defense.countedSeconds`, `defense.log`, `defense.nextLogId` kept; `defense.damagedLineId` reset (the lines start over).
- `rebaseGameTime` maps `defense.log[].atSeconds`; add it to the stamp list in `state.test.ts`.
- `SAVE_VERSION = 10`. Migration 9 → 10: `defense = { shields: reached(defense.era) ? atUnlock : 0, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1 }`;
  an open raid gets `maxCoins = raidLootCap(raw era)` (the migration has the content; it reads `eraIndex`/`lastEraRuns` from the raw save and
  leaves a broken one for `validate` to refuse).
- `validate`/`normalize`: shields a whole number clamped to `[0, shields.max]`; `countedSeconds` clamped; `damagedLineId` kept only if it is a line
  of the current era with a mechanic, else null; log entries with an unknown raider or outcome, or non-finite numbers, are dropped, `stolen`
  clamped to `[0, saveLimits.maxCoins]`, `atSeconds` at most `elapsedSeconds`, the list cut to `maxRaidLog`, `nextLogId` above every id.
  `raid.maxCoins` must be finite; it is clamped to `[0, raidLootCap(state)]` (an edit can't raise it; like `unit`). A raid of kind `"revenge"` is
  kept only if the log has an entry of that raider with `revenged: true` (finding 2).

### 3.3 Incoming raids (`src/core/defense.ts`, new; called from `offline.ts`)
`returnFromAway` in mode `"deposit"` calls `creditAwayWithRaids(state, awaySeconds, content)` instead of `creditAway`. Mode `"short"` and `"none"`
never have raids. It splits the absence at each raid (`creditAway` is additive), so the deposit and damage are exact at every moment.

**Changed by the user on 2026-12-15, after the build** (see "Rule change after the build" at the end): up to 3 raids per absence and per 24 h,
no theft limit, one theft cap per absence. Points 2 and 5 below and the "one theft per day" sentence are replaced by it.

**When a raid comes (fixed, no luck of timing, §7 A):**
1. Only from the defense era, and only time after `graceSeconds` of **each** absence counts. It adds to `countedSeconds`.
2. A raid is **due** when `countedSeconds` reaches `raidEverySeconds`. It comes at that moment if both limits allow it:
   fewer than `maxRaidsPerWindow` log entries in the last `windowSeconds` of game time, and it could steal (no theft yet in this absence,
   and fewer than `maxTheftsPerWindow` thefts in the window). Otherwise it waits, with the counter full, until both allow it (still inside this
   absence) or the absence ends. A raid that can't steal never comes just to use up a shield.
3. When it comes: `countedSeconds = 0`. A shield (if any) blocks it (`outcome: "blocked"`, shields − 1). Otherwise it steals
   `share × deposit.amount` (share uniform in `stealShare`, seeded `Rng` from `rngState`), and if no line is damaged it damages one
   (§7 J), `outcome: "stolen"`. The raider is picked like a raid target (`pickTarget`, renamed and exported as `pickRaider`).
4. At the end of the absence the rest of the counted time is added (at most `raidEverySeconds`).

So a player who comes back within 30 minutes is never raided; 4 absences of 1 h count the same 2 h as one absence of 2.5 h; and nobody loses
more than one theft per day. The theft takes from the deposit at that moment, which holds at most about 2.5 h of filling plus money left uncollected.

- **Theft and deposit time (note 2, §7 H):** a theft doesn't change `deposit.filledSeconds`.
- **`AwayReport`** gets `raidIds: number[]` (log entries of this absence) and `raidRestEnded: boolean` (a rest was running at the start of the
  absence and ended in it; for the C8 B line).
- Events: `raided { entryId, raiderId, outcome, stolen, damagedLineId, shieldsLeft }` (one per raid, after `returned`).

### 3.4 Damage and repair (`modifiers.ts`, `defense.ts`)
- `activeModifiers` adds `{ stat: "pay", target: damagedLineId, multiplier: damagedPay }`. That is the only place damage acts: play, deposit,
  goal waiting times all see it.
- **Normal income (note 4, §7 I):** new `normalState(state)` in `modifiers.ts` = no boosts and no damage. Every reward or price measured in minutes
  of income uses it: raid `lootUnit`, capsule, coin bag, rush order, repair cost. `withoutBoosts` stays for the deposit filling and waiting times,
  which show the real (damaged) rate.
- `repairCost(state) = roundPrice(playIncomePerSecond(normalState(state)) × repairIncomeSeconds)`.
- `repairLine(state, content): ActionResult`: fails `nothingDamaged`, `notEnoughCoins`; pays and clears `damagedLineId`. Event `lineRepaired { lineId, cost }`.
  (M8 adds the free ad repair through the same function with a `free` flag; not now.)

### 3.5 Shields
- `defense.shields` in `[0, shields.max]`. Sources in M6b (§7 D): `atUnlock` (2) when an era change reaches the defense era (and in the migration
  for saves already there), and Bold's shield safe from the defense era on. A shield safe gives +1 shield, not multiplied by the bag (§7 E);
  at the max it gives nothing ("Shields full"). `safeLoot` returns `shields` too; `endRaid` adds them (an alarm loses them, like all loot).
- `normalizeRaid`'s `safeWithin` and `raidSafes` accept `"shield"`.
- Event `shieldsGained { amount, source: "unlock" | "safe" }`.

### 3.6 Revenge (`raid.ts`)
- Private `beginRaid(state, level, stake, kind, targetId, content)` does what `startRaid` does today after its checks, and stores
  `maxCoins = raidLootCap(state)`. `startRaid(state, levelId, stake = 1, content)` keeps its signature (finding 2).
- `startRevenge(state, { entryId, levelId, stake }, content): ActionResult`. Checks: `raidRunning`, `unknownEntry`, `revengeOver` (already taken or older
  than `revengeSeconds`), `unknownId`, `unknownStake`, `notEnoughEnergy`. **No rest check.** Target = the entry's raider; marks the entry `revenged`.
  Revenge is possible for blocked and stolen entries (§7 G).
- `lootFactor(raid) = stake × (kind === "revenge" ? revengeBonus : 1)`; the cap (`raid.maxCoins`) still applies (§7 F).
- `endRaid` sets the rest **only for `kind === "normal"`**; a revenge raid never starts, restarts or shortens a rest (finding 1, §7 F).
- `endRaid`, `runningView`, `raidContents` and the **"Bag full" rule the implementer is adding now** read the cap from `raid.maxCoins`, not from the
  state. `raidLootCap(state)` remains only for the level view (raids not started yet) and `beginRaid`.

### 3.7 View, news, analytics
- `getDefense(state, content): DefenseView` = `{ open, shields, maxShields, damage: { lineId, lineName, repairCost, canRepair } | null,
  log: { id, raiderId, raiderName, agoSeconds, outcome, stolen, damagedLineName, revengeSecondsLeft | null, canRevenge, seen }[], unseen: number[] }`.
  Line names are looked up across all eras (the line may be from an earlier era).
- `getRevenge(state, entryId, content): RaidLevelView[] | null`: the levels and bag sizes with the bonus in the amounts and `canStart` ignoring the rest.
  Built by the same `stakeView` as `getRaids` (one place for the amounts).
- `LineView` gets `damaged: boolean`. `RunningRaidView.kind` already exists.
- **News (note 3):** `raidNewsDue(state) = log has an unseen entry`. `markRaidNewsSeen(state)` sets all `seen`. The game opens "Welcome back" when
  `returnScreenDue(report) || raidNewsDue(state)`, on a return and at load, even with an empty deposit; every way out of it calls `markRaidNewsSeen`.
- Analytics: `raided` (outcome, stolen as minutes of normal income, shields left), `line_repaired`, `revenge_started`/`raid_ended` with `kind`,
  `shields_gained` (source).

### 3.8 Screens (`src/game/ui/`, layout in `docs/ui/defending.md`)
The ui-designer owns the layout. The screens must show:
1. **"Welcome back" with raid news:** per raid, the raider (name, face), stolen amount or "Blocked by a shield", the damaged line, shields left;
   **Repair** (with cost; unavailable without the coins) and **Revenge** (time left). Collect first, then the action. It opens for news alone.
2. The line "Your raid rest ended while you were away" when `raidRestEnded` (C8 B).
3. Shields in the HUD from the defense era (n / 3). A first-time note when the era opens: raiders can now hit the deposit while you're away; you
   have 2 shields; collecting is safe.
4. The damaged line's card: marked, "Makes 50%", Repair with its cost.
5. **Raid log** (a place in the bottom bar that works; M10 arranges the bar): entries newest first with time ago, outcome, amount, damaged line,
   Revenge with time left, or "Avenged" / "Too late".
6. **Revenge sheet:** the raid sheet with the raider named, "+50% loot", no rest countdown, same bag choice and odds. A running revenge raid says so.
7. Bold's safe list shows the shield safe from the defense era (`+1 shield`, or "Shields full").
8. Words: no betting words (C4 still holds).

### 3.9 Simulator (`src/sim/`)
- The rules are now in core, so default players face incoming raids through `returnFromAway`. Delete `awayWithRaids`, `incomingRaidTimes`,
  `takeDailyShield`, `repairDamage` and `M6Rules.incoming` from the simulator. Keep `M6EraStats` and fill it from the `raided`/`lineRepaired` events
  (damage lost: the m6.ts helpers `lineShare`/`damageCostPerHour` over the damaged time).
- Player behaviour: repair on return if coins allow; take revenge when available, before a normal raid, with the same bag rule; Bold players keep
  shield safes like other loot.
- `npm run sim -- --m6-study incoming` keeps its report but compares core settings through `--set defense.…` (e.g. no limits, 2 thefts) instead of
  its own rules.
- `RecordedAction` gets `{ revenge: entryId, start: levelId, stake }` and `{ repair: true }`.

## 4. Steps (one implementer, in order, commit after each)
1. **Content:** `defense`, `shields.atUnlock`, the shield safe in Bold, `SafeDef` `"shield"`, `saveLimits.maxRaidLog`. Content test: Bold still
   pays 5U per energy; every level's safes are within save limits.
2. **State and save v10:** `DefenseState`, `RaidKind "revenge"`, `RaidState.maxCoins`, `PRESTIGE_RULES`, rebase, migration 9 → 10, validate,
   normalize. Tests: v9 saves (with and without an open raid, before and in the Launch Pad) load; an open v9 raid pays exactly as before; tampered
   values are clamped or dropped; round trip; v8 → v10 chain.
3. **Loot cap in the raid:** `beginRaid`, `maxCoins` stored and read everywhere (with "Bag full"). Test: a raid opened, then content's cap or the
   goal changed, still pays the same.
4. **Damage, normal income, repair:** modifier, `normalState`, swap the reward/price callers, `repairCost`, `repairLine`. Tests per §5.1.
5. **Incoming raids:** `defense.ts`, the split in `returnFromAway`, shields, log, events, `AwayReport` fields. Tests per §5.1 (incl. the principle).
6. **Shield safe and shields at unlock.**
7. **Revenge:** `startRevenge`, `lootFactor` bonus, rest rules, normalize. Tests.
8. **View, news, analytics:** `getDefense`, `getRevenge`, `LineView.damaged`, `raidNewsDue`, `markRaidNewsSeen`.
9. **Simulator:** §3.9. Run until Galaxy (100/type) and `--compare` in the Launch Pad; report the §5.1 AC 15 numbers.
10. **Screens** from `docs/ui/defending.md` (step waits if it isn't ready; 1-9 don't).
11. **Docs:** GDD §6, §7, §8.2-8.3, §9 (rules as built), STATUS, "As built" here.

## 5. Acceptance criteria and checks

### 5.1 Criteria
1. Before the Launch Pad nobody is raided, whatever the absence; no shields are shown; Bold's shield safe is empty.
2. Reaching the Launch Pad by an era change gives 2 shields; a v9 save already there gets 2; shields never exceed 3.
3. No raid in an absence shorter than 30 min + the time the counter still needs; with the counter at 0, a 2 h 29 min absence has no raid and a
   2 h 31 min one has exactly one, at 2 h 30 min.
4. **Principle:** for the same seed, 4 absences of 1 h (with short plays between) give the same number of raids as one absence of 2.5 h, and no
   sequence of absences in 24 h of game time gives more than 2 raids or more than 1 theft (since 2026-12-15: more than 3 raids, nor an absence more than 3). A property test over random absence patterns checks both.
5. A raid that would steal never comes in an absence that already had a theft; a raid is never made just to use a shield. (Replaced on 2026-12-15:
   up to 3 raids per absence, shields included; all thefts of one absence take at most the absence's cap, 20-30% of the deposit's coins.)
6. A shield blocks a raid: shields − 1, deposit and lines unchanged, a "blocked" log entry.
7. A theft takes 30-50% of the deposit at the raid's moment (exactly `share × amount`; since 2026-12-15 at most what is left of the absence's cap), never more than the deposit, and `filledSeconds` is unchanged.
   The same save and the same return give the same raids, amounts and line (determinism).
8. Damage: the line pays 50% in play and away (since 2026-12-15 from the return on: the absence of the theft earns the full rate); only one line at a time; it ends with `repairLine` (cost = 15 min of normal income, failing without
   the coins) or an era change. Raid loot, capsule, coin bag, rush order and repair cost are the same with and without damage; the deposit fills less.
9. Revenge: possible for 24 h of game time after the raid, once per entry, during a rest; it doesn't start, restart or shorten a rest; it pays
   `1.5 ×` bag × the plain loot, within the cap; an alarm loses it like any raid.
10. The loot cap is frozen at the raid's start: changing the era goal or `lootMaxGoalShare` after the start doesn't change its payout; "Bag full"
    uses the same number.
11. News: after a raid, "Welcome back" opens even with an empty deposit; if the game is closed before it is dismissed, it opens at the next load;
    after dismissal it doesn't open again for the same raid. The rest-ended line shows when the rest ended during the absence.
12. Saves: v9 (and older) load to v10; tampered shields, counter, damaged line, log entries, `raid.maxCoins` and a revenge raid without its log
    entry are clamped or dropped; money stays finite; round trip is exact; the log's stamps survive `rebaseGameTime`.
13. The clock: a clock set back gives no time, so no raid; the 30-day limit holds; a forward jump gives at most the window's limits.
14. Screens show everything in §3.8 at 320×568, 360×640 and 390×844, nothing cut off, no console errors.
15. Simulator, Launch Pad until the first Galaxy: no S1-S4 problem, no broken rule. Reported per type: offline income lost (aim ≤ 15%, GDD §14),
    returns with a loss, era time change. **Serious (fix in M6b):** a frequent type (Active, Optimizer, Impulsive) losing a clearly bigger share than
    Casual, Slow or Idle, or any type losing more than 15% on average.

### 5.2 Brief check of M6b
`npm test`, `npm run typecheck`, `npm run build`, `npm run build:test`; `qa-tester` short: criteria 1-13 as `m6b.qa.test.ts` plus about 10 minutes
in a Launch Pad test save (a long absence with and without shields, repair, revenge during a rest, news after a reload, a v9 save); a short
`balance-designer` check (criterion 15); `architect` short review.

### 5.3 The full M6 check (after M6b, before the merge)
- **qa-tester, in full:** all M6a and M6b criteria together; one game from the Workshop through the Launch Pad (own raids, rest, bag sizes,
  being raided, revenge, era change with a damaged line and with an open log); saves of v8, v9 and v10 at every raid state.
- **exploit-hunter:** bag size and rest tampering; revenge twice or on an edited entry; shields above 3; the clock (back, forward, rollback trick)
  against raids, the window and revenge; splitting absences to dodge raids (only < 30 min is meant to); a theft never above the deposit; the biggest
  win of one raid (revenge × Huge bag at the cap); dismissing news without collecting.
- **architect:** final review of all of M6 against M6a.md, M6b.md, the GDD and the rules.
- **ui-designer:** broken or confusing only (polish waits for M10).

## 6. Risks
- **Splitting the absence** touches the code every return runs through. Mitigation: `creditAway` is already additive and tested; criterion 4's
  property test and the existing offline tests must pass unchanged when no raid comes.
- **Normal income** changes callers in five files; a missed one makes damage lower a reward. Criterion 8 tests each.
- With shields from the unlock and Bold safes, frequent Bold players may never lose anything; that is in line with the principle, but defending
  may feel empty for them. Report in criterion 15; M7 (daily shield) and M9 tune it.
- The bottom bar is full (STATUS, M7/M10); the raid log needs a place that works now.

## 7. Open decisions (the user decides)

**A. When in the absence a raid comes (study: "fix when the theft is counted")**
- *a. A counter of time away (built in §3.3):* after the 30-min grace of each absence, time adds up; at 2 h a raid comes, at that exact moment.
  Pro: no luck of timing; short absences add up the same as a long one (the principle); the theft is bounded (about 2.5 h of filling). Con: one more
  saved number; a raid can come near the start of an absence if the counter was nearly full.
- *b. At the return, on the whole deposit:* simplest. Con: punishes long absences most (up to 50% of 6-8 h), the study's worst case.
- *c. A random moment (the study):* Con: luck decides the loss, as the study found.
- **Recommendation: a.**

**B. Thefts: "at most 1 per absence" only, or also "at most 1 per day"**
- *Per absence only:* the user's rule as stated. Con: a player with many visits can lose 2 thefts a day while one long absence loses 1: frequent
  players punished more, against the principle.
- *Per absence and at most 1 per 24 h:* nobody loses more than one theft a day; the second daily raid can only hit a shield. Con: less loss overall,
  so less tension (M9 can raise it).
- **Recommendation: per absence and 1 per 24 h** (the principle wins).

**C. What a "day" is for the limits:** a rolling 24 h of game time (no time zone, can't be gamed by midnight, works offline) or the local calendar day
(the same day as M7's login, but core then needs the time zone passed in and a midnight can allow 4 raids in a few hours).
**Recommendation: rolling 24 h of game time.**

**D. Shield sources before M7/M8** (GDD §9.3 lists daily login, safes, ads, bundles)
- *2 shields when the Launch Pad opens:* teaches the system with a blocked raid first. Cheap.
- *Bold's empty safe becomes a shield safe (from the Launch Pad on):* GDD §8.2 says "Shields join the safes in M6b"; ties defending to raiding; coins
  per energy unchanged. Con: one more safe kind on the raid screen.
- *A Turbo shield card:* GDD §10 lists it. Con: Turbo fills often, so active players would always have 3 shields; needs a "rare" weight.
- *A free daily shield now:* that is M7's login reward; building it twice is waste.
- **Recommendation: the first two now; the Turbo card waits for M9 with all shield sources.**

**E. A shield safe in a Big or Huge bag:** +1 always, or ×2/×3 like other safes. ×3 fills the max of 3 at once. **Recommendation: +1 always**
(shields stay scarce; the screen says "+1 shield").

**F. How revenge pays, and the rest**
- *+50% loot (GDD §8.3), within the 15% cap:* one place (`lootFactor`); with a Huge bag it pays back roughly what a theft takes (about 45-75 min of income).
- *Get the stolen coins back on success:* clear story, but makes a theft free for anyone who avenges, and pays from the deposit's size, not the
  raider's income (against the user's rule on loot).
- *Both:* too generous.
- Rest: revenge never starts a rest (STATUS recommendation), so a player can avenge and raid in one visit; at most 2 extra raids a day.
- **Recommendation: +50% within the cap; no rest.**

**G. Revenge on a raid a shield blocked:** yes (the raider still tried; more to do for players who defend well) or only after a theft.
**Recommendation: yes.**

**H. Does a theft free deposit time (M5 note 2)?** No: the loss is real, simple, and doesn't depend on timing. Yes: the deposit refills, so long
absences hide the theft (against "being away long may cost a little"). **Recommendation: no.**

**I. Damage and "normal income" (M5 note 4):** rewards and the repair price ignore damage (else damage hurts twice and makes the repair cheaper), while the
deposit and waiting times show the damaged rate (honest). Alternative: damage counts everywhere (simpler, one function). **Recommendation: the split in §3.4.**

**J. Which line is damaged:** a random line with a mechanic (seeded; fair on average), the best-paying one (harsh, predictable), or the cheapest one
(mild). **Recommendation: random among lines with a mechanic.** Repair costs the same whichever line it is.

## Decisions by the user (2026-12-15) — these override anything above
The plan is **approved**. Numbers are rough and tuned in M9.
- **A-J:** as recommended in the open decisions above, including B: at most 1 theft per absence **and** at most 1 theft per 24 h (plus at most 2 raids a day, shielded ones included).
- **Screens (`docs/ui/defending.md`):** D1-D8 as recommended ("Fix" for the damage, log in the bottom bar, shield icons under energy, green Fix button, Fix later opens "Pay or watch an ad", "rest ended" alone doesn't open Welcome back, deposit first then news), except:
  - **D7, revenge style:** a **red that is not too intense** (not the alarm/danger red) with a **bold, angry comic font**. No blood, no gore (age rating, cartoon tone). Flames/fist art can come in M10.
  - **D9: the limits are not shown on screen** (engagement: players shouldn't know when they are safe). At most a line like "Shields protect you while you're away", with no numbers.
  - **Bottom bar ordered by priority:** Shop, Raid, Turbo, Capsule, Log (only the unlocked ones, in this order). Final placement may be tuned in M10.

## As built (implementer, 2026-12-15)
Steps 1-11 are built on `m6-raids-defense`, one commit per step. Tests: 1052 before the work, 1125 after (plus the 1 expected fail, the known
clock-rollback trick). `npm test`, `npm run typecheck`, `npm run build` and `npm run build:test` pass after every step.

### Deviations from the plan (each the simplest safe option; the brief check may disagree)
1. **A raid's `maxCoins` that isn't a number** (a v10 save edited by hand) drops only the open raid, like other broken raid fields, instead of refusing
   the whole save. A missing one in a v9 save is filled by the migration with `raidLootCap` (an open v9 raid pays exactly as before).
2. **Shields at unlock live in `startEra`,** so the era change, the test saves (`startState`) and the v9 migration all give the same 2 shields; the
   `shieldsGained` event with source `unlock` comes from `changeEra`.
3. **Raid helpers got optional parameters instead of new functions:** `raidLayout(raid, content, state?)` (without a state: the last era's safes),
   `raidContents(raid, maxCoins = raid.maxCoins, content)`, and the private `beginRaid(…, targetId | null, …)`. `pickTarget` is exported as `pickRaider`.
4. **The revenge bonus is on coins only.** Energy loot keeps the plain bag size (×1.5 would give 4.5 energy). Open decision 2.
5. **Analytics:** a revenge sends `revenge_started` instead of `raid_started` (with `kind`); `raided` sends the stolen amount as minutes of normal income
   (one decimal), the shields left and whether a line was damaged.
6. **Simulator:** the damage cost is measured exactly (the same return without raids and damage, against the real one) instead of `lineShare`;
   `SimOptions.m6` is a plain on/off. The study's variants are content settings (`withoutIncomingRaids` and edited `defense` numbers).
7. **Screens (step 10), function first:** everything in §3.8 is there, without the animations of `docs/ui/defending.md` §2.6, §2.8, §3 (crack,
   smoke, sparks), §4.2 (fly-in) and the face in the revenge title; the found shield only pops the chip. The log shows 4 entries (10 are kept);
   the blocked row of "Welcome back" has no REVENGE button (revenge on a blocked raid is in the log); there are no short raider names yet, so the
   blocked row says "Your shield stopped Rocket Rita!"; the one-time hint after the first theft is left out (its text named the limits, which D9
   removes; the first arrival note teaches shields instead). All listed in STATUS "Put off" for M10. Nothing was checked in a browser (the
   implementer doesn't use one): the layouts at 320×568, 360×640 and 390×844 are unverified.
8. **Bottom bar:** the buttons after the Shop take the places in the user's order (Raid, Turbo, Capsule, Log) with no gaps (`navPlaces`), so a
   button moves one place to the right when an earlier one opens (Log is third in the Launch Pad, fourth from Orbit on).
9. **Era news** on the moving screen for the Launch Pad: "New here: shields and revenge, deposit up to 6h". The first arrival there shows
   "New: raiders may visit while you're away. Your 2 shields stop them, and collected coins are safe."
10. **The fixture content** (`src/content/fixture.ts`) got the defense block (era "moon") and Bold's shield safe, so core tests cover them.

### Checker test files changed (only what the new rules require)
- `src/core/m1.qa.test.ts` (2 places), `src/core/m2.qa.test.ts`, `src/core/m3.qa.test.ts`, `src/core/m4a.qa.test.ts`: save version 9 → 10;
  `m3.qa.test.ts` also expects the new `defense` default in a migrated M2 save, and allows `defense.era` as a fixture difference (AC 23 list).
- `src/core/m4a.qa.test.ts`: the "absence of years" test runs with incoming raids off (`maxRaidsPerWindow: 0`), since a theft is now meant to take
  part of a long absence's deposit.
- `src/core/m5b.qa.test.ts`: a migrated v6 raid now has `maxCoins: raidLootCap(old)` and the `defense` default; the raid targets test includes `maxCoins`.
- `src/core/raid.exploit.test.ts`: the fuzzed raw raid gets a `maxCoins` field (without it every fuzzed raid was dropped).
- `src/core/eraChange.exploit.test.ts`: a `raided` event's stolen coins count as money that left the player.
- `src/sim/m3.qa.test.ts`: the "no first-era actions" list includes `repair`.

### Simulator (criterion 15), `npm run sim -- --until galaxy --runs 100` and `--m6-study incoming --runs 100`
- `--compare --era launchPad`: every limit holds. Until Galaxy: **no S1-S4 problem** (stuck 0, broken rules 0; S3 visits without a purchase
  24.5% at most, Impulsive in Galaxy, limit 40%).
- Offline income lost to raids (as built), Launch Pad / Orbit / Galaxy:

  | Type | Launch Pad | Orbit | Galaxy |
  |---|---|---|---|
  | Active | 0% | 0.3% | 0.3% |
  | Optimizer | 0% | 0% | 1.1% |
  | Casual | 4.3% | 7.3% | 7.2% |
  | Impulsive | 4.4% | 3.0% | 2.5% |
  | Slow and steady | 7.1% | **22.1%** | 13.5% |
  | Idle | **30.1%** | **30.8%** | **29.0%** |

  Returns with a loss: Idle 72-98%. Era time: Idle +19% / +6% / +16%, Slow and steady +11.7% in Galaxy. Frequent types lose the least (the principle holds).
- **Serious by criterion 15: Idle (and Slow and steady in Orbit) lose more than 15%.** Cause: when the daily window doesn't allow a raid at its due
  moment, the raid waits **inside the same absence** until the window frees, and then steals from a much fuller deposit. The plan's "about 2.5 h of
  filling" holds only for raids that come on time.
- Variants (study, same seeds): "no daily limits" gives Active about 22% and Impulsive about 26% (frequent players punished: worse); "2 thefts a day"
  gives Slow and steady 22-26% and Casual about 15%; "no shields at the start" is close to as built.
- **Tried and reverted** (not committed): "a raid comes only at its due moment; if the window doesn't allow it then, it waits for a later absence"
  (one line in `creditAwayWithRaids`). Every type then loses at most about 12%: Idle 10.9 / 12.2 / 10.6%, Slow and steady 6.8 / 7.7 / 7.8%,
  Casual 7.5 / 3.0 / 5.2%, the frequent types 2.3% or less.

### Rule change after the build (user decisions of 2026-12-15, after the first report)
The first report showed the Idle type losing about 30% of its offline income. The user first chose a 10-15% share per theft, then replaced it
(before it was committed) with the rules below; those are what is built.
- **Up to 3 raids per absence** (`defense.maxRaidsPerAbsence: 3`) and **at most 3 raids in any 24 h** (`maxRaidsPerWindow: 3`), shielded ones
  included in both. `maxTheftsPerWindow` and the "1 theft per absence" rule are **removed**. Each raid still needs its 2 h of counted time after the
  30-minute grace; its moment is set by the counter (no random time). A raid the day's limit doesn't allow yet waits with its counter full, inside
  the absence or in a later one (unchanged). After the 3rd raid of an absence the rest of it still counts (at most one raid's worth).
- **One theft cap per absence** (`absenceTheftCap: [0.2, 0.3]`): drawn **once per absence, at its first theft** (not at its start, so absences
  without a theft don't use the rng), with the saved rng: deterministic and the same after a reload. Each theft takes its 30-50% draw
  (`stealShare`, unchanged) of the deposit, limited to `cap × (deposit now + stolen so far in this absence) − stolen so far`. So all thefts of an
  absence take at most the cap of the deposit's coins, at every moment, and the player keeps at least 70-80% of them.
  **Note:** with these numbers the 30-50% draw never binds (it is always above the cap): the first theft takes the whole cap of what the deposit
  holds, later thefts take the cap's share of what it earned since. M9 may want the two ranges to overlap.
- **Only the deposit is stolen,** never coins held or energy (as built; now tested). Revenge bonus on coins only, and a theft from an empty deposit
  still damages a line (both as built, decided by the user). Short raider names: M10 (in STATUS).
- **Tests** (`src/core/defense.test.ts`): limits for random absences (≤ 3 per absence, ≤ 3 per 24 h), 3 raids in a long absence with shields
  counted, a held-back raid in the next absence; the cap for a long absence with late raids (up to 30 days), three thefts sharing one cap, 400
  short absences collected or not, every era from the Launch Pad, coins held and energy untouched, and a reload. `src/sim/m6.test.ts`: one absence's
  thefts never above the top of the cap. Tests 1125 → 1131 (plus the 1 expected fail).
- **Simulator:** the study's table gained "of it theft, max" (`M6EraStats.worstTheftShare`); its variants now compare a 10-15% cap, 2 raids per
  absence and per day, no shields at the start, and no daily limit.
- **Damage starts at the return** (user decision 2026-12-15, second round): `raidNow` only picks the line (it is in the log entry and the `raided`
  event); `creditAwayWithRaids` sets `defense.damagedLineId` after crediting the whole absence. So the absence earns its full rate (minus the
  thefts), the line pays 50% from the return until fixed, and with several thefts only the first picks a line (none if one is damaged already).
  A line damaged before the absence stays damaged during it. No save change (v9 → v10 is unaffected; tested).
- **"Welcome back" shows the whole absence** (same decision): `DefenseView.thefts` (core) adds up the unseen thefts: count, total stolen, the
  newest one's id, the raiders' names without repeats (newest first) and the damaged line. `raidNewsTexts` makes one card of it: "Rocket Rita
  and 2 others stole $30.1K" (or "… in 2 raids" for one raider several times), "and damaged your Jet!", "Your Jet earns half until fixed."
  Face and REVENGE are the newest thief's; Fix as before; blocked raids keep their own row. `ReturnModal` needed no change (`fitWidth` shrinks a
  long line 1 to 396 gu; not checked in a browser). `docs/ui/defending.md` §2.4 and §7.1 have the note.
- Tests for both: a long absence with an early theft earns the same as without damage minus the thefts, at 4 h to 3 days; the line is damaged
  after the return; a line damaged before stays damaged and no new one is picked; reload; a v9 save; the totals in the core view and the card
  texts (three raiders, two, one raider twice, empty deposits). Tests 1131 → 1135 (plus the 1 expected fail). No checker test file changed.

`npm run sim -- --m6-study incoming --runs 100`, as built (rule change and damage from the return), offline income lost, mean:

| Type | Launch Pad | Orbit | Galaxy | Returns with a loss | Worst absence (max) | Era time, median |
|---|---|---|---|---|---|---|
| Active | 0.1% | 0.5% | 0.5% | 8-20% | 28.9% | -2% to +2% |
| Optimizer | 2.5% | 0.1% | 6.8% | 3-40% | 29.3% | -1% to +1% |
| Casual | 5.8% | 7.5% | 7.5% | 30-43% | 30.0% | +1% to +5% |
| Impulsive | 4.4% | 4.5% | 3.4% | 15-32% | 29.5% | -1% to +7% |
| Slow and steady | 8.1% | 16.8% | 14.3% | 55-70% | 30.0% | -1% to +4% |
| Idle | **24.1%** | **22.5%** | **21.7%** | 86-99% | 30.0% | **+17%** / +1% / +5% |

The worst absence now stays at the theft cap (30.0% at most; before the damage change up to 58%). Offline damage is 0.0% for every type: the
simulated players fix the line on return, so the damage's cost is now the fix price (repairs 0-5.6% of income) and play time at half pay until
it is paid, which "offline income lost" doesn't count. Variants (same seeds): a 10-15% cap gives Idle 10.9-12.0%, Slow and steady 5.0-7.8%,
Casual 2.7-4.0%, worst absence 15%; 2 raids per absence and per day gives Idle 19.3-20.6%; no daily limit gives Active about 17% and Casual
16-21% (the daily limit protects frequent players). `--until galaxy --runs 100`: no S1-S4 problem (stuck 0, broken rules 0, S3 24.0% at most,
Impulsive in Galaxy, limit 40%); rules 0 of 25 missed. The principle holds: the frequent types lose the least.

*The first table of this rule change (damage during the absence, 2026-12-15), kept for comparison:* Idle 28.5 / 27.1 / 27.3%, Slow and steady
13.1 / 19.5 / 19.0%, Casual 8.5 / 10.6 / 10.4%, Impulsive 6.5 / 6.5 / 5.8%, Optimizer 2.7 / 0.1 / 10.0%, Active 0.1 / 1.1 / 0.9%; worst absence up to 58.3%.

### Open decisions (for the user; the rule is a choice, so nothing was changed)
*Decided by the user on 2026-12-15:* 1 by the rule change above; 2 coins only; 3 keep the damage; 4 short names in M10.
1. **When the window holds a raid back** (criterion 15).
   - *As built, it waits inside the absence:* the raid still comes in a long absence. Pro: long absences "cost a little" for sure. Con: Idle loses
     about 30% of its offline income (aim ≤ 15%), Slow and steady up to 22%.
   - *It waits for a later absence (tried, one line):* Pro: every type at about 12% or less, still the least for frequent players; simpler to explain
     ("a raid comes 2 h into your counted time away"). Con: a long absence right after two raids is safe, so long absences lose a little less often.
   - *Keep it and lower the stolen share for late raids, or cap a theft at so many hours of filling:* Pro: keeps the raid. Con: one more rule and number.
   - **Recommendation: the later absence** (fixes the serious finding with the smallest change; M9 can raise the share if defending gets too mild).
2. **Revenge bonus on energy loot:** coins only (as built: energy stays a whole number, energy can't be bought, so less pressure) or energy too
   (rounded down; consistent "+50% loot" text). **Recommendation: coins only**, and the screens say "+50% loot", which M10 may make "+50% coins".
3. **A theft from an empty deposit still damages a line** (as built, the plan's rule). Alternative: the raider skips a player with an empty deposit
   (kinder, needs no text). **Recommendation: keep it for now** (it is rare once a mechanic works) and decide in M9.
4. **Short raider names** ("Rex", "Rita") for the blocked row and messages need a content field per character. **Recommendation: add them in M10**
   with the final cast art.

## Decisions by the user after the full M6 check (2026-12-15)
- **Theft card, several raids:** the card says how many times the player was raided and the total lost, e.g. "You were raided 3 times and lost $1.43ab"
  (one raid: "Rex stole $X" as now). Who attacked is seen on Revenge and in the log.
- **What counts as a visit (exploit finding 2):** the 30-minute grace restarts only after a real visit: the player **collects the deposit or stays about
  60 seconds** in the game. Glimpses shorter than that without a collect keep counting as the same absence. Numbers rough (M9).
- **For M8 (already in GDD §12, "Deposit collected ×2"):** the user wants the ad bonus on the collected deposit; collecting with it counts as a visit.

### As built: fixes after the full M6 check (implementer, 2026-12-15)
Five commits on `m6-raids-defense` (`08e350f`, `ecb5862`, `d7606c2`, `6e46127`, and the docs). Tests 1206 (+2 expected fails) before, 1220
(+2 expected fails) after; `npm test`, `npm run typecheck`, `npm run build` and `npm run build:test` pass.

**Rules and money (core):**
1. **What counts as a visit:** `defense.visitSeconds: 60`. New `defense.absence: { seconds, raids, visitSeconds } | null`: a return in mode
   "deposit" opens or continues it; play (`advancePlayTime`, so every tick) adds to `visitSeconds` and ends it at 60 s; `collectDeposit` and an era
   change end it. `creditAwayWithRaids` gives only the grace left (`graceSeconds − absence.seconds`) and counts the absence's raids on
   (`maxRaidsPerAbsence` over all its returns). A return under a minute (mode "short") neither ends nor extends it.
   **The clock-step `it.fails` in `src/core/m6.exploit.test.ts` stays:** its cheat collects at every 29-minute step, and a collect is a real visit
   by the user's rule, so the steps still dodge the raids (same root cause and fix as the known rollback trick: server time). The 1-second glimpse
   trick without a collect is closed (that test now expects the raids of one long absence).
2. **Thefts until the next collect:** `defense.theft: { stolen, cap } | null` replaces the per-absence cap: drawn at the first theft after a collect,
   kept across absences, cleared by `collectDeposit` and the era change. Each theft is limited to `cap × (deposit + stolen) − stolen`, so several
   uncollected absences never take more than one long absence (tested: six 9-hour absences with a minute of play between and no collect).
3. **Revenge raid without its log entry:** `RaidState.revengeEntryId` (revenge raids only). `normalizeRaid` keeps a revenge raid if its entry is
   in the log (avenged, same raider), or has left a full log (its id older than every id there and below `nextLogId`); anything else is dropped as
   forged. A revenge raid saved before the field existed takes the newest avenged entry of its raider, as before, or is dropped.
4. **Simulator broken-rule checks** (`src/sim/m6.ts` `checkRaidRules`, called on every return): at most 3 raids per absence and in any 24 h,
   thefts never negative or above the deposit, the thefts since the last collect within the top of the cap, coins held and energy never taken.
   Counted from the return's events, with a float tolerance of 1 µs on the window (the first version flagged raids that came exactly when the
   oldest left the window).

**Screens (texts in `defenseTexts.ts`, `raidTexts.ts`, `raidCast.ts`, with tests):**
5. Several thefts: "You were raided {n} times" / "and lost {$X}!" (or "but your deposit was empty."); one theft unchanged. `raidersText` is gone.
   The card is built from the unseen log entries, so the load after a reload shows the same card.
6. "You were away …" is left out when the return was under a minute (`awayLine`); the row stays empty (M10).
7. "Too late for revenge" chip (cardDim fill, faint outline, muted small text, not interactive) in the REVENGE place when revenge ran out and wasn't taken.
8. No bag affordable: the note "Not enough energy: a Small bag ×1 in {time}"; each level whose smallest bag the energy can't pay shows
   "Need energy" with **its own** wait (Safe 1 energy, Bold 2, Reckless 3, so the times differ by row), disabled; a tap on a level says what the
   smallest bag needs and when (`pickBagRefusal`). The same on the revenge sheet.
9. Bag full: `raidContents` and the running view give an opened safe what went into the bag (the safe that filled it only the room left); the
   opening animation and the end page use the raid with that safe opened. Closed safes keep their own amounts on the end page.
10. Shields: `RunningRaidView.shields` (what the opened shield safes add now: none at the max or before the era of defending). The loot line, the
    stop button and the end say "1 shield" (e.g. "Loot: 1 shield", "You got $5K, 2 energy and 1 shield!"; the tile keeps "+1 shield"); the raider
    says its "found" line instead of "Haha, empty!".
11. "Fix" on the damaged card in `FONT.button`; a revenge raider opens with "You again?!" (moment `again`, shocked face); the first "Turbo is
    ready" message (and its sound) waits until "Welcome back" is closed, and is dropped if the card was picked meanwhile.

**Deviations and notes**
- **No save version change:** `absence`, `theft` and `revengeEntryId` are new fields in version 10 (M6 isn't merged yet). A v10 save without them
  loads with none (no open absence, no theft since the collect, the revenge entry looked up as before); a wrong type is refused like other fields.
- The loot sentences say "1 shield" (not "+1 shield"): "Loot: +1 shield" and "You got +1 shield!" read oddly. The tile keeps "+1 shield".
- Not checked in a browser (the implementer doesn't use one): the chip, the empty away row, "Need energy" rows and the button-font "Fix".

**Checker test files changed (each required by a decided rule):**
- `src/core/m6b.qa.test.ts`: the revenge `it.fails` flipped to `it`; AC 12 expects `absence: null, theft: null` in a migrated defense; AC 3's "100
  absences of 29 min add nothing" now plays 60 s between them instead of 30 s (30 s is no longer a visit).
- `src/core/m3.qa.test.ts`, `src/core/m5b.qa.test.ts`: the migrated defense has `absence: null, theft: null`.
- `src/core/m6.exploit.test.ts`: the glimpse test now asserts the glimpses meet the same raids as one 12 h absence (it asserted 0 raids).

**Simulator.** `npm run sim -- --until galaxy --runs 100`: no S1-S4 problem (stuck 0, broken rules 0 with the new checks, S3 24.0% at most,
Impulsive in Galaxy), rules 0 of 25 missed, guidelines 0 of 27 outside. `--m6-study incoming --runs 100`, as built, offline income lost (mean):

| Type | Launch Pad | Orbit | Galaxy | Worst absence (max) |
|---|---|---|---|---|
| Active | 0.1% | 0.5% | 0.5% | 28.9% |
| Optimizer | 2.5% | 0.1% | 6.8% | 29.3% |
| Casual | 5.8% | 7.5% | 7.5% | 30.0% |
| Impulsive | 4.4% | 4.5% | 3.4% | 29.5% |
| Slow and steady | 8.1% | 16.8% | 14.3% | 30.0% |
| Idle | 24.1% | 22.5% | 21.7% | 30.0% |

The same as before the fixes, as expected: the simulated players collect at every return and play for minutes, so every return is a real visit and
every theft cap starts after a collect. Fixes 1 and 2 only change players who glimpse without collecting.
