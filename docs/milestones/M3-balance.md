# M3 balance: the tuned Garage

Phase B of `M3.md`, 2026-12-10. Tuned on seed 1, accepted on seed 2. Judged by decision 9: engagement rules must pass, finish
times are guidelines. All times are simulated; only a playtest shows how long a person takes.

**Result:** every rule (25 checks) and every guideline (27 checks) passes on seeds 1 and 2. Nothing is outside its range.

## 1. Numbers before and after

| Number | Before | After |
|---|---|---|
| **Goal "Move to the Workshop"** | $250,000 | **$15,000,000** |
| Bicycle: pay / level growth | $2 / ×1.08 | $1 / ×1.28 |
| Bicycle: repair time, base price, mechanic | 1.5 s, $5, $50 | unchanged |
| Scooter: unlock / pay | $100 / $40 | $300 / $10 |
| Scooter: level base / growth / mechanic | $100 / ×1.12 / $800 | $200 / ×1.17 / $2,000 |
| Motorbike: unlock / pay | $1,500 / $500 | $3,500 / $100 |
| Motorbike: level base / growth | $1,500 / ×1.13 | $2,500 / ×1.14 |
| Scooter and Motorbike repair times, Motorbike mechanic | 4 s, 10 s, $10,000 | unchanged |
| Pro Wrench | $250 | $1,000 |
| Tap Gloves | $600 | $2,000 |
| Chain Oil | $1,200 | $12,000 |
| Fast Pump | $3,000 | $15,000 |
| Scooter Decals | $7,500 | $30,000 |
| Garage Lights | $15,000 | $100,000 |
| Moto Toolkit | $30,000 | $200,000 |
| Impact Driver | $60,000 | $1,000,000 |
| Air Compressor | $100,000 | $1,500,000 |
| Neon Sign | $175,000 | $6,000,000 |
| Shop effects (×2, Garage Lights ×3) | | unchanged |
| Progress per tap | 5% | 8% |
| Deposit cap 3 h | $2,000 | $500,000 |
| Deposit cap 4 / 5 / 6 / 8 h (placeholders until M4) | $20K / $100K / $500K / $2.5M | $20M / $100M / $500M / $2.5B |

### Why
- **Bicycle growth ×1.28, pay $1.** At ×1.08 the Bicycle alone carried the whole era: more than half of the Active players never unlocked the
  Scooter. Now it starts the game and slows down around level 25, so each line takes over from the one before. $1 also makes the first minute last
  long enough to see levels, mechanic and first milestone one after the other (T2, T11).
- **Scooter and Motorbike pay less and cost more.** They are still 4 and 4 times better per second than the line before at level 1,
  which makes an unlock feel like a step, but one unlock no longer ends the era (T1, T11).
- **Shop prices spread over the whole era** instead of the first half. In the last 8 minutes a new item, milestone or the goal comes every 1-2 minutes
  (T6, T12).
- **Garage Lights at $100K and Moto Toolkit at $200K are cheap on purpose.** An earlier candidate with $200K and $1M passed every target too, but a player who
  always buys the cheapest thing in one long sitting then waited up to 10 minutes between two meaningful purchases and needed about 50 minutes (§4).
- **Progress per tap 8%.** With 5%, taps give Active players only 8.1% of their income (T13 wants at least 10%; everything else still passes). Tap Gloves make it 16%.
- **Goal $15M** is 2.5 times the last shop item, so the last item is worth buying and the final saving takes under 2 minutes (T6, T12).
- **3 h deposit cap $500K**, 3.3% of the goal (T14): affordable on the first return, after which Casual players buy it (82% do before the goal).
  The higher caps moved up only to stay ascending and above the goal (one upgrade per era, decision 4).

## 2. Results per player type (seed 1, 1,000 players each)

Goal time is active time for one-sitting players and time since installing for the others. Stall = longest active time between meaningful purchases.

| Player type | Goal, median before | Goal after: fastest 1% / 10% / median / slowest 10% / 1% | Too fast before → after | Too slow | Stall before: median / p90 | Stall after: median / p90 / p99 |
|---|---|---|---|---|---|---|
| Active | 2:41 | 17:02 / 17:41 / **18:32** / 19:20 / 20:04 | 100% → 0% | 0% → 0% | 1:56 / 1:57 | 1:53 / 1:58 / 2:20 |
| Optimizer | 0:48 | 9:57 / 10:42 / **12:30** / 13:55 / 14:50 | 100% → 1.2% | 0% → 0% | 0:12 / 0:13 | 1:36 / 1:48 / 1:57 |
| Casual | 3:03 | 6.0 h / 7.7 h / **15.4 h** / 18.6 h / 20.1 h (12:57 active) | 100% → 0% | 0% → 0% | 1:56 / 1:58 | 1:45 / 2:00 / 2:07 |
| Impulsive | 2:25 | 3.7 h / 4.1 h / **5.0 h** / 5.8 h / 6.3 h (9:56 active) | 100% → 2.5% | 0% → 0% | 0:55 / 1:02 | 2:01 / 2:49 / 3:35 |
| Slow and steady | 2:10 | 8.7 h / 9.3 h / **12.2 h** / 15.1 h / 15.8 h (15:05 active) | 100% → 0% | 0% → 0% | 0:53 / 1:03 | 2:05 / 2:10 / 3:15 |
| Idle | 3:21 | 35.8 h / 39.9 h / **48.4 h** / 56.3 h / 60.2 h (8:01 active) | 98.4% → 0% | 0% → 0% | 1:58 / 2:00 | 1:49 / 2:06 / 2:28 |
| Mix: standard | 2:56 | 11:25 / 18:31 / 13.9 h / 48 h / 57.6 h | 99.7% → 0.3% | 0% → 0% | 1:56 / 1:59 | 1:51 / 2:09 / 3:06 |

### What they experience
- **Active, one sitting:** first upgrade after 7 s; mechanic 0:48; Bicycle level 10 at 0:56; first shop item 2:09; Scooter 2:25; Tap Gloves 4:47; Scooter
  mechanic 5:22; Motorbike 8:39. Around 10:00 a highlight: Garage Lights (all pay ×3), Motorbike level 10 and its mechanic within 15 s. Then one thing every
  1-2 minutes up to Neon Sign (16:41), and the goal at 18:32. 22 meaningful purchases and about 80 other level-ups (5-6 purchases a
  minute); nothing is affordable for at most 11 s (p90).
- **Casual, first visit (6-10 min):** 8-12 meaningful purchases; mechanic at 1:01, Scooter at 2:49, usually Chain Oil before leaving.
- **Casual, second visit (about 8 h later):** the 2 h deposit pays for the 3 h cap, the Motorbike (64% don't have it yet) and several
  shop items: about 8 meaningful purchases in the first 20 s, then one thing every 1-1.5 minutes (median 13 meaningful purchases in 6 separate moments). 23% reach the goal in this visit, the others find it affordable when they come
  back the third time.
- **Idle:** mechanic 1:46, Scooter near the end of the first 5 minutes (86% get it); 14 meaningful purchases on day 2; the goal is affordable at the start of day 3.

## 3. Rules and guidelines

Worst value of each target; 1,000 players per preset, fast mode.

| Target | Allowed | Seed 1 | Seed 2 |
|---|---|---|---|
| T2 first mechanic, Active p90 | ≤ 2:00 | 1:00 | 0:59 |
| T6 stall, Active median / p90 / p99 | ≤ 3:00 / 4:00 / 6:00 | 1:53 / 1:58 / 2:20 | 1:53 / 1:57 / 2:20 |
| T6 stall, other presets p90 (worst: Impulsive) | ≤ 6:00 | 2:49 | 2:45 |
| T7 visits with a meaningful purchase | ≥ 90% | 100% | 100% |
| T8 mechanic in the first visit | ≥ 90% | 100% | 100% |
| T9 nothing affordable, Active p90 | ≤ 1:30 | 0:11 | 0:11 |
| T5 unfinished | 0% | 0% | 0% |
| T1 Active too fast / too slow | ≤ 10% each | 0% / 0% | 0% / 0% |
| T3 too fast, others (worst: Impulsive) | ≤ 10% | 2.5% | 1.4% |
| T4 too slow, others | ≤ 10% | 0% | 0% |
| T15 Active fastest / slowest 1% | ≥ 12:00 / ≤ 40:00 | 17:02 / 20:04 | 17:02 / 20:01 |
| T10 median against the Optimizer (worst: Active) | ≤ 3× | 1.48× | 1.48× |
| T11 Scooter / Motorbike, Active median | 1:30-4:00 / 5:00-10:00 | 2:25 / 8:39 | 2:25 / 8:42 |
| T12 least bought item / items owned by Active | ≥ 50% / ≥ 80% | 100% / 100% | 100% / 100% |
| T13 income from taps, Active median | 10-40% | 12.3% | 12.4% |
| T14 3 h cap, share of the goal | 2-10% | 3.3% | 3.3% |

`--compare --seed 2`: every limit holds (largest difference of a median goal time: 0.13%). `--exact --seed 2`: all rules pass, T2 p90
0:59; T6 Active 1:53 / 1:57 / 2:22, worst other preset 2:45.

**About seed 2:** it was run for two candidates. The first one passed as well and was replaced because of the cheapest-first player in §4
(found on seed 1), not because of a seed 2 result. No number was changed after a seed 2 run of the final candidate.

## 4. Players who don't fit a preset

The presets are very similar inside a crowd (±20-30% on taps, looks and visits), so the narrow results above say little about people who play
differently. Extra checks with changed *Active* traits (one sitting, seed 1, throwaway script, 300 players each):

| Player | Goal, p10 / median / p90 | Longest stall, median / p90 |
|---|---|---|
| Never taps to speed up | 21:30 / 21:50 / 22:20 | 2:06 / 2:09 |
| Looks every 6 s, buys 1 thing per look | 19:00 / 20:00 / 21:10 | 1:56 / 2:13 |
| Half the taps, 25% mistakes, looks every 5 s | 21:40 / 22:20 / 23:20 | 2:01 / 2:12 |
| Distracted: looks every 10 s, few taps | 22:50 / 23:40 / 24:20 | 2:08 / 2:29 |
| No taps, looks every 8 s, rarely plans | 26:10 / 27:30 / 29:50 | 3:52 / 4:47 |
| **Never plans: always buys the cheapest thing** | 29:50 / 35:10 / 38:20 | 4:12 / 4:39 |

The last one was 44-54 minutes with stalls of 8-11 minutes in the earlier candidate. It is the weak spot of the Garage: such a player always has something to buy
(nothing affordable for at most 30 s), but mostly small levels. The *Impulsive* preset plays this way too, but in short visits, where the deposit helps.

## 5. Sensitivity (seed 1, one number changed at a time)

Active median 18:32. Too slow is 0% in every row, and every rule passes in every ±10% row.

| Change | Active median, -10% / +10% | Too fast, Optimizer, -10% / +10% (now 1.2%) | Largest change for the others |
|---|---|---|---|
| Goal cost | 18:21 / 18:44 | 2.4% / 0.7% | Slow and steady ±0:11 |
| Bicycle pay | 19:17 / 17:54 | 0% / 1.1% | Slow and steady +1:22 / -0:58 |
| Scooter pay | 19:09 / 18:00 | 0.4% / 1.4% | Slow and steady +0:39 / -0:23 |
| Motorbike pay | 19:08 / 18:02 | 0% / **13.7%** (outside T3) | mix too fast 0.2% / 1.3% |

- Impulsive players too fast stay at 2.5% in all rows; Casual, Slow and steady, Idle and Active stay at 0%.
- **The goal cost is a weak lever:** half of it gives 16:50, twice gives 19:44, because income grows so fast at the end. To make the era longer or shorter, change
  the pay of the lines.
- The fast end of the Optimizer (p10 10:42, limit 10:00) is the tightest value.

## 6. For later milestones

- **Deposits are huge next to a 20-minute era.** At the end of the Garage 2 h of income is about 60 times the goal, so Casual players reach the goal with a median of
  63 times its price earned (Active 1.9, Idle 5.6). With the GDD §5 formula that is about 39 Blueprints for Casual and 6 for Active, and an uncollected deposit would be
  carried into the Workshop (M3-review.md, M4 note 1). M4 has to decide about it (options in the M3 phase B report).
- **The third visit has nothing but the goal** for most Casual, Impulsive and Idle players. It counts as a visit worth making, but the goal button comes in M4; until
  then a tester who has bought everything only sees levels.
- **Needs a human playtest:** how long it takes a person; whether the purchases in the first 20 s of a return feel like a reward or a blur; whether 8% per tap feels
  good; whether the Bicycle standing still around level 40 feels wrong.

## 7. Commands

Put `TMPDIR=/home/oteac/Iddle-game/.tmp` in front (M3.md §6).

```
npm run sim                             # seed 1: tables in §2 and §3
npm run sim -- --seed 2
npm run sim -- --exact --seed 2
npm run sim -- --compare --seed 2
npm run sim -- --sweep eras.garage.goal.cost=13500000,16500000,7500000,30000000
npm run sim -- --sweep eras.garage.lines.bicycle.basePay=0.9,1.1
npm run sim -- --sweep eras.garage.lines.scooter.basePay=9,11
npm run sim -- --sweep eras.garage.lines.motorbike.basePay=90,110
npm run sim -- --player casual:3        # one Casual player, with the timeline
npx vitest run src/sim/garage.balance.test.ts
```

**Balance test:** `src/sim/garage.balance.test.ts` allows the Active median (18:31 for its 100 players) to move by 5%, not the 15% of the plan. Half the goal cost moves it by only 9% and
twice by 7%, and AC 24 wants both noticed. The crowd is fixed, so a narrow margin doesn't make the test unreliable.
To change numbers on purpose: run seed 1 and another seed, then update `ACTIVE_MEDIAN_SECONDS`, this file and GDD §4.2, §4.3 and §6.

**How the numbers were found:** a throwaway random search (kept the best of a few thousand candidates, scored by the targets, the length of the longest waits and the distance
from the GDD §4.2 values), then rounding by hand to easy prices.
