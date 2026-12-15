/**
 * The game state: plain JSON, so it can be saved, loaded and copied freely.
 *
 * All rules that change it live in pure functions (production.ts, actions.ts).
 * Every core function takes the content as its last parameter (default CONTENT),
 * so the simulator can run the same rules with other numbers.
 */
import { CONTENT, type Content, type EraDef, type LineDef, type LineId, type SafeDef, type ShopItemId } from "../content";
import { addShields } from "./shields";
import type { TurboCard } from "./turboDraw";

/** Bump when the save format changes, and add a migration in save.ts. */
export const SAVE_VERSION = 11;

export interface LineState {
  /** 0 = locked, >= 1 = unlocked. */
  level: number;
  hasMechanic: boolean;
  /** Manual lines: true between the tap that starts a repair and the payout. Automated lines: always true. */
  repairing: boolean;
  /** Fraction of the current repair, in [0, 1). */
  progress: number;
  /** Lifetime counter; the UI diffs it for "+$" popups. */
  repairsCompleted: number;
}

/** Money earned while away, waiting to be collected (GDD §6). */
export interface DepositState {
  /** Uncollected money, >= 0. */
  amount: number;
  /** Production seconds credited since the last collect, in [0, cap]. */
  filledSeconds: number;
  /** Index into content.deposit.capLevels. */
  capLevel: number;
}

/**
 * Wall-clock stamps in ms since the epoch. The game reads the wall clock and passes it in; core never
 * reads a clock. Only used to measure absences (and days since install), never mixed with game time.
 */
export interface WallClockState {
  /** Highest wall time seen so far; null = never stamped. */
  lastSeenMs: number | null;
  /** Wall time of the first stamp (install); null = never stamped. */
  firstSeenMs: number | null;
}

/** Help for a player who makes no progress (help.ts). All in seconds of play: time away never counts. */
export interface HelpState {
  /** Since the last meaningful purchase. */
  stuckSeconds: number;
  /** Until a rush order can be offered again. */
  pauseSeconds: number;
  /** The accepted rush order. An offer isn't stored: it follows from the state. */
  order: { lineId: LineId; pays: number; secondsLeft: number } | null;
}

/** The Turbo meter (turbo.ts). Boost and sale run in seconds of play, the rest also while away. */
export interface TurboState {
  /** In taps, from 0 to content.turbo.tapsToFill. */
  charge: number;
  /** The cards on offer, drawn when it gets full (turboDraw.ts); empty until then. */
  cards: TurboCard[];
  restSeconds: number;
  boostSeconds: number;
  /** `started`: the first purchase started the clock. */
  sale: { savingLeft: number; secondsLeft: number; started: boolean } | null;
}

/** Energy for raids (energy.ts). Before its era it stays as it is. */
export interface EnergyState {
  /** Whole number; rewards can lift it above the refill's maximum. */
  amount: number;
  /** Seconds towards the next one; 0 while nothing refills. */
  refillSeconds: number;
}

/** What started a raid: the player's own choice ("normal"), or revenge on a raider from the raid log (no rest, more loot). */
export type RaidKind = "normal" | "revenge";
export const RAID_KINDS: readonly RaidKind[] = ["normal", "revenge"];

/**
 * A raid that has started and not ended (raid.ts). Its energy is paid and everything about it is fixed and saved, so neither
 * a reload nor an update of the game can change it.
 */
export interface RaidState {
  levelId: string;
  targetId: string;
  /** Coins per unit of loot, for a plain raid: the bag size is never multiplied in here (raid.ts, lootFactor). */
  unit: number;
  /** Bag size: the energy paid was stake × the level's cost, and all loot is multiplied by it. */
  stake: number;
  kind: RaidKind;
  /** What is in the safes, by position. */
  safes: SafeDef[];
  /** What the safes were rolled from, for replays (highlight log). */
  seed: number;
  /** Positions of the opened safes, in order. */
  opened: number[];
  /** The most coins this raid can bring home, fixed when it starts (raidLootCap then). */
  maxCoins: number;
  /**
   * Revenge only: the raid log entry it avenges. The raid keeps it, so it stays valid after the entry has left the log (QA M6 §2.1).
   * Absent on normal raids (and on revenge raids of saves written before it existed).
   */
  revengeEntryId?: number;
}

/** A raid on the player while away (defense.ts), as the raid log keeps it. */
export interface RaidLogEntry {
  id: number;
  raiderId: string;
  /** Game time of the raid (a game-time stamp: rebaseGameTime maps it). */
  atSeconds: number;
  outcome: "stolen" | "blocked";
  /** Coins taken from the deposit; 0 when blocked. */
  stolen: number;
  /** The line it damaged, if any. */
  damagedLineId: LineId | null;
  /** Revenge was taken on it (once per entry). */
  revenged: boolean;
  /** The player has seen it on "Welcome back". */
  seen: boolean;
}

export const RAID_OUTCOMES: readonly RaidLogEntry["outcome"][] = ["stolen", "blocked"];

/** Being raided while away (defense.ts). */
export interface DefenseState {
  /** Whole number in [0, shieldsMax] (shields.ts). Each one blocks a raid. */
  shields: number;
  /** Time away counted towards the next raid, in [0, defense.raidEverySeconds]. */
  countedSeconds: number;
  /** The one damaged line of the era (it pays less until repaired), or null. */
  damagedLineId: LineId | null;
  /** Newest first, at most defense.logSize entries. */
  log: RaidLogEntry[];
  /** Id of the next log entry; above every id in the log. */
  nextLogId: number;
  /**
   * The absence that is still open, or null after a real visit (a collect, or defense.visitSeconds of play). A return without one continues it:
   * its grace isn't given again and its raids count on (user decision 2026-12-15, after the full M6 check).
   */
  absence: AbsenceState | null;
  /** Thefts from the deposit since the last collect, or null if there was none since (the theft cap is shared by all of them). */
  theft: TheftState | null;
}

export interface AbsenceState {
  /** Game seconds away in it so far (the returns that continued it added up). */
  seconds: number;
  /** Raids in it so far, shielded ones included. */
  raids: number;
  /** Play since the last return; the absence ends when it reaches defense.visitSeconds. */
  visitSeconds: number;
}

export interface TheftState {
  /** Coins stolen from the deposit since the last collect. */
  stolen: number;
  /** The share of the deposit's coins they may take together (defense.absenceTheftCap, drawn at the first of them). */
  cap: number;
}

/** The capsule on a flight or landed (capsule.ts). The reward is fixed when it starts. */
export interface CapsuleState {
  flightSeconds: number;
  /** 0: landed, waits to be collected. */
  secondsLeft: number;
  pays: number;
}

/** The day, the streak, gifts and missions (daily.ts, docs/milestones/M7.md §3.5). Kept through era changes. */
export interface DailyState {
  /** Local day (daily.localDay) of the current set; null before the first. A high-water mark: a clock set back starts no day. */
  day: number | null;
  /** Days started so far; the day gifts follow it. */
  daysPlayed: number;
  /** Game-time stamp of the last streak day (for daily.streak.breakMinGameSeconds). */
  lastStreakSeconds: number | null;
  /** Today's day gift was taken. */
  giftClaimed: boolean;
  /** Today's missions, in slot order (ids of daily.missions); done = progress >= target. */
  missions: DailyMission[];
  /** The bonus for all of today's missions was paid. */
  allDonePaid: boolean;
  /** Visit gifts given today. */
  visitGifts: number;
  /** Game-time stamp of the last visit gift. */
  lastGiftSeconds: number | null;
  /**
   * Play since the last return, towards a real visit (defense.visitSeconds; a collect makes it real at once); null once this visit is real.
   * A day, and with it a streak day, starts only on a real visit; visit gifts come only on one (user decisions L and visit gifts, 2026-12-15).
   */
  visitSeconds: number | null;
  /**
   * A return (to the deposit) happened since the last visit gift. The 2nd and 3rd visit gift of a day need one: they reward coming back,
   * not a long session (M7 §11).
   */
  returnedSinceGift: boolean;
  streak: StreakState;
}

export interface DailyMission {
  id: string;
  progress: number;
}

export interface StreakState {
  /** Local days in a row with a real visit. */
  count: number;
  /** The highest count ever. */
  best: number;
  /** The milestone days whose perk is owned (perks.ts), ascending. Kept for good. */
  perks: number[];
  /** A broken streak that can be won back today (`day` = daily.day), or null. */
  winBack: { count: number; day: number } | null;
}

/** When the game may ask for a store review (review.ts). */
export interface ReviewState {
  asks: number;
  /** Local day of the last ask. */
  lastAskDay: number | null;
  /** Game-time stamp of the last theft or alarm. */
  lastLossSeconds: number | null;
}

export interface GameState {
  saveVersion: number;
  rngState: number;
  /**
   * Game time in seconds; the only clock the rules use. Advanced by tick and by accepted time away
   * (offline.ts), never moved backwards. Every game-time stamp in the state is in this clock.
   */
  elapsedSeconds: number;
  coins: number;
  /** 0 = Garage. */
  eraIndex: number;
  /** Earned by era changes; each raises all income for good (GDD §5). */
  blueprints: number;
  /** Finished runs of the last era (0 in "Galaxy", 1 in "Galaxy 2"); always 0 before it. */
  lastEraRuns: number;
  lines: Record<LineId, LineState>;
  shopOwned: ShopItemId[];
  /** elapsedSeconds of the accepted taps inside the last tap window. */
  recentTapTimes: number[];
  stats: { coinsEarnedThisRun: number; totalTaps: number };
  deposit: DepositState;
  wallClock: WallClockState;
  help: HelpState;
  turbo: TurboState;
  energy: EnergyState;
  raid: RaidState | null;
  /** Game seconds until the next normal raid may start (also while away); 0 = no rest. */
  raidRestSeconds: number;
  capsule: CapsuleState | null;
  defense: DefenseState;
  daily: DailyState;
  review: ReviewState;
}

/**
 * What happens to each part of the state on prestige (era change), by dotted path; startEra follows it. A path that is a
 * key here covers everything under it (e.g. "lines"). state.test.ts checks that every field of
 * createInitialState() is covered, so a new field must be classified here.
 */
export const PRESTIGE_RULES: Record<string, "kept" | "reset"> = {
  saveVersion: "kept",
  rngState: "kept",
  elapsedSeconds: "kept",
  recentTapTimes: "kept",
  "stats.totalTaps": "kept",
  "deposit.capLevel": "kept",
  "wallClock.lastSeenMs": "kept",
  "wallClock.firstSeenMs": "kept",
  "turbo.charge": "kept",
  "turbo.cards": "kept",
  "turbo.restSeconds": "kept",
  energy: "kept",
  /** An era change isn't possible during a raid. */
  raid: "reset",
  /** The rest after a raid goes on in the next era (M6a, decision E). */
  raidRestSeconds: "kept",
  /** Its flown part counts like the deposit (eraChange.ts). */
  capsule: "reset",
  /** The era change sets these two to their new values. */
  blueprints: "kept",
  lastEraRuns: "kept",
  /** Set to the money that moves along. */
  coins: "reset",
  /** Set to the new era. */
  eraIndex: "reset",
  lines: "reset",
  shopOwned: "reset",
  "stats.coinsEarnedThisRun": "reset",
  /** Counts for Blueprints and for the money that moves along (eraChange.ts). */
  "deposit.amount": "reset",
  "deposit.filledSeconds": "reset",
  help: "reset",
  "turbo.boostSeconds": "reset",
  "turbo.sale": "reset",
  /** Shields, the counter towards the next raid and the log (with its revenges) go on in the next era. */
  "defense.shields": "kept",
  "defense.countedSeconds": "kept",
  "defense.log": "kept",
  "defense.nextLogId": "kept",
  /** The lines start over. */
  "defense.damagedLineId": "reset",
  /** An era change is played, so the absence is over; the deposit starts over, and with it its thefts. */
  "defense.absence": "reset",
  "defense.theft": "reset",
  /** The day, the streak, its perks and today's missions go on in the next era (M7 §3.5). */
  daily: "kept",
  review: "kept",
};

export function lockedLine(): LineState {
  return { level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 };
}

/** The lines of an era as a run of it starts: the free one at level 1, the others locked. */
export function freshLines(eraIndex: number, content: Content = CONTENT): Record<LineId, LineState> {
  const lines: Record<LineId, LineState> = {};
  for (const def of currentEra({ eraIndex }, content).lines) {
    lines[def.id] = { ...lockedLine(), level: def.unlockCost === 0 ? 1 : 0 };
  }
  return lines;
}

/** The daily state of a new game, and of a save from before M7: no day yet, no streak, no perks. */
export function newDaily(): DailyState {
  return {
    day: null,
    daysPlayed: 0,
    lastStreakSeconds: null,
    giftClaimed: false,
    missions: [],
    allDonePaid: false,
    visitGifts: 0,
    lastGiftSeconds: null,
    visitSeconds: 0,
    returnedSinceGift: false,
    streak: { count: 0, best: 0, perks: [], winBack: null },
  };
}

export function newReview(): ReviewState {
  return { asks: 0, lastAskDay: null, lastLossSeconds: null };
}

export function createInitialState(seed: number, content: Content = CONTENT): GameState {
  return {
    saveVersion: SAVE_VERSION,
    rngState: seed >>> 0,
    elapsedSeconds: 0,
    coins: 0,
    eraIndex: 0,
    blueprints: 0,
    lastEraRuns: 0,
    lines: freshLines(0, content),
    shopOwned: [],
    recentTapTimes: [],
    stats: { coinsEarnedThisRun: 0, totalTaps: 0 },
    deposit: { amount: 0, filledSeconds: 0, capLevel: 0 },
    wallClock: { lastSeenMs: null, firstSeenMs: null },
    help: { stuckSeconds: 0, pauseSeconds: 0, order: null },
    turbo: { charge: 0, cards: [], restSeconds: 0, boostSeconds: 0, sale: null },
    energy: { amount: content.raids.energy.start, refillSeconds: 0 },
    raid: null,
    raidRestSeconds: 0,
    capsule: null,
    defense: { shields: 0, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1, absence: null, theft: null },
    daily: newDaily(),
    review: newReview(),
  };
}

/**
 * `kept` where PRESTIGE_RULES says "kept", otherwise `fresh`, for the part of the state at `path` ("" = all of it).
 * Lists and empty objects count as fields: without a rule they would silently start over, so they throw like any other field.
 */
export function byPrestigeRules(path: string, kept: unknown, fresh: unknown): unknown {
  const rule = PRESTIGE_RULES[path];
  if (rule !== undefined) return rule === "kept" ? kept : fresh;
  if (typeof fresh !== "object" || fresh === null || Array.isArray(fresh) || Object.keys(fresh).length === 0) throw new Error(`"${path}" is missing in PRESTIGE_RULES`);
  const old = kept as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(fresh).map(([key, value]) => [key, byPrestigeRules(path === "" ? key : `${path}.${key}`, old[key], value)]),
  );
}

/**
 * A new run: everything PRESTIGE_RULES calls "reset" starts over, the rest is kept. `next` sets what the era change decides.
 * Reaching the era of defending gives its first shields (content.shields.atUnlock, up to the max).
 */
export function startEra(
  state: GameState,
  next: Pick<GameState, "eraIndex" | "lastEraRuns" | "blueprints" | "coins">,
  content: Content = CONTENT,
): GameState {
  const fresh: GameState = { ...createInitialState(state.rngState, content), lines: freshLines(next.eraIndex, content) };
  const started = { ...(byPrestigeRules("", state, fresh) as GameState), ...next };
  const { era } = content.defense;
  if (eraReached(state, era, content) || !eraReached(next, era, content)) return started;
  return addShields(started, content.shields.atUnlock, "unlock", content).state;
}

/**
 * Sets game time to toSeconds and moves every game-time stamp with it, keeping each stamp's distance
 * to the game time (used to rebase a save whose game time is too large). Unlike adding a shift, it
 * stays exact for huge values: a stamp equal to the game time lands exactly on toSeconds, and stamps
 * at or below the game time end at or below toSeconds, in the same order.
 * Each milestone that adds a game-time stamp (energy, boosts, raid timers) must map it here and add it to the
 * list in state.test.ts.
 */
export function rebaseGameTime(state: GameState, toSeconds: number): GameState {
  const rebase = (t: number) => toSeconds - (state.elapsedSeconds - t);
  const stamp = (t: number | null) => (t === null ? null : rebase(t));
  const { daily, review } = state;
  return {
    ...state,
    elapsedSeconds: rebase(state.elapsedSeconds),
    recentTapTimes: state.recentTapTimes.map(rebase),
    defense: { ...state.defense, log: state.defense.log.map((e) => ({ ...e, atSeconds: rebase(e.atSeconds) })) },
    daily: { ...daily, lastStreakSeconds: stamp(daily.lastStreakSeconds), lastGiftSeconds: stamp(daily.lastGiftSeconds) },
    review: { ...review, lastLossSeconds: stamp(review.lastLossSeconds) },
  };
}

export function currentEra(state: Pick<GameState, "eraIndex">, content: Content = CONTENT): EraDef {
  const era = content.eras[state.eraIndex];
  if (!era) throw new RangeError(`no era at index ${state.eraIndex}`);
  return era;
}

/** Whether the player is in this era or a later one (features and deposit levels open by era). */
export function eraReached(state: Pick<GameState, "eraIndex">, eraId: string, content: Content = CONTENT): boolean {
  return content.eras.slice(0, state.eraIndex + 1).some((e) => e.id === eraId);
}

/** The last era can be repeated forever. */
export function isLastEra(state: Pick<GameState, "eraIndex">, content: Content = CONTENT): boolean {
  return state.eraIndex === content.eras.length - 1;
}

/** Which run of its era this is: always 1 before the last era, then 1, 2, 3, … ("Galaxy", "Galaxy 2", …). */
export function eraRun(state: Pick<GameState, "eraIndex" | "lastEraRuns">, content: Content = CONTENT): number {
  return isLastEra(state, content) ? state.lastEraRuns + 1 : 1;
}

/** What follows this run: the next era, or the last era once more. */
export function nextRun(
  state: Pick<GameState, "eraIndex" | "lastEraRuns">,
  content: Content = CONTENT,
): Pick<GameState, "eraIndex" | "lastEraRuns"> {
  if (isLastEra(state, content)) return { eraIndex: state.eraIndex, lastEraRuns: state.lastEraRuns + 1 };
  return { eraIndex: state.eraIndex + 1, lastEraRuns: 0 };
}

export function findLineDef(state: GameState, lineId: LineId, content: Content = CONTENT): LineDef | undefined {
  return currentEra(state, content).lines.find((l) => l.id === lineId);
}
