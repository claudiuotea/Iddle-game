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
import { clampShields, shieldsMax } from "./shields";
import { currentEra, eraReached, type DefenseState, type GameState, type RaidLogEntry, type TheftState } from "./state";

/** Defense before its era, and at the start of a game. */
export const NO_DEFENSE: DefenseState = { shields: 0, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1, absence: null, theft: null };

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/**
 * The defense of a loaded save, fitted to the rules (its lines already normalized). Before the era of defending there is none. Shields are a
 * whole number up to the max, the counter within one raid's time, the damaged line only a line of this era with a mechanic. Log entries are
 * kept if their raider is known and no id repeats (structure was checked when loading); amounts are clamped, stamps never ahead of game time,
 * and the log is cut to its limit. A state the game can reach comes out unchanged.
 */
export function normalizeDefense(state: GameState, content: Content = CONTENT): DefenseState {
  if (!eraReached(state, content.defense.era, content)) return NO_DEFENSE;
  const { shields, countedSeconds, damagedLineId, log, nextLogId, absence, theft } = state.defense;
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
    shields: clampShields(shields, shieldsMax(state, content)),
    countedSeconds: clamp(countedSeconds, 0, content.defense.raidEverySeconds),
    damagedLineId: line !== undefined && line.hasMechanic ? damagedLineId : null,
    log: entries,
    nextLogId: Math.max(Math.floor(clamp(nextLogId, 1, Number.MAX_SAFE_INTEGER)), ...entries.map((e) => e.id + 1)),
    // A visit long enough to end the absence has ended it.
    absence:
      absence === null || !(absence.visitSeconds < content.defense.visitSeconds)
        ? null
        : {
            seconds: clamp(absence.seconds, 0, content.saveLimits.maxElapsedSeconds),
            raids: clamp(Math.floor(absence.raids), 0, content.defense.maxRaidsPerAbsence),
            visitSeconds: Math.max(0, absence.visitSeconds),
          },
    theft:
      theft === null
        ? null
        : { stolen: clamp(theft.stolen, 0, content.saveLimits.maxCoins), cap: clamp(theft.cap, ...content.defense.absenceTheftCap) },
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
 * A raid on the player now (game time state.elapsedSeconds). A shield blocks it; otherwise it steals a share of the deposit, at most `budget`
 * coins, and, if `mayDamage`, picks a random line with a mechanic to damage (in the entry only: creditAwayWithRaids damages it at the return).
 * Only the deposit is stolen, never the coins held or energy. The raider is one of the bots of the eras reached so far. Rolled with the saved rng.
 */
function raidNow(state: GameState, budget: number, mayDamage: boolean, content: Content): { state: GameState; entry: RaidLogEntry } {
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
    const stolen = Math.max(0, Math.min(deposit.amount, (low + rng.next() * (high - low)) * deposit.amount, budget));
    let damagedLineId: string | null = null;
    if (mayDamage) {
      const automated = currentEra(state, content).lines.filter((l) => state.lines[l.id]?.hasMechanic);
      if (automated.length > 0) damagedLineId = automated[rng.int(0, automated.length - 1)]!.id;
    }
    entry = { ...base, outcome: "stolen", stolen, damagedLineId };
    // The theft doesn't give back deposit time (M5 review, note 2; decision H).
    next = { ...state, deposit: { ...deposit, amount: deposit.amount - stolen } };
  }
  const log = [entry, ...next.defense.log].slice(0, content.defense.logSize);
  return { state: { ...next, rngState: rng.getState(), defense: { ...next.defense, log, nextLogId: entry.id + 1 } }, entry };
}

/** The share of the deposit that all thefts since the last collect may take together, drawn with the saved rng (at the first of them). */
function drawTheftCap(state: GameState, content: Content): { state: GameState; theft: TheftState } {
  const rng = createRng(state.rngState);
  const [low, high] = content.defense.absenceTheftCap;
  const cap = low + rng.next() * (high - low);
  return { state: { ...state, rngState: rng.getState() }, theft: { stolen: 0, cap } };
}

/**
 * creditAwayWithRaids (M6b §3.3, user decisions of 2026-12-15): the absence is split at each raid, so the deposit and the
 * damage are exact at every moment.
 * - **The absence** runs from the last real visit (a collect, or defense.visitSeconds of play): a return without one continues it, so its grace
 *   isn't given again and its raids count on. Only time after its grace counts towards the next raid.
 * - A due raid comes at once if the window allows it (fewer than maxRaidsPerWindow raids in the last window), else it waits with its counter
 *   full, in this absence or the next ones. At most maxRaidsPerAbsence raids per absence, shielded ones included.
 * - **Thefts** since the last collect together take at most a share (absenceTheftCap, drawn at the first of them) of the deposit's coins: what
 *   it holds plus what they already took. So absences without a collect in between can't lose more than one long absence.
 * - A theft's damage starts at the return: the line earns its full rate for the rest of the absence, and at most one line is damaged.
 * Before the era of defending it is creditAway.
 */
export function creditAwayWithRaids(
  state: GameState,
  awaySeconds: number,
  content: Content = CONTENT,
): { state: GameState; creditedSeconds: number; earned: number; completed: LineCompletion[]; raidIds: number[]; events: GameEvent[] } {
  if (!eraReached(state, content.defense.era, content)) return { ...creditAway(state, awaySeconds, content), raidIds: [], events: [] };
  const rules = content.defense;
  const start = state.elapsedSeconds;
  const before = state.defense.absence ?? { seconds: 0, raids: 0, visitSeconds: 0 };
  /** The grace of the absence that is left for this part of it. */
  const graceLeft = Math.max(0, rules.graceSeconds - before.seconds);
  let s = state;
  /** Seconds of this return already credited. */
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

  let theft = state.defense.theft;
  /** The line a theft of this return damages, from the return on. */
  let damage: string | null = null;
  while (before.raids + raidIds.length < rules.maxRaidsPerAbsence) {
    const countFrom = Math.max(done, graceLeft);
    const due = countFrom + (rules.raidEverySeconds - s.defense.countedSeconds);
    const free = windowFreeAt(s.defense.log, rules.maxRaidsPerWindow, rules.windowSeconds);
    const at = Math.max(due, free - start);
    if (at > awaySeconds) break;
    credit(at - done);
    done = at;
    if (s.defense.shields === 0 && theft === null) ({ state: s, theft } = drawTheftCap(s, content));
    const budget = theft === null ? 0 : theft.cap * (s.deposit.amount + theft.stolen) - theft.stolen;
    const raid = raidNow({ ...s, defense: { ...s.defense, countedSeconds: 0 } }, budget, s.defense.damagedLineId === null && damage === null, content);
    s = raid.state;
    const { entry } = raid;
    if (theft !== null) theft = { ...theft, stolen: theft.stolen + entry.stolen };
    damage ??= entry.damagedLineId;
    raidIds.push(entry.id);
    events.push({ type: "raided", entryId: entry.id, raiderId: entry.raiderId, outcome: entry.outcome, stolen: entry.stolen, damagedLineId: entry.damagedLineId, shieldsLeft: s.defense.shields });
  }
  // The rest of the absence counts towards the next raid (after the last raid of the absence too: at most one raid's worth).
  const counted = Math.min(rules.raidEverySeconds, s.defense.countedSeconds + Math.max(0, awaySeconds - Math.max(done, graceLeft)));
  credit(awaySeconds - done);
  const defense: DefenseState = {
    ...s.defense,
    countedSeconds: counted,
    damagedLineId: s.defense.damagedLineId ?? damage,
    absence: { seconds: before.seconds + awaySeconds, raids: before.raids + raidIds.length, visitSeconds: 0 },
    theft,
  };
  return { state: { ...s, defense }, creditedSeconds, earned, completed, raidIds, events };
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
  /** The unseen thefts together (the absence's news on "Welcome back"), or null if there is none. */
  thefts: UnseenThefts | null;
}

/** The thefts not seen yet, together: what the player lost while away. */
export interface UnseenThefts {
  count: number;
  /** Coins they took together. */
  stolen: number;
  /** The newest one: revenge from "Welcome back" goes to it (the others from the log). */
  newestId: number;
  /** Their raiders' names without repeats, the newest theft's first. */
  raiderNames: string[];
  /** The line one of them damaged, or null. */
  damagedLineName: string | null;
}

const lineName = (lineId: string, content: Content): string =>
  content.eras.flatMap((e) => e.lines).find((l) => l.id === lineId)?.name ?? lineId;

const raiderName = (raiderId: string, content: Content): string => content.raids.targets.find((t) => t.id === raiderId)?.name ?? raiderId;

export function getDefense(state: GameState, content: Content = CONTENT): DefenseView {
  const { shields, damagedLineId, log } = state.defense;
  const cost = damagedLineId === null ? 0 : repairCost(state, content);
  // The log is newest first.
  const unseenThefts = log.filter((e) => !e.seen && e.outcome === "stolen");
  const damaging = unseenThefts.find((e) => e.damagedLineId !== null);
  return {
    open: eraReached(state, content.defense.era, content),
    shields,
    maxShields: shieldsMax(state, content),
    damage: damagedLineId === null ? null : { lineId: damagedLineId, lineName: lineName(damagedLineId, content), repairCost: cost, canRepair: cannotPay(state, cost) === null },
    log: log.map((e) => {
      const open = revengeOpen(state, e, content);
      return {
        id: e.id,
        raiderId: e.raiderId,
        raiderName: raiderName(e.raiderId, content),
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
    thefts:
      unseenThefts.length === 0
        ? null
        : {
            count: unseenThefts.length,
            stolen: unseenThefts.reduce((sum, e) => sum + e.stolen, 0),
            newestId: unseenThefts[0]!.id,
            raiderNames: [...new Set(unseenThefts.map((e) => raiderName(e.raiderId, content)))],
            damagedLineName: damaging ? lineName(damaging.damagedLineId!, content) : null,
          },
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
