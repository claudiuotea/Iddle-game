/**
 * Rules for the M6 study (docs/milestones/M6-sim.md) that are not in the game yet: a rest after the player's own raid, a stake, and
 * being raided while away (thefts and damage). They exist only in the simulator, as options that are off by default.
 * ASSUMPTIONS, not game rules: the M6 build decides the real ones in src/core/.
 */
import type { Content, LineId } from "../content";
import { withoutBoosts } from "../core/modifiers";
import { incomePerSecond, lineStats } from "../core/production";
import { currentEra, type GameState } from "../core/state";

export interface M6Rules {
  /** One raid at a time, then a rest. Missing: today's rules (raids in a row until the energy is used). */
  ownRaids?: {
    restSeconds: number;
    /** Energy of a plain raid at every level. */
    energyPerRaid: number;
    /** Allowed stakes, e.g. [1, 2, 3]: stake s costs s × energyPerRaid and pays s × the loot. */
    stakes: number[];
    /** plain: always stake 1; biggest: the biggest stake the energy pays for. */
    stakeChoice: "plain" | "biggest";
  };
  /** Being raided while away. Missing: nobody is raided (today). */
  incoming?: {
    era: string;
    graceSeconds: number;
    /** At most one raid per this many seconds away: the k-th one comes at a random moment of the k-th block, after the grace. */
    everySeconds: number;
    /** Most raids that steal per absence. */
    maxThefts: number;
    /** Chance that an allowed raid comes (1 = the bots raid whenever the rules allow). */
    chance: number;
    /** Share of the current deposit stolen: uniform between these. */
    stealShare: [number, number];
    /** A damaged line produces this share until repaired. */
    damageOutput: number;
    /** Repair cost: this share of the line's last level-up cost. */
    repairShare: number;
    /** Free shields: perDay on the first return of each game day, up to max; each blocks one raid. Missing: no shields. */
    shields?: { perDay: number; max: number };
    /** Most raids (stopped or not) per game day. Missing: no daily limit. */
    maxPerDay?: number;
  };
}

/** What the study measures per era. */
export interface M6EraStats {
  /** The player's own raids, and energy that couldn't refill because it was at its limit (in energy). */
  raids: number;
  energyWasted: number;
  /** Returns from time away, those of 30 minutes or more, and those that showed a theft. */
  returns: number;
  longReturns: number;
  returnsRaided: number;
  thefts: number;
  /** Raids stopped by a shield. */
  blocked: number;
  /** Offline income without raids, and what thefts and damage took of it. */
  offlineGross: number;
  stolen: number;
  damageLost: number;
  /** Highest share of one absence's offline income lost to thefts and damage. */
  worstShare: number;
  repairs: number;
  repairCost: number;
  /** Repairs that cost more than the coins at hand (the line stays damaged; not modelled in play). */
  repairsUnaffordable: number;
  /** Per repair: its cost ÷ the income the damage takes per hour (so: hours of damage the repair is worth). */
  repairHoursSum: number;
}

export const newM6Stats = (): M6EraStats => ({
  raids: 0,
  energyWasted: 0,
  returns: 0,
  longReturns: 0,
  returnsRaided: 0,
  thefts: 0,
  blocked: 0,
  offlineGross: 0,
  stolen: 0,
  damageLost: 0,
  worstShare: 0,
  repairs: 0,
  repairCost: 0,
  repairsUnaffordable: 0,
  repairHoursSum: 0,
});

/** Times (seconds into an absence) of the raids that come: at most one per block of `everySeconds`, none in the grace, at most maxThefts. */
export function incomingRaidTimes(awaySeconds: number, rules: NonNullable<M6Rules["incoming"]>, random: () => number): number[] {
  const times: number[] = [];
  for (let k = 0; times.length < rules.maxThefts && k * rules.everySeconds < awaySeconds; k++) {
    // Both draws are always made, so the stream doesn't depend on the outcome.
    const at = Math.max(rules.graceSeconds, (k + random()) * rules.everySeconds);
    const comes = random() < rules.chance;
    if (comes && at < awaySeconds) times.push(at);
  }
  return times;
}

/** Lines that produce while away (a mechanic and a level). */
export function producingLines(state: GameState, content: Content): LineId[] {
  return currentEra(state, content).lines.map((l) => l.id).filter((id) => lineStats(state, id, content).incomePerSecond > 0);
}

/** Share of the away income that one line makes. */
export function lineShare(state: GameState, lineId: LineId, content: Content): number {
  const plain = withoutBoosts(state);
  const total = incomePerSecond(plain, content);
  return total > 0 ? lineStats(plain, lineId, content).incomePerSecond / total : 0;
}

/** The price of the line's last level (the level-up that reached its current level). */
export function lastLevelUpCost(state: GameState, lineId: LineId, content: Content): number {
  const def = currentEra(state, content).lines.find((l) => l.id === lineId)!;
  const level = state.lines[lineId]?.level ?? 1;
  return def.levelCostBase * def.levelCostGrowth ** Math.max(0, level - 2);
}

/** Income per hour that the damage takes from the line (offline rate, without boosts). */
export function damageCostPerHour(state: GameState, lineId: LineId, damageOutput: number, content: Content): number {
  return (1 - damageOutput) * lineStats(withoutBoosts(state), lineId, content).incomePerSecond * 3600;
}

/**
 * A copy of the content in which the level costs `energy` (the stake included) and its loot unit is scaled so the level still pays
 * its usual amount per energy (5U). The energy safe of Bold stays at +2 (assumption).
 */
export function stakedContent(content: Content, levelId: string, energy: number): Content {
  const level = content.raids.levels.find((l) => l.id === levelId)!;
  // 5U per energy at the new price: e.g. Safe (1 energy today) at 3 energy pays 3× its loot, a 3× stake (9 energy) 9×.
  const factor = energy / level.energy;
  return {
    ...content,
    raids: {
      ...content.raids,
      unitIncomeSeconds: content.raids.unitIncomeSeconds * factor,
      unitMaxGoalShare: content.raids.unitMaxGoalShare * factor,
      levels: content.raids.levels.map((l) => (l.id === levelId ? { ...l, energy } : l)),
    },
  };
}
