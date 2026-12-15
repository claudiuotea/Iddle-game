/**
 * Versioned save format. The core only turns states into strings and back;
 * where the string is stored is up to the game (src/game/storage.ts).
 *
 * Loading: JSON.parse -> migrate step by step (v -> v+1) -> validate -> normalize.
 * parseSave never throws.
 */
import { CONTENT, type Content, type LineId, type SafeDef } from "../content";
import { shopItemLineLocked } from "./actions";
import { depositCapSeconds } from "./deposit";
import { normalizeCapsule } from "./capsule";
import { normalizeDaily } from "./daily";
import { normalizeEnergy } from "./energy";
import { normalizeDefense } from "./defense";
import { normalizeRaid, normalizeRaidRest, raidLootCap } from "./raid";
import { clampShields } from "./shields";
import { TURBO_CARDS, drawCards, type TurboCard } from "./turboDraw";
import {
  RAID_OUTCOMES,
  SAVE_VERSION,
  eraReached,
  freshLines,
  isLastEra,
  lockedLine,
  newDaily,
  newReview,
  rebaseGameTime,
  type DailyMission,
  type DailyState,
  type GameState,
  type LineState,
  type RaidKind,
  type RaidLogEntry,
} from "./state";

/** Thrown by serializeSave for a state that can't be saved faithfully. */
export class SaveWriteError extends Error {}

/**
 * Turns a state into the save string. Throws SaveWriteError if the state holds a non-finite
 * number (JSON would write it as null, and the save would then fail to load).
 */
export function serializeSave(state: GameState): string {
  return JSON.stringify(state, (key, value: unknown) => {
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new SaveWriteError(`not saving: ${key || "value"} is ${value}`);
    }
    return value;
  });
}

/**
 * "newerVersion": the save comes from a newer game version. It is fine, but this game can't read it,
 * and must not overwrite it. "invalid": broken structure (not JSON, wrong types, missing objects,
 * non-finite numbers, unknown era, bad version). Out-of-range numbers are clamped, not rejected.
 */
export type LoadFailure = "invalid" | "newerVersion";

export type LoadResult =
  | { ok: true; state: GameState; migratedFrom?: number }
  | { ok: false; reason: LoadFailure; error: string };

type Raw = Record<string, unknown>;

/** MIGRATIONS[v] turns a raw save of version v into version v + 1. */
const MIGRATIONS: Record<number, (raw: Raw, content: Content) => Raw> = {
  // v1 (M0): only rngState, coins and elapsedSeconds. Becomes a v2 new game that keeps them.
  1: (raw) => ({
    saveVersion: 2,
    rngState: raw.rngState,
    elapsedSeconds: raw.elapsedSeconds,
    coins: raw.coins,
    eraIndex: 0,
    lines: {},
    shopOwned: [],
    recentTapTimes: [],
    stats: { coinsEarnedThisRun: 0, totalTaps: 0 },
  }),
  // v2 (M1) -> v3 (M2): adds an empty deposit and a wall clock that was never stamped.
  2: (raw) => ({
    ...raw,
    saveVersion: 3,
    deposit: { amount: 0, filledSeconds: 0, capLevel: 0 },
    wallClock: { lastSeenMs: null, firstSeenMs: null },
  }),
  // v3 (M2, M3) -> v4 (M4a): no Blueprints yet; only the Garage existed.
  3: (raw) => ({ ...raw, saveVersion: 4, blueprints: 0, lastEraRuns: 0 }),
  // v4 (M4a) -> v5 (M4b): nobody is stuck yet, the Turbo meter is empty.
  4: (raw) => ({
    ...raw,
    saveVersion: 5,
    help: { stuckSeconds: 0, pauseSeconds: 0, order: null },
    turbo: { charge: 0, restSeconds: 0, boostSeconds: 0, sale: null },
  }),
  // v5 (M4b) -> v6 (M5a): everybody gets the energy to start with.
  5: (raw, content) => ({ ...raw, saveVersion: 6, energy: { amount: content.raids.energy.start, refillSeconds: 0 }, raid: null }),
  // v6 (M5a) -> v7 (M5b): the Turbo offers drawn cards. A meter that is already full gets its draw in normalize.
  6: (raw) => ({ ...raw, saveVersion: 7, turbo: isObject(raw.turbo) ? { ...raw.turbo, cards: [] } : raw.turbo }),
  // v7 (M5b) -> v8 (M5c): the capsule is at home.
  7: (raw) => ({ ...raw, saveVersion: 8, capsule: null }),
  // v8 (M5c) -> v9 (M6a): an open raid was a plain one; nobody rests.
  8: (raw) => ({ ...raw, saveVersion: 9, raid: isObject(raw.raid) ? { ...raw.raid, stake: 1, kind: "normal" } : raw.raid, raidRestSeconds: 0 }),
  // v9 (M6a) -> v10 (M6b): nobody has been raided. A player already in the era of defending gets its shields; an open raid keeps the loot cap
  // it had (the cap of its era). A save with a broken era is left for validate to refuse.
  9: (raw, content) => {
    const era = knownEra(raw, content);
    return {
      ...raw,
      saveVersion: 10,
      defense: {
        shields: era && eraReached(era, content.defense.era, content) ? clampShields(content.shields.atUnlock, content.shields.max) : 0,
        countedSeconds: 0,
        damagedLineId: null,
        log: [],
        nextLogId: 1,
        absence: null,
        theft: null,
      },
      raid: isObject(raw.raid) && era ? { ...raw.raid, maxCoins: raidLootCap(era, content) } : raw.raid,
    };
  },
  // v10 (M6) -> v11 (M7): no day has started yet, no streak, no perks; the first real visit starts the streak at 1.
  10: (raw) => ({ ...raw, saveVersion: 11, daily: newDaily(), review: newReview() }),
};

/** The era of a raw save, if it is one the content has (runs of the last era counted only in it, as normalize does). */
function knownEra(raw: Raw, content: Content): { eraIndex: number; lastEraRuns: number } | null {
  const { eraIndex, lastEraRuns } = raw;
  if (typeof eraIndex !== "number" || !Number.isInteger(eraIndex) || eraIndex < 0 || eraIndex >= content.eras.length) return null;
  if (typeof lastEraRuns !== "number" || !Number.isFinite(lastEraRuns)) return null;
  return { eraIndex, lastEraRuns: isLastEra({ eraIndex }, content) ? count(lastEraRuns) : 0 };
}

class SaveError extends Error {
  constructor(
    message: string,
    readonly reason: LoadFailure = "invalid",
  ) {
    super(message);
  }
}

export function parseSave(json: string, content: Content = CONTENT): LoadResult {
  try {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new SaveError("not valid JSON");
    }
    if (!isObject(raw)) throw new SaveError("save is not an object");
    const version = raw.saveVersion;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
      throw new SaveError("missing or invalid saveVersion");
    }
    if (version > SAVE_VERSION) {
      throw new SaveError(`save version ${version} is newer than this game (${SAVE_VERSION})`, "newerVersion");
    }

    let current: Raw = raw;
    for (let v = version; v < SAVE_VERSION; v++) {
      const migrate = MIGRATIONS[v];
      if (!migrate) throw new SaveError(`no migration from version ${v}`);
      current = migrate(current, content);
    }
    const state = normalize(validate(current, content), content);
    return version < SAVE_VERSION ? { ok: true, state, migratedFrom: version } : { ok: true, state };
  } catch (e) {
    if (e instanceof SaveError) return { ok: false, reason: e.reason, error: e.message };
    return { ok: false, reason: "invalid", error: `unexpected error: ${String(e)}` };
  }
}

function isObject(x: unknown): x is Raw {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function num(raw: Raw, key: string): number {
  const v = raw[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new SaveError(`${key} must be a finite number`);
  return v;
}

function numOrNull(raw: Raw, key: string): number | null {
  return raw[key] === null ? null : num(raw, key);
}

function bool(raw: Raw, key: string): boolean {
  const v = raw[key];
  if (typeof v !== "boolean") throw new SaveError(`${key} must be a boolean`);
  return v;
}

function obj(raw: Raw, key: string): Raw {
  const v = raw[key];
  if (!isObject(v)) throw new SaveError(`${key} must be an object`);
  return v;
}

function objOrNull(raw: Raw, key: string): Raw | null {
  return raw[key] === null ? null : obj(raw, key);
}

/** An object or null, read by `read`; a missing key counts as null. */
function optional<T>(raw: Raw, key: string, read: (value: Raw) => T): T | null {
  return raw[key] === undefined || raw[key] === null ? null : read(obj(raw, key));
}

function numbers(raw: Raw, key: string): number[] {
  const v = raw[key];
  if (!Array.isArray(v) || !v.every((x) => typeof x === "number" && Number.isFinite(x))) throw new SaveError(`${key} must be a list of numbers`);
  return v as number[];
}

function str(raw: Raw, key: string): string {
  const v = raw[key];
  if (typeof v !== "string") throw new SaveError(`${key} must be a string`);
  return v;
}

/**
 * Checks the structure of the current version and types only: objects where objects belong, finite numbers, booleans,
 * lists, a known era. Throws SaveError on the first problem. Ranges are fixed later by normalize().
 */
function validate(raw: Raw, content: Content): GameState {
  const eraIndex = num(raw, "eraIndex");
  if (!Number.isInteger(eraIndex) || eraIndex < 0 || eraIndex >= content.eras.length) {
    throw new SaveError(`unknown era ${eraIndex}`);
  }

  const rawLines = obj(raw, "lines");
  const lines: Record<LineId, LineState> = {};
  for (const [id, value] of Object.entries(rawLines)) {
    if (!isObject(value)) throw new SaveError(`line ${id} must be an object`);
    lines[id] = {
      level: num(value, "level"),
      hasMechanic: bool(value, "hasMechanic"),
      repairing: bool(value, "repairing"),
      progress: num(value, "progress"),
      repairsCompleted: num(value, "repairsCompleted"),
    };
  }

  const shopOwned = raw.shopOwned;
  if (!Array.isArray(shopOwned) || !shopOwned.every((x) => typeof x === "string")) {
    throw new SaveError("shopOwned must be a list of ids");
  }
  const taps = numbers(raw, "recentTapTimes");
  const stats = obj(raw, "stats");
  const deposit = obj(raw, "deposit");
  const wallClock = obj(raw, "wallClock");
  const help = obj(raw, "help");
  const order = objOrNull(help, "order");
  const turbo = obj(raw, "turbo");
  const sale = objOrNull(turbo, "sale");
  const energy = obj(raw, "energy");
  const raid = objOrNull(raw, "raid");
  const capsule = objOrNull(raw, "capsule");
  const defense = obj(raw, "defense");
  const review = obj(raw, "review");

  return {
    saveVersion: SAVE_VERSION,
    rngState: num(raw, "rngState"),
    elapsedSeconds: num(raw, "elapsedSeconds"),
    coins: num(raw, "coins"),
    eraIndex,
    blueprints: num(raw, "blueprints"),
    lastEraRuns: num(raw, "lastEraRuns"),
    lines,
    shopOwned: shopOwned as string[],
    recentTapTimes: taps,
    stats: {
      coinsEarnedThisRun: num(stats, "coinsEarnedThisRun"),
      totalTaps: num(stats, "totalTaps"),
    },
    deposit: {
      amount: num(deposit, "amount"),
      filledSeconds: num(deposit, "filledSeconds"),
      capLevel: num(deposit, "capLevel"),
    },
    wallClock: {
      lastSeenMs: numOrNull(wallClock, "lastSeenMs"),
      firstSeenMs: numOrNull(wallClock, "firstSeenMs"),
    },
    help: {
      stuckSeconds: num(help, "stuckSeconds"),
      pauseSeconds: num(help, "pauseSeconds"),
      order: order && { lineId: str(order, "lineId"), pays: num(order, "pays"), secondsLeft: num(order, "secondsLeft") },
    },
    turbo: {
      charge: num(turbo, "charge"),
      cards: turboCards(turbo),
      restSeconds: num(turbo, "restSeconds"),
      boostSeconds: num(turbo, "boostSeconds"),
      sale: sale && { savingLeft: num(sale, "savingLeft"), secondsLeft: num(sale, "secondsLeft"), started: bool(sale, "started") },
    },
    energy: { amount: num(energy, "amount"), refillSeconds: num(energy, "refillSeconds") },
    raid: raid && {
      levelId: str(raid, "levelId"),
      targetId: str(raid, "targetId"),
      unit: num(raid, "unit"),
      safes: raidSafes(raid),
      seed: num(raid, "seed"),
      opened: numbers(raid, "opened"),
      // A stake, kind or loot cap the game can't have written drops only the raid (normalizeRaid), not the whole save.
      stake: typeof raid.stake === "number" ? raid.stake : NaN,
      kind: (typeof raid.kind === "string" ? raid.kind : "") as RaidKind,
      maxCoins: typeof raid.maxCoins === "number" ? raid.maxCoins : NaN,
      // Revenge raids of saves written before it existed have none (normalizeRaid looks the entry up); a broken one drops only the raid.
      ...("revengeEntryId" in raid ? { revengeEntryId: typeof raid.revengeEntryId === "number" ? raid.revengeEntryId : NaN } : {}),
    },
    raidRestSeconds: num(raw, "raidRestSeconds"),
    capsule: capsule && { flightSeconds: num(capsule, "flightSeconds"), secondsLeft: num(capsule, "secondsLeft"), pays: num(capsule, "pays") },
    defense: {
      shields: num(defense, "shields"),
      countedSeconds: num(defense, "countedSeconds"),
      // A damaged line the game can't have written is dropped (normalize), not the whole save.
      damagedLineId: typeof defense.damagedLineId === "string" ? defense.damagedLineId : null,
      log: raidLog(defense),
      nextLogId: num(defense, "nextLogId"),
      // Missing in saves written before they existed (2026-12-15, still version 10): no open absence, no theft since the last collect.
      absence: optional(defense, "absence", (a) => ({ seconds: num(a, "seconds"), raids: num(a, "raids"), visitSeconds: num(a, "visitSeconds") })),
      theft: optional(defense, "theft", (t) => ({ stolen: num(t, "stolen"), cap: num(t, "cap") })),
    },
    daily: dailyState(obj(raw, "daily")),
    review: { asks: num(review, "asks"), lastAskDay: numOrNull(review, "lastAskDay"), lastLossSeconds: numOrNull(review, "lastLossSeconds") },
  };
}

/** The daily state's structure. A mission entry the game can't have written (wrong types) is dropped; normalizeDaily checks the rest. */
function dailyState(daily: Raw): DailyState {
  const { missions } = daily;
  if (!Array.isArray(missions)) throw new SaveError("daily.missions is not a list");
  const streak = obj(daily, "streak");
  const winBack = objOrNull(streak, "winBack");
  return {
    day: numOrNull(daily, "day"),
    daysPlayed: num(daily, "daysPlayed"),
    lastStreakSeconds: numOrNull(daily, "lastStreakSeconds"),
    giftClaimed: bool(daily, "giftClaimed"),
    missions: missions.flatMap((m: unknown): DailyMission[] =>
      isObject(m) && typeof m.id === "string" && typeof m.progress === "number" && Number.isFinite(m.progress) ? [{ id: m.id, progress: m.progress }] : [],
    ),
    allDonePaid: bool(daily, "allDonePaid"),
    visitGifts: num(daily, "visitGifts"),
    lastGiftSeconds: numOrNull(daily, "lastGiftSeconds"),
    visitSeconds: numOrNull(daily, "visitSeconds"),
    // Missing in version 11 saves written before it existed (M7 batch 2): no return since the last visit gift.
    returnedSinceGift: daily.returnedSinceGift === undefined ? false : bool(daily, "returnedSinceGift"),
    streak: {
      count: num(streak, "count"),
      best: num(streak, "best"),
      perks: numbers(streak, "perks"),
      winBack: winBack && { count: num(winBack, "count"), day: num(winBack, "day") },
    },
  };
}

/** The raid log: a list is required; an entry the game can't have written (wrong types, unknown outcome, non-finite numbers) is dropped. */
function raidLog(defense: Raw): RaidLogEntry[] {
  const { log } = defense;
  if (!Array.isArray(log)) throw new SaveError("defense.log is not a list");
  const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  return log.flatMap((e: unknown): RaidLogEntry[] => {
    if (!isObject(e)) return [];
    const { id, raiderId, atSeconds, outcome, stolen, damagedLineId, revenged, seen } = e;
    const known = RAID_OUTCOMES.find((o) => o === outcome);
    if (!finite(id) || typeof raiderId !== "string" || !finite(atSeconds) || known === undefined || !finite(stolen)) return [];
    if (typeof revenged !== "boolean" || typeof seen !== "boolean") return [];
    if (damagedLineId !== null && typeof damagedLineId !== "string") return [];
    return [{ id, raiderId, atSeconds, outcome: known, stolen, damagedLineId, revenged, seen }];
  });
}

function turboCards(turbo: Raw): TurboCard[] {
  const { cards } = turbo;
  if (!Array.isArray(cards)) throw new SaveError("turbo.cards is not a list");
  return cards.map((card: unknown) => {
    const known = TURBO_CARDS.find((c) => c === card);
    if (known === undefined) throw new SaveError(`unknown Turbo card ${String(card)}`);
    return known;
  });
}

function raidSafes(raid: Raw): SafeDef[] {
  const { safes } = raid;
  if (!Array.isArray(safes)) throw new SaveError("raid.safes is not a list");
  return safes.map((safe: unknown) => {
    if (!isObject(safe)) throw new SaveError("a safe is not an object");
    const kind = str(safe, "kind");
    if (kind === "coins") return { kind, units: num(safe, "units") };
    if (kind === "energy") return { kind, energy: num(safe, "energy") };
    if (kind === "empty" || kind === "alarm" || kind === "shield") return { kind };
    throw new SaveError(`unknown kind of safe "${kind}"`);
  });
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
/** A count: floored, at least 0. */
const count = (v: number, max = Number.MAX_SAFE_INTEGER): number => clamp(Math.floor(v), 0, max);

/**
 * Fits a structurally valid save to the current content and rules. Numbers out of range are clamped
 * (content.saveLimits), counts floored, progress outside [0, 1) reset, game time above the limit rebased
 * with all its stamps, and runs of the last era are only counted in it. Every line of the era gets an entry (missing ones are locked, unknown ones
 * dropped), line flags are made consistent (no mechanic below the mechanic level), unknown or repeated
 * shop ids and items for still-locked lines are dropped, and only tap stamps inside the current tap
 * window are kept. A state the game can reach comes out unchanged.
 */
function normalize(raw: GameState, content: Content): GameState {
  const limits = content.saveLimits;
  const era = content.eras[raw.eraIndex]!;
  const capLevel = count(raw.deposit.capLevel, content.deposit.capLevels.length - 1);
  let state: GameState = {
    ...raw,
    rngState: raw.rngState >>> 0,
    elapsedSeconds: Math.max(0, raw.elapsedSeconds),
    coins: clamp(raw.coins, 0, limits.maxCoins),
    blueprints: count(raw.blueprints, limits.maxBlueprints),
    lastEraRuns: isLastEra(raw, content) ? count(raw.lastEraRuns) : 0,
    stats: {
      coinsEarnedThisRun: clamp(raw.stats.coinsEarnedThisRun, 0, limits.maxCoins),
      totalTaps: count(raw.stats.totalTaps),
    },
    deposit: { amount: clamp(raw.deposit.amount, 0, limits.maxCoins), filledSeconds: 0, capLevel },
    wallClock: {
      lastSeenMs: raw.wallClock.lastSeenMs === null ? null : Math.max(0, raw.wallClock.lastSeenMs),
      firstSeenMs: raw.wallClock.firstSeenMs === null ? null : Math.max(0, raw.wallClock.firstSeenMs),
    },
  };
  // First, so that the perks (perks.ts) every later part reads are the save's real ones.
  state = { ...state, daily: normalizeDaily(state, content) };
  const filledSeconds = clamp(raw.deposit.filledSeconds, 0, depositCapSeconds(state, content));
  state = { ...state, deposit: { ...state.deposit, filledSeconds } };
  if (state.elapsedSeconds > limits.maxElapsedSeconds) {
    state = rebaseGameTime(state, limits.maxElapsedSeconds);
  }

  const fresh = freshLines(state.eraIndex, content);
  const lines: Record<LineId, LineState> = {};
  for (const def of era.lines) {
    const saved = state.lines[def.id] ?? fresh[def.id]!;
    const line: LineState = {
      ...saved,
      level: count(saved.level, limits.maxLineLevel),
      progress: saved.progress >= 0 && saved.progress < 1 ? saved.progress : 0,
      repairsCompleted: count(saved.repairsCompleted),
    };
    if (line.level < 1) {
      // The era's free line can never be locked; other locked lines have nothing running.
      lines[def.id] = def.unlockCost === 0 ? { ...lockedLine(), level: 1, repairsCompleted: line.repairsCompleted } : { ...lockedLine(), repairsCompleted: line.repairsCompleted };
    } else {
      const hasMechanic = line.hasMechanic && line.level >= content.lines.mechanicLevel;
      const repairing = line.repairing || hasMechanic;
      lines[def.id] = { ...line, hasMechanic, repairing, progress: repairing ? line.progress : 0 };
    }
  }
  const withLines = { ...state, lines };
  const shopOwned = [...new Set(state.shopOwned)].filter((id) => {
    const item = era.shop.find((i) => i.id === id);
    return item !== undefined && !shopItemLineLocked(withLines, item);
  });
  const { order } = state.help;
  const orderRuns = order !== null && (lines[order.lineId]?.level ?? 0) >= 1;
  const help: GameState["help"] = {
    stuckSeconds: clamp(state.help.stuckSeconds, 0, limits.maxElapsedSeconds),
    pauseSeconds: clamp(state.help.pauseSeconds, 0, content.help.orderPauseSeconds),
    order: orderRuns
      ? { ...order, pays: clamp(order.pays, 0, limits.maxCoins), secondsLeft: clamp(order.secondsLeft, 0, content.help.orderRunSeconds) }
      : null,
  };
  const { charge, restSeconds, boostSeconds, sale } = state.turbo;
  const turbo: GameState["turbo"] = {
    charge: clamp(charge, 0, content.turbo.tapsToFill),
    cards: [],
    restSeconds: clamp(restSeconds, 0, content.turbo.restSeconds),
    boostSeconds: clamp(boostSeconds, 0, limits.maxElapsedSeconds),
    sale:
      sale !== null && sale.savingLeft > 0 && sale.secondsLeft > 0
        ? { ...sale, savingLeft: Math.min(sale.savingLeft, limits.maxCoins), secondsLeft: Math.min(sale.secondsLeft, content.turbo.saleSeconds) }
        : null,
  };
  const now = state.elapsedSeconds;
  const recentTapTimes = state.recentTapTimes
    .filter((t) => t > now - content.taps.windowSeconds && t <= now)
    .slice(-content.taps.maxPerSecond);
  const defense = normalizeDefense(withLines, content);
  const fitted: GameState = {
    ...withLines,
    shopOwned,
    recentTapTimes,
    help,
    turbo,
    energy: normalizeEnergy(state, content),
    raid: normalizeRaid({ ...withLines, shopOwned, defense }, content),
    raidRestSeconds: normalizeRaidRest(state, content),
    capsule: normalizeCapsule(state, content),
    defense,
    review: {
      asks: count(state.review.asks, content.review.maxAsks),
      lastAskDay: state.review.lastAskDay === null ? null : count(state.review.lastAskDay),
      lastLossSeconds: state.review.lastLossSeconds === null ? null : Math.min(now, state.review.lastLossSeconds),
    },
  };
  return turbo.charge >= content.turbo.tapsToFill ? withCards(fitted, state.turbo.cards, content) : fitted;
}

/** A full meter with its saved cards, or with a new draw if they can't come from one (a save from before there were drawn cards). */
function withCards(state: GameState, saved: TurboCard[], content: Content): GameState {
  const possible = saved.length > 0 && saved.length <= content.turbo.cardsOffered && new Set(saved).size === saved.length;
  const { cards, rngState } = possible ? { cards: saved, rngState: state.rngState } : drawCards(state, content);
  return { ...state, rngState, turbo: { ...state.turbo, cards } };
}
