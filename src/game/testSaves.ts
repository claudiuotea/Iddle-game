/**
 * Test games: one extra save per era, next to the player's own save, so any era can be tried without losing progress.
 * Only in `npm run dev` and `npm run build:test`; the release build has none of it (TEST_MENU is false there).
 */
import { CONTENT } from "../content";
import { startState, typicalStart } from "../core/eraStart";
import { LocalStorageSaveStorage, SAVE_KEY, SaveSlot } from "./storage";

export const TEST_MENU: boolean = import.meta.env.DEV || import.meta.env.MODE === "test-build";

/** Which test game is being played: an era id. Missing = the player's own game. */
export const ACTIVE_TEST_KEY = "g2g.test.active";

export const testSaveKey = (eraId: string): string => `g2g.test.${eraId}`;

export interface TestGame {
  /** Era the test game starts in; null = the player's own game. */
  era: string | null;
  label: string;
}

export function testGames(): TestGame[] {
  return [{ era: null, label: "My game" }, ...CONTENT.eras.map((e) => ({ era: e.id, label: e.name }))];
}

/** The test game chosen last, or null for the player's own game (also when the stored era doesn't exist). */
export function activeTestEra(): string | null {
  try {
    const era = localStorage.getItem(ACTIVE_TEST_KEY);
    return CONTENT.eras.some((e) => e.id === era) ? era : null;
  } catch {
    return null;
  }
}

/** Chooses the game to play from the next page load on. Returns false if the device didn't store it. */
export function chooseTestEra(era: string | null): boolean {
  try {
    if (era === null) localStorage.removeItem(ACTIVE_TEST_KEY);
    else localStorage.setItem(ACTIVE_TEST_KEY, era);
    return true;
  } catch (e) {
    console.warn("Could not switch the test game", e);
    return false;
  }
}

/** The save of a test game. Empty, or after "Reset save", it starts at the beginning of its era. */
export function openSlot(era: string | null): SaveSlot {
  if (era === null) return new SaveSlot(new LocalStorageSaveStorage(SAVE_KEY));
  return new SaveSlot(new LocalStorageSaveStorage(testSaveKey(era)), (seed) => startState(seed, typicalStart(era, CONTENT), CONTENT));
}
