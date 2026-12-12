/** Independent checks of docs/milestones/M5c.md §3 (criteria 2, 3, 5) that need the session and the storage. */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { RecordingAnalytics } from "../core/analytics";
import { collectCapsule, getCapsule, sendCapsule } from "../core/capsule";
import { startState, typicalStart } from "../core/eraStart";
import { noteWallClock } from "../core/offline";
import { serializeSave } from "../core/save";
import type { GameState } from "../core/state";
import { GameSession } from "./GameSession";
import { MemorySaveStorage, SaveSlot } from "./storage";

const T0 = 1_700_000_000_000;
const HOUR = 3600;

function device(fields: Partial<GameState> = {}) {
  const storage = new MemorySaveStorage(serializeSave(noteWallClock({ ...startState(3, typicalStart("orbit", CONTENT), CONTENT), ...fields }, T0)));
  const clock = { ms: T0, now: () => clock.ms };
  /** Closes the game without a last save, as a crash does, and opens it again. */
  const open = () => {
    const session = new GameSession(new SaveSlot(storage), clock, new RecordingAnalytics());
    expect(session.start().outcome).toBe("loaded");
    return session;
  };
  return { clock, open, storage };
}

describe("AC 5: a crash at any moment", () => {
  it("right after sending, while flying, after landing and right after collecting", () => {
    const { clock, open } = device();
    let game = open();
    const shown = getCapsule(game.state).flights[0]!.pays;
    expect(game.run((s) => sendCapsule(s, 2)).ok).toBe(true);
    expect(game.run((s) => sendCapsule(s, 8)).ok).toBe(false);
    game = open();
    expect(game.state.capsule).toEqual({ flightSeconds: 2 * HOUR, secondsLeft: 2 * HOUR, pays: shown });
    // 3 s of play that no autosave stored count as time away.
    for (let i = 0; i < 30; i++) game.tick(0.1);
    clock.ms += 3000;
    game = open();
    expect(game.state.capsule!.secondsLeft).toBeCloseTo(2 * HOUR - 3, 6);
    clock.ms += 2 * HOUR * 1000;
    game = open();
    game = open();
    expect(getCapsule(game.state).flight).toMatchObject({ landed: true, pays: shown });
    const { coins } = game.state;
    expect(game.run(collectCapsule).ok).toBe(true);
    expect(game.run(collectCapsule).ok).toBe(false);
    expect(game.state.coins).toBe(coins + shown);
    game = open();
    expect(game.state.coins).toBe(coins + shown);
    expect(game.state.capsule).toBeNull();
    expect(game.run(collectCapsule).ok).toBe(false);
  });

  it("hidden and visible again, with a clock that goes back in between, counts every second once", () => {
    const { clock, open } = device();
    const game = open();
    game.run((s) => sendCapsule(s, 4));
    clock.ms += HOUR * 1000;
    game.comeBack();
    game.comeBack();
    clock.ms -= 3 * HOUR * 1000;
    game.comeBack();
    expect(game.state.capsule!.secondsLeft).toBe(3 * HOUR);
    clock.ms += 3 * HOUR * 1000;
    game.comeBack();
    expect(game.state.capsule!.secondsLeft).toBe(3 * HOUR);
  });

  it("an old tab can't collect a second time into the save", () => {
    const { clock, open, storage } = device({ capsule: { flightSeconds: 7200, secondsLeft: 0, pays: 1e30 } });
    const old = open();
    clock.ms += 1000;
    const fresh = open();
    expect(fresh.run(collectCapsule).ok).toBe(true);
    const stored = storage.data;
    old.run(collectCapsule);
    old.save();
    expect(old.stoppedByOtherTab).toBe(true);
    expect(storage.data).toBe(stored);
  });

  it("an era change straight after collecting or sending is stored as it was shown", () => {
    const { open } = device({ coins: 1e200, capsule: { flightSeconds: 7200, secondsLeft: 3600, pays: 1e30 } });
    expect(open().changeEra().ok).toBe(true);
    const after = open().state;
    expect(after.capsule).toBeNull();
    expect(after.eraIndex).toBe(CONTENT.eras.findIndex((e) => e.id === "galaxy"));
  });
});
