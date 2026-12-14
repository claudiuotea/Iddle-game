/**
 * Defending (GDD §9, docs/milestones/M6b.md §3): from the era of defending on, raiders come while the player is away. A shield blocks a
 * raid; without one the raider steals part of the deposit and damages a line. Every raid goes into the raid log.
 */
import { CONTENT, type Content } from "../content";
import { cannotPay, fail, type ActionResult } from "./actions";
import { normalState } from "./modifiers";
import { roundPrice } from "./price";
import { playIncomePerSecond } from "./production";
import { eraReached, type DefenseState, type GameState, type RaidLogEntry } from "./state";

/** Defense before its era, and at the start of a game. */
export const NO_DEFENSE: DefenseState = { shields: 0, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1 };

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/**
 * The defense of a loaded save, fitted to the rules (its lines already normalized). Before the era of defending there is none. Shields are a
 * whole number up to the max, the counter within one raid's time, the damaged line only a line of this era with a mechanic. Log entries are
 * kept if their raider is known and no id repeats (structure was checked when loading); amounts are clamped, stamps never ahead of game time,
 * and the log is cut to its limit. A state the game can reach comes out unchanged.
 */
export function normalizeDefense(state: GameState, content: Content = CONTENT): DefenseState {
  if (!eraReached(state, content.defense.era, content)) return NO_DEFENSE;
  const { shields, countedSeconds, damagedLineId, log, nextLogId } = state.defense;
  const line = damagedLineId === null ? undefined : state.lines[damagedLineId];
  const ids = new Set<number>();
  const entries: RaidLogEntry[] = [];
  for (const e of log) {
    if (!content.raids.targets.some((t) => t.id === e.raiderId) || !Number.isInteger(e.id) || e.id < 1 || ids.has(e.id)) continue;
    ids.add(e.id);
    const blocked = e.outcome === "blocked";
    entries.push({
      ...e,
      atSeconds: Math.min(state.elapsedSeconds, e.atSeconds),
      stolen: blocked ? 0 : clamp(e.stolen, 0, content.saveLimits.maxCoins),
      damagedLineId: blocked ? null : e.damagedLineId,
    });
    if (entries.length >= content.saveLimits.maxRaidLog) break;
  }
  return {
    shields: clamp(Math.floor(shields), 0, content.shields.max),
    countedSeconds: clamp(countedSeconds, 0, content.defense.raidEverySeconds),
    damagedLineId: line !== undefined && line.hasMechanic ? damagedLineId : null,
    log: entries,
    nextLogId: Math.max(Math.floor(clamp(nextLogId, 1, Number.MAX_SAFE_INTEGER)), ...entries.map((e) => e.id + 1)),
  };
}

/** What repairing the damaged line costs: so many seconds of normal income (the same whichever line it is, and not lowered by the damage). */
export function repairCost(state: GameState, content: Content = CONTENT): number {
  return roundPrice(playIncomePerSecond(normalState(state), content) * content.defense.repairIncomeSeconds);
}

/** Pays the repair, and the damaged line makes its full pay again. (M8 adds a free repair after an ad through here.) */
export function repairLine(state: GameState, content: Content = CONTENT): ActionResult {
  const lineId = state.defense.damagedLineId;
  if (lineId === null) return fail("nothingDamaged");
  const cost = repairCost(state, content);
  const unpaid = cannotPay(state, cost);
  if (unpaid) return fail(unpaid);
  return {
    ok: true,
    state: { ...state, coins: state.coins - cost, defense: { ...state.defense, damagedLineId: null } },
    events: [{ type: "lineRepaired", lineId, cost }],
  };
}
