/**
 * Defending (GDD §9, docs/milestones/M6b.md §3): from the era of defending on, raiders come while the player is away. A shield blocks a
 * raid; without one the raider steals part of the deposit and damages a line. Every raid goes into the raid log.
 */
import { CONTENT, type Content } from "../content";
import { cannotPay, fail, type ActionResult } from "./actions";
import type { GameEvent } from "./events";
import { normalState } from "./modifiers";
import { creditAway } from "./offline";
import { roundPrice } from "./price";
import { playIncomePerSecond, type LineCompletion } from "./production";
import { pickRaider, revengeOpen } from "./raid";
import { createRng } from "./rng";
import { currentEra, eraReached, type DefenseState, type GameState, type RaidLogEntry } from "./state";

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

/**
 * The earliest game time from which the window allows `max` more entries of `entries`: at most max − 1 of them may lie in the last window.
 * -Infinity if there are fewer than `max`, Infinity if none are allowed at all.
 */
function windowFreeAt(entries: readonly RaidLogEntry[], max: number, windowSeconds: number): number {
  if (max < 1) return Number.POSITIVE_INFINITY;
  const times = entries.map((e) => e.atSeconds).sort((a, b) => b - a);
  const blocking = times[max - 1];
  return blocking === undefined ? Number.NEGATIVE_INFINITY : blocking + windowSeconds;
}

/**
 * A raid on the player now (game time state.elapsedSeconds). A shield blocks it; otherwise it steals a share of the deposit and, if no line is
 * damaged yet, damages a random line with a mechanic. The raider is one of the bots of the eras reached so far. Rolled with the saved rng.
 */
function raidNow(state: GameState, content: Content): { state: GameState; entry: RaidLogEntry } {
  const rng = createRng(state.rngState);
  const raiderId = pickRaider(state, rng, content);
  const { defense, deposit } = state;
  const base = { id: defense.nextLogId, raiderId, atSeconds: state.elapsedSeconds, revenged: false, seen: false };
  let entry: RaidLogEntry;
  let next: GameState;
  if (defense.shields > 0) {
    entry = { ...base, outcome: "blocked", stolen: 0, damagedLineId: null };
    next = { ...state, defense: { ...defense, shields: defense.shields - 1 } };
  } else {
    const [low, high] = content.defense.stealShare;
    const stolen = Math.min(deposit.amount, (low + rng.next() * (high - low)) * deposit.amount);
    let damagedLineId: string | null = null;
    if (defense.damagedLineId === null) {
      const automated = currentEra(state, content).lines.filter((l) => state.lines[l.id]?.hasMechanic);
      if (automated.length > 0) damagedLineId = automated[rng.int(0, automated.length - 1)]!.id;
    }
    entry = { ...base, outcome: "stolen", stolen, damagedLineId };
    // The theft doesn't give back deposit time (M5 review, note 2; decision H).
    next = { ...state, deposit: { ...deposit, amount: deposit.amount - stolen }, defense: { ...defense, damagedLineId: damagedLineId ?? defense.damagedLineId } };
  }
  const log = [entry, ...next.defense.log].slice(0, content.defense.logSize);
  return { state: { ...next, rngState: rng.getState(), defense: { ...next.defense, log, nextLogId: entry.id + 1 } }, entry };
}

/**
 * creditAway with the raids on the player (M6b §3.3): the absence is split at each raid, so the deposit and the damage are exact at every
 * moment. Only time after the grace of this absence counts towards the next raid. A due raid comes at once if the limits allow a theft (none yet
 * in this absence, fewer than maxTheftsPerWindow and fewer than maxRaidsPerWindow raids in the last window), else it waits with its counter
 * full, in this absence or the next ones. Before the era of defending it is creditAway.
 */
export function creditAwayWithRaids(
  state: GameState,
  awaySeconds: number,
  content: Content = CONTENT,
): { state: GameState; creditedSeconds: number; earned: number; completed: LineCompletion[]; raidIds: number[]; events: GameEvent[] } {
  if (!eraReached(state, content.defense.era, content)) return { ...creditAway(state, awaySeconds, content), raidIds: [], events: [] };
  const rules = content.defense;
  const start = state.elapsedSeconds;
  let s = state;
  /** Seconds of this absence already credited. */
  let done = 0;
  let creditedSeconds = 0;
  let earned = 0;
  const completed: LineCompletion[] = [];
  const raidIds: number[] = [];
  const events: GameEvent[] = [];
  const credit = (seconds: number) => {
    const part = creditAway(s, seconds, content);
    s = part.state;
    creditedSeconds += part.creditedSeconds;
    earned += part.earned;
    completed.push(...part.completed);
  };

  let stolen = false;
  while (!stolen) {
    const countFrom = Math.max(done, rules.graceSeconds);
    const due = countFrom + (rules.raidEverySeconds - s.defense.countedSeconds);
    const { log } = s.defense;
    const free = Math.max(
      windowFreeAt(log, rules.maxRaidsPerWindow, rules.windowSeconds),
      windowFreeAt(log.filter((e) => e.outcome === "stolen"), rules.maxTheftsPerWindow, rules.windowSeconds),
    );
    const at = Math.max(due, free - start);
    if (at > awaySeconds) break;
    credit(at - done);
    done = at;
    const raid = raidNow({ ...s, defense: { ...s.defense, countedSeconds: 0 } }, content);
    s = raid.state;
    const { entry } = raid;
    raidIds.push(entry.id);
    events.push({ type: "raided", entryId: entry.id, raiderId: entry.raiderId, outcome: entry.outcome, stolen: entry.stolen, damagedLineId: entry.damagedLineId, shieldsLeft: s.defense.shields });
    stolen = entry.outcome === "stolen";
  }
  // The rest of the absence counts towards the next raid (none after a theft: that time counts too, at most one raid's worth).
  const counted = Math.min(rules.raidEverySeconds, s.defense.countedSeconds + Math.max(0, awaySeconds - Math.max(done, rules.graceSeconds)));
  credit(awaySeconds - done);
  return { state: { ...s, defense: { ...s.defense, countedSeconds: counted } }, creditedSeconds, earned, completed, raidIds, events };
}

/** One raid of the raid log, for the screens. */
export interface RaidLogView {
  id: number;
  raiderId: string;
  raiderName: string;
  /** Game seconds since the raid. */
  agoSeconds: number;
  outcome: RaidLogEntry["outcome"];
  stolen: number;
  /** The line it damaged (looked up over all eras: it may be a line of an earlier era), or null. */
  damagedLineName: string | null;
  /** Seconds left to take revenge; null once it is taken or too late. */
  revengeSecondsLeft: number | null;
  /** Revenge can start now (open, and no raid running); energy is checked on the revenge sheet. */
  canRevenge: boolean;
  revenged: boolean;
  seen: boolean;
}

export interface DefenseView {
  /** The player has reached the era of defending. */
  open: boolean;
  shields: number;
  maxShields: number;
  damage: { lineId: string; lineName: string; repairCost: number; canRepair: boolean } | null;
  /** Newest first. */
  log: RaidLogView[];
  /** Ids of the entries not seen yet on "Welcome back". */
  unseen: number[];
}

const lineName = (lineId: string, content: Content): string =>
  content.eras.flatMap((e) => e.lines).find((l) => l.id === lineId)?.name ?? lineId;

export function getDefense(state: GameState, content: Content = CONTENT): DefenseView {
  const { shields, damagedLineId, log } = state.defense;
  const cost = damagedLineId === null ? 0 : repairCost(state, content);
  return {
    open: eraReached(state, content.defense.era, content),
    shields,
    maxShields: content.shields.max,
    damage: damagedLineId === null ? null : { lineId: damagedLineId, lineName: lineName(damagedLineId, content), repairCost: cost, canRepair: cannotPay(state, cost) === null },
    log: log.map((e) => {
      const open = revengeOpen(state, e, content);
      return {
        id: e.id,
        raiderId: e.raiderId,
        raiderName: content.raids.targets.find((t) => t.id === e.raiderId)?.name ?? e.raiderId,
        agoSeconds: Math.max(0, state.elapsedSeconds - e.atSeconds),
        outcome: e.outcome,
        stolen: e.stolen,
        damagedLineName: e.damagedLineId === null ? null : lineName(e.damagedLineId, content),
        revengeSecondsLeft: open ? content.defense.revengeSeconds - (state.elapsedSeconds - e.atSeconds) : null,
        canRevenge: open && state.raid === null,
        revenged: e.revenged,
        seen: e.seen,
      };
    }),
    unseen: log.filter((e) => !e.seen).map((e) => e.id),
  };
}

/** The raid log has news the player hasn't seen: "Welcome back" opens for it, also with an empty deposit, on a return and at load (M5 review, note 3). */
export function raidNewsDue(state: GameState): boolean {
  return state.defense.log.some((e) => !e.seen);
}

/** Every way out of "Welcome back" calls this: the news has been seen. */
export function markRaidNewsSeen(state: GameState): GameState {
  if (!raidNewsDue(state)) return state;
  return { ...state, defense: { ...state.defense, log: state.defense.log.map((e) => (e.seen ? e : { ...e, seen: true })) } };
}
