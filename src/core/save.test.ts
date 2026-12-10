import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine } from "./actions";
import { tick } from "./production";
import { SaveWriteError, parseSave, serializeSave } from "./save";
import { SAVE_VERSION, createInitialState, type GameState } from "./state";
import { ok } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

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
    expect(JSON.parse(json).saveVersion).toBe(3);
    const loaded = parseSave(json);
    expect(loaded).toEqual({ ok: true, state: s });
  });

  it("migrates a v1 save to a new game that keeps coins, time and rng (AC 17)", () => {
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
      JSON.stringify({ ...good, coins: null }),
      JSON.stringify({ ...good, eraIndex: 9 }),
      JSON.stringify({ ...good, lines: [] }),
      JSON.stringify({ ...good, lines: { ...good.lines, bicycle: { ...good.lines.bicycle, hasMechanic: "yes" } } }),
      JSON.stringify({ ...good, shopOwned: "proWrench" }),
      JSON.stringify({ ...good, recentTapTimes: ["x"] }),
      JSON.stringify({ ...good, stats: undefined }),
      JSON.stringify(good).replace(/"coins":[^,]+/, '"coins":1e309'),
      JSON.stringify({ ...good, eraIndex: 0.5 }),
      JSON.stringify({ ...good, deposit: undefined }),
      JSON.stringify({ ...good, deposit: { ...good.deposit, amount: "5" } }),
      JSON.stringify({ ...good, wallClock: null }),
      JSON.stringify({ ...good, wallClock: { ...good.wallClock, lastSeenMs: "now" } }),
      JSON.stringify({ ...good, lines: { ...good.lines, bicycle: { ...good.lines.bicycle, level: null } } }),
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
    good.recentTapTimes = Array.from({ length: 50 }, () => 0);
    const loaded = parseSave(JSON.stringify(good));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const { lines } = loaded.state;
    expect(lines.bicycle).toEqual({ level: 1, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 3 });
    expect(lines.scooter).toEqual({ level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 });
    expect(lines.motorbike).toMatchObject({ hasMechanic: true, repairing: true, progress: 0.25 });
    expect(loaded.state.recentTapTimes).toHaveLength(CONTENT.taps.maxPerSecond);
  });

  it("reports a save from a newer version distinctly from a corrupt one", () => {
    const good = JSON.parse(serializeSave(playedState()));
    const newer = parseSave(JSON.stringify({ ...good, saveVersion: SAVE_VERSION + 1 }));
    expect(newer).toMatchObject({ ok: false, reason: "newerVersion" });
    for (const json of ["{not json", JSON.stringify({ ...good, coins: "abc" }), JSON.stringify({ ...good, saveVersion: 0 })]) {
      expect(parseSave(json)).toMatchObject({ ok: false, reason: "invalid" });
    }
  });

  it("clamps values out of range instead of rejecting them (M2 §3.6, AC 14)", () => {
    const good = JSON.parse(serializeSave(createInitialState(1)));
    const { maxLineLevel, maxCoins } = CONTENT.saveLimits;
    const load = (raw: unknown): GameState => {
      const r = parseSave(JSON.stringify(raw));
      if (!r.ok) throw new Error(r.error);
      return r.state;
    };
    const bicycle = (fields: object) => ({ ...good, lines: { ...good.lines, bicycle: { ...good.lines.bicycle, ...fields } } });
    expect(load({ ...good, coins: -1 }).coins).toBe(0);
    expect(load({ ...good, coins: 2e300 }).coins).toBe(maxCoins);
    expect(load({ ...good, coins: maxCoins }).coins).toBe(maxCoins);
    expect(load({ ...good, stats: { ...good.stats, coinsEarnedThisRun: maxCoins * 10 } }).stats.coinsEarnedThisRun).toBe(maxCoins);
    expect(load({ ...good, stats: { coinsEarnedThisRun: -3, totalTaps: 4.7 } }).stats).toEqual({ coinsEarnedThisRun: 0, totalTaps: 4 });
    expect(load(bicycle({ level: 1e308 })).lines.bicycle!.level).toBe(maxLineLevel);
    expect(load(bicycle({ level: 1.5 })).lines.bicycle!.level).toBe(1);
    expect(load(bicycle({ level: 2, repairing: true, progress: 1 })).lines.bicycle!.progress).toBe(0);
    expect(load(bicycle({ level: 2, repairing: true, progress: -0.5 })).lines.bicycle!.progress).toBe(0);
    expect(load(bicycle({ repairsCompleted: -2.5 })).lines.bicycle!.repairsCompleted).toBe(0);
    expect(load({ ...good, deposit: { amount: 5, filledSeconds: 10, capLevel: 99 } }).deposit.capLevel).toBe(5);
    expect(load({ ...good, deposit: { amount: 5, filledSeconds: 10, capLevel: 1.9 } }).deposit.capLevel).toBe(1);
    expect(load({ ...good, deposit: { amount: 5, filledSeconds: 1e9, capLevel: 0 } }).deposit.filledSeconds).toBe(7200);
    expect(load({ ...good, deposit: { amount: -5, filledSeconds: -1, capLevel: -1 } }).deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    expect(load({ ...good, deposit: { amount: 1e305, filledSeconds: 0, capLevel: 0 } }).deposit.amount).toBe(maxCoins);
    expect(load({ ...good, wallClock: { lastSeenMs: -5, firstSeenMs: -1 } }).wallClock).toEqual({ lastSeenMs: 0, firstSeenMs: 0 });
    expect(load({ ...good, elapsedSeconds: -10 }).elapsedSeconds).toBe(0);
    expect(load({ ...good, rngState: -1 }).rngState).toBe(4294967295);
    // The bounds come from the content passed in.
    const strict = { ...CONTENT, saveLimits: { ...CONTENT.saveLimits, maxCoins: 10 } };
    expect(parseSave(JSON.stringify({ ...good, coins: 11 }), strict)).toMatchObject({ ok: true, state: { coins: 10 } });
  });

  it("rebases game time above the limit, keeping the tap stamps' distance", () => {
    const good = JSON.parse(serializeSave(createInitialState(1)));
    const max = CONTENT.saveLimits.maxElapsedSeconds;
    const loaded = parseSave(JSON.stringify({ ...good, elapsedSeconds: max * 10, recentTapTimes: [max * 10 - 0.5, max * 10] }));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.elapsedSeconds).toBe(max);
    expect(loaded.state.recentTapTimes).toEqual([max - 0.5, max]);
  });

  it("rebases a huge game time exactly: stamps equal to it land on the limit, order kept", () => {
    const good = JSON.parse(serializeSave(createInitialState(1)));
    const max = CONTENT.saveLimits.maxElapsedSeconds;
    // 1e300 + (1e12 - 1e300) is 0 in floating point; the rebase must not go through that sum.
    const huge = parseSave(JSON.stringify({ ...good, elapsedSeconds: 1e300, recentTapTimes: [1e300, 1e300] }));
    expect(huge).toMatchObject({ ok: true, state: { elapsedSeconds: max, recentTapTimes: [max, max] } });
    // Stamps below a huge game time keep their order and end at or below the limit (older ones drop out of the window).
    const g = 2 ** 60;
    const mixed = parseSave(JSON.stringify({ ...good, elapsedSeconds: g, recentTapTimes: [g - 512, g] }));
    if (!mixed.ok) throw new Error(mixed.error);
    expect(mixed.state.elapsedSeconds).toBe(max);
    for (const t of mixed.state.recentTapTimes) expect(t).toBeLessThanOrEqual(max);
    expect(mixed.state.recentTapTimes.at(-1)).toBe(max);
  });

  it("a save at the game-time limit loads after a second of play, rebased, and tapping works (AC 13)", () => {
    const max = CONTENT.saveLimits.maxElapsedSeconds;
    const first = parseSave(JSON.stringify({ ...JSON.parse(serializeSave(createInitialState(1))), elapsedSeconds: max }));
    if (!first.ok) throw new Error(first.error);
    let s = ok(tapLine(first.state, "bicycle"));
    s = tick(s, 1);
    const loaded = parseSave(serializeSave(s));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.elapsedSeconds).toBeLessThanOrEqual(max);
    expect(tapLine(loaded.state, "bicycle").ok).toBe(true);
  });

  it("migrates a v2 (M1) save: everything kept, empty deposit, unstamped wall clock (AC 15)", () => {
    const s = playedState();
    const { deposit: _d, wallClock: _w, ...v2 } = s;
    const loaded = parseSave(JSON.stringify({ ...v2, saveVersion: 2 }));
    expect(loaded).toEqual({ ok: true, state: s, migratedFrom: 2 });
    if (loaded.ok) expect(JSON.parse(serializeSave(loaded.state)).saveVersion).toBe(3);
    expect(s.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    expect(s.wallClock).toEqual({ lastSeenMs: null, firstSeenMs: null });
  });

  it("round-trips a state with a deposit and wall-clock stamps", () => {
    const s: GameState = { ...playedState(), deposit: { amount: 1234.5, filledSeconds: 3600.25, capLevel: 2 }, wallClock: { lastSeenMs: 1.7e12, firstSeenMs: 1.6e12 } };
    expect(parseSave(serializeSave(s))).toEqual({ ok: true, state: s });
  });

  it("keeps only tap stamps inside the current tap window", () => {
    const good = JSON.parse(serializeSave(createInitialState(1)));
    good.elapsedSeconds = 100;
    good.recentTapTimes = [50, 99, 99.5, 100, 100.5, 1e9];
    const loaded = parseSave(JSON.stringify(good));
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(loaded.state.recentTapTimes).toEqual([99.5, 100]);
  });

  it("removes a mechanic below the mechanic level and shop items for locked lines", () => {
    const good = JSON.parse(serializeSave(createInitialState(1)));
    good.lines.bicycle = { level: 4, hasMechanic: true, repairing: true, progress: 0.5, repairsCompleted: 2 };
    good.shopOwned = ["proWrench", "fastPump", "motoToolkit", "garageLights"];
    const loaded = parseSave(JSON.stringify(good));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    // Still a running manual repair; the progress stays.
    expect(loaded.state.lines.bicycle).toEqual({ level: 4, hasMechanic: false, repairing: true, progress: 0.5, repairsCompleted: 2 });
    expect(loaded.state.shopOwned).toEqual(["proWrench", "garageLights"]);
  });

  it("refuses to write non-finite numbers instead of writing null", () => {
    const s = createInitialState(1);
    expect(() => serializeSave({ ...s, coins: Number.POSITIVE_INFINITY })).toThrow(SaveWriteError);
    expect(() => serializeSave({ ...s, stats: { ...s.stats, coinsEarnedThisRun: Number.NaN } })).toThrow(SaveWriteError);
    expect(() => serializeSave({ ...s, recentTapTimes: [Number.NEGATIVE_INFINITY] })).toThrow(SaveWriteError);
  });

  it("writes the current version", () => {
    expect(JSON.parse(serializeSave(createInitialState(1))).saveVersion).toBe(SAVE_VERSION);
  });
});
