# M4 numbers: proposal for the 6 eras

Status: proposal (2026-12-10) by the `balance-designer`, approved with `M4a.md` and now in `src/content/`. Starting numbers, rough until M9. **Check with the real simulator: §12.**

**Labels:** **[S]** simulated, **[C]** calculated, **[G]** guessed. All [S] numbers come from a throwaway 6-era copy of the M3 simulator with the real core rules, in fast
mode, seed 1, 40-200 players per type (§10 lists what it leaves out). Its Garage gives the same results as `npm run sim` (Active 18:30, Casual 15 h).
"Visits without a purchase" uses the meaning of M3: no unlock, mechanic, shop item, deposit cap, milestone or goal.

## 1. Summary

1. **Shorter eras than GDD §5.** With 3 lines, an era holds about 6-8 visits before visits become empty. That is about 2 days for a Casual player. Casual finishes the first Galaxy
   around day 9-10, not after 4-5 weeks. Longer eras need more things to buy, not a higher goal price (§2).
2. **Blueprints: at most 10 per era change in eras 1-5, the plain formula in Galaxy** (§4). It removes the reward for waiting, makes luck matter less and makes the "deposit ×2" ad worth more.
3. **Carried money: at most 1% of the goal just bought** (§5). It changes how the first 30 seconds feel and nothing else.
4. **Era prices follow one rule,** not a fixed ×500: the first upgrade of a new era costs about 1/3,000 of the goal just bought (§3).
5. **More milestones after level 50** (pay ×2). Without them the Orbit numbers below become a wall (§3.3).
6. **Help for stuck players helps less than hoped:** neither the hint nor the rush order removes the 9-minute stall of a player who never saves (§8).
7. **Money stays below $1e47 in 90 days,** so normal numbers are enough (§7).

## 2. Length of the eras

### 2.1 Targets and what the starting numbers give
All guidelines. The length is calendar time from entering the era to buying its goal, median **[S]**.

| Era | Casual: target | Casual | Active | Optimizer | Impulsive | Slow and steady | Idle | Never saves* |
|---|---|---|---|---|---|---|---|---|
| Garage (M3, unchanged) | under 1 day | 15 h | 18:30 min | 12:25 min | 5 h | 12 h | 2.0 d | 49 min |
| Workshop | 1 day | 26 h | 16 h | 7 h | 12 h | 39 h | 3.5 d | 17 h |
| Factory | 2 days | 2.3 d | 25 h | 11 h | 31 h | 2.7 d | 6.9 d | 44 h |
| Launch Pad | 2 days | 41 h | 24 h | 11 h | 28 h | 2.5 d | 5.1 d | 35 h |
| Orbit | 2 days | 2.0 d | 30 h | 18 h | 38 h | 2.6 d | 6.0 d | 48 h |
| Galaxy, first run | 2 days | 42 h | 26 h | 16 h | 34 h | 2.2 d | 5.0 d | 40 h |
| **First Galaxy finished, day** | **9-11** | **9.5** | **5.1** | **2.6** | **6.2** | **12.2** | **28.7** | **7.7** |

\* *Active* with `planning: 0` and `saveForGoalSeconds: 0` (M3-review note 27).

| Median per era after the Garage | Casual | Active | Optimizer | Impulsive | Slow | Idle |
|---|---|---|---|---|---|---|
| Visits **[S]** | 4, then 6-8 | 5, then 7-8 | 5-11 | 6, then 12-16 | 4, then 5-6 | 4, then 6-8 |
| Active time **[S]** | 16 min, then 25-34 | 29, then 48-57 | 51 min to 2.5 h | 20, then 45-61 | 30, then 45-53 | 12, then 15-21 |
| Visits without a purchase **[S]** | 3-10% | **20%** (Workshop), 8-12% | 7-24% | 6-29% | 0% | 11% (Workshop), 0-6% |

- **The number of visits per era is nearly the same for most types.** That is what keeps every style moving. It also means calendar time depends on visits per day: Idle needs 3 times as long as Casual and
  11 times as long as the Optimizer. The GDD line "no preset more than about 3× slower than the Optimizer" can only hold in active time or visits, not in days. Proposal: measure it in visits.
- **90% or more of the money comes through the deposit** for everyone but the Optimizer. From the Workshop on, an era is measured in returns, not in minutes of play. The Garage is the only era finished in one sitting.
- Seed 2 gives the same medians within about 10% **[S]**.

### 2.2 Why not longer, as in GDD §5 (Orbit 1 week, Galaxy 2-3 weeks)
Only the goal price of Orbit changed **[S]**:

| Orbit goal | Casual: length, visits without a purchase | Active | Impulsive |
|---|---|---|---|
| proposal | 2.0 d, 0% | 28 h, 11% | 41 h, 27% |
| ×3 | 2.4 d, 7% | 35 h, 17% | 3.2 d, 54% |
| ×10 | 3.0 d, 11% | 2.1 d, 27% | **14.7 d, 90%** |
| ×30 | 4.6 d, 37% (up to 7 empty visits in a row) | 3.8 d, 58% | **33 d, 94%** |

A higher goal price makes the era emptier, and it becomes a wall for players who always buy the cheapest thing. Engagement is the rule, so the eras get shorter.
Content does make an era longer without emptying it: Orbit tuned with **5 lines and 16 shop items** took Casual **3.3 days and 11 visits with 4% empty** (Idle 9.9 days, 2%) **[S]**.

**Decision 1: how long should the game before the Galaxy loop be?**

| Option | Pros | Cons |
|---|---|---|
| **A. 3 lines everywhere, about 2 days per era (recommended for M4a)** | Planned art (18 vehicles) and screen; something new every 2 days; every visit counts | Casual sees everything new by day 8; after that the Galaxy loop, raids and daily systems must hold them |
| B. 3 lines, 5 lines and 16 items in Orbit and Galaxy | About 2-3 days more for Casual, with full visits | 4 more vehicles, a screen for 5 cards, about 1.5× slower simulation, bigger tuning job |
| C. The GDD lengths with the planned content | Content lasts 4-5 weeks on paper | A third or more of the visits are empty; a wall for impulsive players |

A can become B later: lines are data. Good moment to decide: after M6, when raids exist, because they also fill visits.

### 2.3 When players meet each era's feature [S]
Day since installing, median, if all features existed.

| Era: feature | Casual | Active | Impulsive | Slow | Idle |
|---|---|---|---|---|---|
| Garage: basics, deposit | first minutes; first return | first minutes; after the goal | same | same | same |
| Workshop: raids | 0.6 | 18 minutes | 0.2 | 0.5 | 2.0 |
| Factory: Turbo meter | 1.7 | 0.7 | 0.7 | 2.1 | 5.5 |
| Launch Pad: being raided, shields, revenge | 4.0 | 1.7 | 2.0 | 4.9 | 12.3 |
| Orbit: own feature (§6) | 5.7 | 2.8 | 3.1 | 7.4 | 17.6 |
| Galaxy: endless runs | 7.8 | 4.0 | 4.8 | 10.0 | 23.6 |

## 3. Starting numbers for eras 2-6

### 3.1 How they were built
- **Scale rule:** first upgrade of the new era ≈ 1/3,000 of the goal just bought (between 1/1,900 and 1/3,900 after rounding) **[C]**. Level-1 pay follows from it.
  GDD §4.2's ×500 fits only the first step. Here the step from one era to the next is ×1,000, ×200,000, ×25 million, ×4 million, ×25 million, because longer eras end with much higher prices.
- **Why:** prices look a little bigger than what the player knew when they moved, and even unlimited carried money can't skip the era (§5).
- **Start fast, end slow:** prices grow faster than in the Garage towards the end. The first mechanic takes under 90 s even with $0 carried (p90 of the slowest type) **[S]**.
- **Search:** for each era, a random search over prices and pay, scored by visits without a purchase first and length second, then rounded to 2 digits.

### 3.2 The lines
Same structure and milestone rule as today. Letters: K, M, B, T, aa = 1e15, ab = 1e18, ac = 1e21, ad = 1e24, ae, af = 1e30, ag = 1e33, ah, ai = 1e39, aj = 1e42.

| Era | Line | Repair | Unlock | Pay at level 1 | First upgrade | Growth | Mechanic |
|---|---|---|---|---|---|---|---|
| **Workshop** | Hatchback | 1.5 s | free | $1,300 | $5,000 | ×1.20 | $73,000 |
| goal **$2.5T** | Pickup truck | 4 s | $75,000 | $4,700 | $130,000 | ×1.17 | $1.9M |
| | Sports car | 8 s | $2.1M | $13,000 | $1.6M | ×1.15 | $12M |
| **Factory** | Bus | 3 s | free | $330M | $1.3B | ×1.16 | $21B |
| goal **8.5e19** ($85ab) | Truck | 6 s | $99B | $850M | $65B | ×1.15 | $2T |
| | Excavator | 20 s | $130T | $450B | $43T | ×1.13 | $310T |
| **Launch Pad** | Prop plane | 2 s | free | 1.2e16 | 2.5e16 | ×1.32 | 6.4e17 |
| goal **3.0e26** ($300ad) | Jet | 6 s | 1.7e19 | 1.1e17 | 4.1e18 | ×1.27 | 1.0e20 |
| | Test rocket | 15 s | 3.0e20 | 1.8e18 | 2.6e20 | ×1.24 | 3.0e21 |
| **Orbit** | Satellite | 1.5 s | free | 1.1e22 | 1.0e23 | ×1.12 | 1.1e24 |
| goal **9.8e33** ($9.8ag) | Space capsule | 4 s | 2.6e24 | 7.4e22 | 4.6e24 | ×1.10 | 5.1e25 |
| | Station module | 10 s | 1.3e26 | 2.2e24 | 7.8e25 | ×1.09 | 5.6e26 |
| **Galaxy** | Shuttle | 1.5 s | free | 3.7e29 | 2.5e30 | ×1.18 | 3.4e31 |
| goal **4.4e41** ($440ai) | Starship | 5 s | 1.4e32 | 5.3e30 | 1.9e32 | ×1.14 | 3.0e33 |
| | Warp cruiser | 15 s | 1.9e34 | 3.6e32 | 1.3e34 | ×1.12 | 9.0e34 |

**Shops,** in price order. "P" = pay, "S" = speed, 1-3 = the line, "all" = every line. Names and texts are still to be written.

| Era | Items | Prices |
|---|---|---|
| Workshop (10) | 1P×2, Tap×2, 2P×2, 3P×2, 1S×2, all P×2, 2S×2, 3S×2, all P×3, all S×2 | 1.5M, 4.5M, 13M, 38M, 110M, 320M, 930M, 2.7B, 7.8B, 23B |
| Factory (11) | 1P×2, 1S×2, 2P×2, Tap×2, 2S×2, 3P×3, all P×2, 3S×2, 3P×3, all P×2, all S×2 | 2.4e12, 1.1e13, 4.6e13, 2.1e14, 9.1e14, 4.0e15, 1.8e16, 7.9e16, 3.5e17, 1.5e18, 6.9e18 |
| Launch Pad (12) | 1P×3, Tap×2, 2P×3, 1S×2, 3P×3, 2S×2, all P×3, 3S×2, 1P×4, 2P×4, 3P×4, all P×4 | 8.9e19, 2.7e20, 8.4e20, 2.6e21, 7.9e21, 2.4e22, 7.4e22, 2.3e23, 7.0e23, 2.1e24, 6.6e24, 2.0e25 |
| Orbit (10) | 1P×2, Tap×2, 1S×2, 2P×2, 2S×2, all P×2, 3P×2, 3S×2, all S×2, all P×2 | 7.8e25, 4.9e26, 3.1e27, 2.0e28, 1.3e29, 8.0e29, 5.0e30, 3.2e31, 2.0e32, 1.3e33 |
| Galaxy (12) | 1P×2, Tap×2, 1S×2, 2P×2, 2S×2, all P×3, 3P×2, 3S×2, 1P×5, 2P×5, all P×2, all S×2 | 3.5e33, 1.5e34, 6.5e34, 2.8e35, 1.2e36, 5.2e36, 2.3e37, 9.7e37, 4.2e38, 1.8e39, 7.8e39, 3.4e40 |

The last item costs 1-14% of the goal (Garage: 40%). Later goals cost 2-10 hours of final income against 2 minutes in the Garage, so the last items are still worth buying **[S]**. All types own at least 10 items at the goal.

**Deposit cap:** 4% of the goal of its era (T14 allows 2-10%) **[C]**.

| Cap | Price | Can be bought from |
|---|---|---|
| 3 h | $500,000 (unchanged) | Garage |
| 4 h | $100B | Workshop |
| 5 h | 3.4e18 | Factory |
| 6 h | 1.2e25 | Launch Pad |
| 8 h | 3.9e32 | Orbit |

**Era lock:** each cap level has an `era` field and can't be bought before that era; before it, the cap button says in which era it comes. A level that was skipped stays available and is nearly free in the next era, so nobody stays behind.

### 3.3 One rule change: more milestones after level 50
Today: speed ×2 at 10, 25, 50, 100, 200. Proposal: keep those and add **pay ×2 at 75, 125, 150, 175, 250, 300, 350, 400, 450, 500**. Pay instead of speed, because repairs are far below a second by then, and pay keeps taps useful.

With the numbers above **[S]**, with → without the extra milestones: Casual's Orbit 2.0 d (3% empty) → **6.9 d (63%)**; Impulsive's Orbit 37 h → **38 days**; Casual's Workshop 26 h (7%) → 32 h (20%).
The numbers were tuned with them, so part of the difference could be tuned away, but not the missing purchases. The Garage doesn't change for any preset (almost nobody reaches level 75 there).
It needs a small core change and a text on the card ("PAY ×2!").

### 3.4 How each era feels different
Only data, next to the era's own feature (§6).

| Era | Character | How |
|---|---|---|
| Garage | Relay: each line takes over from the one before | M3 numbers |
| Workshop | **Three partners:** all lines open within minutes, close in strength, so *which one to push* is the question | Small pay steps, cheap unlocks (third line: 2-4 minutes after arrival for Casual and Active) |
| Factory | **One big machine:** save for the Excavator, then it changes everything | Third line costs 1,300 times the second and pays 530 times as much; opens after about 4 h (Active) or 8 h (Casual) |
| Launch Pad | **Few, big steps:** each level is a decision | High growth (×1.24-1.32), final levels only about 65/50/40; shop items ×3 and ×4 |
| Orbit | **The long climb:** many cheap levels, ×10 and Max, a milestone every few minutes | Low growth (×1.09-1.12), final levels about 160 |
| Galaxy | **All of it, made to repeat** | Mixed growth, two ×5 items for the early lines, a goal that rises each run |

Whether a player *notices* this can only be seen in a playtest.

## 4. Blueprints

### 4.1 The problem is the Garage
Money earned ÷ goal price at the era change, median **[S]**:

| | Casual | Active | Optimizer | Impulsive | Slow | Idle | Never saves |
|---|---|---|---|---|---|---|---|
| Garage | **60** | 1.9 | 1.9 | 12 | 2.0 | 5.6 | 20 |
| Eras 2-6 | 1.1-1.7 | 1.2-1.9 | 1.4-1.6 | 1.8-3.6 | 1.4-2.8 | 1.1-1.6 | 1.8-4.7 |

Two hours away are worth about 60 Garage goals, but a later goal costs 2-10 hours of income. So the formula decides one era change, and that one decides the income bonus for weeks.

### 4.2 Options, simulated
Formula `floor(5 × sqrt(earned / goal))`, always at least 5; each Blueprint is +5% income. **Flatter** = power 0.25 instead of 0.5, everywhere. About 1% carried money in all rows **[S]**, 100 players per type.

**Blueprints from the Garage, median** (→ total after the first Galaxy run)

| Option | Casual | Active | Optimizer | Impulsive | Slow | Idle | Never saves |
|---|---|---|---|---|---|---|---|
| No limit | 38 → 62 | 6 → 29 | 6 → 28 | 17 → 46 | 6 → 35 | 11 → 33 | 22 → 56 |
| Limit 20 | 20 → 41 | 6 → 29 | 6 → 28 | 17 → 46 | 6 → 35 | 11 → 33 | 20 → 54 |
| Limit 15 | 15 → 36 | 6 → 29 | 6 → 28 | 15 → 44 | 6 → 35 | 11 → 33 | 15 → 48 |
| **Limit 10** | **10 → 31** | **6 → 29** | **6 → 28** | **10 → 40** | **6 → 35** | **10 → 32** | **10 → 42** |
| Flatter (0.25) | 13 → 33 | 5 → 25 | 5 → 25 | 9 → 32 | 5 → 27 | 7 → 28 | 10 → 34 |

**What it does to the game** (day the first Galaxy run is finished, median)

| | No limit | Limit 20 | Limit 15 | **Limit 10** | Flatter |
|---|---|---|---|---|---|
| Casual | 7.8 | 9.0 | 9.2 | **9.5** | 9.4 |
| Active | 5.1 | 5.1 | 5.1 | **5.1** | 5.3 |
| Idle | 28.1 | 28.1 | 28.1 | **28.9** | 31.0 |
| Impulsive | 5.6 | 5.6 | 5.8 | **6.2** | 6.8 |
| **Active who waits one absence before leaving the Garage** | **3.5 (31% faster)** | 4.6 (10%) | 4.9 (4%) | **5.1 (0%)** | 4.9 (8%) |
| Luck: income bonus within the Casual type at the start of Galaxy, 10% / 90% | ×2.4 / ×4.5 | ×2.4 / ×3.15 | ×2.4 / ×2.9 | **×2.4 / ×2.65** | ×2.25 / ×2.75 |
| Casual visits without a purchase, all eras | 7% | 5% | 4% | 5% | 5% |
| Impulsive players with 3 empty visits in a row at least once | 31% | 29% | 38% | **56%** | **80%** |

**Deposit ×2 ad and income boosts**

| | No limit | Limit 15 | **Limit 10** | Flatter |
|---|---|---|---|---|
| Casual, no ads, no boost | day 7.8 | 9.2 | **9.5** | 9.4 |
| Casual who doubles every return | 7.3 (6% faster) | 7.4 (20%) | **7.5 (21%)** | 7.7 (18%) |
| Casual with a permanent ×2 boost | 5.9 (1.3×) | 6.6 (1.4×) | **7.0 (1.4×)** | 6.9 (1.4×) |
| Both | 5.0 (1.6×) | 5.3 (1.7×) | **5.4 (1.8×)** | 5.4 (1.7×) |
| One ad on the last return in the Garage (60× → 120×) **[C]** | +16 Blueprints, +28% income forever | nothing permanent | nothing permanent | +3 Blueprints, +9% |

- **Without a limit the ad works against its own viewer:** someone who doubles returns reaches the Garage goal one visit earlier and leaves with 7 Blueprints instead of 38. Only an ad on the very last return pays, and then so much that it feels compulsory.
  With a limit an ad simply means "faster", at every return, which is easier to explain and better for daily ads.
- **Boosts sell speed in every option** (1.3-1.4×). The limit doesn't make them worth less. Even both together stay under the GDD limit of 2-3×.
- **When the limit is already reached, an ad gives no Blueprints.** The ad offer must not suggest otherwise.

### 4.3 What the simulator can and can't say about coming back
- **It can** show things that *probably* matter for returning: empty visits, long gaps, whether waiting pays, how much luck decides, how long each type has something new.
- **It can't** say how many players return. Simulated players never get bored, and don't feel "38 Blueprints!" or "full, time to go". The patience model in GDD §14.1 isn't built and would be our own assumption. The differences above in empty visits
  between the options are small (4-7% for Casual), so **on this measure no option clearly wins.**
- **So the recommendation rests on fairness and clear rules, not on a retention forecast.** The real answer comes from day 1 / 7 / 30 numbers after launch. The limit is one number in the content, so it can be changed then
  (raising it later is a present; lowering it isn't).

**Decision 2: the Blueprint rule**

| Option | Pros | Cons |
|---|---|---|
| No limit | Biggest reward for coming back; the fastest for Casual; simplest formula | Waiting before the first era change is worth 31%; luck decides 2× income; the fun advice "go now!" would be wrong |
| **Limit 10 in eras 1-5, plain in Galaxy (recommended)** | Waiting gains nothing; all styles start level; reached at 4 times the goal, so most returning players see "10 of 10: full!"; ads worth more | Money above 4× the goal gives nothing more. Impulsive players get a little more empty visits (§9) |
| Limit 15 in eras 1-5 | A bigger first reward (+75%) | Reached at 9× the goal; waiting still gains 4% |
| Flatter formula everywhere | All money always counts a little; no limit to explain | Slowest for Idle and Impulsive; still 8% for waiting; weak reward for staying in Galaxy |

**Note for the user's rule "all of it counts":** with a limit, all money is *counted*, but a Casual player's Garage money (60×) is far above what gives Blueprints (4×). If that bothers the user, a **soft limit** works nearly as well: normal up to 10, then
+3 for every 10 times more money. Casual 13, Active who waits 14 and 4% faster **[S]**. It is harder to explain, so it is the second choice.

**In Galaxy** the plain formula holds: waiting one extra absence every run gives the same Blueprints after 90 days as changing at once (Casual 388 against 390; Active 872 against 826, +6%) **[S]**. Both styles are fine.

## 5. Money carried into the next era

**Proposal: coins + deposit, at most 1% of the goal price just bought.** From the Garage that is $150,000; from the Workshop $25B. **Inside Galaxy the limit stays at 1% of the Orbit goal,**
because prices don't rise there: 10% of the *Galaxy* goal cut a run from 42 h to 18 h **[S]**.

Limit as a share of the goal just bought, effect on the Workshop **[S]**:

| Limit | Carried by Casual / Active | Workshop length, Casual | Mechanic after, Casual | Meaningful purchases in the first 30 s, Casual |
|---|---|---|---|---|
| 0 | $0 | 25.5 h | 39 s | 0 |
| 0.1% | $15,000 / $15,000 | 25.5 h | 25 s | 2 |
| **1%** | **$150,000 / $110,000** | **25.5 h** | **6 s** | **3** |
| 10% | $1.5M / $110,000 | 25.5 h | 3 s | 4 |
| 100% | $15M / $110,000 | 25.6 h | at once | 7 |
| no limit | about $870M / $110,000 | 25.3 h | at once | 14 |

- **The limit doesn't change the pace at all,** because of the scale rule. It only decides how much of the new era is bought before the player has looked at it.
- 1% gives nearly everyone the same start (Active usually has a little less than that left) and pays for the first levels and the mechanic. This also matches the wish in `docs/ui/era-change.md`, except that the Pickup ($75,000)
  can be bought instead.
- Leaving with $0 is fine: the first mechanic comes within 90 s for the slowest type (p90), and 0% left the era's first visit without one. This assumes players stay at least 3 minutes after moving.

**Decision 3:** 1% (recommended: calm start, one thing after the other), or 10-100% (feels more generous: "$15M of your $862M" instead of "$150K", but up to 7 purchases at once). The pace is the same, so this is about feeling.

## 6. A feature for each era

### 6.1 The order in STATUS.md
It fits the timing (§2.3), with these remarks:
- **Raids in the Workshop:** a good place. Casual meets them in the second or third visit, when the Workshop has the first visits without a purchase (Active 20%). Loot still needs the M5 retuning: the Workshop's goal costs about
  3 hours of final income, so one Safe raid (16 minutes) is about 8% of it and 10 energy about 80% **[C]**.
- **Turbo in the Factory:** fine for Casual and Active. Idle and Slow and steady hardly tap, so a meter filled only by taps isn't a feature for 30% of the mix. See §8.3.
- **Being raided in the Launch Pad:** day 4 for Casual. Present it as *getting shields and revenge*, not as "now you can lose money". Shields should arrive one visit before the first raid can happen.
- **Idle waits 5-7 days per feature.** Login rewards and missions (M7) should therefore not depend on eras.

### 6.2 Three ideas for Orbit
None uses paid randomness, and all three are small. Income effects are guesses **[G]**.

| Idea | How it works | Pros | Cons |
|---|---|---|---|
| **A. Flight plan (recommended)** | Before leaving, the player picks when they will be back: 2, 4 or 8 hours. A capsule flies that long and lands with a **fixed, shown** reward (for example 10, 18 or 30 minutes of income). It waits forever after landing. One flight at a time | Directly a reason to return, at a time the player chose; suits Idle and Slow too; honest reason for an optional notification; small: one timestamp, one button, one card; possible ad later ("+50% cargo") | Another thing to collect at the return; Idle always picks 8 h; needs clock rules (use the same as the deposit) |
| **B. Crew of three** | Three named astronauts. Each can be put on a line: that line pays +50%. They can be moved at any time, and two on one line is allowed | Very cheap (one multiplier); a real choice in the era where lines are alike; characters for art and marketing | Players find the best line once and forget it; little reason to return |
| **C. Station parts** | The station has 3 slots. Milestones give parts (longer deposit, stronger taps, cheaper levels, …); 3 of 6 can be active. They stay in Galaxy | Makes each Galaxy run different; long-term goal | The largest of the three (6 effects to balance in every later era); a screen of its own; changes the pace of Galaxy |

A fits the user's criterion (players coming back) best. C could follow later if repeated Galaxy runs feel the same.

**Decision 4:** which idea, and in which milestone. It isn't needed for M4a: Orbit works without it. Proposal: M6 or M7.

## 7. Repeated Galaxy runs and large numbers

**Proposal:** the prices stay the same in every run and only the goal rises, **by 15% of the first goal per run** (run 1: ×1, run 2: ×1.15, run 11: ×2.5). It is a straight line on purpose, because Blueprints also add up in a straight line.

Goal growth compared **[S]**, 90 days from installing:

| Goal growth | Casual: length of runs 1 / 5 / 12 / 20 | Casual: runs by day 90 | Casual: visits without a purchase (run 2 on) | Highest coins, any player |
|---|---|---|---|---|
| ×10 per run | 35 h / never / never / never | 3 | 90% | 3e46 |
| ×2 per run | 35 h / 2.4 d / never / never | 10 | 72% | 2e46 |
| ×1.25 per run | 40 h / 42 h / 2.1 d / 3.3 d | 27 | 35% | 2e46 |
| **+15% of the first goal** | **40 h / 42 h / 35 h / 32 h** | **62** | **10%** | **3e43** |
| +10% of the first goal | 40 h / 38 h / 33 h / 31 h | 67 | 7% | 2e43 |

- Any growth that multiplies turns into a wall after some runs. With +15% runs get slightly shorter over time. Active makes about 140 runs in 90 days (26 h, later 18 h), Idle 13 (5 days each).
- **Casual has about 380 Blueprints on day 90 (×20 income), Active about 820.** An extreme player (Optimizer with a ×6 boost and every ad) reached 400 runs, where the test stopped, with runs of 2 hours.
- **1e308 is safe.** The highest money of any simulated player in 90 days is about 3e43, and 3e46 in the worst variant (×10). The last letters seen would be "aj" or "ak". Reaching 1e300 would need a different design, for example
  multiplying all prices by 1,000 in each run: about 85 runs **[C]**. So: no big-number format, keep the planned clamp in `addEarnings` (M3-review note 17), and never scale all prices per run.
- **The weak side:** from about day 8 a Casual player repeats the same era every 1.5-2 days. A run number, records or idea C would be needed to make run 10 different from run 2. The simulator can't judge that.

## 8. M4b: first guesses

### 8.1 Hint and rush order

| Number | First guess | Why |
|---|---|---|
| Hint after | **2 minutes** of active time without a meaningful purchase (Garage); **3 minutes** later | 2 minutes helps a little more than 3 (below). In the M3 Garage the median longest stall is 1:53, so normal players rarely see it |
| Hint only if | the suggested purchase is at most 10 minutes of income away | Otherwise it should say "Good moment for a break: your deposit keeps filling" |
| Rush order after | 3 minutes of active time without a meaningful purchase | M3 decision |
| Rush order pays | **60 seconds of income**, without temporary boosts, at most 2% of the era goal | A third of the time waited for it |
| Pause between rush orders | 10 minutes of active time | At most 1% of income for any type |

**Effect [S]** (100 "never saves" players; "follows" = saves for the suggested thing at that moment)

| Never saves, Garage | Length | Longest stall, median |
|---|---|---|
| No help | 49 min | 9 min |
| Rush order 60 s, pause 10 min | 49 min | 9 min |
| Rush order 60 s, pause 5 min, at most 40% of the goal (far too much for others) | 47 min | 8 min |
| Follows the hint half of the time | 46 min | 11 min |
| Always follows it, after 2 minutes | 42 min | 12 min |

- **Neither removes the stall.** This player has enough income but spends it on small levels. More money goes the same way. The rush order is a nice moment, not a solution, and should be judged by feel.
- **From the Factory on, following the hint does help:** 44 h → 35 h, and the Impulsive type 31 h → 25 h **[S]**.
- **Idea to test in M4b: "Save for this".** A tap on the goal strip puts half of all income aside for that purchase until it is paid. It is visible, the same for everyone and the player's choice. Not simulated.
- **Waiting on purpose never paid [S]:** Active players who hold back purchases until each rush order arrives need 21:30 instead of 18:30 in the Garage, the Optimizer 14:40 instead of 12:00. In later eras they gain nothing compared with playing normally.
- In later eras a 3-minute stall is *normal* (saving for the next return), so everybody gets a rush order in about every second visit, worth 0.3% of income (Optimizer 1.1%).

### 8.2 Turbo meter (from the Factory)
All **[G]**, sizes checked by calculation only.

| Number | First guess | Why |
|---|---|---|
| Fill | 50 taps (GDD) | 12-25 s of tapping |
| How often | **once every 20 minutes** instead of 3 times an hour | Same number per hour, but one per visit and not three in a row |
| Double income | ×2 for **3 minutes** of play | 3 minutes of income; GDD: 1 minute |
| Coin bag | **3 minutes** of income, at most 1% of the era goal | Same value; GDD: 5 minutes |
| Discount | **20% off for 60 seconds, saves at most 3 minutes of income in total** | Same value, so no card is the only right one |
| Discount limits | Not on the era goal, not on deposit caps, ends on an era change | Nobody saves up a goal for a card |
| The three offered cards | Stored in the save, never rerolled by closing the game | M3-review note 22 |

- **Share of income [C]:** one 3-minute card per visit is about 1.2% of a day's income for Casual and Active, 3% for the Optimizer, three times that with "watch ad: take all 3". That is small on purpose. Deposits decide the pace, so Turbo is for fun, and the
  GDD's 5-minute bag would also be harmless in eras of 2 days. It would be too big only in the Garage.
- **Waiting doesn't pay:** the discount saves at most 3 minutes of income, and filling the meter doesn't take longer than 25 s. A player who fills it *before* spending a big deposit gains at most those 3 minutes.

### 8.3 Players who don't tap
Proposal **[G]**: while the game is open, the meter also fills on its own by 1 tap every 4 s (200 s for a full meter). Idle (3-minute visits, never taps) then sees cards about every second visit if the meter keeps its level between visits. Needs a user decision in M4b.

## 9. Targets for the 6-era simulator

"Now" = the starting numbers of §3 with limit 10. The M3 Garage targets stay as they are.

| # | Target | Kind | Allowed | Now [S] |
|---|---|---|---|---|
| E1 | Nobody hits a wall: each era finished | **rule** | every player within 3 times the median of their type | all finished; the 3× limit not checked |
| E2 | First mechanic in every era, p90 | **rule** | ≤ 2:00 active | 1:26 with $0 carried |
| E3 | No player leaves an era's first visit without a mechanic | **rule** | ≤ 1% | 0% |
| E4 | Visits with a meaningful purchase: Casual, Slow, Idle, per era | **rule** | ≥ 90% | 89-100% (**Idle in the Workshop 89%: just missed**) |
| E5 | The same for Active, Never saves | **rule** | ≥ 85% | 80-92% (**Active in the Workshop 80%: missed**), Never saves 87-100% |
| E6 | The same for Optimizer and Impulsive (10-15 visits a day; raids, Turbo and daily systems fill the rest) | guideline | ≥ 75% until M7 | 71-94% (**Impulsive in Orbit and Galaxy: outside**) |
| E7 | Visits without a purchase in a row, p99 | **rule** | ≤ 2; Optimizer and Impulsive ≤ 3 | ≤ 2; **Impulsive 4 in Orbit: missed** |
| E8 | Longest real time between meaningful purchases, p90 | **rule** | ≤ 24 h; Idle ≤ 2.5 days | 19 h; Idle 2.3 d |
| E9 | Waiting one absence before an era change isn't faster (Active; eras 1-5) | **rule** | ≤ 2% faster | 0% |
| E10 | Holding back purchases for help or Turbo isn't faster (M4b) | **rule** | ≤ 0% in the Garage, ≤ 2% later | slower or equal (rush order only) |
| E11 | Highest coins in 90 days, also with ×6 boost and all ads | **rule** | ≤ 1e100 | 3e43 |
| E12 | Era lengths for Casual (§2.1) | guideline | ±30%; Garage as in M3 | all inside |
| E13 | First Galaxy finished | guideline | Casual day 7-14, Idle before day 35 | 9.5; 28.7 |
| E14 | Visits per era, every type against Casual | guideline | 0.5-2.5× | 0.6-2.5× |
| E15 | Items owned at the goal / caps bought by Casual | guideline | ≥ 80% / one level per era, at most one era late | 91-100% / yes |
| E16 | Length of Galaxy runs 2-20, Casual | guideline | 1-3 days, no run more than 1.5 times the one before | 31-44 h |
| E17 | "Never saves": first Galaxy finished, against Active | guideline | ≤ 2× | 1.5× |
| E18 | "Never saves": longest stall in the Garage with help (M4b) | guideline | ≤ 6:00 | **9:00: not reached by any tested help** |
| E19 | Casual with ×2 boost and every ad, against Casual | guideline | ≤ 2.5× faster | 1.8× |

- **From the Workshop on, the M3 stall rule (minutes of active time) no longer fits:** 5-15 minutes pass at the end of a visit for every type, because the next thing needs the next return. E4, E7 and E8 replace it. In the Garage it stays.
- **The weak spot is the visit before a goal:** the player saves for it and buys nothing. If tuning can't fix E5, **splitting the late goals into 3 parts** ("foundation, tower, fuel", each a third of the price) turns that visit into a meaningful one. It needs a rule and a screen change, so it isn't in this proposal.
- **Player types:** add "never saves" to the presets as a seventh type, not in the mix until we know how common it is. For late eras also add a trait "saves from one visit to the next": without it, Casual, Active and Idle would spend the goal money on levels. I assumed yes for those three, no for Never saves, and a quarter for Impulsive.

## 10. What these numbers leave out
- **No raids, ads (except §4.2), login rewards or Turbo.** They all make things faster and fill visits. Expect a retuning in M4b, M5 and M9.
- **Visits are spread over 24 hours and never get rarer.** With 8 hours of sleep and the same number of visits per day, most eras get 5-25% longer for Active (the Optimizer's Workshop 7 → 13 h) and 0-15% shorter for Casual. Impulsive and Optimizer players get up to 10 points more empty visits **[S]**.
- **Players are assumptions,** with only ±20-30% variation inside a type.
- **Fast mode wasn't compared with exact mode** after the Garage (M3-review note 13). The real simulator needs that check per era.
- **The search tuned each era alone,** with guessed Blueprints at its start, then the chain was run as a whole.
- **Only people can judge:** whether the eras feel different, whether 2 days per era feels short or good, whether "10 of 10: full!" feels like a reward, and whether run 5 of Galaxy is still fun.

## 11. What the architect needs from this
1. Content shape: `goal.growthPerRun` (0.15, Galaxy only), pay milestones next to speed milestones, `era` per deposit cap level, carry limit (share of the goal paid; in Galaxy of the Orbit goal), Blueprint base 5, power 0.5, bonus 5% and limit 10 (none in Galaxy).
2. Blueprints multiply the pay of all lines in `activeModifiers`, so taps, deposit and simulator use the same value.
3. The simulator buys levels in steps of 10 or Max after big returns, otherwise Orbit (about 160 levels per line) is slow. My version: 90 days with many Galaxy runs cost about 1 s per player on one thread (average); a run until the first Galaxy about 70 ms.
4. Save once the first 6-era content is in: run seed 1 to tune and seed 2 to accept, as in M3.
5. If accepted, GDD §4.2 (scale), §4.1 (milestones), §5 (Blueprints, carry limit, era lengths), §6 (cap prices) and §14 (targets, player types) change with M4a. Nothing in the GDD was edited now. `docs/ui/era-change.md` assumes ×500 per era: with these prices "aa" appears already in the **Factory**.

## 12. Result of the check (M4a phase 3, 2026-12-11)

**No serious problem (S1-S4 of `M4a.md` §7), so no content number was changed.** Real simulator, fast mode, the 6 player types and the 3 extra ones:
`--until galaxy` with 1,000 players per type on seeds 3 and 7, and `--days 90` with 200 per type on seed 3. All M3 Garage rules and guidelines pass on seeds 3 and 7.

| Check | Limit | Seed 3 | Seed 7 | 90 days, seed 3 |
|---|---|---|---|---|
| S1 stuck players | 0 | 0 | 0 | 0 |
| S1 first visit of an era without a mechanic, worst type | 5% | 0.0% | 0.1% (Optimizer, Launch Pad) | 0.0% |
| S2 Active waits before **every** era change | 5% sooner | 10% **later** | 10% later | 10% later |
| S2 Active waits **only before leaving the Garage** | 5% sooner | 3.4% sooner | 3.2% sooner | 3.2% sooner |
| S3 visits without a purchase, worst type and era | 40% | 28.5% (Impulsive, Galaxy) | 28.4% (same) | 30.0% (Active who waits, Galaxy 2 and later) |
| S3 players with more than 6 such visits in a row | 1% | 0% | 0% | 0% |
| S4 broken rules; highest money | 0; 1e100 | 0; 1.6e42 | 0; 1.4e42 | 0; 4.3e43 |

| Median (seed 3; seed 7 is the same within 2%) | Casual | Active | Optimizer | Impulsive | Slow | Idle | Never saves |
|---|---|---|---|---|---|---|---|
| Day the first Galaxy is finished | 9.4 | 5.1 | 2.6 | 6.5 | 12.2 | 29.2 | 7.9 |
| p10 / p90 | 8.9 / 9.9 | 4.9 / 5.3 | 2.5 / 2.7 | 6.0 / 7.0 | 11.3 / 13.1 | 27.7 / 30.8 | 7.3 / 8.5 |
| Repeated Galaxy runs finished by day 90 | 62 | 143 | 339 | 143 | 46 | 12 | 108 |
| Length of Galaxy 2 → last run | 1.8 d → 1.0 d | 1.1 d → 11.6 h | 14.8 h → 4.1 h | 1.3 d → 9.8 h | 2.1 d → 1.4 d | 5.0 d → 4.6 d | 1.6 d → 12.9 h |

The proposal's numbers hold: first Galaxy within 5% of §2.1 for every type.

**List for M9** (nothing here blocks)
1. **Waiting once before leaving the Garage still pays a little.** Same players with and without the wait, 500 per type, seed 3: Active 3% sooner, Slow and steady 2%, **Optimizer 7%** (4.7 hours of 2.6 days), Casual 2% and Idle 3% later.
   The Optimizer is above the 5% that `M4a.md` §7 sets for Active. It's the type that leaves the Garage with 6 of 10 Blueprints and needs only about 1.6 hours for the next visit. A limit of 8 instead of 10 gives Active 1%, Optimizer 3.5%,
   and Casual finishes 3% later; a limit of 7 gives 0%, 2% and 5%. The limit of 10 is a user decision, so it stays.
2. **Visits without a purchase in the Workshop:** Active 20% (goal 15%), Idle 13% (goal 10%).
3. **Impulsive players in the late eras:** 26% of visits without a purchase in Orbit and 28% in Galaxy (goal 25%), up to 4 in a row in Orbit (goal 3). Raids and Turbo will fill some of them.
4. **Repeated Galaxy runs get shorter,** most of all for frequent players: the Optimizer's last runs take 4 hours, about 4 visits. §7 expected 18 h for Active, the real simulator says 11.6 h. If runs should keep their length, the goal has to rise by more than 15% later on.
5. **Over 90 days, calendar time differs by 11 times** between Idle and the Optimizer. Decide how "works for every play style" is measured over all eras (visits or active time).
6. The lengths above leave out raids, Turbo, ads, login rewards and sleep (§10).
