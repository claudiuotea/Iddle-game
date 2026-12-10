/**
 * Versioned save format. The core only turns states into strings and back;
 * where the string is stored is up to the game (src/game/storage.ts).
 *
 * Loading: JSON.parse -> migrate step by step (v -> v+1) -> validate -> normalize.
 * parseSave never throws.
 */
import { CONTENT, type Content, type LineId } from "../content";
import { SAVE_VERSION, createInitialState, lockedLine, type GameState, type LineState } from "./state";

export function serializeSave(state: GameState): string {
  return JSON.stringify(state);
}

export type LoadResult = { ok: true; state: GameState; migratedFrom?: number } | { ok: false; error: string };

type Raw = Record<string, unknown>;

/** MIGRATIONS[v] turns a raw save of version v into version v + 1. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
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
};

class SaveError extends Error {}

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
    if (version > SAVE_VERSION) throw new SaveError(`save version ${version} is newer than this game (${SAVE_VERSION})`);

    let current: Raw = raw;
    for (let v = version; v < SAVE_VERSION; v++) {
      const migrate = MIGRATIONS[v];
      if (!migrate) throw new SaveError(`no migration from version ${v}`);
      current = migrate(current);
    }
    const state = normalize(validate(current, content), content);
    return version < SAVE_VERSION ? { ok: true, state, migratedFrom: version } : { ok: true, state };
  } catch (e) {
    return { ok: false, error: e instanceof SaveError ? e.message : `unexpected error: ${String(e)}` };
  }
}

function isObject(x: unknown): x is Raw {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function num(raw: Raw, key: string, opts: { min?: number; integer?: boolean } = {}): number {
  const v = raw[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new SaveError(`${key} must be a finite number`);
  if (opts.integer && !Number.isInteger(v)) throw new SaveError(`${key} must be an integer`);
  if (opts.min !== undefined && v < opts.min) throw new SaveError(`${key} must be >= ${opts.min}`);
  return v;
}

function bool(raw: Raw, key: string): boolean {
  const v = raw[key];
  if (typeof v !== "boolean") throw new SaveError(`${key} must be a boolean`);
  return v;
}

/** Checks the v2 shape and types. Throws SaveError on the first problem. */
function validate(raw: Raw, content: Content): GameState {
  const eraIndex = num(raw, "eraIndex", { min: 0, integer: true });
  if (eraIndex >= content.eras.length) throw new SaveError(`unknown era ${eraIndex}`);

  if (!isObject(raw.lines)) throw new SaveError("lines must be an object");
  const lines: Record<LineId, LineState> = {};
  for (const [id, value] of Object.entries(raw.lines)) {
    if (!isObject(value)) throw new SaveError(`line ${id} must be an object`);
    const progress = num(value, "progress", { min: 0 });
    if (progress >= 1) throw new SaveError(`line ${id} progress must be < 1`);
    lines[id] = {
      level: num(value, "level", { min: 0, integer: true }),
      hasMechanic: bool(value, "hasMechanic"),
      repairing: bool(value, "repairing"),
      progress,
      repairsCompleted: num(value, "repairsCompleted", { min: 0, integer: true }),
    };
  }

  const shopOwned = raw.shopOwned;
  if (!Array.isArray(shopOwned) || !shopOwned.every((x) => typeof x === "string")) {
    throw new SaveError("shopOwned must be a list of ids");
  }
  const taps = raw.recentTapTimes;
  if (!Array.isArray(taps) || !taps.every((x) => typeof x === "number" && Number.isFinite(x))) {
    throw new SaveError("recentTapTimes must be a list of numbers");
  }
  if (!isObject(raw.stats)) throw new SaveError("stats must be an object");

  return {
    saveVersion: SAVE_VERSION,
    rngState: num(raw, "rngState", { min: 0, integer: true }) >>> 0,
    elapsedSeconds: num(raw, "elapsedSeconds", { min: 0 }),
    coins: num(raw, "coins", { min: 0 }),
    eraIndex,
    lines,
    shopOwned: shopOwned as string[],
    recentTapTimes: taps as number[],
    stats: {
      coinsEarnedThisRun: num(raw.stats, "coinsEarnedThisRun", { min: 0 }),
      totalTaps: num(raw.stats, "totalTaps", { min: 0, integer: true }),
    },
  };
}

/**
 * Fits a valid save to the current content: every line of the era gets an entry (missing ones are
 * locked, unknown ones dropped), unknown or repeated shop ids are dropped, and line flags are made
 * consistent. A state that is already consistent comes out unchanged.
 */
function normalize(state: GameState, content: Content): GameState {
  const era = content.eras[state.eraIndex]!;
  const fresh = createInitialState(state.rngState, content);
  const lines: Record<LineId, LineState> = {};
  for (const def of era.lines) {
    const line = state.lines[def.id] ?? fresh.lines[def.id] ?? lockedLine();
    if (line.level < 1) {
      // The era's free line can never be locked; other locked lines have nothing running.
      lines[def.id] = def.unlockCost === 0 ? { ...lockedLine(), level: 1, repairsCompleted: line.repairsCompleted } : { ...lockedLine(), repairsCompleted: line.repairsCompleted };
    } else {
      lines[def.id] = { ...line, repairing: line.repairing || line.hasMechanic, progress: line.repairing || line.hasMechanic ? line.progress : 0 };
    }
  }
  const shopIds = new Set(era.shop.map((i) => i.id));
  const shopOwned = [...new Set(state.shopOwned)].filter((id) => shopIds.has(id));
  const recentTapTimes = state.recentTapTimes.slice(-content.taps.maxPerSecond);
  return { ...state, lines, shopOwned, recentTapTimes };
}
