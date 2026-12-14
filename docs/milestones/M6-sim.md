# M6 simulation study: being raided, and the rest between the player's own raids

2026-12-14, `balance-designer`. Rough numbers (CLAUDE.md, "How deep to check"). For the M6 plan; **nothing here is decided**.
Run it again: `npm run sim -- --m6-study all --runs 1000` (seed 1, about 3 minutes; `incoming` or `own` for one half; `--set` works as usual).
1,000 players per type, fast mode. "p90" = the slowest or worst 10% of players.

## How it was modelled (assumptions, not game rules)
The rules below exist only in the simulator (`src/sim/m6.ts`), as options that are off by default. `npm run sim` prints exactly what it printed before.
- **Being raided** (from the Launch Pad, start of Launch Pad until the first Galaxy is finished): no raid in the first 30 minutes away; at most one raid in each 2-hour block of
  the absence, at a random moment of the block. **The bots raid whenever the rules allow** (the harsh case). A theft takes 30-50% of the deposit at that moment
  and doesn't free cap time. It damages one random producing line (if none is damaged): that line makes 50% for the rest of the absence. The player
  repairs it on return, for 15% of the line's last level-up price. Damage while playing is not modelled (the repair always comes first).
- **No shields** in the main runs, as asked. Two extra runs add 1 free shield per day (max 3) to show what M6's shields would do.
- **Own raids** (start of the Workshop until the first Galaxy): one raid, then a rest of game time (energy keeps refilling). Every level costs 3 energy; a 2× stake costs 6, a 3× stake 9.
  **Assumed:** every level still pays 5U per energy, so the loot of Safe is ×3 and of Bold ×1.5 at the new price (Bold's energy safe stays +2). Players take the biggest stake their energy pays for
  ("plain only" for comparison). Their risk level and "spend at once / when full" stay as in their preset.
- Not modelled: revenge, shields from safes or ads, the Turbo energy card's value during a rest, patience (quitting).

## 1. Being raided: at most 1 or at most 2 thefts per absence (no shields)
Ranges are over the Launch Pad, Orbit and Galaxy. The deposit is 80-95% of all income in these eras (68% for the Optimizer), so a share of offline income lost is almost the same share of all income.

| Player type | offline income lost, 1 / 2 | worst absence p90, 1 / 2 (max) | returns with a loss, 1 / 2 | era time, 1 / 2 (median) |
|---|---|---|---|---|
| Active (6 visits/day) | 22% / 41% | 42-46% / 63-66% (72%) | 84-100% / 86-100% | +6-13% / +18-25% |
| Optimizer (15/day) | 23% / 23% | 47% / 48% (73%) | 67-80% / 67-80% | +10-13% / +10-13% |
| Casual (3/day) | 19-20% / 32-38% | 45-49% / 57-62% (68%) | 84-100% / 86-100% | +5-10% / +16-24% |
| Impulsive (10/day) | 26% / 32% | 46-49% / 65-67% (74%) | 91-98% / 92-98% | +24-28% / +32-41% |
| Slow and steady (2/day) | 19% / 30-37% | 42-48% / 57-59% (65%) | 82-100% / 84-100% | +1-18% / +3-27% |
| Idle (1/day) | 19-20% / 30-38% | 43-50% / 52-64% (69%) | 84-100% / 86-100% | +2-10% / +8-23% |

GDD §14 aim: an average non-payer loses at most about 15% of offline income. **Both options miss it without shields.** With what M6 adds:

| Offline income lost (mean) | Active | Optimizer | Casual | Impulsive | Slow | Idle |
|---|---|---|---|---|---|---|
| At most 1, no shields | 22% | 23% | 19-20% | 26% | 19% | 19-20% |
| At most 1 + 1 free shield a day | 18% | 20-22% | 12-13% | 22-23% | 7-11% | 2% |
| At most 1 + shield + **at most 2 raids a day** (shielded ones count) | 4% | 2% | 6-7% | 3% | 6-10% | 2% |
| At most 2 + 1 free shield a day | 38% | 20-22% | 29-35% | 28-30% | 27-33% | 25-30% |

With the daily limit, era times grow by 1-4% (Slow and steady once 16% at p90) and 7-44% of returns show a loss instead of 80-100%.

**Damage and repair.** Damage takes 5-14% of offline income on its own: for players away for long it costs more than the theft, because a theft early in the absence takes little
but the damage runs for hours. The repair is almost free: 15% of the last level-up is worth **1-2 minutes of the damage** (Impulsive, who buys single levels: 18-29 minutes), at most
0.1% of income (Impulsive 1.5-2%). Nobody ever lacked the coins. So the repair button decides nothing, and an ad for a repair would have no value.

**When the raid comes matters.** If only half of the allowed raids come, the long-away types lose *more* (Casual 22-24%, Idle 24-27%), because a raid late in the absence takes 30-50% of a full deposit.

## 2. Own raids: one raid, then a rest
All eras from the Workshop to the first Galaxy. Energy refills 72 per day at most.

| Player type | raids per day: today / any rest | raids' share of income: today / rest 30m or 1h / rest 2h / 1h plain only | energy wasted per day: today / 1h / 2h | Workshop → first Galaxy, median: today / 1h |
|---|---|---|---|---|
| Active | 37.7 / 5.9 | 8.1% / 5.6% / 5.6% / 1.9% | 17.5 / 26.0 / 26.0 | 4.26 d / 4.38 d |
| Optimizer | 26.7 / 13.2 (2h: 9.4) | 10.2% / 9.3% / 9.1% / 4.6% | 0.0 / 0.1 / 9.6 | 2.03 d / 2.08 d |
| Casual | 19.3 / 3.0 | 4.2% / 2.7% / 2.7% / 0.9% | 43.9 / 48.4 / 48.4 | 8.09 d / 8.27 d |
| Impulsive | 25.1 / 9.8 (2h: 8.7) | 10.0% / 10.1% / 9.1% / 4.0% | 1.6 / 3.4 / 8.8 | 5.22 d / 5.32 d |
| Slow and steady | 19.6 / 1.8 | 3.4% / 2.3% / 2.3% / 0.7% | 52.9 / 55.8 / 55.8 | 10.11 d / 10.46 d |
| Idle | 10.1 / 1.0 | 4.0% / 3.2% / 3.2% / 1.2% | 61.9 / 63.4 / 63.4 | 24.1 d / 24.9 d |

Per era with a 1-hour rest and stakes, raids' share ranges: Active 3.5-7.6%, Optimizer 4.6-13.5%, Impulsive 5.7-13.1%, Casual 2.1-3.7%, Slow 1.5-4.2%, Idle 1.8-4.6%.
Spread within a type is large (Active p10 0.2%, p90 12.6%): one 9-energy Bold or Reckless raid per visit either pays a lot or hits the alarm.

What this shows:
- **30 minutes and 1 hour give identical results for every type**: all visits are shorter than 30 minutes and all gaps longer than 1 hour, so either way it means "one raid per visit".
  2 hours starts to cost the frequent players (Optimizer −29% raids, Impulsive −11%, about 9 more energy wasted a day).
- **Energy is wasted at the limit of 10 while away, not during rests.** One raid per visit can use at most 9 energy, so a player with v visits a day uses at most 9 × v of the 72:
  Casual at most 27, Idle 9. That is true today too (Casual already wastes 44 a day). The rest adds 1-9 wasted energy a day.
- **The stake is what keeps raids worth doing.** Without it (plain raids only) raids' share falls to a third.
- Raids' share stays at 2-10%, below the GDD aim of 10-25%. **Paying twice as much per energy** (`--set raids.unitIncomeSeconds=120 --set raids.unitMaxGoalShare=0.005`) with a 1-hour rest
  and stakes gives Active 11%, Optimizer 18%, Impulsive 19%, Casual 6%, Slow 5%, Idle 7%.

## Serious problems
- **None of the S1-S4 kind:** nobody got stuck, money adds up for every player in every run, no rule broke.
- **Being raided punishes playing often.** The limits are per absence, so a player with 10 visits a day is raided up to 10 times a day: Impulsive loses 22-26% and needs 20-28% longer per era
  even with "at most 1" and a daily shield, while Idle loses 2%. A daily limit fixes it (table above). Should be settled in the M6 plan.
- **Without shields or a daily limit, 80-100% of returns show a loss.** That is the "losing too much" worry; it is about how often, more than how much.
- No trick that pays: the stake pays the same per energy as plain raids, and the rest runs in game time. Returning within 30 minutes avoids every raid, as the grace intends.

## Open choices (the user decides)

**A. Thefts per absence: at most 1 or at most 2**
- At most 1: worst absence about 50% of the deposit instead of up to 74%; long-away players lose 19-20% instead of 30-38%; their era times grow by 1-18% instead of 3-27%. Con: less at stake, so shields and revenge matter a bit less.
- At most 2: more tension and more revenge chances. Con: even with a daily shield every type except the Optimizer loses 25-38%, double the GDD limit.
- **Recommendation: at most 1.**

**B. How many raids a day (new, not asked; needed for the 15% aim)**
- A daily limit of 2 raids, shielded ones included, with 1 free shield a day: every type loses 2-10%, about a third of returns show a loss, era times +1-4%. Con: raids become rarer for frequent players, so less to defend and avenge.
- No daily limit: frequent players lose 18-23% even with shields.
- Raids that don't always come (a chance per allowed raid): fewer losses for frequent players but more for long absences (later raids steal more).
- **Recommendation: a daily limit of 2 (to tune in M9), and a fixed rule for when in the absence the theft is counted**, so the shown loss doesn't depend on luck of timing.

**C. Damage and repair price**
- Keep 15% of the last level-up: the repair costs 1-2 minutes of income, so it is a formality and an ad for it is worthless. The damage only matters while away.
- Price the repair in minutes of the player's income (e.g. 10-20 minutes): a real but small choice, and the ad repair gets a point. Con: one more number to tune.
- **Recommendation: price it in minutes of income, about 15** (still far below what the damage takes during one absence). Needs a playtest: does the damaged line feel bad or just noisy?

**D. Rest after the player's own raid: 30 minutes, 1 hour or 2 hours**
- 30 minutes or 1 hour: the same for every simulated type. 1 hour matches the refill (3 energy an hour = one plain raid an hour), so in a long session energy, not the rest, sets the pace.
  With 30 minutes, saved energy could pay for a second and third raid within the same hour of a long session.
- 2 hours: costs players who come back often (Optimizer −29% raids) and wastes more energy.
- **Recommendation: 1 hour.** It does what it was proposed for: left-over energy can't pay for a second raid in the same visit.

**E. Costs 3 / 6 / 9 with 2× and 3× loot**
- Works: no trick, and the stake keeps raids' share near today's. **Needs the loot per raid scaled** so each level pays 5U per energy at 3 energy (Safe ×3, Bold ×1.5); otherwise Reckless pays three times Safe for the same energy.
- Bold's "+2 energy" safe is worth less now (one raid per visit): consider +3.
- **Recommendation: take it, with the loot scaled.**

**F. Raids' share of income (2-10%, aim 10-25%) and wasted energy.** Not for M6: it is the M9 item on energy (refill 10-60 minutes, limit 5-20, payout together). This study adds two facts for it:
with one raid per visit, energy use is at most 9 per visit, and paying twice as much per energy reaches the aim for active types only. A slower refill with a bigger payout per energy is the likely answer.

## Needs a human playtest
Whether one raid per visit is enough fun; whether "you were raided" on most returns feels unfair even when the amount is small; how a 3× Reckless alarm (9 energy lost) feels.

## Brief check of M6 as built (2026-12-15, `balance-designer`, seed 7)
Runs: `npm run sim -- --seed 7` (1,000 per type); `--until galaxy --runs 1000` as built, with `--set defense.maxRaidsPerWindow=0` (nobody raids)
and with `--set defense.repairIncomeSeconds=1e15` (never fix); `--days 60 --runs 300`; `--m6-study all --runs 500 --seed 7`.
- **No serious problem.** Stuck 0, broken rules 0 in every run (also 60 days of repeated Galaxy runs); Garage rules 0 of 25 missed, guidelines 0 of 27;
  S3 empty visits at most 24.5% (Impulsive, Galaxy; limit 40%). The worst absence never loses more than 30.0% of its offline income.
- **First Galaxy finished, median, nobody raids → as built:** Active 4.7 → 4.6 d, Optimizer 2.3 → 2.3, Casual 8.9 → 9.0, Impulsive 5.6 → 5.7,
  Slow and steady 11.4 → 11.6, Idle 27.0 → 28.1 d (+4%). Biggest single era: the Launch Pad for Idle 5.0 → 5.9 d (+18%, one more daily visit)
  and Slow and steady 2.0 → 2.3 d (p90 2.3 → 2.8).
- **Offline income lost (study, mean, Launch Pad / Orbit / Galaxy):** Active 0.1 / 0.6 / 0.9%, Optimizer 1.6 / 0.1 / 6.3%, Impulsive 4.8 / 4.2 / 3.8%,
  Casual 5.4 / 7.8 / 8.0%, Slow and steady 9.4 / 15.7 / 14.1%, Idle 23.7 / 22.5 / 21.2% (returns with a loss: Idle 86-100%). Frequent types lose
  the least; small exceptions: Optimizer in Galaxy (6.3%, its night falls into a 13-hour era) above Impulsive and Active.
- **No trick that pays:** never fixing is slower for every type (first Galaxy +2 to +7%) except Idle (equal). Being raided with shields is
  slightly *good* for Active and Optimizer (−1 to −2%: blocked raids give revenge at +50% with no rest, decision G); small, but it is a reward for
  being raided. Revenge doubles the rare types' raid income (Idle 3.3% → 7.2% of income). Not collecting only leaves more in the deposit to steal;
  staying away longer doesn't dodge (the counter carries over; only returns within the 30-minute grace avoid raids, as intended).
