import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { RecordingAnalytics } from "../core/analytics";
import { GameSession } from "./GameSession";
import { SAVE_KEY } from "./storage";
import { ACTIVE_TEST_KEY, activeTestEra, chooseTestEra, openSlot, testGames, testSaveKey } from "./testSaves";

let data: Map<string, string>;
beforeEach(() => {
  data = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

function play(era: string | null): GameSession {
  const session = new GameSession(openSlot(era), { now: () => 1_000_000 }, new RecordingAnalytics());
  session.start();
  return session;
}

describe("test games", () => {
  it("offers the player's own game and every era", () => {
    expect(testGames().map((g) => g.era)).toEqual([null, ...CONTENT.eras.map((e) => e.id)]);
  });

  it("starts each test game in its era and never touches the player's own save", () => {
    play(null).tick(6);
    const own = data.get(SAVE_KEY);
    expect(own).toBeDefined();
    CONTENT.eras.forEach((era, i) => {
      const session = play(era.id);
      expect(session.state.eraIndex).toBe(i);
      session.tick(6);
      session.reset();
      expect(data.has(testSaveKey(era.id))).toBe(true);
    });
    expect(data.get(SAVE_KEY)).toBe(own);
  });

  it("keeps the progress of a test game, and a reset starts its era over", () => {
    const first = play("factory");
    first.tick(6);
    const { elapsedSeconds } = first.state;
    expect(play("factory").state.elapsedSeconds).toBe(elapsedSeconds);
    const again = play("factory");
    again.reset();
    expect(again.state).toMatchObject({ eraIndex: 2, elapsedSeconds: 0 });
    expect(play("factory").state).toMatchObject({ eraIndex: 2, elapsedSeconds: 0 });
  });

  it("backs up a broken test save under its own name", () => {
    data.set(testSaveKey("orbit"), "broken");
    expect(play("orbit").state.eraIndex).toBe(4);
    expect(data.get(`${testSaveKey("orbit")}.bad`)).toBe("broken");
    expect(data.has(`${SAVE_KEY}.bad`)).toBe(false);
  });

  it("remembers the chosen game and ignores an unknown one", () => {
    expect(activeTestEra()).toBe(null);
    expect(chooseTestEra("orbit")).toBe(true);
    expect(activeTestEra()).toBe("orbit");
    chooseTestEra(null);
    expect(activeTestEra()).toBe(null);
    data.set(ACTIVE_TEST_KEY, "atlantis");
    expect(activeTestEra()).toBe(null);
  });
});
