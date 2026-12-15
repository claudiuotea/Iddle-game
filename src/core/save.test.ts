import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, eraGoalCost, hireMechanic, tapLine, unlockLine } from "./actions";
import { changeEra } from "./eraChange";
import { creditAway, noteWallClock, returnFromAway } from "./offline";
import { lineStats, tick } from "./production";
import { openSafe, raidLootCap, startRaid, stopRaid } from "./raid";
import { SaveWriteError, parseSave, serializeSave } from "./save";
import { startState, typicalStart } from "./eraStart";
import { SAVE_VERSION, createInitialState, eraReached, freshLines, type GameState } from "./state";
import { ok } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const { CONTENT: LIVE } = await vi.importActual<typeof import("../content")>("../content");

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

/** What the migrations from before M4b give: nobody stuck, an empty Turbo, and (M7) no day yet. */
const EMPTY_M4B = { help: createInitialState(0).help, turbo: createInitialState(0).turbo, daily: createInitialState(0).daily };

describe("save", () => {
  it("round-trips a played state exactly (AC 16)", () => {
    const s = playedState();
    const json = serializeSave(s);
    expect(JSON.parse(json).saveVersion).toBe(11);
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
    const { deposit: _d, wallClock: _w, help: _h, turbo: _t, ...v2 } = s;
    const loaded = parseSave(JSON.stringify({ ...v2, saveVersion: 2 }));
    expect(loaded).toEqual({ ok: true, state: { ...s, ...EMPTY_M4B }, migratedFrom: 2 });
    if (loaded.ok) expect(JSON.parse(serializeSave(loaded.state)).saveVersion).toBe(11);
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

  it("migrates a v3 (M2, M3) save: everything kept, no Blueprints (M4a AC 13)", () => {
    const s: GameState = {
      ...playedState(),
      deposit: { amount: 1234.5, filledSeconds: 3600.25, capLevel: 4 },
      wallClock: { lastSeenMs: 1.7e12, firstSeenMs: 1.6e12 },
    };
    const { blueprints: _b, lastEraRuns: _l, help: _h, turbo: _t, ...v3 } = s;
    expect(parseSave(JSON.stringify({ ...v3, saveVersion: 3 }))).toEqual({ ok: true, state: { ...s, ...EMPTY_M4B }, migratedFrom: 3 });
    // A deposit level that today can only be bought in a later era stays owned.
    const live = parseSave(JSON.stringify({ ...v3, saveVersion: 3 }), LIVE);
    expect(live).toMatchObject({ ok: true, state: { eraIndex: 0, coins: s.coins, deposit: s.deposit, blueprints: 0, lastEraRuns: 0 } });
  });

  it.each(LIVE.eras.map((e, i) => [e.name, i] as const))("round-trips a state with every field set, in the %s (M4a AC 13)", (_name, eraIndex) => {
    const era = LIVE.eras[eraIndex]!;
    const last = eraIndex === LIVE.eras.length - 1;
    const capsuleOpen = eraReached({ eraIndex }, LIVE.capsule.era, LIVE);
    const defenseOpen = eraReached({ eraIndex }, LIVE.defense.era, LIVE);
    const s: GameState = {
      saveVersion: SAVE_VERSION,
      rngState: 77,
      elapsedSeconds: 100.25,
      coins: era.goal.cost * 1.2345,
      eraIndex,
      blueprints: 10 * eraIndex + 1,
      lastEraRuns: last ? 4 : 0,
      lines: Object.fromEntries(era.lines.map((l, i) => [l.id, { level: 80 - i, hasMechanic: i < 2, repairing: i < 2, progress: i < 2 ? 0.125 : 0, repairsCompleted: 9 + i }])),
      shopOwned: era.shop.slice(0, 3).map((i) => i.id),
      recentTapTimes: [99.5, 100],
      stats: { coinsEarnedThisRun: era.goal.cost * 2.5, totalTaps: 321 },
      deposit: { amount: era.goal.cost / 3, filledSeconds: 5000.5, capLevel: 1 },
      wallClock: { lastSeenMs: 1.7e12, firstSeenMs: 1.6e12 },
      help: { stuckSeconds: 201.5, pauseSeconds: 595.5, order: { lineId: era.lines[1]!.id, pays: 1234.5, secondsLeft: 15.5 } },
      turbo: { charge: 50, cards: ["energy", "bag"], restSeconds: 700.5, boostSeconds: 61.25, sale: { savingLeft: 99.5, secondsLeft: 20.25, started: true } },
      energy: { amount: 7, refillSeconds: 900.5 },
      // No raids in the Garage: a raid there would be dropped.
      raid: eraIndex === 0 ? null : { levelId: "safe", targetId: "rex", unit: 123.5, stake: 2, kind: "normal", seed: 99, safes: [{ kind: "coins", units: 2 }, { kind: "empty" }, { kind: "alarm" }, { kind: "energy", energy: 2 }, { kind: "shield" }], opened: [4, 0], maxCoins: 9876.5 },
      raidRestSeconds: eraIndex === 0 ? 0 : 1234.5,
      capsule: capsuleOpen ? { flightSeconds: 7200, secondsLeft: 1800.5, pays: 4321.5 } : null,
      // Nobody is raided before the Launch Pad.
      defense: defenseOpen
        ? {
            shields: 1,
            countedSeconds: 3600.5,
            damagedLineId: era.lines[0]!.id,
            log: [
              { id: 4, raiderId: "rita", atSeconds: 90.5, outcome: "stolen", stolen: 1234.5, damagedLineId: era.lines[0]!.id, revenged: true, seen: false },
              { id: 3, raiderId: "rex", atSeconds: 10.25, outcome: "blocked", stolen: 0, damagedLineId: null, revenged: false, seen: true },
            ],
            nextLogId: 5,
            absence: { seconds: 1900.5, raids: 1, visitSeconds: 20.5 },
            theft: { stolen: 1234.5, cap: 0.25 },
          }
        : createInitialState(0, LIVE).defense,
      daily: {
        day: 20_000,
        daysPlayed: 40,
        lastStreakSeconds: 50.5,
        giftClaimed: true,
        missions: [
          { id: "taps", progress: 120 },
          { id: "levels", progress: 25 },
        ],
        allDonePaid: false,
        visitGifts: 2,
        lastGiftSeconds: 60.5,
        visitSeconds: null,
        returnedSinceGift: true,
        streak: { count: 12, best: 31, perks: [7, 14, 30], winBack: { count: 11, day: 20_000 } },
      },
      review: { asks: 1, lastAskDay: 19_000, lastLossSeconds: 70.25 },
    };
    const start = createInitialState(0, LIVE);
    for (const key of Object.keys(start) as (keyof GameState)[]) {
      // Nothing is left at its start value, so a field that isn't read back would show.
      const same = key === "saveVersion" || (key === "eraIndex" && eraIndex === 0) || (key === "lastEraRuns" && !last) || ((key === "raid" || key === "raidRestSeconds") && eraIndex === 0) || (key === "capsule" && !capsuleOpen) || (key === "defense" && !defenseOpen);
      if (!same) expect(s[key], key).not.toEqual(start[key]);
    }
    expect(parseSave(serializeSave(s), LIVE)).toEqual({ ok: true, state: s });
  });

  it("migrates a v4 (M4a) save: everything kept, nobody stuck, empty Turbo (M4b AC 9)", () => {
    const s = playedState();
    const { help: _h, turbo: _t, ...v4 } = s;
    expect(parseSave(JSON.stringify({ ...v4, saveVersion: 4 }))).toEqual({ ok: true, state: { ...s, ...EMPTY_M4B }, migratedFrom: 4 });
  });

  it("rejects a v5 save with broken help or Turbo, and clamps edited ones (M4b AC 9)", () => {
    const good = JSON.parse(serializeSave(createInitialState(1, LIVE)));
    const load = (raw: object) => parseSave(JSON.stringify({ ...good, ...raw }), LIVE);
    for (const broken of [{ help: undefined }, { turbo: undefined }, { turbo: { ...good.turbo, charge: "9" } }, { help: { ...good.help, order: { pays: 5 } } }, { turbo: { ...good.turbo, sale: 3 } }]) {
      expect(load(broken).ok, JSON.stringify(broken)).toBe(false);
    }
    const order = { lineId: "bicycle", pays: 1e308, secondsLeft: 1e9 };
    const huge = load({ help: { stuckSeconds: -5, pauseSeconds: 1e300, order }, turbo: { charge: 1e9, cards: ["bag", "energy", "boost"], restSeconds: 1e9, boostSeconds: 1e300, sale: { savingLeft: 1e308, secondsLeft: 1e9, started: false } } });
    if (!huge.ok) throw new Error(huge.error);
    expect(huge.state.help).toEqual({ stuckSeconds: 0, pauseSeconds: 600, order: { lineId: "bicycle", pays: 1e300, secondsLeft: 20 } });
    expect(huge.state.turbo).toEqual({ charge: 50, cards: ["bag", "energy", "boost"], restSeconds: 1200, boostSeconds: 1e12, sale: { savingLeft: 1e300, secondsLeft: 30, started: false } });
    expect(Number.isFinite(tick(huge.state, 1000, LIVE).coins)).toBe(true);
    // Unknown, or a vehicle that isn't unlocked.
    for (const lineId of ["spaceship", "motorbike"]) {
      const r = load({ help: { ...good.help, order: { ...order, lineId } } });
      expect(r.ok && r.state.help.order, lineId).toBeNull();
    }
    const used = load({ turbo: { ...good.turbo, sale: { savingLeft: 0, secondsLeft: 9, started: true } } });
    expect(used.ok && used.state.turbo.sale).toBeNull();
  });

  it("rejects a v4 save without the era change fields, and clamps edited ones (M4a AC 14)", () => {
    const good = JSON.parse(serializeSave(createInitialState(1, LIVE)));
    const load = (raw: object): GameState => {
      const r = parseSave(JSON.stringify(raw), LIVE);
      if (!r.ok) throw new Error(r.error);
      return r.state;
    };
    for (const field of ["blueprints", "lastEraRuns"]) {
      expect(parseSave(JSON.stringify({ ...good, [field]: undefined }), LIVE).ok, field).toBe(false);
      expect(parseSave(JSON.stringify({ ...good, [field]: "9" }), LIVE).ok, field).toBe(false);
    }
    const { maxBlueprints, maxLineLevel, maxCoins } = LIVE.saveLimits;
    expect(load({ ...good, blueprints: 1e300 }).blueprints).toBe(maxBlueprints);
    expect(load({ ...good, blueprints: -3 }).blueprints).toBe(0);
    expect(load({ ...good, blueprints: 7.9 }).blueprints).toBe(7);
    expect(load({ ...good, lastEraRuns: 5 }).lastEraRuns).toBe(0);
    expect(load({ ...good, eraIndex: 4, lastEraRuns: 5 }).lastEraRuns).toBe(0);
    expect(load({ ...good, eraIndex: 5, lastEraRuns: 5.5 }).lastEraRuns).toBe(5);
    expect(load({ ...good, eraIndex: 5, lastEraRuns: -5 }).lastEraRuns).toBe(0);
    // Lines and Shop items of another era are dropped; the era's own lines start fresh.
    const moved = load({ ...good, eraIndex: 2, shopOwned: ["proWrench", "comfySeats"] });
    expect(moved.lines).toEqual(freshLines(2, LIVE));
    expect(moved.shopOwned).toEqual(["comfySeats"]);
    // Everything at its highest: pay and money stay finite, and the game can still save.
    const lines = Object.fromEntries(LIVE.eras[5]!.lines.map((l) => [l.id, { level: 1e300, hasMechanic: true, repairing: true, progress: 0, repairsCompleted: 0 }]));
    const shopOwned = LIVE.eras[5]!.shop.map((i) => i.id);
    let s = load({ ...good, eraIndex: 5, lines, shopOwned, coins: 1e308, blueprints: 1e300, lastEraRuns: 1e300 });
    expect(s.lines.shuttle!.level).toBe(maxLineLevel);
    for (const { id } of LIVE.eras[5]!.lines) expect(Number.isFinite(lineStats(s, id, LIVE).incomePerSecond)).toBe(true);
    expect(Number.isFinite(eraGoalCost(s, LIVE))).toBe(true);
    s = returnFromAway(noteWallClock(tick(s, 1e9, LIVE), 1.7e12, LIVE), 1.8e12, LIVE).state;
    expect(s.coins).toBe(maxCoins);
    s = ok(changeEra(s, LIVE));
    expect(s.blueprints).toBe(maxBlueprints);
    expect(Number.isFinite(s.coins)).toBe(true);
    expect(() => serializeSave(s)).not.toThrow();
  });

  it("money in play never goes above the limit, so the game can always save (M4a AC 15)", () => {
    const { maxCoins } = CONTENT.saveLimits;
    const rich = createInitialState(1);
    rich.lines.bicycle = { level: 1e5, hasMechanic: true, repairing: true, progress: 0, repairsCompleted: 0 };
    const s: GameState = { ...rich, coins: maxCoins, stats: { coinsEarnedThisRun: maxCoins, totalTaps: 0 }, deposit: { amount: maxCoins, filledSeconds: 0, capLevel: 0 } };
    const huge = structuredClone(CONTENT);
    huge.eras[0]!.lines[0]!.basePay = 1e300;
    for (const content of [CONTENT, huge]) {
      const ticked = tick(s, 1e6, content);
      const tapped = ok(tapLine({ ...s, lines: { ...s.lines, bicycle: { ...s.lines.bicycle!, progress: 0.99 } } }, "bicycle", content));
      const away = creditAway(s, 1e6, content).state;
      for (const after of [ticked, tapped, away]) {
        expect([after.coins, after.stats.coinsEarnedThisRun, after.deposit.amount]).toEqual([maxCoins, maxCoins, maxCoins]);
        expect(parseSave(serializeSave(after), content).ok).toBe(true);
      }
    }
  });

  it("writes the current version", () => {
    expect(JSON.parse(serializeSave(createInitialState(1))).saveVersion).toBe(SAVE_VERSION);
  });
});

describe("save version 10: defending (M6b §3.2, AC 12)", () => {
  /** A Launch Pad (or any era) start with a raid open on the first line's income. */
  const inEra = (era: string, seed = 1): GameState => {
    const s = startState(seed, typicalStart(era, LIVE), LIVE);
    const first = LIVE.eras[s.eraIndex]!.lines[0]!.id;
    return { ...s, energy: { amount: 30, refillSeconds: 0 }, lines: { ...s.lines, [first]: { ...s.lines[first]!, level: 30, hasMechanic: true, repairing: true } } };
  };
  const load = (raw: unknown): GameState => {
    const r = parseSave(JSON.stringify(raw), LIVE);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  };
  /** The same state written by M6a (version 9): no defense, and an open raid without its loot cap. */
  const asV9 = (s: GameState): Record<string, unknown> => {
    const { defense: _d, ...raw } = JSON.parse(serializeSave(s)) as Record<string, unknown>;
    const raid = raw.raid as Record<string, unknown> | null;
    if (raid) delete raid.maxCoins;
    return { ...raw, saveVersion: 9 };
  };
  const withEntry = (s: GameState, entry: Partial<GameState["defense"]["log"][number]> = {}): GameState => ({
    ...s,
    elapsedSeconds: 5000,
    defense: {
      ...s.defense,
      log: [{ id: 1, raiderId: "rita", atSeconds: 4000, outcome: "stolen", stolen: 500, damagedLineId: null, revenged: false, seen: false, ...entry }],
      nextLogId: 2,
    },
  });

  it("loads v9 saves before and in the Launch Pad, with and without an open raid", () => {
    for (const era of ["workshop", "factory", "launchPad", "orbit", "galaxy"]) {
      const s = inEra(era);
      const raided = ok(startRaid(s, "bold", 2, LIVE));
      const reached = eraReached(s, LIVE.defense.era, LIVE);
      const shields = reached ? LIVE.shields.atUnlock : 0;
      expect(load(asV9(s)), era).toEqual({ ...s, defense: { ...s.defense, shields } });
      expect(load(asV9(raided)), era).toEqual({ ...raided, defense: { ...raided.defense, shields } });
      expect(load(asV9(raided)).raid!.maxCoins).toBe(raidLootCap(s, LIVE));
    }
  });

  it("an open v9 raid pays exactly what it paid before (the cap of its era)", () => {
    for (const level of ["safe", "bold", "reckless"]) {
      for (let seed = 1; seed <= 20; seed++) {
        const raided = ok(startRaid(inEra("launchPad", seed), level, 3, LIVE));
        const loaded = load(asV9(raided));
        const play = (s: GameState): GameState => {
          for (let p = 0; s.raid !== null; p++) {
            const opened = openSafe(s, p, LIVE);
            s = opened.ok ? opened.state : ok(stopRaid(s, LIVE));
          }
          return s;
        };
        const a = play(raided);
        const b = play(loaded);
        expect(b.coins, `${level} ${seed}`).toBe(a.coins);
        expect(b.energy, `${level} ${seed}`).toEqual(a.energy);
      }
    }
  });

  it("goes from v8 to v10 in one load", () => {
    const s = ok(startRaid(inEra("launchPad"), "safe", 1, LIVE));
    const { raidRestSeconds: _r, ...v8 } = asV9(s);
    const raid = { ...(v8.raid as Record<string, unknown>) };
    delete raid.stake;
    delete raid.kind;
    const r = parseSave(JSON.stringify({ ...v8, raid, saveVersion: 8 }), LIVE);
    expect(r).toEqual({ ok: true, migratedFrom: 8, state: { ...s, defense: { ...s.defense, shields: 2 } } });
  });

  it("rebases the log's stamps with game time", () => {
    const s = withEntry(inEra("launchPad"));
    const loaded = load({ ...JSON.parse(serializeSave(s)), elapsedSeconds: 1e13 + 5000, defense: { ...s.defense, log: [{ ...s.defense.log[0]!, atSeconds: 1e13 + 4000 }] } });
    expect(loaded.elapsedSeconds).toBe(LIVE.saveLimits.maxElapsedSeconds);
    expect(loaded.defense.log[0]!.atSeconds).toBe(LIVE.saveLimits.maxElapsedSeconds - 1000);
  });

  it("clamps tampered shields, counter and damaged line", () => {
    const s = inEra("launchPad");
    const raw = JSON.parse(serializeSave(s));
    const defense = (d: object) => load({ ...raw, defense: { ...raw.defense, ...d } }).defense;
    expect(defense({ shields: 1e300 }).shields).toBe(3);
    expect(defense({ shields: -4 }).shields).toBe(0);
    expect(defense({ shields: 2.9 }).shields).toBe(2);
    expect(defense({ countedSeconds: 1e9 }).countedSeconds).toBe(LIVE.defense.raidEverySeconds);
    expect(defense({ countedSeconds: -1 }).countedSeconds).toBe(0);
    const first = LIVE.eras[s.eraIndex]!.lines[0]!.id;
    const second = LIVE.eras[s.eraIndex]!.lines[1]!.id;
    expect(defense({ damagedLineId: first }).damagedLineId).toBe(first);
    // Only a line of this era with a mechanic can be damaged.
    for (const id of [second, "bicycle", "nope", 5, {}]) expect(defense({ damagedLineId: id }).damagedLineId, String(id)).toBeNull();
    expect(defense({ nextLogId: -5 }).nextLogId).toBe(1);
    // Structure: the defense, its numbers and its list must be there.
    for (const broken of [{ defense: undefined }, { defense: { ...raw.defense, shields: "3" } }, { defense: { ...raw.defense, log: "x" } }, { defense: { ...raw.defense, nextLogId: null } }]) {
      expect(parseSave(JSON.stringify({ ...raw, ...broken }), LIVE).ok, JSON.stringify(broken)).toBe(false);
    }
  });

  it("drops log entries the game can't have written and clamps the rest", () => {
    const s = withEntry(inEra("launchPad"));
    const raw = JSON.parse(serializeSave(s));
    const good = raw.defense.log[0];
    const log = (entries: unknown[], nextLogId = 2) => load({ ...raw, defense: { ...raw.defense, log: entries, nextLogId } }).defense;
    for (const bad of [null, 5, { ...good, raiderId: "nobody" }, { ...good, outcome: "won" }, { ...good, stolen: "5" }, { ...good, atSeconds: null }, { ...good, id: 0 }, { ...good, id: 1.5 }, { ...good, revenged: 1 }, { ...good, seen: "no" }, { ...good, damagedLineId: 7 }]) {
      expect(log([bad]).log, JSON.stringify(bad)).toEqual([]);
    }
    const clamped = log([{ ...good, stolen: 1e305, atSeconds: 9e9 }]).log[0]!;
    expect(clamped.stolen).toBe(LIVE.saveLimits.maxCoins);
    expect(clamped.atSeconds).toBe(5000);
    expect(log([{ ...good, outcome: "blocked", stolen: 99, damagedLineId: "jet" }]).log[0]).toMatchObject({ stolen: 0, damagedLineId: null });
    // A repeated id is kept once; the list is cut to its limit; the next id is above every id.
    const many = Array.from({ length: 15 }, (_, i) => ({ ...good, id: 20 - i }));
    const cut = log([...many, { ...good, id: 20 }], 1);
    expect(cut.log.map((e) => e.id)).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11]);
    expect(cut.nextLogId).toBe(21);
  });

  it("clamps a tampered loot cap and drops a raid without a usable one", () => {
    const s = ok(startRaid(inEra("launchPad"), "reckless", 3, LIVE));
    const raw = JSON.parse(serializeSave(s));
    const raid = (fields: object) => load({ ...raw, raid: { ...raw.raid, ...fields } }).raid;
    const cap = raidLootCap(s, LIVE);
    expect(raid({ maxCoins: 1e300 })!.maxCoins).toBe(cap);
    expect(raid({ maxCoins: -5 })!.maxCoins).toBe(0);
    expect(raid({ maxCoins: cap / 2 })!.maxCoins).toBe(cap / 2);
    for (const maxCoins of [undefined, null, "5"]) expect(raid({ maxCoins }), String(maxCoins)).toBeNull();
  });

  it("keeps a revenge raid only with its avenged log entry (M6a review, finding 2)", () => {
    const s = withEntry(ok(startRaid(inEra("launchPad"), "safe", 1, LIVE)), { raiderId: "rita", revenged: true });
    const revenge = { ...s, raid: { ...s.raid!, kind: "revenge" as const, targetId: "rita", revengeEntryId: 1 } };
    expect(load(JSON.parse(serializeSave(revenge)))).toEqual(revenge);
    const notAvenged = { ...revenge, defense: { ...revenge.defense, log: [{ ...revenge.defense.log[0]!, revenged: false }] } };
    expect(load(JSON.parse(serializeSave(notAvenged))).raid).toBeNull();
    expect(load(JSON.parse(serializeSave({ ...revenge, raid: { ...revenge.raid, targetId: "rex" } }))).raid).toBeNull();
    // A revenge raid saved before it kept its entry's id finds the entry in the log (and gets its id), or is dropped.
    const { revengeEntryId: _, ...older } = revenge.raid;
    expect(load(JSON.parse(serializeSave({ ...revenge, raid: older }))).raid).toEqual(revenge.raid);
    expect(load(JSON.parse(serializeSave({ ...notAvenged, raid: older }))).raid).toBeNull();
    // A normal raid never keeps an entry id.
    expect(load(JSON.parse(serializeSave({ ...s, raid: { ...s.raid!, revengeEntryId: 1 } }))).raid).toEqual(s.raid);
  });

  it("keeps a revenge raid whose entry has left the full log, and drops one with an entry id the game can't have written (QA M6 §2.1)", () => {
    const base = ok(startRaid(inEra("launchPad"), "safe", 1, LIVE));
    // Entries 3-12 in the log (newest first); 1 and 2 have left it.
    const log = Array.from({ length: LIVE.defense.logSize }, (_, i) => ({ id: 12 - i, raiderId: "rex", atSeconds: 4000, outcome: "blocked" as const, stolen: 0, damagedLineId: null, revenged: false, seen: true }));
    const full: GameState = { ...base, elapsedSeconds: 5000, defense: { ...base.defense, log, nextLogId: 13 } };
    const revenge = (fields: object, state: GameState = full): GameState["raid"] =>
      load(JSON.parse(serializeSave({ ...state, raid: { ...base.raid!, kind: "revenge", targetId: "rita", ...fields } }))).raid;
    expect(revenge({ revengeEntryId: 2 })).toMatchObject({ kind: "revenge", revengeEntryId: 2 });
    expect(revenge({ revengeEntryId: 1 })).toMatchObject({ kind: "revenge", revengeEntryId: 1 });
    // Forged: an id in the log that isn't avenged, a future id, not a whole number, below 1, missing with no avenged entry, or a log that
    // isn't full (nothing has left it).
    for (const revengeEntryId of [5, 13, 99, 1.5, 0, -1, "2", null]) expect(revenge({ revengeEntryId }), String(revengeEntryId)).toBeNull();
    expect(revenge({})).toBeNull();
    const notFull = { ...full, defense: { ...full.defense, log: log.slice(0, 9) } };
    expect(revenge({ revengeEntryId: 2 }, notFull)).toBeNull();
  });

  it("reads the open absence and the thefts since the last collect, clamped; saves without them have none", () => {
    const s = withEntry(inEra("launchPad"));
    const raw = JSON.parse(serializeSave(s));
    const defense = (fields: object) => load({ ...raw, defense: { ...raw.defense, ...fields } }).defense;
    const { absence: _a, theft: _t, ...older } = raw.defense;
    expect(load({ ...raw, defense: older }).defense).toEqual(s.defense);
    expect(defense({ absence: { seconds: 100, raids: 1, visitSeconds: 10 } }).absence).toEqual({ seconds: 100, raids: 1, visitSeconds: 10 });
    expect(defense({ absence: { seconds: -5, raids: 99, visitSeconds: -1 } }).absence).toEqual({ seconds: 0, raids: LIVE.defense.maxRaidsPerAbsence, visitSeconds: 0 });
    // A visit that has lasted long enough has ended the absence.
    expect(defense({ absence: { seconds: 100, raids: 1, visitSeconds: LIVE.defense.visitSeconds } }).absence).toBeNull();
    expect(defense({ theft: { stolen: 1e308, cap: 9 } }).theft).toEqual({ stolen: LIVE.saveLimits.maxCoins, cap: LIVE.defense.absenceTheftCap[1] });
    expect(defense({ theft: { stolen: -1, cap: 0 } }).theft).toEqual({ stolen: 0, cap: LIVE.defense.absenceTheftCap[0] });
    for (const bad of [{ absence: 5 }, { absence: { seconds: "1", raids: 0, visitSeconds: 0 } }, { theft: { stolen: 1 } }, { theft: [] }]) {
      expect(parseSave(JSON.stringify({ ...raw, defense: { ...raw.defense, ...bad } }), LIVE).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it("has no defense before the Launch Pad, whatever the save says", () => {
    const s = inEra("factory");
    const raw = JSON.parse(serializeSave(withEntry(s)));
    const loaded = load({ ...raw, defense: { ...raw.defense, shields: 3, countedSeconds: 100 } });
    expect(loaded.defense).toEqual(createInitialState(0, LIVE).defense);
  });
});

describe("save version 11: the day, the streak and missions (M7 §3.5, AC 15)", () => {
  const D = LIVE.daily;
  const load = (raw: unknown): GameState => {
    const r = parseSave(JSON.stringify(raw), LIVE);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  };
  /** A Factory player on day 20 000 with a streak, perks, missions and a win-back. */
  const played = (): GameState => {
    const s = startState(3, typicalStart("factory", LIVE), LIVE);
    return {
      ...s,
      elapsedSeconds: 10_000,
      daily: {
        day: 20_000,
        daysPlayed: 33,
        lastStreakSeconds: 9000,
        giftClaimed: true,
        missions: [
          { id: "taps", progress: 120 },
          { id: "turboCard", progress: 0 },
          { id: "levels", progress: 25 },
        ],
        allDonePaid: false,
        visitGifts: 1,
        lastGiftSeconds: 9500,
        visitSeconds: 20,
        returnedSinceGift: true,
        streak: { count: 2, best: 31, perks: [7, 14, 30], winBack: { count: 31, day: 20_000 } },
      },
      review: { asks: 1, lastAskDay: 19_900, lastLossSeconds: 8000 },
    };
  };
  const raw = (s: GameState = played()) => JSON.parse(serializeSave(s));
  const daily = (fields: object, s = played()) => load({ ...raw(s), daily: { ...raw(s).daily, ...fields } }).daily;
  const streak = (fields: object) => daily({ streak: { ...raw().daily.streak, ...fields } }).streak;

  it("round-trips the daily and review state exactly", () => {
    expect(load(raw())).toEqual(played());
  });

  it("loads v10 and older saves to v11 with an empty day: no streak, no perks, nothing else changed", () => {
    const s = played();
    const { daily: _d, review: _r, ...v10 } = raw(s);
    const loaded = parseSave(JSON.stringify({ ...v10, saveVersion: 10 }), LIVE);
    expect(loaded).toEqual({ ok: true, migratedFrom: 10, state: { ...s, daily: createInitialState(0).daily, review: createInitialState(0).review } });
    expect(createInitialState(0).daily).toMatchObject({ day: null, daysPlayed: 0, streak: { count: 0, best: 0, perks: [], winBack: null } });
  });

  it("reads a version 11 save without returnedSinceGift (written before M7 batch 2) as no return since the last visit gift", () => {
    const { returnedSinceGift: _r, ...old } = raw().daily;
    expect(load({ ...raw(), daily: old }).daily.returnedSinceGift).toBe(false);
  });

  it("refuses a daily or review part with a broken structure", () => {
    const good = raw();
    const bad = [
      { daily: undefined },
      { review: undefined },
      { daily: { ...good.daily, day: "1" } },
      { daily: { ...good.daily, missions: {} } },
      { daily: { ...good.daily, streak: { ...good.daily.streak, perks: [7, "14"] } } },
      { daily: { ...good.daily, streak: { ...good.daily.streak, winBack: 3 } } },
      { daily: { ...good.daily, giftClaimed: 1 } },
      { daily: { ...good.daily, returnedSinceGift: "yes" } },
      { review: { ...good.review, asks: null } },
    ];
    for (const b of bad) expect(parseSave(JSON.stringify({ ...good, ...b }), LIVE).ok, JSON.stringify(b)).toBe(false);
  });

  it("clamps tampered counters and stamps", () => {
    const d = daily({ day: 20_000.7, daysPlayed: -3, visitGifts: 99, lastStreakSeconds: 1e300, lastGiftSeconds: 1e300, visitSeconds: -5 });
    expect(d).toMatchObject({ day: 20_000, daysPlayed: 0, visitGifts: D.gifts.perDay, lastStreakSeconds: 10_000, lastGiftSeconds: 10_000, visitSeconds: 0 });
    // Play that reaches a real visit has made it real.
    expect(daily({ visitSeconds: LIVE.defense.visitSeconds }).visitSeconds).toBeNull();
    expect(daily({ day: null }).giftClaimed).toBe(false);
    const review = load({ ...raw(), review: { asks: 99, lastAskDay: -5.5, lastLossSeconds: 1e300 } }).review;
    expect(review).toEqual({ asks: LIVE.review.maxAsks, lastAskDay: 0, lastLossSeconds: 10_000 });
    expect(load({ ...raw(), review: { asks: -1, lastAskDay: null, lastLossSeconds: null } }).review).toEqual({ asks: 0, lastAskDay: null, lastLossSeconds: null });
  });

  it("keeps only perks of milestone days up to the best streak, once each; the count never above the best", () => {
    expect(streak({ perks: [30, 7, 7, 14, 3, 365, 100] }).perks).toEqual([7, 14, 30]);
    expect(streak({ best: 10, perks: [7, 14, 30] })).toMatchObject({ best: 10, perks: [7] });
    expect(streak({ count: 99, best: 40.5 })).toMatchObject({ count: 40, best: 40 });
    expect(streak({ count: -1, best: -1, perks: [7] })).toMatchObject({ count: 0, best: 0, perks: [], winBack: null });
  });

  it("keeps a win-back only for the stored day", () => {
    expect(streak({ winBack: { count: 31, day: 19_999 } }).winBack).toBeNull();
    expect(streak({ winBack: { count: 0, day: 20_000 } }).winBack).toBeNull();
    expect(streak({ winBack: { count: 500, day: 20_000 } }).winBack).toEqual({ count: 31, day: 20_000 });
    expect(daily({ day: null }).streak.winBack).toBeNull();
  });

  it("drops unknown and repeated missions, keeps at most missionsPerDay, and clamps progress to [0, target]", () => {
    const missions = [
      { id: "taps", progress: 1e9 },
      { id: "nope", progress: 1 },
      { id: "taps", progress: 3 },
      { id: "levels", progress: -4 },
      { id: "turboCard", progress: 0.5 },
      { id: "bonusLevels", progress: 1 },
      { id: 5, progress: 1 },
    ];
    const d = daily({ missions });
    expect(d.missions).toEqual([
      { id: "taps", progress: 200 },
      { id: "levels", progress: 0 },
      { id: "turboCard", progress: 0 },
    ]);
    expect(d.allDonePaid).toBe(false);
    // An edited "all done" counts as paid: it pays nothing.
    const done = daily({ missions: [{ id: "taps", progress: 200 }, { id: "levels", progress: 25 }, { id: "turboCard", progress: 1 }], allDonePaid: false });
    expect(done.allDonePaid).toBe(true);
    expect(daily({ day: null }).missions).toEqual([]);
  });

  it("keeps the daily stamps' distance to game time when a save is rebased", () => {
    const s = { ...played(), elapsedSeconds: LIVE.saveLimits.maxElapsedSeconds + 10_000 };
    const big = { ...s, daily: { ...s.daily, lastStreakSeconds: s.elapsedSeconds - 100, lastGiftSeconds: s.elapsedSeconds - 50 }, review: { ...s.review, lastLossSeconds: s.elapsedSeconds - 10 } };
    const loaded = load(raw(big));
    expect(loaded.elapsedSeconds - loaded.daily.lastStreakSeconds!).toBe(100);
    expect(loaded.elapsedSeconds - loaded.daily.lastGiftSeconds!).toBe(50);
    expect(loaded.elapsedSeconds - loaded.review.lastLossSeconds!).toBe(10);
  });

  it("keeps the daily state through an era change (PRESTIGE_RULES)", () => {
    const s = played();
    const changed = ok(changeEra({ ...s, coins: eraGoalCost(s, LIVE) }, LIVE));
    // An era change is played, so the visit counts as a real one.
    expect(changed.daily).toEqual({ ...s.daily, visitSeconds: null });
    expect(changed.review).toEqual(s.review);
  });
});
