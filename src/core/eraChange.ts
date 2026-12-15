/**
 * The era change (GDD §5, docs/milestones/M4a.md §4.3): pay the era goal, get Blueprints, take some money along and
 * start over in the next era. After the last era the same era starts again, as often as the player wants.
 * The preview for the screen and the action use the same calculation, so the screen promises what happens.
 */
import { CONTENT, type Content } from "../content";
import { cannotPay, eraGoalCost, fail, type ActionResult } from "./actions";
import { capsuleWorth } from "./capsule";
import type { GameEvent } from "./events";
import { withoutBoosts } from "./modifiers";
import { addEarnings, playIncomePerSecond } from "./production";
import { roundPrice } from "./price";
import { currentEra, eraRun, isLastEra, nextRun, startEra, type GameState } from "./state";

/** An era and which run of it: 1 before the last era, then 1, 2, 3, … ("Galaxy", "Galaxy 2", …). */
export interface EraRef {
  index: number;
  id: string;
  run: number;
}

export interface EraChangePreview {
  /** The coins pay the goal, and no raid is running. */
  canChange: boolean;
  cost: number;
  missingCoins: number;
  /** Waiting time for the missing coins, lines without a mechanic kept running; null without income. */
  etaSeconds: number | null;
  from: EraRef;
  to: EraRef;
  /** Blueprints for changing with the money earned so far, the guaranteed minimum and the most possible (null = no limit). */
  blueprints: number;
  minBlueprints: number;
  maxBlueprints: number | null;
  blueprintsAfter: number;
  /** Extra income from Blueprints before and after: 0.3 = +30%. */
  bonusBefore: number;
  bonusAfter: number;
  /** How much all income grows by this change: 1.2 = ×1.2. */
  incomeFactor: number;
  /** Waiting time for one more Blueprint at the current income; null at the highest number or without income. */
  nextBlueprintSeconds: number | null;
  /** Coins, deposit and capsule left after paying, the most that can move along, and what does. */
  leftover: number;
  carryLimit: number;
  carried: number;
}

/** A whole number of Blueprints this close counts as reached (float noise of the power). */
const NOISE = 1e-9;

const runRef = (state: Pick<GameState, "eraIndex" | "lastEraRuns">, content: Content): EraRef => ({
  index: state.eraIndex,
  id: currentEra(state, content).id,
  run: eraRun(state, content),
});

/** Blueprints for one era change, before the limit on the total. The deposit counts as earned. */
function blueprintsFor(earned: number, cost: number, limit: number, content: Content): number {
  const { blueprintsAtGoal, blueprintPower } = content.prestige;
  // At least the goal price: money that moved along paid for part of the goal, but wasn't earned in this run.
  const times = Math.max(1, earned / cost);
  return Math.min(limit, Math.floor(blueprintsAtGoal * times ** blueprintPower + NOISE));
}

/** Money that has to be earned for this many Blueprints (the inverse of blueprintsFor). */
function earnedFor(blueprints: number, cost: number, content: Content): number {
  const { blueprintsAtGoal, blueprintPower } = content.prestige;
  return cost * (blueprints / blueprintsAtGoal) ** (1 / blueprintPower);
}

/** What an era change gives in this state, whether it can be paid or not. */
function calculate(state: GameState, content: Content) {
  const next = nextRun(state, content);
  const cost = eraGoalCost(state, content);
  // Exactly as if the deposit and a landed capsule had been collected first, so the order doesn't matter.
  const collected = addEarnings(state, state.deposit.amount + capsuleWorth(state), content);
  const earned = collected.stats.coinsEarnedThisRun;

  const perChange = isLastEra(state, content) ? null : content.prestige.maxPerChange;
  // The total has a limit too, so that an edited save can't overflow the income.
  const room = Math.max(0, content.saveLimits.maxBlueprints - state.blueprints);
  const highest = Math.min(perChange ?? Number.POSITIVE_INFINITY, room);
  const blueprints = blueprintsFor(earned, cost, highest, content);

  const leftover = Math.max(0, collected.coins - cost);
  // The base price: inside the last era the limit stays the same in every run, because its prices do.
  const eraBefore = content.eras[Math.max(0, next.eraIndex - 1)]!;
  const carryLimit = content.prestige.carryShare * roundPrice(eraBefore.goal.cost);
  return {
    next,
    from: runRef(state, content),
    to: runRef(next, content),
    cost,
    earned,
    perChange,
    highest,
    blueprints,
    blueprintsAfter: state.blueprints + blueprints,
    leftover,
    carryLimit,
    carried: Math.min(leftover, carryLimit),
  };
}

/** Everything the moving screen shows. All of it is what changeEra does with the same state. */
export function previewEraChange(state: GameState, content: Content = CONTENT): EraChangePreview {
  const change = calculate(state, content);
  const { cost, earned, highest, blueprints, blueprintsAfter } = change;
  const { blueprintsAtGoal, incomePerBlueprint } = content.prestige;
  const income = playIncomePerSecond(withoutBoosts(state), content);
  const wait = (missing: number): number | null => (missing <= 0 ? 0 : income > 0 ? missing / income : null);
  const missingCoins = Math.max(0, cost - state.coins);
  return {
    canChange: state.raid === null && cannotPay(state, cost) === null,
    cost,
    missingCoins,
    etaSeconds: wait(missingCoins),
    from: change.from,
    to: change.to,
    blueprints,
    minBlueprints: Math.min(blueprintsAtGoal, highest),
    maxBlueprints: change.perChange,
    blueprintsAfter,
    bonusBefore: state.blueprints * incomePerBlueprint,
    bonusAfter: blueprintsAfter * incomePerBlueprint,
    incomeFactor: (1 + blueprintsAfter * incomePerBlueprint) / (1 + state.blueprints * incomePerBlueprint),
    nextBlueprintSeconds: blueprints >= highest ? null : wait(earnedFor(blueprints + 1, cost, content) - earned),
    leftover: change.leftover,
    carryLimit: change.carryLimit,
    carried: change.carried,
  };
}

/**
 * Moves to the next era, or from the last era into its next run. Coins must cover the goal (the deposit doesn't help to
 * pay, but counts for Blueprints and for the money that moves along).
 */
export function changeEra(state: GameState, content: Content = CONTENT): ActionResult {
  if (state.raid !== null) return fail("raidRunning");
  const { next, from, to, cost, earned, blueprints, blueprintsAfter, leftover, carried } = calculate(state, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  // Not through addEarnings: the moved money already counted in the old run.
  const moved = startEra(state, { ...next, blueprints: blueprintsAfter, coins: carried }, content);
  // An era change is played: like the absence (PRESTIGE_RULES), the visit counts as a real one for the day (daily.ts).
  const started = { ...moved, daily: { ...moved.daily, visitSeconds: null } };
  const events: GameEvent[] = [{ type: "eraChanged", from, to, cost, earned, blueprints, blueprintsAfter, carried, leftBehind: leftover - carried }];
  // Reaching the era of defending gives the first shields (startEra).
  const shields = started.defense.shields - state.defense.shields;
  if (shields > 0) events.push({ type: "shieldsGained", amount: shields, source: "unlock" });
  return { ok: true, state: started, events };
}
