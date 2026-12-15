# Garage to Galaxy — Game Design Document

Status: design agreed, being built milestone by milestone (section 15; where we are: `docs/STATUS.md`).
Numbers live in `src/content/`. The Garage was tuned in M3 (`docs/milestones/M3-balance.md`). Eras 2-6, the deposit levels from 4 h on and the
era change have **rough numbers until M9**. Sections about systems that don't exist yet show starting values.

---

## 1. Pitch

A mobile idle tycoon game. You start by fixing bicycles in a garage and grow into a galactic repair empire, across six eras.
On top of the idle core is a light, fair PvP-style layer: you **raid** other bases with **energy**, protect your own with **shields**, and take **revenge** on whoever raided you.

- Platform: Android and iOS (also playable in a browser during development)
- Genre: idle / incremental tycoon with asynchronous raids
- Art: cartoon, casual 2D
- Business model: free to play, with rewarded ads and in-app purchases. Ads never interrupt play.

## 2. Design pillars

1. **Always progressing.** Something to buy or unlock within a few minutes of every visit.
2. **Come back often.** A small deposit cap and stealable uncollected money reward frequent visits.
3. **Raids feel fair.** You only lose uncollected money, damage is cheap to fix, and the game limits how often you are raided.
4. **Monetization helps; it doesn't block.** Every ad or purchase is optional and boosts a system the player already cares about.

## 3. Core loop

```
Tap / repair vehicles ──> earn coins ──> level up lines, hire mechanics, buy shop upgrades
        ▲                                              │
        │                                              ▼
 come back, collect deposit <── offline earnings  unlock next vehicle line
        │                                              │
        ▼                                              ▼
 spend energy on raids / revenge          buy the era goal ──> next era (prestige)
```

## 4. Eras and vehicle lines

Six eras. Each has 3 vehicle lines (decided 2026-12-10; they are data, so later eras could get more if M9 shows they need it).

| # | Era | Line 1 | Line 2 | Line 3 | Era goal (prestige) | Goal price |
|---|---|---|---|---|---|---|
| 1 | Garage | Bicycle | Scooter | Motorbike | "Move to the Workshop" | $15M |
| 2 | Workshop | Hatchback | Pickup truck | Sports car | "Open the Factory" | $2.5T |
| 3 | Factory | Bus | Truck | Excavator | "Build the Launch Pad" | $85ab |
| 4 | Launch Pad | Prop plane | Jet | Test rocket | "Reach Orbit" | $300ad |
| 5 | Orbit | Satellite | Space capsule | Station module | "Go Galactic" | $9.8ag |
| 6 | Galaxy | Shuttle | Starship | Warp cruiser | "Jump to Galaxy 2", 3, … (endless, section 5.3) | $440ai, rising each run |

**Every era brings something new** (decided 2026-12-10). Features arrive one at a time, so players learn by doing. The numbers also give each era its own character.

| Era | New feature | Built in | Character of the numbers |
|---|---|---|---|
| Garage | Basics and the deposit | done | Relay: each line takes over from the one before |
| Workshop | Raids (section 8) | M5 | Three partners: all lines open within minutes and are close in strength |
| Factory | Turbo meter (section 10) | M4b | One big machine: save for the Excavator |
| Launch Pad | Being raided, shields, revenge (sections 8.3, 9) | M6 | Few, big steps: every level is a decision |
| Orbit | Capsule: sent away for 2, 4 or 8 hours, returns with a fixed reward that is shown before (section 6.1) | M5c | The long climb: many cheap levels |
| Galaxy | Endless runs | M4a; a twist per Galaxy after M6 | All of it, made to repeat |

Eras 2-5 also each open one deposit level (section 6). Login rewards and missions belong to no era.

### 4.1 How a line works

1. **Locked.** The next locked line is always visible with its unlock price, as a goal.
2. **Unlocked, manual.** Tap the vehicle to start a repair. When the repair finishes, you are paid.
3. **Mechanic hired.** Available once the line reaches **level 5**. Repairs then run automatically, including offline.
4. **Level.** Can be bought repeatedly. Each level adds income. At levels **10, 25, 50, 100, 200** the repair speed doubles.
   At levels **75, 125, 150, 175, 250** and then every 50 up to **500** the pay doubles (decided 2026-12-10), so the next bonus is always close.
5. **Tapping an automated vehicle** moves its current repair forward (each tap = 8% of the repair, 16% with Tap Gloves). Every era's Shop has one item like Tap Gloves.

### 4.2 Garage numbers (tuned in M3)

| Line | Unlock cost | Repair time | Pay per repair at level 1 | Level cost growth | Mechanic cost |
|---|---|---|---|---|---|
| Bicycle | free | 1.5 s | $1 | ×1.28 per level, base $5 | $50 |
| Scooter | $300 | 4 s | $10 | ×1.17, base $200 | $2,000 |
| Motorbike | $3,500 | 10 s | $100 | ×1.14, base $2,500 | $10,000 |

- Level cost: the upgrade from level L to L+1 costs `base × growth^(L-1)`, so the first upgrade costs exactly the base
- Pay per repair: `pay = basePay × level × payMilestones × shopMultipliers × (1 + 0.05 × Blueprints)`
- **Prices are charged exactly as shown (decided 2026-12-10, implemented in M3):** every price is rounded up the same way the screen shows it: whole dollars under $1,000, 3 significant digits above (e.g. $12,345 is charged as $12,400). What the player sees is what they pay. Measured effect on the Garage: +0.13–0.16% total cost (about 2 seconds over a 20-minute era); a few early Bicycle upgrades cost up to 11% more (under half a second each). This replaces M1's "show rounded up, charge exact" (M1 acceptance criterion 6: $5.40 becomes $6).
- **Later eras** have the same structure: `workshop.ts`, `factory.ts`, `launchPad.ts`, `orbit.ts` and `galaxy.ts` in `src/content/`. There is no fixed factor between eras. The first upgrade
  of a new era costs about 1/3,000 of the goal just bought, so prices start a little above what the player knew and the money that moves along can't skip the era.
  How the numbers were found: `docs/milestones/M4-numbers.md` §3.
- **Large amounts** use letters: K, M, B, T, then aa (1,000T), ab, ac, … The highest money of any simulated player in 90 days is about $43aj (4.3e43). Money is limited to 1e300 and can never become infinite.
- Era goal "Move to the Workshop": **$15,000,000**. A simulated active player can afford it after about 18-19 minutes in one sitting (guideline: 15–30).

### 4.3 Shop (one-time upgrades)

A list of one-time multipliers in each era, sorted by price. The Garage (tuned in M3):

| Item | Effect | Price |
|---|---|---|
| Pro Wrench | Bicycle pay ×2 | $1,000 |
| Tap Gloves | Tap power ×2 | $2,000 |
| Chain Oil | Bicycle speed ×2 | $12,000 |
| Fast Pump | Scooter speed ×2 | $15,000 |
| Scooter Decals | Scooter pay ×2 | $30,000 |
| Garage Lights | All lines pay ×3 | $100,000 |
| Moto Toolkit | Motorbike pay ×2 | $200,000 |
| Impact Driver | Motorbike speed ×2 | $1,000,000 |
| Air Compressor | All lines speed ×2 | $1,500,000 |
| Neon Sign | All lines pay ×2 | $6,000,000 |

Eras 2-6 have 10-12 items each (in their files in `src/content/`): pay and speed for each line, one tap upgrade, and upgrades for all lines. The Shop's job is to give the player
a goal between line unlocks. Nothing in it is needed for the era change.

**The goal strip** always shows the next thing: the next locked line; then the era goal if it can be paid; otherwise the cheapest Shop item below the goal price; otherwise the era goal.

## 5. Prestige (era change)

Rules: `src/core/eraChange.ts`. Numbers: `prestige` in `src/content/constants.ts`. Decisions: `docs/milestones/M4a.md` §12 (2026-12-10).

- Buying the era goal moves you to the next era. Only coins pay for it, as for every other price; the deposit has to be collected first.
- **Reset:** coins, levels, mechanics, Shop upgrades, the deposit's contents and a capsule on its way (section 6.1).
- **Kept:** Blueprints, deposit levels, energy, the Turbo meter, shields, and all of the daily systems (section 11: the day, the streak and its
  perks, today's gifts, and today's missions with their progress); later purchases. An era change also counts as a real visit (section 11).

### 5.1 Blueprints

- `blueprints = floor(5 × sqrt(earned / goalPrice))`. `earned` is all money earned in this run, uncollected deposit included. Money that moved in from the last era doesn't count again.
- **Always at least 5, and at most 10 per era change in eras 1-5.** 10 are reached at 4 times the goal price. **Galaxy has no limit.**
- Each Blueprint gives **+5% to all income**, permanently: repairs, taps and deposit.
- The limit is there so that "go now" is good advice: without it, waiting one absence before leaving the Garage made a player about 31% faster. With it, it is 3% for an Active player
  (the Optimizer still gains about 7%; list for M9 in `docs/milestones/M4-numbers.md` §12).

### 5.2 Money that moves along

- Coins and deposit left after paying move with the player, **up to 1% of the base price of the goal just bought** ($150,000 from the Garage). The rest stays behind, and the screen says so before the move. It makes no difference whether the deposit was collected first.
- Enough for the first mechanic or the second line, so the new era starts with something to buy but not with everything. The pace of the era doesn't depend on it.

Rules that protect the player's money, each with a test once its part is built (1 and 2: core, done; 3 and 4: screens, M4a; 5: M6):
1. **One single core action** does it all (collect, Blueprints, reset, carry), so no save can capture a half-finished era change. The game saves right after it.
2. **Time away is credited before the era change is possible,** so it never lands in the new era at its lower income.
3. **No era change while the "Welcome back" screen is open.** Every exit from that screen collects first.
4. **A stale second tab can't change era.**
5. **Raids (M6) are applied on return, before any input,** so no raid can happen between collect and era change.

### 5.3 Repeated Galaxy runs

- The Galaxy goal leads to Galaxy 2, then 3, and so on without end. Each change works like any other, without the limit on Blueprints.
- **Only the goal gets more expensive: by 15% of the first goal per finished run** (run 1 ×1, run 2 ×1.15, run 11 ×2.5). All other prices stay, and so does the money that moves along (1% of the Orbit goal).
- Runs slowly get shorter, because Blueprints add up faster than the goal rises.
- **Later, each Galaxy gets its own twist,** shown before the jump. Designed after M6.

### 5.4 How long the eras last

Rough until M9, which settles the final lengths. They are measured in visits more than in hours: from the Workshop on, most money comes through the deposit, and an era is about 4-8 visits for most player types. Longer eras need more things to buy:
a higher goal alone only adds visits with nothing to do. Simulated medians (`docs/milestones/M4-numbers.md` §12), without raids, Turbo, ads and daily systems:

| Era | Casual (3 visits a day) | Active (6 a day) | Idle (1 a day) |
|---|---|---|---|
| Garage | 15 h | 18-19 min in one sitting | 2 days |
| Workshop | 1 day | 17 h | 4 days |
| Factory | 2 days | 1 day | 7 days |
| Launch Pad | 2 days | 1 day | 5 days |
| Orbit | 2 days | 1 day | 6 days |
| Galaxy, first run | 2 days | 1 day | 5 days |
| **First Galaxy finished** | **day 9-10** | **day 5** | **day 29** |

## 6. Deposit (offline earnings)

- While you are away, automated lines earn into the **deposit**, not into your coins.
- The deposit stops filling at its **time cap**: 2 h at the start, upgradable with coins to 3 h, 4 h, 5 h, 6 h and 8 h (maximum).
- **Prices: one upgrade per era** (decided 2026-12-10). Each level can be bought from its era on; a skipped one stays available.
  Until then the deposit screen says in which era it opens. Each costs about 4% of its era's goal (the first 3%).
  Final (M3): 3 h = **$500,000**, in the Garage. Rough until M9: 4 h $100B (Workshop), 5 h $3.4ab (Factory), 6 h $12ad (Launch Pad), 8 h $390af (Orbit).
- **The cap counts the fill time since the last Collect,** added up over several absences.
- **What happens on return depends on the time away:**
  - Under 1 minute: the earnings go straight to coins.
  - 1 to 30 minutes: the deposit fills quietly; the deposit chip at the top shows it and collects on tap.
  - 30 minutes or more: the "Welcome back" screen opens.
- Collecting moves the deposit into your coins. After 30 minutes or more away, the game shows "Collect" and (from M8)
  "Watch ad: collect ×2". Every way out of that screen collects.
- On an era change the deposit is collected automatically and counts like coins: for Blueprints, and for the money that moves along up to its limit (section 5).
- **Raids steal from the deposit only.** Coins you have already collected are never at risk. A theft (§9.2) takes part of the amount but
  doesn't free fill time: the cap still counts from the last Collect (M6b decision H).
- **Raid news opens "Welcome back"** by itself (M6b): after a raid while away it opens even with an empty deposit (then the button says "OK"),
  also at the next load if the game was closed before it was dismissed. A raid rest that ended while away only adds a line when it opens anyway.
- Open question: a paid "Vault" upgrade for +2 h (cap 10 h).

### 6.1 The capsule (Orbit, M5c)
From Orbit on, the player can send a capsule away before leaving. It is back after the time they chose, with a reward that was shown and fixed at the start:
2 hours bring 10 minutes of income, 4 hours 18, 8 hours 30 (at most 2.5%, 4.5% and 7.5% of the era goal). Numbers until M9: `capsule` in `src/content/constants.ts`.
- One capsule, one flight at a time. It flies in play and away, under the same clock rules as the deposit, and waits without limit after landing.
- No luck, no speeding up, not for sale.
- An era change brings it in like the deposit: the part of the flight it has done counts for Blueprints and for the money that moves along.

## 7. Energy

- Opens with the raids in the **Workshop** and stays through every era change. The player starts with **5**.
- **+1 energy every 20 minutes**, also while away, refilling up to **10**.
- Rewards can take energy above 10 (overflow, up to 50). Automatic refill stops while you are at 10 or more.
- Costs (M6a): every risk level costs **3** for a small bag; a big bag (×2) costs **6** and a huge bag (×3) **9** (§8.1). Revenge (M6b) uses the same costs.
- Energy keeps refilling during the rest after a raid (§8.1). Nothing shortens the rest: not the Turbo energy card (+1), and not an ad (M8).
  Revenge (§8.3) doesn't wait for the rest and never starts, restarts or shortens it.
- Other sources: an energy safe in Bold raids (+3, times the bag size), the Turbo card (+1), and the daily systems (M7, section 11): some day gifts
  (+2 or +3), every visit gift (+1), the harder missions (+1), the all-three surprise (+3, sometimes), and the streak milestones (+3 to +9). Before
  the Workshop, energy rewards are paid as coins instead. Later a rewarded ad (+3, limited per day, offered only below 3 energy and when no rest runs).
- **Streak perks (M7)** stay forever: day 7 raises the limit by 1 (to 11), day 60 makes the refill 10% faster.
- **Energy is never sold** (user decision, 2026-12-10): not alone, not in a bundle or the starter pack, and not through the ad-free pass.
  Raids have random rewards, so paid energy would be close to a paid loot box (`docs/legal/legal-research.md` §2.1).

## 8. Raids (attacking)

Raids open in the **Workshop** (era 2). Loot is based on the raider's own income. Built in M5a (`docs/milestones/M5a.md`); M5b made it a show (`docs/milestones/M5b.md`);
M6a made it one raid at a time, with a bag size and a rest (`docs/milestones/M6a.md`).

### 8.1 Flow

1. Tap **Raid**, pick a **bag size** and a risk level: **Safe / Bold / Reckless**. Each one's contents and number of alarms are shown before paying,
   with the amounts of the chosen bag. **Nothing is preselected:** the player picks the bag size every time the sheet opens, and there is no extra
   confirmation (user decisions C2, C3, 2026-12-14). On screen it is always "bag size" ("Small bag ×1", "Big bag ×2", "Huge bag ×3"); no betting words
   ("stake", "bet", "gamble", "double or nothing") anywhere (user decision C4).
2. Pay the energy: 3 × the bag size. The game picks a target (a computer-controlled one; real players later) and fixes what is in the 9 safes.
   **The cast grows** (user decision, 2026-12-12): 4 characters in the Workshop and 2 more in each later era, 12 in the Galaxy. Each has a face and its own lines.
3. Open up to 3 safes. Each takes about a second to open, whatever is inside; a tap skips it. **After the first and the second the player chooses: stop and keep the loot, or open one more and risk all of it** (user decision,
   2026-12-12). The chance that the next safe is an alarm is on screen.
4. The loot is added to your coins and the other safes are shown.
5. **Then a rest of 1 hour** (game time, also while away) before the next raid, after every outcome, an alarm included. Energy keeps
   refilling during the rest. The rest goes on through an era change. Revenge (M6b) won't wait for it.

Closing the game never changes a raid: it waits at the same point, with the same safes and bag size. The era can't change while a raid is open.

### 8.2 Safe contents

Loot is measured in **U = 1 minute of the raider's normal income** (without temporary boosts) at the start of the raid, and at most **0.25% of the era goal**.
That is about **5 minutes of income per energy** (user decision, 2026-12-12). The table is for a small bag (×1); a bigger bag multiplies every safe,
coins and energy alike.

| Risk level | Energy (×1 / ×2 / ×3) | The 9 safes | Alarm, if all 3 are opened | Average per energy |
|---|---|---|---|---|
| Safe | 3 / 6 / 9 | 6 × 7.5U, 3 empty | never | 5U |
| Bold | 3 / 6 / 9 | 3 × 10.5U, 3 × 4.5U, 1 × +3 energy, 1 × +1 shield (empty before the Launch Pad), 1 alarm | 33% | 5U |
| Reckless | 3 / 6 / 9 | 2 × 25U, 3 × 8U, 2 × 3U, **2 alarms** | 58% | 5U |

- **Alarm:** the raid ends right away and **all loot from this raid is lost**, also a big bag's. You only lose the energy, as agreed.
- **Loot cap (user decision H, 2026-12-14):** the coins one raid brings home are at most **15% of the current era goal**, the bag size included.
  The screens never show more than can be paid. Energy loot isn't capped. A small bag never reaches the cap (its best is 58U = 14.5%).
  The cap is **fixed when the raid starts** (M6b): changing the goal or the content later doesn't change what an open raid pays, and "Bag full!"
  uses the same number.
- **Shield safe (M6b):** +1 shield whatever the bag size (shields are never multiplied), only from the Launch Pad on; before that the safe is empty.
  With the most shields (3) it gives nothing, and the level list and the safe say "Shields full" before it is opened.
- Coins per energy are equal on purpose, at every level and bag size. Higher risk means bigger swings, not a better average.
- The odds are always shown, so players know what they risk. Energy can't be bought (§7).
- All numbers are rough and get tuned in M9.

### 8.3 Revenge (built in M6b)

- Every raid on you goes into the **Raid log** (LOG in the bottom bar) with a **Revenge** button for **24 hours** of game time, also after a raid a
  shield blocked (decision G). Each raid can be avenged **once**; it counts as taken when the revenge raid starts.
- Revenge is a raid on that raider with the same risk levels, bag sizes, odds and minigame, and **+50% coins** (energy loot isn't raised), within
  the same loot cap. An alarm loses the loot like any raid. It "gets past the raider's shields": the bots have none, so there is nothing to show yet.
- Revenge **doesn't wait for the rest** after the player's own raid, and **never starts, restarts or shortens it** (decision F). So a player can avenge
  and raid in one visit; with at most 3 raids on the player a day that is at most 3 extra raids.
- It starts from "Welcome back", the log, or a link in the rest panel. On screen it uses a soft red (not the alarm red) and a bold comic title
  (user decision D7).

## 9. Being raided (defending)

Begins in the **Launch Pad** (era 4), together with shields and revenge. Before that nobody can be raided.

### 9.1 How often (controlled by the game while raiders are bots; built in M6b)

- You can only be raided **while away**, never while playing, and only after a **30-minute grace period** in each absence.
- **What counts as a visit** (user decision 2026-12-15, after the full M6 check): an absence ends only with a real visit, meaning the player
  **collects the deposit or plays about 60 seconds**. A shorter look at the game without a collect continues the same absence: its grace isn't
  given again and its raids count on. (Collecting with the M8 ad bonus also counts as a visit.)
- **A counter of time away:** a raid is due after **2 hours** of counted time away (the grace period doesn't count). The counter adds up over
  absences, so many short absences bring the same raids as one long one; it starts again at 0 after each raid.
- **Limits** (user decision 2026-12-15): at most **3 raids per absence** and at most **3 raids in any 24 hours** of game time, blocked ones
  included in both, so frequent short visits can't bring more raids than one long absence. There is no separate limit on thefts. A raid that the
  day's limit doesn't allow yet waits, with its counter full, for a later moment of the same absence or a later absence.
- The raider is one of the era's cast, picked at random (seeded, so the same save and return always give the same raids).
- These limits are the main tool against frustration, and stay in place when real players are added. **They are not shown on screen** (user
  decision D9): at most "Shields protect you while you're away".
- Numbers: `defense` in `src/content/constants.ts`, rough until M9.

### 9.2 What happens

| You have… | Result |
|---|---|
| 1 or more shields | The raid uses up 1 shield. Nothing else happens. |
| 0 shields | The raider steals **30–50% of the deposit at that moment**, within the absence's cap (below), and **damages one line** with a mechanic, chosen at random (if none is damaged already). |

- **One cap until the next collect** (user decisions 2026-12-15): all thefts since the last collect together take at most a share of the deposit's
  coins (what it holds plus what they already took), **20–30%**, drawn once at the first of them (seeded, so it survives a reload). A theft takes
  its 30–50% draw, limited by what is left of that cap. With these numbers the first theft takes the whole cap of what the deposit holds, and
  later thefts take the cap's share of what it earned since. So several absences without a collect can't lose more than one long absence, and
  the player always keeps at least 70–80% of the deposit's coins. Collecting (or an era change) starts a new cap.
- Only the deposit is stolen: never the coins the player holds, and never energy. A revenge raid's bonus is on coins only.
- A theft from an empty deposit still damages a line (it steals nothing).
- **Damaged line:** pays **50%**, in play and away, until fixed. **The damage starts when the player comes back** (user decision 2026-12-15): a
  theft during an absence picks the line, and it earns its full rate for the rest of that absence. With several thefts it is still one line. Rewards measured in income (raid loot, capsule, Turbo coin bag, rush order) and the
  fix price use the normal income, so the damage doesn't lower them; the deposit and waiting times show the damaged rate.
- **Fix** (the word on screen, decision D1; "repair" already names the vehicle jobs): costs **15 minutes of normal income**, whichever line it is.
  From M8 also one rewarded ad ("Fix later" opens "Pay or watch an ad"). An era change ends the damage (the lines start over).
- Only one line can be damaged at a time.
- **"Welcome back"** shows the deposit first, then the news of the **whole absence** in one card (user decisions 2026-12-15): one theft names
  its raider ("Rocket Rita stole $30.1K / and damaged your Jet! / Your Jet earns half until fixed."); several say how often and how much ("You were
  raided 3 times / and lost $1.43ab!"), and who it was is seen on Revenge and in the log. **Fix** and **Revenge** (on the newest thief; the others
  from the log; "Too late for revenge" once it ran out); blocked raids as one row ("Your shield stopped Rocket Rita!", "Your shields stopped 2
  raids!") with the shields left. Every button collects first. The same card opens at load for news not seen before a reload.
- **Raid log:** the newest raids (10 are kept, 4 shown until M10) with time ago, outcome, amount, damaged line and Revenge (time left), "Avenged" or
  "too late".

### 9.3 Shields

- Hold at most **3**. Each blocks one raid. Shown as three pips under the energy in the HUD, from the Launch Pad on.
- **Sources:** 2 on first reaching the Launch Pad (also for saves that were already there), the shield safe in Bold raids (§8.2), and since M7
  **1 with every day's gift** (from the Launch Pad on, only while there is room: never paid as coins instead) and sometimes the all-three surprise
  (section 11). All of them go through one rule (`addShields` in `src/core/shields.ts`).
- Later sources: 1 rewarded ad per day (M8), bundles (never sold one at a time). A Reckless shield is not planned.
- **The day-100 streak perk** adds a 4th slot, forever (M7). Later the VIP pass raises the limit by one as well.

## 10. Tapping and the Turbo meter

- Tapping a vehicle moves its current repair forward (tap power can be upgraded in the shop).
- Taps are limited to **10 per second**, so auto-clickers gain nothing.
- **Turbo meter** (built in M4b, `docs/milestones/M4b.md`): opens in the **Factory** (era 3) and stays. **50 taps** fill it; it also fills slowly by itself (1 every 4 s of play).
- When it's full, **pick 1 of 3 cards**, face up. They are drawn from 4 when it gets full, and the draw is saved. A card that can't be used isn't drawn. A full meter waits; after a pick it rests for 20 minutes, also while the player is away.
  - **Income ×2** for 3 minutes of play (pauses while away)
  - **Coin bag:** 3 minutes of income, at most 1% of the era goal
  - **Sale:** −10% on vehicles, mechanics and Shop items for 30 s from the first purchase that saves something; saves at most 3 minutes of income in total. Never on levels, deposit levels or the era goal
  - **+1 energy** for raids, also above 10 (M5b)
- Later: a rare shield card (M6). **"Watch ad: take all 3"** comes in M8.

### 10.1 Help for stuck players (M4b)
- After 2 minutes of play without a meaningful purchase (3 from the Workshop on), the goal strip says how long to save: "Save 2 min for Motorbike!" (only up to 10 minutes).
- After 3 minutes it offers a **rush order**: 20 s, faster with taps on that vehicle, pays 60 s of income (at most 2% of the era goal), then a 10-minute pause.
- Always visible and the same for everyone; nothing changes prices or income secretly. Waiting for rush orders is slower than playing (checked by the simulator).

## 11. Daily systems

Built in M7 (`docs/milestones/M7.md`, screens `docs/ui/daily.md`). Rules: `src/core/daily.ts`, `missions.ts`, `perks.ts`, `review.ts`. Numbers:
`src/content/daily.ts` (rough; tuned in M9). Coin rewards are seconds of the era's normal income, each capped at a share of the era goal.

- **The day** is the player's local calendar day. A new day starts only on a **real visit** (a collect, 60 s of play, or an era change), so a
  glance at the game doesn't use a day up. A clock set back gives nothing again; a clock set far ahead is pulled back to tomorrow.
- **The day's gift** (once per day, claimed in a popup after "Welcome back", or on the Daily sheet): a 7-day cycle of coins, energy and Turbo
  fills by days played (a broken streak never makes it smaller), plus **1 shield** from the Launch Pad on.
- **Visit gifts:** up to 3 a day, given by themselves: the first with the day's first real visit, each later one on a new real visit after a
  return, at least 3 h of game time after the last (coins and +1 energy).
- **Streak:** days in a row. A missed day breaks it (but only if a whole day of game time passed too: a time-zone jump doesn't). A broken
  streak of 2 or more days, with at most 3 days missed, can be **won back on the day of the return by finishing all of that day's missions**
  (that day draws only missions that fit in one visit; an ad way comes in M8, never money). Kind words only: the streak "takes a break".
- **Milestones** on day 7, 14, 30, 60, 100, 150, 200 and 365, then every 100 days: a big gift every time, and the first time ever a **perk that
  stays forever**, in every era: +1 energy limit (7), deposit +30 min (14), +3% income (30), energy refills 10% faster (60), a 4th shield slot
  (100), deposit +30 min (150), +3% income (200), +4% income and a badge (365). Perks are capped (income +10%, deposit +1 h).
- **3 missions a day,** drawn with the saved random state from what is possible now: the first from the era's own missions, no two counting the
  same thing, at most one about raids (one raid per mission, counted over the day). Each **pays the moment it is finished** (no claim). **All
  three** give a small random surprise from a table listed beforehand (coins, energy, a Turbo fill or a shield; the odds aren't shown), revealed
  when won. Never: missions that need being raided, betting words, or paying more for an alarm.
- **Store review** (M7, core only): asked at good moments (an era change, raid loot, all missions, a milestone) from day 3 of play, never within
  24 h of a loss (a theft or a raid alarm), at most every 30 days and 3 times in all. M7 only sends the event; the native dialog comes in M10.
- **Screens:** the DAILY button (last in the bottom bar: Shop, Raid, Turbo, Capsule, Daily) with a `!` while the day's gift waits, the Daily
  sheet (Today and Streak tabs), the gift popup, and small stamp cards for visit gifts, missions, the surprise and a won-back streak.

## 12. Monetization

### 12.1 Rewarded ads (all optional)

| Trigger | Reward | Daily limit |
|---|---|---|
| Coming back to the game | Deposit collected ×2 | 5 |
| Business damaged | Free repair | 3 |
| Out of energy | +3 energy | 3 |
| Shields not full | +1 shield | 1 |
| Any time | 2× income for 4 h (stacks up to 12 h) | 3 |
| Turbo meter full | Take all 3 cards | 3 |

### 12.2 Purchases (in order of importance)

1. **Starter pack:** offered for 48 h after the first era change. 2 shields, a permanent 2× income boost.
2. **Ad-free pass:** a one-time payment. All ad rewards without watching ads, except energy (§7).
3. **Permanent income boosts:** ×2, ×3.
4. **Shield bundles.**
5. *Later:* VIP or season pass, limited-time events.

### 12.3 Rules

- No interrupting ads. No gems or second paid currency in version 1. No paid random rewards in version 1.
- Odds are shown wherever randomness touches something that can be bought.

## 13. Technical architecture

- **Language:** TypeScript. **Build tool:** Vite. **Rendering and UI:** Phaser 4. **Mobile wrapper:** Capacitor (Android first).
- **The core game logic has no rendering or browser code**, so the same code runs in the game and in the simulator (Node).
  - `core/`: the game state, `tick(state, dt)` and actions (buy, tap, raid…), a seeded random number generator, and the offline catch-up calculation.
  - `content/`: data files for eras, lines, the shop, safe tables and the economy constants above.
  - `game/`: the Phaser scenes and UI, which only read the state and send actions.
  - `sim/`: the balance simulator (section 14).
- **Save:** saved locally (Capacitor Preferences / localStorage) as a versioned JSON save. Offline progress is worked out from timestamps when the game opens.
- **Time cheating:** for version 1, accept that changing the phone's clock can cheat offline time (single player, bots). The server check comes with real players. Until then:
  - Setting the clock back earns nothing.
  - After a rollback, already-counted time has to pass again before time away counts, but never more than 24 h. (This limit protects players whose clock was wrong; it is also what the known clock-rollback trick uses, see `docs/STATUS.md`.)
  - One return counts at most 30 days.
- **Ads and purchases:** Capacitor plugins for AdMob and in-app purchases, behind an interface so a fake version can be used in development and in the simulator.
- **Remote config (later):** economy constants can be changed after release without a new app version.
- **Real players later:** the target of a raid is chosen in one place (`pickTarget` in `src/core/raid.ts`). Bots now, a Supabase/Firebase backend later.

## 14. Balancing approach

1. **Formulas first:** cost and income curves in data files, using the formulas above.
2. **Simulator:** runs the core logic headless, with no screen, and fast-forwards months of play in seconds.

   **Simulated players are built from traits.** Each player type is a set of trait values, and every simulated player in a crowd gets small random variations around them.

   | Trait | What it controls | Low end ↔ high end |
   |---|---|---|
   | Visits per day | How often they open the game, and how fast that drops off over the weeks | 1/day ↔ 15/day |
   | Visit length | Time spent per visit | 30 s ↔ 15 min |
   | Tapping | Taps per second during a visit, and whether they fill the Turbo meter | never ↔ 8/s |
   | **Spending style** | **Impulsive:** buys the cheapest thing available right away. **Planner:** saves for the purchase that pays for itself fastest | impulsive ↔ planner |
   | Prestige timing | Changes era as soon as possible, or waits one absence for more Blueprints (before the first era change, or before every one) | at once ↔ waits |
   | Saving between visits | Keeps the money when the next return will pay the era goal (from the Workshop on) | never ↔ always |
   | Risk appetite | Which risk level they choose for raids | always Safe ↔ always Reckless |
   | Energy use | Spends all energy each visit, or lets it fill up | hoards ↔ spends all |
   | Revenge | How often they take revenge | never ↔ always |
   | Ad willingness | Share of ad offers they accept | 0% ↔ 100% |
   | Spending real money | What and when they buy | never ↔ starter pack + boosts + bundles |
   | Patience | How quickly they quit after stalls or raid losses (14.1) | quits fast ↔ very patient |
   | Mistakes | Chance of making a poor choice (forgetting to collect, buying something useless) | perfect ↔ often |

   **Player type presets** (each is a set of trait values; more can be added at any time):

   | Preset | Description |
   |---|---|
   | *Active* | The reference for the Garage: plays the first visit until the era goal, about 2 taps per second on average, plans half of the purchases and buys the cheapest thing otherwise. Later 6 visits a day |
   | *Impulsive* | Many short visits, taps a lot, buys whatever it can afford, always Reckless, takes every revenge, changes era early, low patience |
   | *Slow and steady* | Few, longer visits, rarely taps, plans purchases, always Safe, often lets energy fill up, high patience |
   | *Optimizer* | Many visits, always buys the best value, picks the best risk level, never makes mistakes |
   | *Casual* | 3 visits a day, average on everything, some mistakes |
   | *Idle* | 1 visit a day, never taps, collects the deposit and buys a few things |
   | *Ad watcher* | Casual, but accepts every ad offer |
   | *Payer* | Casual, plus starter pack, ×2 boost and occasional bundles |
   | *Lapsing* | Starts active and visits less and less each week, to test whether coming back after a break still feels good |

   **Extra types for checks** (since M4b also *Active who waits for orders*), played only when named and not part of the mix: *Never saves* (Active, but always buys the cheapest thing: can such a player get stuck?),
   *Active who waits* and *Active who waits once* (an absence before every era change, or only before leaving the Garage: does waiting pay?).

   **Mixed population:** we also run a mix of presets (e.g. 40% Casual, 20% Idle, 15% Impulsive, 10% Slow and steady, 10% Ad watcher, 5% Payer). Raid targets and raiders are drawn from that mix, so for example an Impulsive player's raids land on Slow and steady players. This is how raid fairness between player types is checked.
   **Until M8** (no ads or purchases in the simulator yet) the standard mix is 40% Casual, 20% Idle, 15% Impulsive, 10% Slow and steady, 10% Active, 5% Optimizer.

   **Raid parameters the simulator tests at many values (sweeps)**, so we can pick the best combination:

   | Parameter | Starting value | Range to test |
   |---|---|---|
   | Grace period before you can be raided | 30 min | 0–120 min |
   | Play that counts as a visit (ends an absence; a collect does too) | 60 s | 30–180 s |
   | Raid frequency while away | 1 per 2 h | 1 per 1–6 h |
   | Maximum raids per absence (and per 24 h) | 3 (3) | 1–4 |
   | Share of the deposit stolen per theft | 30–50% | 10–60% |
   | Theft cap until the next collect (share of the deposit's coins) | 20–30% | 10–40% |
   | Damage output and repair cost | 50% output, 15% of last level-up | 25–75% output, 5–30% |
   | Raid loot unit U (minutes of the raider's income) | 1 min | 0.5–5 min |
   | Safe tables (prizes and odds for each risk level) | §8.2 | several variants |
   | Revenge loot bonus | +50% | 0–100% |
   | Energy refill time and cap | 20 min, 10 | 10–60 min, 5–20 |
   | Shield sources and cap | §9.3 | ± daily shield, cap 2–5 |

   For each combination, it measures what raids cost players and what they gain from them, for every player type.

3. **What the simulator reports** for each player type: time to each era change, time between purchases, energy left unused, ad views per day, and how much stronger payers are than non-payers.
   **Raid economy for each player type:**
   - raids received per day, and how many were blocked by shields
   - coins lost to raids, as a share of offline earnings and of total income
   - time spent with a damaged business, and money spent on repairs
   - coins gained from raids and revenge, as a share of total income
   - **net raid balance**: coins gained from raids minus coins lost to them
   - how often shields run out, and how many free shields go unused
4. **Serious problems and targets.** Until M9, eras 2-6 are checked only for **serious problems** (limits: `docs/milestones/M4a.md` §7, `src/sim/eras.ts`): a player gets stuck, waiting before an era change pays,
   an era or its visits have nothing to do, or a rule is broken. The Garage keeps its M3 targets. The fine tuning happens once, in M9, with all systems in the game.

   **Targets to tune against:**
   - First mechanic within 2 minutes.
   - **Most important: always something to do and something to come back to** (user decision, 2026-12-10): no long stalls, and at least 90% of visits have a meaningful purchase. The deposit, raids, daily systems and events all serve this. Finish times, including section 5, are guidelines that can be adapted, never a reason to make the pacing worse.
   - First era change after roughly 15–30 minutes of active play, in one or several visits.
   - **Garage finish-time guidelines** (M3; at most 10% of each player type outside on either side; `src/sim/targets.ts`):

     | Player type | Too fast: goal before | Too slow: goal after |
     |---|---|---|
     | Active | 15 min active | 30 min active |
     | Optimizer | 10 min active | 25 min active |
     | Casual, Impulsive | 8 min active | 48 h after installing |
     | Slow and steady | 10 min active | 48 h after installing |
     | Idle | the first visit | 4 days after installing |
   - The era times in section 5.4: reported now, settled in M9.
   - An average non-payer loses at most about 15% of offline earnings to raids.
   - The net raid balance is positive for a player who uses their energy, so raids are worth doing overall.
   - Raids make up roughly 10–25% of total income for active players: noticeable, but not more than idle income.
   - A casual player's shields run out less than about once every 3 days.
   - Payers are at most about 2–3× faster than non-payers.
   - Guideline: casual players reach the Workshop in about a day or so, once-a-day players in about 2–4 days. No preset needs more than about 3× the Optimizer's **active time** in the Garage. In days this can't hold: someone who plays once a day needs about 11 times as long as someone who plays 15 times a day. How to measure it over all eras is settled in M9. The game should work for every play style, not just the ideal one.
   - Impulsive players progress more slowly than planners, but never hit a wall. Slow and steady players, who are away longer and raided more, still stay within the 15% raid-loss limit.
5. **Long-run engagement simulation (90 days of play):** see 14.1.
6. **Playtests:** people test early versions to judge the feel, which the simulator can't measure.
7. **After launch:** analytics (retention on day 1, 7 and 30, ad views, conversion), with remote config to keep tuning. The real data is then used to adjust the simulator's player model (14.1).

### 14.1 Long-run engagement simulation

Goal: simulate about 90 days of play for thousands of simulated players and find where the game gets **too slow (a wall)** or **too fast (nothing left to do)**.

**How it runs**
- **It jumps from event to event** (next affordable purchase, energy refill, next visit, incoming raid) and doesn't step through every second. Between events, income is constant and can be calculated directly, so 90 days of play take seconds.
- **Monte Carlo:** each player type is run as a crowd of about 1,000 players, each with random visit times, random raid outcomes and random patience. Results are reported as averages plus the slowest 10% and fastest 10%, not just one run.
- **Visits get further apart over time,** as in real idle games: e.g. every 30 min on day 1, every 3 h by week 2. The game's pace must keep up with that.

**Engagement signals measured for each simulated day**

| Signal | What it shows | Healthy target (starting guess) |
|---|---|---|
| Time until the next meaningful purchase | The main idle-game pacing measure | Seconds at the start, at most about one visit interval later on |
| Visits with something to buy | Whether coming back feels worth it | ≥ 90% of visits |
| Longest stall (no meaningful purchase, no unlock) | Finds walls | Under 2 visit intervals |
| Income growth curve (log scale) | Should be smooth; flat stretches = walls, steep jumps = too easy | No flat stretch longer than about 1 day after week 1 |
| Gain from waiting before an era change | Changing era at once should be good advice | At most 5% sooner through the first Galaxy |
| Era change times | Pacing compared with section 5 | Set in M9 |
| New things per day | A new line, era, milestone, shop item or record | At least 1 per day for the first 30 days |
| Energy and shield usage | Whether raids stay relevant | Energy mostly used up, and shields only sometimes empty |

**Simple player-patience (churn) model**
- Each simulated player has a **patience** value. It goes down during visits with no progress, after raid losses and after failed raids. It recovers with unlocks, era changes and big raid wins.
- When patience runs out, the player **quits**. This gives a **simulated retention curve** (day 1, 7, 30, 90) for each parameter set.
- This is based on research that predicts difficulty and churn with simulated player populations that have skill, persistence and boredom values (Roohi et al., Aalto University and Rovio).
- **Caution:** the patience model is our own assumption. Use it to **compare parameter sets with each other**, not as a forecast of real retention. After launch, adjust it using real analytics.

**Finding the best parameters**
- Each parameter set gets a score for how close it comes to all the targets above (pacing, engagement, raids, payer advantage).
- The simulator tries many parameter sets (random search, then narrower searches around the best ones), ranks them and writes an **HTML report** with charts (income over time, era timing, stalls, retention curve) for the best few.
- A small, fast version of the simulator runs as an **automated test**, so a content or formula change that breaks pacing is caught right away.

**Limits**
- The simulator checks numbers, not fun or willingness to pay.
- A stall in the simulator can also be caused by a confusing interface in the real game. One idle studio found that "slow progress" was actually players not finding a key feature (Idle Idol postmortem). Playtests and analytics have to catch that.

## 15. Build milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Project setup (Vite + TS + Phaser 4 + Vitest) | Blank scene runs in the browser and tests run |
| M1 | Core economy, Garage only | Tap, lines, levels, milestones, mechanics, shop, save and load |
| M2 | Offline time and deposit | Closing and reopening the game shows the deposit, which can be collected and upgraded |
| M3 | Simulator v1 | The Garage is tuned to about 20 minutes for the active player type |
| M4a | Eras and prestige | All 6 eras as data, era change with Blueprints, repeated Galaxy runs, simulator for all eras without serious problems |
| M4b | Help for stuck players, Turbo meter | Hint and rush order, Turbo meter in the Factory, short check that they don't break the pace |
| M5a | Energy, raids with a plain screen | Full raid flow against bots, simulator without serious problems |
| M5b | The raid as a show, Turbo card "+1 energy" | Targets with looks, animations, result screen |
| M5c | Orbit capsule | Sent away for 2, 4 or 8 hours, fixed reward |
| M6 | One raid at a time with an optional 2× or 3× stake; defending: incoming raids, shields, damage, repair, raid log, revenge | Return screen works, simulator checks raid losses |
| M7 | Daily login, missions | All daily systems |
| M8 | Ads and purchases, simulated (no accounts) | All rewards work through the fake provider, failures included |
| M9 | Long-run balancing (14.1) | 90-day simulation with all systems, best parameter set chosen, HTML report |
| M10 | Art, sound, polish, Android build | Installs and plays on a phone |
| Connect the accounts | Real ads, purchases, consent form and analytics (accounts made after M10, user decision 2026-12-12) | Test purchases and test ads work on a phone; a release build refuses the simulated ones |
| Later | Real players backend (with **server time**, which closes the clock-rollback trick, see docs/STATUS.md), events, VIP pass, iOS | — |

### 15.1 Marketing-related additions to milestone plans (approved 2026-12-10)

From the early marketing research (`docs/marketing/in-game-features.md`). The architect includes these in the plans:

| Milestone | Addition |
|---|---|
| M2 | **Analytics interface** that does nothing yet (no provider). The simulator emits the same events, so real data can later be compared with the simulator's predictions. |
| M5 | **Highlight log**: stores the seed and player inputs of big moments (era change, raid jackpot, revenge win) so they can be replayed exactly. |
| M10 (moved from M5, 2026-12-12) | **Director mode**, **development builds only** (never in release builds): loads a scene in 9:16, 1:1 or 16:9 framing without debug text, so a script can record gameplay clips and store screenshots. The exploit-hunter checks that it can't be reached in a release build. |
| M7 (built) | Rules for when to ask for a store review (after happy moments only, from day 3 of play, never within 24 h of a loss, at most every 30 days and 3 times), as plain core logic (`src/core/review.ts`, section 11); the analytics event `review_ask_due`. |
| M8, then "Connect the accounts" | Analytics and remote config, sharing one consent screen with ads: simulated in M8, the real provider when the accounts exist. |
| M10 | Native review dialog, share image cards, install-source tracking, app links. |

## 16. Open questions

- Paid "Vault" deposit upgrade (+2 h): yes or no?
- More than 3 lines in Orbit and Galaxy? Decided for now: 3 everywhere. Look again in M9, with raids in the game.
- What is the twist of each repeated Galaxy? Designed after M6.
- Do Blueprints also unlock anything besides +% income, e.g. a permanent tap or energy-cap bonus?
- Sound and music direction.
