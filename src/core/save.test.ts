import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine } from "./actions";
import { tick } from "./production";
import { parseSave, serializeSave } from "./save";
import { SAVE_VERSION, createInitialState, type GameState } from "./state";
import { ok } from "./testing";

function playedState(): GameState {
  let s: GameState = { ...createInitialState(1234), coins: 50_000 };
  s = ok(buyLevels(s, "bicycle", 12));
  s = ok(hireMechanic(s, "bicycle"));
  s = ok(unlockLine(s, "scooter"));
  s = ok(buyShopItem(s, "proWrench"));
  s = ok(buyShopItem(s, "fastPump"));
  s = tick(s, 3.3);
  s = ok(tapLine(s, "scooter"));
  s = ok(tapLine(s, "scooter"));
  s = ok(tapLine(s, "bicycle"));
  return s;
}

describe("save", () => {
  it("round-trips a played state exactly (AC 16)", () => {
    const s = playedState();
    const json = serializeSave(s);
    expect(JSON.parse(json).saveVersion).toBe(2);
    const loaded = parseSave(json);
    expect(loaded).toEqual({ ok: true, state: s });
  });

  it("migrates a v1 save to a v2 new game that keeps coins, time and rng (AC 17)", () => {
    const loaded = parseSave(JSON.stringify({ saveVersion: 1, rngState: 7, coins: 123, elapsedSeconds: 50 }));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.migratedFrom).toBe(1);
    expect(loaded.state).toEqual({ ...createInitialState(7), coins: 123, elapsedSeconds: 50 });
  });

  it("fails without throwing on bad input (AC 18)", () => {
    const good = JSON.parse(serializeSave(playedState()));
    const bad = [
      "{not json",
      "",
      "null",
      "[]",
      "42",
      JSON.stringify({ ...good, saveVersion: 99 }),
      JSON.stringify({ ...good, saveVersion: "2" }),
      JSON.stringify({ ...good, saveVersion: 0 }),
      JSON.stringify({ ...good, coins: "abc" }),
      JSON.stringify({ ...good, coins: -5 }),
      JSON.stringify({ ...good, coins: null }),
      JSON.stringify({ ...good, eraIndex: 9 }),
      JSON.stringify({ ...good, lines: [] }),
      JSON.stringify({ ...good, lines: { ...good.lines, bicycle: { ...good.lines.bicycle, level: 2.5 } } }),
      JSON.stringify({ ...good, lines: { ...good.lines, bicycle: { ...good.lines.bicycle, progress: 1 } } }),
      JSON.stringify({ ...good, lines: { ...good.lines, bicycle: { ...good.lines.bicycle, hasMechanic: "yes" } } }),
      JSON.stringify({ ...good, shopOwned: "proWrench" }),
      JSON.stringify({ ...good, recentTapTimes: ["x"] }),
      JSON.stringify({ ...good, stats: undefined }),
      JSON.stringify({ saveVersion: 1, rngState: 7, coins: "abc", elapsedSeconds: 50 }),
      JSON.stringify({ saveVersion: 1 }),
    ];
    for (const json of bad) {
      const result = parseSave(json);
      expect(result.ok, json).toBe(false);
      if (!result.ok) expect(typeof result.error).toBe("string");
    }
  });

  it("loads a save missing a line with that line locked (AC 19)", () => {
    const good = JSON.parse(serializeSave(playedState()));
    delete good.lines.motorbike;
    const loaded = parseSave(JSON.stringify(good));
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(loaded.state.lines.motorbike).toEqual({ level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 });
  });

  it("drops unknown lines and unknown or repeated shop ids", () => {
    const good = JSON.parse(serializeSave(playedState()));
    good.lines.rocket = { level: 3, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 };
    good.shopOwned = ["proWrench", "goldenWrench", "proWrench"];
    const loaded = parseSave(JSON.stringify(good));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(Object.keys(loaded.state.lines)).toEqual(["bicycle", "scooter", "motorbike"]);
    expect(loaded.state.shopOwned).toEqual(["proWrench"]);
  });

  it("makes line flags consistent", () => {
    const good = JSON.parse(serializeSave(createInitialState(1)));
    good.lines.bicycle = { level: 0, hasMechanic: true, repairing: true, progress: 0.5, repairsCompleted: 3 };
    good.lines.scooter = { level: 0, hasMechanic: true, repairing: true, progress: 0.5, repairsCompleted: 0 };
    good.lines.motorbike = { level: 7, hasMechanic: true, repairing: false, progress: 0.25, repairsCompleted: 0 };
    good.recentTapTimes = Array.from({ length: 50 }, (_, i) => i);
    const loaded = parseSave(JSON.stringify(good));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const { lines } = loaded.state;
    expect(lines.bicycle).toEqual({ level: 1, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 3 });
    expect(lines.scooter).toEqual({ level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 });
    expect(lines.motorbike).toMatchObject({ hasMechanic: true, repairing: true, progress: 0.25 });
    expect(loaded.state.recentTapTimes).toHaveLength(CONTENT.taps.maxPerSecond);
  });

  it("writes the current version", () => {
    expect(JSON.parse(serializeSave(createInitialState(1))).saveVersion).toBe(SAVE_VERSION);
  });
});
