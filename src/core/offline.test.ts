import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { tapLine } from "./actions";
import { buyDepositCap, collectDeposit, depositCapSeconds } from "./deposit";
import { acceptWallClock, clockNoteDue, creditAway, noteWallClock, returnFromAway, returnScreenDue } from "./offline";
import { createRng } from "./rng";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const T = 1_700_000_000_000;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ret = (s: GameState, ms: number) => returnFromAway(s, ms).state;

/** Bicycle level 5 with a mechanic, progress 0: $10 per 1.5 s. Stamped at T. */
function b5(): GameState {
  const s = withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0 });
  return deepFreeze(noteWallClock(s, T));
}

describe("acceptWallClock", () => {
  it("covers first stamp, forward, equal, backward and capped clocks", () => {
    expect(acceptWallClock(null, T)).toEqual({ awaySeconds: 0, clock: "first", rawDeltaSeconds: null, lastSeenMs: T });
    expect(acceptWallClock(T, T)).toEqual({ awaySeconds: 0, clock: "ok", rawDeltaSeconds: 0, lastSeenMs: T });
    expect(acceptWallClock(T, T + 90_000)).toEqual({ awaySeconds: 90, clock: "ok", rawDeltaSeconds: 90, lastSeenMs: T + 90_000 });
    expect(acceptWallClock(T, T - HOUR)).toEqual({ awaySeconds: 0, clock: "backward", rawDeltaSeconds: -3600, lastSeenMs: T });
    expect(acceptWallClock(T, T - 2 * DAY)).toMatchObject({ clock: "backward", lastSeenMs: T - DAY });
    expect(acceptWallClock(T, T + 40 * DAY)).toMatchObject({ awaySeconds: 2_592_000, clock: "forwardCapped", lastSeenMs: T + 40 * DAY });
    expect(() => acceptWallClock(T, Number.NaN)).toThrow(RangeError);
  });
});

describe("returnFromAway", () => {
  it("first return on a new game only stamps the wall clock (AC 1)", () => {
    const s = deepFreeze(createInitialState(1));
    const { state, report } = returnFromAway(s, T);
    expect(report).toEqual({ mode: "none", awaySeconds: 0, creditedSeconds: 0, notStoredSeconds: 0, earned: 0, clock: "first", rawDeltaSeconds: null, raidIds: [], raidRestEnded: false });
    expect(state).toEqual({ ...s, wallClock: { lastSeenMs: T, firstSeenMs: T } });
    expect(depositCapSeconds(s)).toBe(7200);
  });

  it("2 h away fills the deposit, not coins; game time moves (AC 2)", () => {
    const s = b5();
    const { state, report } = returnFromAway(s, T + 2 * HOUR);
    expect(state.deposit).toEqual({ amount: 48_000, filledSeconds: 7200, capLevel: 0 });
    expect(state.coins).toBe(s.coins);
    expect(state.stats).toEqual(s.stats);
    expect(state.elapsedSeconds).toBe(s.elapsedSeconds + 7200);
    expect(report).toEqual({ mode: "deposit", awaySeconds: 7200, creditedSeconds: 7200, notStoredSeconds: 0, earned: 48_000, clock: "ok", rawDeltaSeconds: 7200, raidIds: [], raidRestEnded: false });
    expect(state.wallClock).toEqual({ lastSeenMs: T + 2 * HOUR, firstSeenMs: T });
  });

  it("3 h away is capped at 2 h of production, game time gets all 3 h (AC 3)", () => {
    const s = b5();
    const { state, report } = returnFromAway(s, T + 3 * HOUR);
    expect(state.deposit.amount).toBe(48_000);
    expect(state.elapsedSeconds).toBe(10_800);
    expect(report).toMatchObject({ awaySeconds: 10_800, creditedSeconds: 7200, notStoredSeconds: 3600 });
  });

  it("the cap counts fill time since the last collect, across absences (AC 4)", () => {
    let s = ret(b5(), T + 1.5 * HOUR);
    expect(s.deposit.amount).toBe(36_000);
    s = ret(s, T + 3 * HOUR);
    expect(s.deposit).toMatchObject({ amount: 48_000, filledSeconds: 7200 });
    const third = returnFromAway(s, T + 5 * HOUR);
    expect(third.state.deposit.amount).toBe(48_000);
    expect(third.report).toMatchObject({ mode: "deposit", creditedSeconds: 0, earned: 0 });
    s = ok(collectDeposit(third.state));
    s = ret(s, T + 7 * HOUR);
    expect(s.deposit.amount).toBe(48_000);
  });

  it("a bigger cap holds more (AC 6)", () => {
    const s = ok(buyDepositCap({ ...b5(), coins: 2000 }));
    expect(s.coins).toBe(0);
    expect(depositCapSeconds(s)).toBe(10_800);
    expect(ret(s, T + 4 * HOUR).deposit.amount).toBe(72_000);
  });

  it("a manual repair in progress finishes once into the deposit (AC 7)", () => {
    const s = deepFreeze(noteWallClock(withLineFields(createInitialState(1), "bicycle", { level: 1, repairing: true, progress: 0.5 }), T));
    const { state, events } = returnFromAway(s, T + 2 * HOUR);
    expect(state.deposit.amount).toBe(2);
    expect(state.lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 1 });
    expect(state.coins).toBe(0);
    expect(events).toContainEqual({ type: "repairsCompleted", lineId: "bicycle", count: 1, earned: 2, via: "away" });
  });

  it("a full deposit runs no production: a manual repair waits for the return", () => {
    const base = withLineFields(createInitialState(1), "bicycle", { level: 1, repairing: true, progress: 0.5 });
    const s = noteWallClock({ ...base, deposit: { amount: 5, filledSeconds: 7200, capLevel: 0 } }, T);
    const { state, report } = returnFromAway(s, T + HOUR);
    expect(report.creditedSeconds).toBe(0);
    expect(state.lines.bicycle).toMatchObject({ repairing: true, progress: 0.5 });
    expect(state.elapsedSeconds).toBe(3600);
  });

  it("an absence that earned nothing does not use up the cap", () => {
    const s = noteWallClock(createInitialState(1), T);
    const { state, report } = returnFromAway(s, T + HOUR);
    expect(report).toMatchObject({ mode: "deposit", creditedSeconds: 3600, earned: 0 });
    expect(state.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
  });

  it("under a minute away pays coins like online play (AC 8)", () => {
    const s = b5();
    const { state, report, events } = returnFromAway(s, T + 30_000);
    expect(state.coins).toBe(200);
    expect(state.stats.coinsEarnedThisRun).toBe(200);
    expect(state.deposit).toEqual(s.deposit);
    expect(state.elapsedSeconds).toBe(30);
    expect(report).toMatchObject({ mode: "short", awaySeconds: 30, creditedSeconds: 0, notStoredSeconds: 0, earned: 200 });
    expect(events).toContainEqual({ type: "repairsCompleted", lineId: "bicycle", count: 20, earned: 200, via: "away" });
    // Exactly the minimum goes to the deposit.
    expect(returnFromAway(s, T + MIN).report.mode).toBe("deposit");
  });

  it("a clock that went back earns nothing and keeps the stamp (AC 9)", () => {
    const s = b5();
    const back = returnFromAway(s, T - HOUR);
    expect(back.report).toMatchObject({ mode: "none", clock: "backward", awaySeconds: 0, rawDeltaSeconds: -3600 });
    expect(back.state.coins).toBe(s.coins);
    expect(back.state.deposit).toEqual(s.deposit);
    expect(back.state.elapsedSeconds).toBe(s.elapsedSeconds);
    expect(back.state.wallClock.lastSeenMs).toBe(T);
    const next = returnFromAway(back.state, T + 30 * MIN);
    expect(next.report).toMatchObject({ awaySeconds: 1800, creditedSeconds: 1800, clock: "ok" });
  });

  it("a forward jump earns at most one cap, then offline pauses up to 24 h (AC 10)", () => {
    const s = b5();
    const jump = returnFromAway(s, T + 365 * DAY);
    expect(jump.state.deposit.amount).toBe(48_000);
    expect(jump.state.elapsedSeconds).toBe(2_592_000);
    expect(jump.report.clock).toBe("forwardCapped");
    const back = returnFromAway(jump.state, T + HOUR);
    expect(back.report).toMatchObject({ creditedSeconds: 0, clock: "backward" });
    expect(back.state.wallClock.lastSeenMs).toBe(T + HOUR + DAY);
    const collected = ok(collectDeposit(back.state));
    const later = returnFromAway(collected, T + 26 * HOUR);
    expect(later.report).toMatchObject({ clock: "ok", awaySeconds: 3600, creditedSeconds: 3600 });
  });

  it("game time never goes back and a tap 1 s later works after any return (AC 11)", () => {
    let s = ok(tapLine(b5(), "bicycle"));
    for (const ms of [T - DAY, T, T + 1, T + HOUR, T - 1e15, T + 1e15, 0, T + 2e15]) {
      const before = s.elapsedSeconds;
      s = ret(s, ms);
      expect(s.elapsedSeconds).toBeGreaterThanOrEqual(before);
      for (const t of s.recentTapTimes) expect(t).toBeLessThanOrEqual(s.elapsedSeconds);
    }
    s = { ...s, elapsedSeconds: s.elapsedSeconds + 1 };
    expect(tapLine(s, "bicycle").ok).toBe(true);
  });

  it("emits a returned event with days since install", () => {
    const s = b5();
    const { events, report } = returnFromAway(s, T + 3 * DAY + HOUR);
    expect(events[0]).toEqual({ type: "returned", report, daysSinceInstall: 3 });
    expect(returnFromAway(createInitialState(1), T).events).toEqual([
      { type: "returned", report: expect.objectContaining({ clock: "first" }), daysSinceInstall: 0 },
    ]);
  });

  it("uses the thresholds from the content passed in", () => {
    const content = structuredClone(CONTENT);
    content.offline.minAwaySeconds = 10;
    content.offline.maxAwaySeconds = 100;
    const s = b5();
    expect(returnFromAway(s, T + 20_000, content).report.mode).toBe("deposit");
    expect(returnFromAway(s, T + 200_000, content).report).toMatchObject({ clock: "forwardCapped", awaySeconds: 100 });
  });
});

describe("creditAway", () => {
  /** Everything a credit changes, with amounts compared relatively. */
  function expectSame(a: GameState, b: GameState): void {
    expect(Math.abs(a.deposit.amount - b.deposit.amount)).toBeLessThanOrEqual(1e-9 * Math.max(1, b.deposit.amount));
    expect(a.deposit.filledSeconds).toBeCloseTo(b.deposit.filledSeconds, 6);
    expect(a.elapsedSeconds).toBeCloseTo(b.elapsedSeconds, 6);
    expect(a.coins).toBe(b.coins);
    for (const id of Object.keys(b.lines)) {
      expect(a.lines[id]!.repairsCompleted).toBe(b.lines[id]!.repairsCompleted);
      expect(a.lines[id]!.repairing).toBe(b.lines[id]!.repairing);
      expect(a.lines[id]!.progress).toBeCloseTo(b.lines[id]!.progress, 6);
    }
  }

  const states: Record<string, GameState> = {
    "one mechanic": b5(),
    "no mechanic": createInitialState(1),
    "a manual repair running": withLineFields(createInitialState(1), "bicycle", { repairing: true, progress: 0.25 }),
    "a mechanic and a slower manual repair": withLineFields(b5(), "motorbike", { level: 3, repairing: true, progress: 0.1 }),
    "a partly filled deposit": { ...b5(), deposit: { amount: 777, filledSeconds: 5000, capLevel: 1 } },
  };

  for (const [name, s] of Object.entries(states)) {
    it(`crediting a then b equals a + b, also across the cap: ${name} (M3 AC 8)`, () => {
      const rng = createRng(8);
      const pairs = Array.from({ length: 300 }, () => [10 ** (rng.next() * 5.5 - 1), 10 ** (rng.next() * 5.5 - 1)] as const);
      for (const [a, b] of [...pairs, [0, 3600], [3600, 0], [0.5, 9000], [7200, 7200]] as const) {
        const first = creditAway(deepFreeze(s), a);
        const second = creditAway(first.state, b);
        const whole = creditAway(s, a + b);
        expectSame(second.state, whole.state);
        // Credited time without earnings is never kept, so it can't add up.
        if (whole.earned > 0) expect(first.creditedSeconds + second.creditedSeconds).toBeCloseTo(whole.creditedSeconds, 6);
      }
    });
  }

  it("an emptied deposit at the cap fills again from the next credit (M2 rule)", () => {
    const emptied: GameState = { ...b5(), deposit: { amount: 0, filledSeconds: 7200, capLevel: 0 } };
    const next = creditAway(emptied, 3600).state;
    expect(next.deposit).toMatchObject({ amount: 0, filledSeconds: 0 });
    expect(creditAway(next, 3600).earned).toBe(24_000);
  });

  it("is what returnFromAway does with the accepted time", () => {
    const back = returnFromAway(b5(), T + 3 * HOUR);
    const credit = creditAway(b5(), 10_800);
    // A return to the deposit is also a new visit for the day (daily.ts).
    expect(back.state).toEqual({ ...credit.state, wallClock: back.state.wallClock, daily: { ...credit.state.daily, visitSeconds: 0, returnedSinceGift: true } });
    expect(back.report).toMatchObject({ creditedSeconds: credit.creditedSeconds, earned: credit.earned });
  });
});

describe("noteWallClock", () => {
  it("stamps without crediting time, and follows the clock rules", () => {
    const s = b5();
    expect(s.wallClock).toEqual({ lastSeenMs: T, firstSeenMs: T });
    const later = noteWallClock(s, T + HOUR);
    expect(later).toEqual({ ...s, wallClock: { lastSeenMs: T + HOUR, firstSeenMs: T } });
    expect(noteWallClock(s, T - HOUR).wallClock.lastSeenMs).toBe(T);
    expect(noteWallClock(s, T - 3 * DAY).wallClock.lastSeenMs).toBe(T - 2 * DAY);
  });
});

describe("return feedback rules", () => {
  it("the return screen is due from 30 minutes away into the deposit (decision §7.1)", () => {
    const s = b5();
    expect(returnScreenDue(returnFromAway(s, T + 30 * MIN).report)).toBe(true);
    expect(returnScreenDue(returnFromAway(s, T + 29 * MIN).report)).toBe(false);
    expect(returnScreenDue(returnFromAway(s, T + 30_000).report)).toBe(false);
    expect(returnScreenDue(returnFromAway(s, T - DAY).report)).toBe(false);
  });

  it("the clock note is due only for a backward clock of at least a minute", () => {
    const s = b5();
    expect(clockNoteDue(returnFromAway(s, T - HOUR).report)).toBe(true);
    expect(clockNoteDue(returnFromAway(s, T - 5000).report)).toBe(false);
    expect(clockNoteDue(returnFromAway(s, T + 365 * DAY).report)).toBe(false);
  });
});
