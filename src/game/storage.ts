/**
 * Where the save string lives. localStorage in the browser now; Capacitor Preferences in M10.
 * The save format itself is in src/core/save.ts.
 */
import { createInitialState, type GameState } from "../core/state";
import { parseSave, serializeSave } from "../core/save";

export interface SaveStorage {
  read(): string | null;
  write(data: string): void;
  /** Keeps a save that failed to load, so it can be inspected or recovered later. */
  backup(data: string): void;
}

export const SAVE_KEY = "g2g.save";
export const BACKUP_KEY = "g2g.save.bad";

export class LocalStorageSaveStorage implements SaveStorage {
  read(): string | null {
    try {
      return localStorage.getItem(SAVE_KEY);
    } catch {
      return null;
    }
  }
  write(data: string): void {
    try {
      localStorage.setItem(SAVE_KEY, data);
    } catch (e) {
      console.warn("Could not write the save", e);
    }
  }
  backup(data: string): void {
    try {
      localStorage.setItem(BACKUP_KEY, data);
    } catch (e) {
      console.warn("Could not back up the bad save", e);
    }
  }
}

/** In-memory storage for tests. */
export class MemorySaveStorage implements SaveStorage {
  data: string | null;
  backupData: string | null = null;
  constructor(data: string | null = null) {
    this.data = data;
  }
  read(): string | null {
    return this.data;
  }
  write(data: string): void {
    this.data = data;
  }
  backup(data: string): void {
    this.backupData = data;
  }
}

export type LoadOutcome = "new" | "loaded" | "migrated" | "corrupt";

/**
 * Loads the saved game, or starts a new one. A save that fails to load is backed up first,
 * so the next autosave doesn't destroy it.
 */
export function loadGame(storage: SaveStorage, newGameSeed: number): { state: GameState; outcome: LoadOutcome; error?: string } {
  const data = storage.read();
  if (data === null) return { state: createInitialState(newGameSeed), outcome: "new" };
  const result = parseSave(data);
  if (result.ok) return { state: result.state, outcome: result.migratedFrom !== undefined ? "migrated" : "loaded" };
  storage.backup(data);
  return { state: createInitialState(newGameSeed), outcome: "corrupt", error: result.error };
}

export function saveGame(storage: SaveStorage, state: GameState): void {
  storage.write(serializeSave(state));
}

/**
 * The game's save slot for one session. It remembers what it last read or wrote, and does not
 * overwrite a save that was changed outside this session (another tab, or someone editing it in the
 * browser's dev tools): the next load uses that save instead.
 */
export class SaveSlot {
  private lastSeen: string | null = null;
  private externalChange = false;

  constructor(private readonly storage: SaveStorage) {}

  load(newGameSeed: number): ReturnType<typeof loadGame> {
    this.lastSeen = this.storage.read();
    this.externalChange = false;
    return loadGame(this.storage, newGameSeed);
  }

  /** Writes the state. Returns false (and writes nothing) if the save was changed outside this session. */
  save(state: GameState): boolean {
    if (this.externalChange || this.storage.read() !== this.lastSeen) {
      this.externalChange = true;
      return false;
    }
    return this.overwrite(state);
  }

  /** Writes the state even if the save was changed elsewhere (e.g. "Reset save"). */
  overwrite(state: GameState): boolean {
    const data = serializeSave(state);
    this.storage.write(data);
    this.lastSeen = data;
    this.externalChange = false;
    return true;
  }

  /** True once a save from outside this session was detected (saving has stopped). */
  get stoppedByExternalChange(): boolean {
    return this.externalChange;
  }
}
