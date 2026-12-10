import { describe, expect, it } from "vitest";
import { createInitialState } from "../core/state";
import { serializeSave } from "../core/save";
import { MemorySaveStorage, SaveSlot, loadGame, saveGame } from "./storage";

describe("save storage", () => {
  it("starts a new game when nothing is saved", () => {
    const { state, outcome } = loadGame(new MemorySaveStorage(), 5);
    expect(outcome).toBe("new");
    expect(state).toEqual(createInitialState(5));
  });

  it("saves and loads a game", () => {
    const storage = new MemorySaveStorage();
    const s = { ...createInitialState(9), coins: 321.5 };
    saveGame(storage, s);
    expect(loadGame(storage, 1)).toEqual({ state: s, outcome: "loaded" });
  });

  it("reports migrated saves", () => {
    const storage = new MemorySaveStorage(JSON.stringify({ saveVersion: 1, rngState: 7, coins: 123, elapsedSeconds: 50 }));
    const { state, outcome } = loadGame(storage, 1);
    expect(outcome).toBe("migrated");
    expect(state.coins).toBe(123);
  });

  it("backs up a corrupt save and starts a new game (AC 26)", () => {
    const storage = new MemorySaveStorage("garbage{");
    const { state, outcome, error } = loadGame(storage, 3);
    expect(outcome).toBe("corrupt");
    expect(error).toBeTypeOf("string");
    expect(state).toEqual(createInitialState(3));
    expect(storage.backupData).toBe("garbage{");
    // The bad save stays until the game writes a new one.
    expect(storage.data).toBe("garbage{");
    saveGame(storage, state);
    expect(storage.data).toBe(serializeSave(state));
    expect(storage.backupData).toBe("garbage{");
  });

  it("a save slot writes its own saves", () => {
    const storage = new MemorySaveStorage();
    const slot = new SaveSlot(storage);
    const { state } = slot.load(1);
    expect(slot.save({ ...state, coins: 10 })).toBe(true);
    expect(slot.save({ ...state, coins: 20 })).toBe(true);
    expect(loadGame(storage, 1).state.coins).toBe(20);
  });

  it("a save slot doesn't overwrite a save changed outside the session (AC 26 via dev tools)", () => {
    const storage = new MemorySaveStorage();
    const slot = new SaveSlot(storage);
    const { state } = slot.load(1);
    slot.save(state);
    storage.data = "garbage{"; // edited in dev tools, then the page reloads (pagehide saves)
    expect(slot.save({ ...state, coins: 99 })).toBe(false);
    expect(slot.stoppedByExternalChange).toBe(true);
    expect(storage.data).toBe("garbage{");
    // The next session loads it: corrupt, backed up, new game; then saves normally again.
    const next = new SaveSlot(storage);
    const loaded = next.load(2);
    expect(loaded.outcome).toBe("corrupt");
    expect(storage.backupData).toBe("garbage{");
    expect(next.save(loaded.state)).toBe(true);
    expect(storage.data).toBe(serializeSave(loaded.state));
  });

  it("overwrite always writes (reset save)", () => {
    const storage = new MemorySaveStorage();
    const slot = new SaveSlot(storage);
    slot.load(1);
    storage.data = "other tab";
    const fresh = createInitialState(5);
    expect(slot.overwrite(fresh)).toBe(true);
    expect(storage.data).toBe(serializeSave(fresh));
    expect(slot.save(fresh)).toBe(true);
  });
});
