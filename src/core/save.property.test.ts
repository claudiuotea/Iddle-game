/**
 * Property test (M2.md §4 step 7, AC 11-12): random play, including wall-clock changes in every
 * direction, always leaves a state that is sane and survives a save and load.
 */
import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine, type ActionResult } from "./actions";
import { buyDepositCap, collectDeposit } from "./deposit";
import { noteWallClock, returnFromAway } from "./offline";
import { tick } from "./production";
import { createRng, type Rng } from "./rng";
import { parseSave, serializeSave } from "./save";
import { createInitialState, type GameState } from "./state";

vi.mock("../content", () => import("../content/fixture"));

const T = 1_700_000_000_000;
const LINE_IDS = CONTENT.eras[0]!.lines.map((l) => l.id);
const SHOP_IDS = CONTENT.eras[0]!.shop.map((i) => i.id);
const DTS = [0, 1 / 60, 0.25, 1, 30, 3600, 1e5];

function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[rng.int(0, list.length - 1)]!;
}

/** A wall time relative to the last stamp: forward, backward, equal, huge, or anything. */
function wallTime(rng: Rng, s: GameState): number {
  const last = s.wallClock.lastSeenMs ?? T;
  switch (rng.int(0, 6)) {
    case 0: return last;
    case 1: return last + rng.int(1, 59_000);
    case 2: return last + rng.int(60_000, 10 * 86_400_000);
    case 3: return last - rng.int(1, 3 * 86_400_000);
    case 4: return last + 1e13 * rng.next();
    case 5: return rng.next() * 4e12;
    default: return last + 1800_000;
  }
}

/** One random step. */
function step(rng: Rng, s: GameState): GameState {
  const line = pick(rng, LINE_IDS);
  let r: ActionResult | null = null;
  switch (rng.int(0, 11)) {
    case 0: case 1: r = tapLine(s, line); break;
    case 2: r = buyLevels(s, line, pick(rng, [1, 10, 100])); break;
    case 3: r = hireMechanic(s, line); break;
    case 4: r = unlockLine(s, line); break;
    case 5: r = buyShopItem(s, pick(rng, SHOP_IDS)); break;
    case 6: r = collectDeposit(s); break;
    case 7: r = buyDepositCap(s); break;
    case 8: return returnFromAway(s, wallTime(rng, s)).state;
    case 9: return noteWallClock(s, wallTime(rng, s));
    case 10: return rng.int(0, 9) === 0 ? { ...s, wallClock: { ...s.wallClock, lastSeenMs: null } } : tick(s, pick(rng, DTS));
    default: return tick(s, pick(rng, DTS));
  }
  return r.ok ? r.state : s;
}

function checkInvariants(before: GameState, s: GameState): void {
  expect(s.elapsedSeconds).toBeGreaterThanOrEqual(before.elapsedSeconds);
  for (const v of [s.coins, s.deposit.amount, s.stats.coinsEarnedThisRun]) {
    expect(Number.isFinite(v) && v >= 0).toBe(true);
  }
  for (const t of s.recentTapTimes) expect(t).toBeLessThanOrEqual(s.elapsedSeconds);
  // A tap one window after the last accepted tap always succeeds.
  if (s.recentTapTimes.length > 0) {
    const later = { ...s, elapsedSeconds: Math.max(...s.recentTapTimes) + CONTENT.taps.windowSeconds };
    expect(tapLine(later, LINE_IDS[0]!).ok).toBe(true);
  }
}

/** A rich mid-game start so purchases and the deposit get exercised. */
function richStart(seed: number): GameState {
  return { ...createInitialState(seed), coins: 1e7 };
}

function limitStart(seed: number): GameState {
  const { maxCoins, maxLineLevel, maxElapsedSeconds } = CONTENT.saveLimits;
  const base = createInitialState(seed);
  const lines = Object.fromEntries(LINE_IDS.map((id) => [id, { level: maxLineLevel, hasMechanic: true, repairing: true, progress: 0.5, repairsCompleted: 0 }]));
  return {
    ...base,
    coins: maxCoins,
    elapsedSeconds: maxElapsedSeconds,
    lines,
    shopOwned: [...SHOP_IDS],
    stats: { coinsEarnedThisRun: maxCoins, totalTaps: 0 },
    deposit: { amount: maxCoins, filledSeconds: 0, capLevel: CONTENT.deposit.capLevels.length - 1 },
    wallClock: { lastSeenMs: T, firstSeenMs: T },
  };
}

describe("property: random play with clock changes", () => {
  it("keeps the state sane, and every reached state round-trips through a save exactly (AC 11, AC 12)", () => {
    let deposits = 0;
    let collects = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const rng = createRng(seed);
      let s = seed % 2 === 0 ? richStart(seed) : createInitialState(seed);
      s = noteWallClock(s, T);
      for (let i = 0; i < 400; i++) {
        const next = step(rng, s);
        checkInvariants(s, next);
        if (next.deposit.amount > s.deposit.amount) deposits++;
        if (next.deposit.amount === 0 && s.deposit.amount > 0) collects++;
        s = next;
        const ticked = tick(s, pick(rng, DTS));
        expect(parseSave(serializeSave(ticked))).toEqual({ ok: true, state: ticked });
      }
    }
    // The runs really fill and empty the deposit.
    expect(deposits).toBeGreaterThan(10);
    expect(collects).toBeGreaterThan(5);
  });

  it("states at the save limits stay loadable through random play (AC 12)", () => {
    for (const seed of [11, 12, 13]) {
      const rng = createRng(seed);
      let s = limitStart(seed);
      for (let i = 0; i < 200; i++) {
        s = step(rng, s);
        expect(Number.isFinite(s.coins) && s.coins >= 0).toBe(true);
        const loaded = parseSave(serializeSave(tick(s, pick(rng, DTS))));
        expect(loaded.ok).toBe(true);
        if (!loaded.ok) return;
        expect(loaded.state.elapsedSeconds).toBeLessThanOrEqual(CONTENT.saveLimits.maxElapsedSeconds);
        // Keep playing from what was loaded, like the game does after a restart.
        s = loaded.state;
      }
    }
  });
});
