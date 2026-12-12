/**
 * Where the save string lives. localStorage in the browser now; Capacitor Preferences in M10.
 * The save format itself is in src/core/save.ts.
 */
import { createInitialState, type GameState } from "../core/state";
import { SaveWriteError, parseSave, serializeSave } from "../core/save";

export interface SaveStorage {
  read(): string | null;
  /** Returns false if the device didn't store it (storage full or blocked). */
  write(data: string): boolean;
  /**
   * Keeps a save that failed to load, so it can be inspected or recovered later. Several backups are
   * kept (oldest dropped first), so a second failed load doesn't destroy the first backup.
   */
  backup(data: string): void;
}

export const SAVE_KEY = "g2g.save";
/** Backup slots, oldest kept backup first. */
const backupKeys = (saveKey: string) => [`${saveKey}.bad`, `${saveKey}.bad.2`, `${saveKey}.bad.3`] as const;
export const BACKUP_KEYS = backupKeys(SAVE_KEY);

/**
 * The backups after adding `data` (oldest first). A string that is already backed up is not added
 * again (a newer-version save is backed up on every start and must not push out older backups).
 */
export function addBackup(backups: readonly string[], data: string): string[] {
  if (backups.includes(data)) return [...backups];
  return [...backups, data].slice(-BACKUP_KEYS.length);
}

export class LocalStorageSaveStorage implements SaveStorage {
  constructor(private readonly key: string = SAVE_KEY) {}

  read(): string | null {
    try {
      return localStorage.getItem(this.key);
    } catch {
      return null;
    }
  }
  write(data: string): boolean {
    try {
      localStorage.setItem(this.key, data);
      return true;
    } catch (e) {
      console.warn("Could not write the save", e);
      return false;
    }
  }
  backup(data: string): void {
    try {
      const keys = backupKeys(this.key);
      const kept = keys.map((k) => localStorage.getItem(k)).filter((v): v is string => v !== null);
      const next = addBackup(kept, data);
      keys.forEach((key, i) => {
        const value = next[i];
        if (value === undefined) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      });
    } catch (e) {
      console.warn("Could not back up the bad save", e);
    }
  }
}

/** In-memory storage for tests. */
export class MemorySaveStorage implements SaveStorage {
  data: string | null;
  /** Kept backups, oldest first (like BACKUP_KEYS). */
  backups: string[] = [];
  constructor(data: string | null = null) {
    this.data = data;
  }
  /** The oldest kept backup (what LocalStorageSaveStorage keeps under g2g.save.bad). */
  get backupData(): string | null {
    return this.backups[0] ?? null;
  }
  read(): string | null {
    return this.data;
  }
  write(data: string): boolean {
    this.data = data;
    return true;
  }
  backup(data: string): void {
    this.backups = addBackup(this.backups, data);
  }
}

/**
 * "newerVersion": the save is from a newer game version. The returned state is only a placeholder:
 * the game must not be played or saved (ask the player to update instead).
 */
export type LoadOutcome = "new" | "loaded" | "migrated" | "corrupt" | "newerVersion";

/** The state a new game starts with (a test game starts in its own era). */
export type NewGame = (seed: number) => GameState;
const firstEra: NewGame = (seed) => createInitialState(seed);

/**
 * Loads the saved game, or starts a new one. A save that fails to load is backed up first,
 * so the next autosave doesn't destroy it.
 */
export function loadGame(storage: SaveStorage, newGameSeed: number, newGame: NewGame = firstEra): { state: GameState; outcome: LoadOutcome; error?: string } {
  const data = storage.read();
  if (data === null) return { state: newGame(newGameSeed), outcome: "new" };
  const result = parseSave(data);
  if (result.ok) return { state: result.state, outcome: result.migratedFrom !== undefined ? "migrated" : "loaded" };
  storage.backup(data);
  const outcome = result.reason === "newerVersion" ? "newerVersion" : "corrupt";
  return { state: newGame(newGameSeed), outcome, error: result.error };
}

/** Writes the state. Returns false (and keeps the last good save) if it can't be serialized or stored. */
export function saveGame(storage: SaveStorage, state: GameState): boolean {
  const data = trySerialize(state);
  if (data === null) return false;
  return storage.write(data);
}

function trySerialize(state: GameState): string | null {
  try {
    return serializeSave(state);
  } catch (e) {
    if (!(e instanceof SaveWriteError)) throw e;
    console.error("The game state can't be saved; keeping the last good save.", e.message);
    return null;
  }
}

/**
 * The game's save slot for one session. It remembers what it last read or wrote, and does not
 * overwrite a save that was changed outside this session (another tab, or someone editing it in the
 * browser's dev tools): the next load uses that save instead. It also never overwrites a save from
 * a newer game version.
 */
export class SaveSlot {
  private lastSeen: string | null = null;
  private externalChange = false;
  private newerVersion = false;

  constructor(
    private readonly storage: SaveStorage,
    readonly newGame: NewGame = firstEra,
  ) {}

  load(newGameSeed: number): ReturnType<typeof loadGame> {
    this.lastSeen = this.storage.read();
    this.externalChange = false;
    const loaded = loadGame(this.storage, newGameSeed, this.newGame);
    this.newerVersion = loaded.outcome === "newerVersion";
    return loaded;
  }

  /**
   * Writes the state. Returns false (and writes nothing) if the save was changed outside this
   * session, if the loaded save is from a newer game version, or if the state can't be serialized or stored.
   */
  save(state: GameState): boolean {
    if (this.newerVersion) return false;
    if (this.externalChange || this.storage.read() !== this.lastSeen) {
      this.externalChange = true;
      return false;
    }
    return this.overwrite(state);
  }

  /** Writes the state even if the save was changed elsewhere (e.g. "Reset save"). */
  overwrite(state: GameState): boolean {
    const data = trySerialize(state);
    if (data === null) return false;
    // Not stored: lastSeen stays what is really there, so the next save tries again instead of suspecting another tab.
    if (!this.storage.write(data)) return false;
    this.lastSeen = data;
    this.externalChange = false;
    this.newerVersion = false;
    return true;
  }

  /**
   * Checks whether the save was changed outside this session (another tab saved) since this session
   * last read or wrote it. Once true it stays true, and saving stops, like save() finding the change.
   */
  changedOutside(): boolean {
    if (!this.externalChange && !this.newerVersion && this.storage.read() !== this.lastSeen) this.externalChange = true;
    return this.externalChange;
  }

  /** True once a save from outside this session was detected (saving has stopped). */
  get stoppedByExternalChange(): boolean {
    return this.externalChange;
  }

  /** True when the loaded save is from a newer game version (saving is refused). */
  get stoppedByNewerVersion(): boolean {
    return this.newerVersion;
  }
}
