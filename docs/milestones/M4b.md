# M4b: Help for stuck players and the Turbo meter

Status: **approved by the user on 2026-12-12** (decisions in §10), being built. Branch `m4b-help-turbo`.
Inputs: [M4-numbers.md](M4-numbers.md) §8 (first numbers), [era-change.md](../ui/era-change.md) §10-11 (screens), [M3-review.md](M3-review.md) notes 19-27,
[M4a-review.md](M4a-review.md) "Notes for M4b". Where they disagree with this plan, this plan wins. **[D1]-[D4]** marks what depends on a decision in §8.

## 1. Goal

A player who makes no progress for a few minutes gets a visible hint, then a small paid job ("rush order"). From the Factory on, playing fills a Turbo meter, and a full
meter gives a choice of three cards. Both are small extras: deposits and purchases still decide the pace. GDD §10 and §15 (M4b).

## 2. Scope

**In:** hint and rush order in every era; Turbo meter with three cards from the Factory on; save version 5; the simulator plays both; one short numbers check;
the two small findings 2 and 4 of the M4a review.

**Out:** "Watch ad: take all 3" (M8), energy card (M5), shield card (M6), random cards (§3.3), final art and sound (M10), fine tuning (M9), the "Get goal money" button (put off by the user).

## 3. Rules

### 3.1 Time
All timers count **seconds of play** and are stored as "seconds left" or "seconds so far", not as points in game time. Time away never uses up a boost or a rush order, never
earns boosted income and never counts as being stuck. Only the Turbo's rest also runs while the player is away.

### 3.2 Help
| Rule | First number |
|---|---|
| Hint "Save 2 min for Motorbike!" after this long without a meaningful purchase | 2 min in the Garage, 3 min later |
| The hint shows only if the goal is at most this far away | 10 min of income |
| Rush order offered after | 3 min in every era |
| It pays, fixed when it is offered | 60 s of normal income, at most 2% of the era goal |
| It runs for | 20 s; each tap on that vehicle takes off 0.5 s |
| Pause until the next offer | 10 min of play |

- "Meaningful purchase" is the simulator's definition today, moved into core: a new line, mechanic, Shop item, deposit level, or a level that reaches a bonus.
- An affordable goal always wins over hint and offer. A meaningful purchase ends the hint and an offer that isn't accepted. An accepted order always finishes and pays.
- The same rules for everyone. Nothing changes prices or income secretly (user decision).

### 3.3 Turbo
| Rule | First number |
|---|---|
| Opens in | Factory, and stays open in later eras |
| Full after | 50 accepted taps; without tapping it also fills by 1 every 4 s of play **[D2]** |
| Rest after picking a card | 20 min, also while away |
| Card "Income ×2" | 3 min of play; picked again while running: the time is added |
| Card "Coin bag" | 3 min of normal income, at most 1% of the era goal |
| Card "Sale" **[D1]** | −10% on vehicles, mechanics and Shop items for 30 s of play. The clock starts with the first such purchase. Saves at most 3 min of normal income in total |

- M4b has exactly three cards, so all three are always offered and nothing is random. Drawing cards, and storing the draw so that closing the game can't reroll it, comes with the fourth card in M5.
- A full meter waits forever. Taps while it is full or resting don't fill it.
- The sale never applies to the era goal, deposit levels or ordinary levels. The most it can save is fixed when it is picked; it ends when that is used up or the time is over. Only one at a time: while one is active or waiting, or when
  nothing is left to buy with it, its card is grey. Without the limit, keeping the card for a full deposit would take 10% off hours of income in every visit.
- Money from the bag and from boosted income counts for Blueprints like all other income. The limits above keep it small, also in Galaxy.
- An era change ends a running boost, the sale and any help. Meter, full state and rest are kept.

## 4. Core and content

```ts
interface GameState {
  …
  help: { stuckSeconds: number; pauseSeconds: number; order: { lineId: LineId; pays: number; secondsLeft: number; accepted: boolean } | null };
  turbo: { charge: number; restSeconds: number; boostSeconds: number; sale: { savingLeft: number; secondsLeft: number; started: boolean } | null };
}
interface Content { …; help: {…}; turbo: { era: string; … } }        // every number of §3.2 and §3.3
```
- New `src/core/help.ts` and `src/core/turbo.ts`: `acceptRushOrder`, `pickCard`, `turboView`, `helpView`. New `isMeaningful(event)` in core; the simulator uses it.
- `eraReached(state, eraId)` replaces the check inside `depositCapOpen`; Turbo uses it too.
- **The end of a boost splits the time step inside `tickWithEvents` and `tickWithPlay`,** through one helper, so one long step and many short steps pay the same.
- `activeModifiers` adds the boost as "all lines pay ×2". `withoutBoosts(state)` gives the normal income. It is used for deposit income, the goal's waiting time, `previewEraChange`, the bag, the rush order and the simulator's
  purchase decisions. Time away uses it as well.
- The sale sits in one function before `roundPrice`, used by `unlockCost`, `mechanicCost` and `shopItemCost`. So the price shown is the price charged, in the game and in the simulator.
- `SAVE_VERSION` 5 with a migration (both parts empty). `PRESTIGE_RULES`, `validate`, `normalize` (clamped) and the round-trip test get every new field.
- Events and analytics: `rush_order_accepted`, `turbo_full`, `turbo_card_picked`.

**As built:** the hint and the offer aren't stored, they follow from the state (`getHelp`), so there is no `accepted` field and no `hint_shown` / `rush_order_offered` event.
Accepting fixes the pay. The functions are `acceptRushOrder`, `getHelp`, `pickTurboCard`, `getTurbo`; play time is in `playTime.ts`, the sale in `sale.ts`. A lowered price is marked with what the
sale really takes off, so near its limit the mark says "−2%" and not "−10%". The mark is on the buttons; on the goal strip the price itself turns pink.

## 5. Screens

As `era-change.md` §10-11, with these changes: the numbers above, the sale of §3.3 **[D1]**, and no ad row yet.
- **Help** is on the goal strip only. No popup, no countdown for the offer, nothing covers a button.
- **Turbo** is a ring in the second place of the bottom bar, under the thumb. The free row above the cards shows what is active: "×2 INCOME 1:42", "SALE −10%" (waiting) or "SALE −10% 0:24" (running).
- A sale marks every price it lowers with a pink "−10%".
- New files `TurboButton.ts`, `TurboSheet.ts`, `EffectRow.ts`. `GarageScene.ts` (624 lines) only gets the wiring.

## 6. Steps

1. **Core and content:** M4a findings 2 and 4; `eraReached`, `isMeaningful`; state, save 5; help; Turbo; tests. → commit
2. **Simulator:** players accept orders, fill the meter and pick a card; fast mode stops where something ends or fills; an extra type that holds back purchases to wait for help. `--compare` again for all eras. → commit
3. **Numbers check,** one run on seed 1: only serious problems (M4a.md §7) are fixed.
4. **Screens.** → commit. From here on it can be played: Settings → Test eras → Factory.
5. **Checks and fixes [D4],** final review, STATUS, merge.

**Result of step 3** (seed 1, 100 players of each of 9 types, until Galaxy and 90 days): no serious problem; all Garage targets hold; fast and exact mode agree in all six eras.
Turbo is worth 0.8% of income for Casual, 1.2% for Active, 0.4% for Idle, 3.4% for the Optimizer; rush orders at most 1%. Holding back purchases for rush orders is 19% slower in the Garage and 4% slower until the first Galaxy is finished.
First Galaxy finished, median: Casual 9.0 days, Active 4.9, Idle 28.3, Optimizer 2.5 (before M4b: 9.4, 5.1, 29.1, 2.6).

## 7. Acceptance criteria

1. The hint appears after exactly the set time of play without a meaningful purchase, never right after a return just because of the absence, and never over an affordable goal.
2. A rush order pays exactly the amount it showed, once, also after closing and reopening the game in the middle of it.
3. Holding back purchases to wait for rush orders is never faster: at most 0% in the Garage, at most 2% later.
4. Nothing of the Turbo exists before the Factory. 50 accepted taps fill it; taps beyond 10 per second don't count.
5. One step of 10 minutes and 2,400 steps of 0.25 s give the same money with a boost that ends in between.
6. With a boost running, the deposit, waiting times, bag and rush order show the same numbers as without it. Closing the game pauses the boost, and an absence pays normal income.
7. With a sale, the price shown is the price charged for every vehicle, mechanic and Shop item. Its clock starts with the first one, and all purchases together never save more than the limit. Levels, deposit levels and the era goal keep their price.
8. An era change follows §3.3, and the moving screen's preview still equals the result to the last digit.
9. v1-v4 saves load unchanged with both parts empty. Edited saves (huge or negative timers, unknown line) load clamped, and money stays finite.
10. The Garage still passes all M3 targets. No serious problem S1-S4 until Galaxy or over 90 days. Fast and exact mode agree within the M4a limits.
11. Turbo's share of all income is reported per player type. Expected from the first estimate: about 1% for Casual and Active, 3% for the Optimizer.
12. A fast tapper can't pick a card by accident: cards ignore taps for the first 500 ms. Closing the sheet costs nothing.
13. On 320×568, 360×640 and 390×844 nothing is cut off, and no console errors appear.

## 8. Decisions for the user

**D1. How does the discount card work?** (the user's idea)

| Option | For | Against |
|---|---|---|
| **A. Coupon: −20% on the next vehicle, mechanic or Shop item (recommended)** | No clock, so no stress; waits for the player; much simpler to build and to understand | Only one purchase |
| B. −20% on almost everything for 60 seconds | Exciting, a small shopping spree | Pushes to hurry; useless without coins at that moment; every level price changes twice, which is more code and more risk of wrong prices |

**D2. Does the meter also fill without tapping?**

| Option | For | Against |
|---|---|---|
| **A. Yes, slowly: full after about 3.5 minutes (recommended)** | Players who can't or don't like to tap get cards too; tapping is still far quicker | Tapping is a little less special |
| B. Only by tapping | Clear reward for tapping | Players who never tap never see a card |

**D3. How much help for a player who never saves?** In the simulation this player has a 9-minute stall in the Garage, and neither the hint nor the rush order removes it.

| Option | For | Against |
|---|---|---|
| **A. Hint and rush order only (recommended)** | Small and friendly; most players never need more. The real playtests show whether the stall matters | The stall stays for this rare type |
| B. Also "Save for this": a tap on the goal puts half of all income aside for it | The only idea that could really free this player, and it is their own choice | One more thing to explain, a second pile of money on screen and in the save, and it is untested |

B can be added later without changing A.

**D4. Who builds and checks it?** The weekly token limit matters here.

| Option | For | Against |
|---|---|---|
| **A. The main session builds it; one independent `qa-tester` checks it in full (recommended)** | Far fewer tokens; money and saves still get a second pair of eyes | The screens and the final review are checked by the session that built them |
| B. The full pipeline: `implementer`, `qa-tester`, `ui-designer`, `architect` | Most independent checks | Four or more agents. For comparison, the M4a review alone used about 310,000 tokens |

All numbers in §3 are first guesses. M9 tunes them.

## 9. Risks

1. **Boosts touch the income code everywhere.** `withoutBoosts` and criteria 5 and 6 are the protection.
2. **In later eras a 3-minute wait is normal,** so most players get a rush order in about every second visit. It is worth about 0.3% of income, so this is a question of feel: if it annoys in the playtest, the time goes up.
3. **Cards may feel small.** That is on purpose until raids and ads exist; M9 looks at it again.

## 10. Decisions (approved by the user, 2026-12-12)

These override anything above that disagrees.
1. **Discount card (D1):** a combination, the user's idea: 10% for 30 seconds. It waits until the first purchase starts the clock (§3.3).
2. **Turbo (D2):** tapping fills it, and it also moves slowly by itself (option A).
3. **Help (D3):** hint and rush order only (option A).
4. **Checks (D4):** enough to catch big problems that would cost time or players later; everything is reviewed in detail at the end (M9, M10). The main session builds, one `qa-tester` checks (option A).

## 11. Checks and final review (2026-12-12)

- Independent `qa-tester`: all 13 criteria pass, no serious bug. Tests: `src/core/m4b.qa.test.ts`, `src/game/m4b.qa.test.ts`. Played in headless Chrome at 320×568, 360×640 and 390×844 without console errors.
- **Fixed:** a purchase so expensive that the sale's limit saves nothing started the sale's clock. Now it leaves the sale as it is. The pink goal price now follows the same rule as the marks on the buttons.
- **Put off to M10:** see `docs/STATUS.md`.
- **Not checked:** real phones, hiding and showing the tab in a real browser with effects running (only in tests), two tabs with effects, a playtest by a person.
- The plan's M4a findings are done: finding 2 (income factor from core) and finding 4 (`src/game/returnFlow.test.ts`).
