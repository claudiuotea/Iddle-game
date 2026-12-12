/**
 * What a simulated player does (docs/milestones/M3.md §3.6): when and what to tap, and what to buy next.
 * Pure functions over state + traits + Rng. Prices, pay and repair times come from core.
 */
import type { Content, LineId, SafeDef } from "../content";
import { cannotPay, eraGoalCost, levelCost, maxAffordableLevels } from "../core/actions";
import { depositCapSeconds } from "../core/deposit";
import { nextMilestone, withoutBoosts } from "../core/modifiers";
import { incomePerSecond, lineStats, tapProgress, tappedRepairSeconds, type SteadyPlay } from "../core/production";
import { applyPurchase, purchaseOptions, type PurchaseOption } from "../core/purchases";
import type { Rng } from "../core/rng";
import { currentEra, type GameState } from "../core/state";
import type { RunningRaidView } from "../core/raid";
import type { TurboCard, TurboView } from "../core/turbo";
import { CAP_COIN_SHARE, LEVEL_STEP, MISTAKE_WAIT_SECONDS, TAP_PERIOD_SECONDS, type PlayerTraits } from "./players";

// ---------- Tapping ----------

const NOISE = 1e-9;

type Tapping = Pick<PlayerTraits, "tapsPerSecond" | "tapShare">;

function tapsPerBurst({ tapsPerSecond, tapShare }: Tapping): number {
  return Math.ceil(tapShare * TAP_PERIOD_SECONDS * tapsPerSecond - NOISE);
}

/** How many speed-up taps the player makes in the first `visitSeconds` of a visit (a tap at that very moment not included). */
export function tapsBefore(visitSeconds: number, traits: Tapping): number {
  const perBurst = tapsPerBurst(traits);
  if (perBurst === 0) return 0;
  const periods = Math.floor(visitSeconds / TAP_PERIOD_SECONDS);
  const rest = visitSeconds - periods * TAP_PERIOD_SECONDS;
  return periods * perBurst + Math.min(perBurst, Math.max(0, Math.ceil(rest * traits.tapsPerSecond - NOISE)));
}

/** When tap number `n` (from 0) of a visit happens. */
export function tapTime(n: number, traits: Tapping): number {
  const perBurst = tapsPerBurst(traits);
  return Math.floor(n / perBurst) * TAP_PERIOD_SECONDS + (n % perBurst) / traits.tapsPerSecond;
}

/** The line worth tapping: the unlocked one with the highest pay per repair (a tap adds the same progress to any line). */
export function tapTarget(state: GameState, content: Content): LineId {
  let best: LineId | null = null;
  let bestPay = -1;
  for (const { id } of currentEra(state, content).lines) {
    if ((state.lines[id]?.level ?? 0) < 1) continue;
    const pay = lineStats(state, id, content).payPerRepair;
    if (pay > bestPay) {
      best = id;
      bestPay = pay;
    }
  }
  if (best === null) throw new Error("no unlocked line to tap");
  return best;
}

/** Unlocked lines without a mechanic, waiting for someone to start them. */
export function idleManualLines(state: GameState, content: Content): LineId[] {
  return currentEra(state, content)
    .lines.map((l) => l.id)
    .filter((id) => {
      const line = state.lines[id];
      return line !== undefined && line.level >= 1 && !line.repairing;
    });
}

// ---------- Averages ----------

/** Idle seconds of a manual line started at a look: from the end of its repair to the next look. */
function idleUntilLook(repairSeconds: number, lookSeconds: number): number {
  return Math.ceil(repairSeconds / lookSeconds - NOISE) * lookSeconds - repairSeconds;
}

/**
 * Idle seconds of a manual line during a burst of taps, repairSeconds being its length with those taps: the repair
 * starts with a tap and the next one starts with the first tap after its end. That is the tap after the last one
 * needed, or, when the repair ends on its own before the last one, that tap itself.
 */
function idleUntilTap(repairSeconds: number, tapsPerSecond: number, perTap: number): number {
  const gap = 1 / tapsPerSecond;
  const taps = Math.ceil(repairSeconds / gap - NOISE);
  const left = taps * gap - repairSeconds;
  return left / repairSeconds >= perTap - NOISE ? left : left + gap;
}

/**
 * Average idle seconds of the manual line the player taps on, when `tappingShare` of the time is spent tapping.
 * Repairs end more often during bursts, so each kind of idle time counts by its number of repairs.
 */
function idleWhenTapped(repairSeconds: number, perTap: number, traits: PlayerTraits, tappingShare: number): number {
  const tapped = tappedRepairSeconds(repairSeconds, traits.tapsPerSecond, perTap);
  const burstIdle = idleUntilTap(tapped, traits.tapsPerSecond, perTap);
  const quietIdle = idleUntilLook(repairSeconds, traits.lookSeconds);
  const burstRepairs = tappingShare / (tapped + burstIdle);
  const quietRepairs = (1 - tappingShare) / (repairSeconds + quietIdle);
  return (burstRepairs * burstIdle + quietRepairs * quietIdle) / (burstRepairs + quietRepairs);
}

/**
 * Money per second this player makes with this state: automated lines, manual lines started at each look,
 * and speed-up taps, at the normal income (a boost is too short to judge by). Used to judge purchases and waiting times, never to pay out.
 */
export function estimateIncome(current: GameState, traits: PlayerTraits, content: Content): number {
  const state = withoutBoosts(current);
  let income = 0;
  let bestPay = 0;
  let bestBusyShare = 1;
  for (const { id } of currentEra(state, content).lines) {
    const line = state.lines[id];
    if (!line || line.level < 1) continue;
    const stats = lineStats(state, id, content);
    let busyShare = 1;
    if (line.hasMechanic) {
      income += stats.incomePerSecond;
    } else {
      const cycleSeconds = stats.repairSeconds + idleUntilLook(stats.repairSeconds, traits.lookSeconds);
      busyShare = stats.repairSeconds / cycleSeconds;
      income += stats.payPerRepair / cycleSeconds;
    }
    if (stats.payPerRepair > bestPay) {
      bestPay = stats.payPerRepair;
      bestBusyShare = busyShare;
    }
  }
  const tapsPerSecond = traits.tapsPerSecond * traits.tapShare;
  return tapsPerSecond > 0 ? income + tapsPerSecond * tapProgress(state, content) * bestPay * bestBusyShare : income;
}

/** Averaged play (fast mode) from one moment of a visit to a later one: the same taps as in exact mode, and restarts of manual lines. */
export function steadyPlay(
  state: GameState,
  traits: PlayerTraits,
  target: LineId,
  fromSeconds: number,
  toSeconds: number,
  content: Content,
): SteadyPlay {
  const count = tapsBefore(toSeconds, traits) - tapsBefore(fromSeconds, traits);
  const restartSeconds: Record<LineId, number> = {};
  for (const { id } of currentEra(state, content).lines) {
    const line = state.lines[id];
    if (!line || line.level < 1 || line.hasMechanic) continue;
    const { repairSeconds } = lineStats(state, id, content);
    const tappingShare = id === target && count > 0 ? Math.min(1, count / traits.tapsPerSecond / (toSeconds - fromSeconds)) : 0;
    restartSeconds[id] =
      tappingShare > 0
        ? idleWhenTapped(repairSeconds, tapProgress(state, content), traits, tappingShare)
        : idleUntilLook(repairSeconds, traits.lookSeconds);
  }
  return { taps: count > 0 ? { lineId: target, count } : null, restartSeconds };
}

// ---------- Buying ----------

/** What the player does next: buys this as soon as it is affordable, or saves for the era goal (option null). */
export interface Choice {
  option: PurchaseOption | null;
  cost: number;
}

export interface DecisionContext {
  /** The last return lost time to the deposit cap, and no cap was bought since. */
  lostToCap: boolean;
  /** For players who keep money for the next return in this visit: how long they expect to be away. Null for the others. */
  savesForReturnAfter: number | null;
}

/** The deposit cap earns nothing while playing, so it has its own rule and never competes with the other purchases. */
function withoutCap(options: PurchaseOption[]): PurchaseOption[] {
  return options.filter((o) => o.kind !== "depositCap");
}

/** The cheapest price of everything that can be bought, without the deposit cap. */
export function cheapestCost(state: GameState, content: Content): number {
  return withoutCap(purchaseOptions(state, content)).reduce((min, o) => Math.min(min, o.cost), Number.POSITIVE_INFINITY);
}

/**
 * The next thing to buy (see chooseThing). From the second era on, levels come in bigger steps, and some players keep
 * their money once the next return will pay the goal. The Garage was tuned without both, so it stays as it was.
 */
export function chooseNext(state: GameState, traits: PlayerTraits, context: DecisionContext, rng: Rng, content: Content): Choice {
  const choice = chooseThing(state, traits, context, rng, content);
  if (state.eraIndex === 0 || choice.option === null) return choice;
  if (context.savesForReturnAfter !== null && nextReturnPaysGoal(state, context.savesForReturnAfter, content)) {
    return { option: null, cost: eraGoalCost(state, content) };
  }
  const option = levelStep(state, choice.option, content);
  return { option, cost: option.cost };
}

/** More levels instead of one (never past the next milestone), as many as cost little. */
function levelStep(state: GameState, option: PurchaseOption, content: Content): PurchaseOption {
  if (option.kind !== "levels" || option.count > 1) return option;
  const { lineId } = option;
  const level = state.lines[lineId]!.level;
  const toMilestone = (nextMilestone(level, content)?.level ?? Number.POSITIVE_INFINITY) - level;
  const cheap = maxAffordableLevels({ ...state, coins: LEVEL_STEP.coinShare * state.coins }, lineId, content);
  const count = Math.min(LEVEL_STEP.most, toMilestone, cheap);
  return count < 2 ? option : { ...option, count, cost: levelCost(state, lineId, count, content), affordable: true };
}

/** Whether the next return will pay the era goal with the coins and the income of this moment. */
function nextReturnPaysGoal(state: GameState, awaySeconds: number, content: Content): boolean {
  const deposit = incomePerSecond(withoutBoosts(state), content) * Math.min(awaySeconds, depositCapSeconds(state, content));
  return state.coins + deposit >= eraGoalCost(state, content);
}

/**
 * The next single thing. Order: save for the goal when it is close; raise the deposit cap when it cost time;
 * sometimes a mistake; then either the best value (planner) or the cheapest thing.
 */
function chooseThing(state: GameState, traits: PlayerTraits, context: DecisionContext, rng: Rng, content: Content): Choice {
  // Always the same number of draws, so a changed outcome doesn't shift the later ones.
  const mistakeRoll = rng.next();
  const pickRoll = rng.next();
  const planningRoll = rng.next();

  const options = purchaseOptions(state, content);
  const income = estimateIncome(state, traits, content);
  const waitFor = (cost: number) => (cannotPay(state, cost) === null ? 0 : (cost - state.coins) / income);
  const goal: Choice = { option: null, cost: eraGoalCost(state, content) };
  const buy = (option: PurchaseOption): Choice => ({ option, cost: option.cost });

  if (waitFor(goal.cost) <= traits.saveForGoalSeconds) return goal;

  const cap = options.find((o) => o.kind === "depositCap");
  if (cap && context.lostToCap && cap.cost <= CAP_COIN_SHARE * state.coins) return buy(cap);

  const things = withoutCap(options);
  if (mistakeRoll < traits.mistakes) {
    const soon = things.filter((o) => waitFor(o.cost) <= MISTAKE_WAIT_SECONDS);
    if (soon.length > 0) return buy(soon[Math.floor(pickRoll * soon.length)]!);
  }
  if (planningRoll < traits.planning) {
    const best = bestValue(state, traits, things, income, goal.cost, content);
    return best ? buy(best) : goal;
  }
  return buy(things.reduce((a, b) => (b.cost < a.cost ? b : a)));
}

/**
 * The purchase with the lowest waiting time + cost / extra income, or null if none is worth it: everything
 * would delay the goal. Levels up to the next milestone count as one purchase, next to single levels.
 */
function bestValue(
  state: GameState,
  traits: PlayerTraits,
  options: PurchaseOption[],
  income: number,
  goalCost: number,
  content: Content,
): PurchaseOption | null {
  let best: PurchaseOption | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const option of [...options, ...milestoneOptions(state, content)]) {
    const bought = applyPurchase({ ...state, coins: option.cost }, option, content);
    if (!bought.ok) continue;
    const newIncome = estimateIncome(bought.state, traits, content);
    const extra = newIncome - income;
    if (!(extra > 0)) continue;
    const wait = Math.max(0, option.cost - state.coins) / income;
    const goalWithout = (goalCost - state.coins) / income;
    const goalWith = wait + (goalCost - Math.max(0, state.coins - option.cost)) / newIncome;
    if (goalWith >= goalWithout) continue;
    const score = wait + option.cost / extra;
    if (score < bestScore) {
      best = option;
      bestScore = score;
    }
  }
  return best;
}

/** For each line, the levels up to its next milestone as one purchase (when that is more than one level). */
function milestoneOptions(state: GameState, content: Content): PurchaseOption[] {
  const options: PurchaseOption[] = [];
  for (const { id: lineId } of currentEra(state, content).lines) {
    const level = state.lines[lineId]?.level ?? 0;
    if (level < 1) continue;
    const count = (nextMilestone(level, content)?.level ?? level) - level;
    if (count < 2) continue;
    const cost = levelCost(state, lineId, count, content);
    options.push({ kind: "levels", lineId, count, cost, affordable: cannotPay(state, cost) === null });
  }
  return options;
}

// ---------- Turbo cards ----------

/**
 * The card this player takes of those on offer: the sale when their next purchase makes good use of it, otherwise energy
 * while the meter for it isn't full, otherwise the boost when there is time left to play it, otherwise the coin bag.
 */
export function chooseCard(turbo: TurboView, choice: Choice, visitSecondsLeft: number, energyFull: boolean): TurboCard {
  const offered = (card: TurboCard) => turbo.cards.includes(card);
  const kind = choice.option?.kind;
  const onSale = kind === "unlockLine" || kind === "mechanic" || kind === "shopItem";
  if (offered("sale") && turbo.sale.available && onSale && choice.cost * turbo.sale.share >= turbo.bag.amount / 2) return "sale";
  if (offered("energy") && turbo.energy.available && !energyFull) return "energy";
  if (offered("boost") && (visitSecondsLeft >= turbo.boost.seconds || !offered("bag"))) return "boost";
  return "bag";
}

// ---------- Raids ----------

/** What a player counts 1 energy for, in units of loot (docs/milestones/M5a.md §3.2). */
const UNITS_PER_ENERGY = 5;

/**
 * Average loot of a raid, in units, if the next safe is opened and the rest is played well. `closed`: the kinds of safes that
 * are still closed, with null for an alarm. The player knows them from the level's list, but not where they are.
 */
function valueOfGoingOn(closed: (number | null)[], loot: number, picks: number): number {
  let total = 0;
  closed.forEach((worth, i) => {
    if (worth === null) return;
    const after = loot + worth;
    total += picks === 1 ? after : Math.max(after, valueOfGoingOn(closed.filter((_, j) => j !== i), after, picks - 1));
  });
  return total / closed.length;
}

/** Whether a player who plays well stops now. */
export function stopsRaid(raid: RunningRaidView, content: Content): boolean {
  if (!raid.canStop || raid.alarmsLeft === 0) return false;
  const worth = (safe: SafeDef): number | null => (safe.kind === "alarm" ? null : safe.kind === "coins" ? safe.units : safe.kind === "energy" ? safe.energy * UNITS_PER_ENERGY : 0);
  const closed = content.raids.levels.find((l) => l.id === raid.levelId)!.safes.flatMap(({ safe, count }) => Array.from({ length: count }, () => worth(safe)));
  let loot = 0;
  for (const opened of raid.safes) {
    if (opened === null) continue;
    const units = worth(opened.safe)!;
    loot += units;
    closed.splice(closed.indexOf(units), 1);
  }
  return loot > valueOfGoingOn(closed, loot, raid.picksLeft);
}
