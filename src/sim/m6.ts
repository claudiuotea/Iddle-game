/**
 * Measurements of the M6 study (docs/milestones/M6-sim.md), taken with SimOptions.m6. The rules themselves are the game's (src/core/defense.ts
 * since M6b): the simulator only counts what they did.
 */
import type { Content, LineId } from "../content";
import { normalState } from "../core/modifiers";
import { lineStats } from "../core/production";
import type { GameEvent } from "../core/events";
import type { AwayReport } from "../core/offline";
import type { GameState } from "../core/state";

/** What the study measures per era. */
export interface M6EraStats {
  /** The player's own raids (revenge included), and energy that couldn't refill because it was at its limit (in energy). */
  raids: number;
  energyWasted: number;
  /** Returns from time away, those of 30 minutes or more, and those that showed a theft. */
  returns: number;
  longReturns: number;
  returnsRaided: number;
  thefts: number;
  /** Raids stopped by a shield. */
  blocked: number;
  /** Offline income without raids (nobody raids, no line damaged), and what thefts and damage took of it. */
  offlineGross: number;
  stolen: number;
  damageLost: number;
  /** Highest share of one absence's offline income lost to thefts and damage. */
  worstShare: number;
  /** Highest share of one absence's offline income taken by its thefts alone (the 20-30% cap per absence, user decision 2026-12-15). */
  worstTheftShare: number;
  repairs: number;
  repairCost: number;
  /** Returns with a damaged line whose repair cost more than the coins at hand (the player tries again at the next return). */
  repairsUnaffordable: number;
  /** Per repair: its cost ÷ the income the damage takes per hour (so: hours of damage the repair is worth). */
  repairHoursSum: number;
  /** Revenge raids taken. */
  revenges: number;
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
  worstTheftShare: 0,
  repairs: 0,
  repairCost: 0,
  repairsUnaffordable: 0,
  repairHoursSum: 0,
  revenges: 0,
});

/** The same content without raids on the player: what an absence would have earned (the counterfactual of offlineGross). */
export function withoutIncomingRaids(content: Content): Content {
  return { ...content, defense: { ...content.defense, maxRaidsPerWindow: 0 } };
}

/** Income per hour that the damage takes from the line (normal income: without boosts and without the damage itself). */
export function damageCostPerHour(state: GameState, lineId: LineId, content: Content): number {
  return (1 - content.defense.damagedPay) * lineStats(normalState(state), lineId, content).incomePerSecond * 3600;
}

/** What the simulator remembers between returns to check the rules of being raided. */
export interface RaidRuleTally {
  /** Raids of the absence that is still open. */
  absenceRaids: number;
  /** Game times of the raids of the last window. */
  raidTimes: number[];
  /** Coins stolen from the deposit since the last collect (the simulator sets it to 0 when it collects or changes era). */
  stolenSinceCollect: number;
}

export const newRaidRuleTally = (): RaidRuleTally => ({ absenceRaids: 0, raidTimes: [], stolenSinceCollect: 0 });

/** Float noise allowed in a share and in a game time. */
const SHARE_TOLERANCE = 1e-9;
const TIME_TOLERANCE_SECONDS = 1e-6;

/**
 * Broken-rule checks of being raided (M6 exploit finding 6), counted from the return's own events, not from core's counters: at most
 * maxRaidsPerAbsence raids in an absence and maxRaidsPerWindow in any window; thefts never negative or above the deposit, and the thefts since
 * the last collect never above the top of the theft cap; the coins held and energy never taken.
 */
export function checkRaidRules(
  tally: RaidRuleTally,
  before: GameState,
  back: { state: GameState; report: AwayReport; events: GameEvent[] },
  content: Content,
): { tally: RaidRuleTally; broken: string[] } {
  const rules = content.defense;
  const broken: string[] = [];
  if (back.report.mode === "deposit") {
    if (back.state.coins !== before.coins) broken.push("being raided never takes the coins held");
    if (back.state.energy.amount < before.energy.amount) broken.push("being raided never takes energy");
  }
  const raids = back.events.flatMap((e) => (e.type === "raided" ? [e] : []));
  if (raids.length === 0) return { tally, broken };
  // A return continues the absence unless a real visit (a collect or a minute of play) came before it.
  const absenceRaids = (before.defense.absence === null ? 0 : tally.absenceRaids) + raids.length;
  if (absenceRaids > rules.maxRaidsPerAbsence) broken.push(`at most ${rules.maxRaidsPerAbsence} raids in an absence`);
  let { raidTimes, stolenSinceCollect } = tally;
  for (const e of raids) {
    const at = back.state.defense.log.find((x) => x.id === e.entryId)?.atSeconds ?? back.state.elapsedSeconds;
    // A raid may come exactly when the oldest one leaves the window (float noise allowed).
    raidTimes = [...raidTimes.filter((t) => t > at - rules.windowSeconds + TIME_TOLERANCE_SECONDS), at];
    if (raidTimes.length > rules.maxRaidsPerWindow) broken.push(`at most ${rules.maxRaidsPerWindow} raids in any ${rules.windowSeconds / 3600} h`);
    if (!(e.stolen >= 0)) broken.push("a theft is never negative");
    stolenSinceCollect += e.stolen;
  }
  const deposit = back.state.deposit.amount;
  if (!(deposit >= 0)) broken.push("a theft is never above the deposit");
  if (!(stolenSinceCollect <= rules.absenceTheftCap[1] * (deposit + stolenSinceCollect) * (1 + SHARE_TOLERANCE))) {
    broken.push("the thefts since the last collect stay within the theft cap");
  }
  return { tally: { absenceRaids, raidTimes, stolenSinceCollect }, broken: [...new Set(broken)] };
}
