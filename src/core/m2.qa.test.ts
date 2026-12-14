/**
 * QA tests for M2 (offline time and the deposit), written from docs/milestones/M2.md §5 and §7,
 * independent of the implementer's tests. Only reads game code.
 */
import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine } from "./actions";
import { toAnalytics } from "./analytics";
import { buyDepositCap, collectDeposit, depositCapSeconds } from "./deposit";
import type { GameEvent } from "./events";
import { clockNoteDue, noteWallClock, returnFromAway, returnScreenDue } from "./offline";
import { tick, tickWithEvents } from "./production";
import { parseSave, serializeSave } from "./save";
import { PRESTIGE_RULES, SAVE_VERSION, createInitialState, type GameState } from "./state";
import { getDepositView } from "./view";
import { deepFreeze, ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const T = 1_765_000_000_000;
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function b5(at = T): GameState {
  const s = withLineFields(createInitialState(7), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0 });
  return deepFreeze(noteWallClock(s, at));
}
const ret = (s: GameState, ms: number) => returnFromAway(s, ms);

/** Every line maxed with a mechanic, every shop item, coins at the limit. */
function maxedState(at = T): GameState {
  let s = createInitialState(3);
  for (const id of Object.keys(s.lines)) {
    s = withLineFields(s, id, { level: CONTENT.saveLimits.maxLineLevel, hasMechanic: true, repairing: true, progress: 0 });
  }
  s = { ...s, coins: CONTENT.saveLimits.maxCoins, shopOwned: CONTENT.eras[0]!.shop.map((i) => i.id) };
  return noteWallClock(s, at);
}

describe("M2 QA: core acceptance criteria re-derived", () => {
  it("AC1: new game deposit, cap and first return", () => {
    const s = createInitialState(1);
    expect(s.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    expect(s.wallClock).toEqual({ lastSeenMs: null, firstSeenMs: null });
    expect(depositCapSeconds(s)).toBe(7200);
    const r = ret(s, T);
    expect(r.report.mode).toBe("none");
    expect(r.report.clock).toBe("first");
    expect(r.state).toEqual({ ...s, wallClock: { lastSeenMs: T, firstSeenMs: T } });
  });

  it("AC2/AC3: 2 h and 3 h away", () => {
    const s = b5();
    const two = ret(s, T + 2 * HOUR);
    expect(two.state.deposit.amount).toBeCloseTo(48_000, 6);
    expect(two.state.deposit.filledSeconds).toBe(7200);
    expect(two.state.coins).toBe(s.coins);
    expect(two.state.stats.coinsEarnedThisRun).toBe(s.stats.coinsEarnedThisRun);
    const three = ret(s, T + 3 * HOUR);
    expect(three.state.deposit.amount).toBeCloseTo(48_000, 6);
    expect(three.state.elapsedSeconds).toBe(s.elapsedSeconds + 10_800);
    expect(three.report).toMatchObject({ mode: "deposit", creditedSeconds: 7200, awaySeconds: 10_800 });
  });

  it("AC4: cap counts since last collect across absences; collect restarts it", () => {
    let s = b5();
    let r = ret(s, T + 1.5 * HOUR);
    expect(r.report.earned).toBeCloseTo(36_000, 6);
    r = ret(r.state, T + 3 * HOUR);
    expect(r.report.earned).toBeCloseTo(12_000, 6);
    expect(r.state.deposit.amount).toBeCloseTo(48_000, 6);
    r = ret(r.state, T + 4.5 * HOUR);
    expect(r.report.earned).toBe(0);
    expect(r.report.creditedSeconds).toBe(0);
    s = ok(collectDeposit(r.state));
    r = ret(s, T + 6.5 * HOUR);
    expect(r.report.earned).toBeCloseTo(48_000, 6);
  });

  it("AC4 (no free refills): opening the game without collecting does not restart the cap, even with play in between", () => {
    let s = ret(b5(), T + 1 * HOUR).state;
    s = tick(s, 600); // 10 min of online play pays coins, not the deposit
    s = noteWallClock(s, T + 1 * HOUR + 10 * MIN);
    const r = ret(s, T + 5 * HOUR);
    expect(r.report.creditedSeconds).toBe(3600);
    expect(r.state.deposit.filledSeconds).toBe(7200);
  });

  it("AC5: collect, and collect twice in a row (rapid double tap)", () => {
    const s = ret(b5(), T + 2 * HOUR).state;
    const c = collectDeposit(s);
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.state.coins).toBeCloseTo(s.coins + 48_000, 6);
    expect(c.state.stats.coinsEarnedThisRun).toBeCloseTo(s.stats.coinsEarnedThisRun + 48_000, 6);
    expect(c.state.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    const again = collectDeposit(deepFreeze(c.state));
    expect(again).toEqual({ ok: false, reason: "depositEmpty" });
  });

  it("AC6: buy with exactly enough coins, then 4 h away holds 3 h; top level and no coins", () => {
    const s = { ...b5(), coins: 2000 };
    const bought = ok(buyDepositCap(s));
    expect(bought.coins).toBe(0);
    expect(bought.deposit.capLevel).toBe(1);
    expect(depositCapSeconds(bought)).toBe(10_800);
    expect(ret(bought, T + 4 * HOUR).state.deposit.amount).toBeCloseTo(72_000, 6);
    expect(buyDepositCap({ ...s, coins: 1999.999 })).toMatchObject({ ok: false, reason: "notEnoughCoins" });

    let all: GameState = { ...b5(), coins: 1e9 };
    const hours: number[] = [];
    for (let i = 0; i < 5; i++) {
      all = ok(buyDepositCap(all));
      hours.push(depositCapSeconds(all) / 3600);
    }
    expect(hours).toEqual([3, 4, 5, 6, 8]);
    expect(all.coins).toBe(1e9 - (2000 + 20_000 + 100_000 + 500_000 + 2_500_000));
    expect(buyDepositCap(all)).toMatchObject({ ok: false, reason: "maxLevel" });
  });

  it("AC6 + view: a full deposit stops being full after a cap upgrade and fills the extra hour", () => {
    let s = ret({ ...b5(), coins: 2000 }, T + 3 * HOUR).state;
    expect(getDepositView(s).full).toBe(true);
    s = ok(buyDepositCap(s));
    const v = getDepositView(s);
    expect(v.full).toBe(false);
    expect(v.capSeconds).toBe(10_800);
    const r = ret(s, T + 5 * HOUR);
    expect(r.report.creditedSeconds).toBe(3600);
    expect(r.state.deposit.amount).toBeCloseTo(72_000, 6);
    expect(getDepositView(r.state).full).toBe(true);
  });

  it("AC7: manual mid-repair finishes once into the deposit", () => {
    let s = withLineFields(createInitialState(1), "bicycle", { level: 1, hasMechanic: false, repairing: true, progress: 0.5 });
    s = noteWallClock(s, T);
    const r = ret(s, T + 2 * HOUR);
    expect(r.state.deposit.amount).toBe(2);
    expect(r.state.lines.bicycle!.repairing).toBe(false);
    expect(r.state.lines.bicycle!.repairsCompleted).toBe(s.lines.bicycle!.repairsCompleted + 1);
    expect(r.state.coins).toBe(s.coins);
  });

  it("AC8: under 60 s pays coins; exactly 60 s goes to the deposit (threshold edge)", () => {
    const s = b5();
    const short = ret(s, T + 30 * SEC);
    expect(short.report.mode).toBe("short");
    expect(short.state.coins).toBeCloseTo(200, 6);
    expect(short.state.stats.coinsEarnedThisRun).toBeCloseTo(200, 6);
    expect(short.state.deposit).toEqual(s.deposit);
    const justUnder = ret(s, T + 59_999);
    expect(justUnder.report.mode).toBe("short");
    const exact = ret(s, T + 60 * SEC);
    expect(exact.report.mode).toBe("deposit");
    expect(exact.state.coins).toBe(0);
    expect(exact.state.deposit.amount).toBeCloseTo(400, 6);
  });

  it("§7.1: return screen from exactly 30 min; 1-30 min fills the chip only", () => {
    const s = b5();
    expect(returnScreenDue(ret(s, T + 29 * MIN + 59_999).report)).toBe(false);
    expect(returnScreenDue(ret(s, T + 30 * MIN).report)).toBe(true);
    expect(returnScreenDue(ret(s, T + 3 * MIN).report)).toBe(false);
    expect(ret(s, T + 3 * MIN).report.mode).toBe("deposit");
    expect(returnScreenDue(ret(s, T + 30 * SEC).report)).toBe(false);
    // Clock tricks never open the screen
    expect(returnScreenDue(ret(s, T - 2 * HOUR).report)).toBe(false);
    // A forward jump of a year still shows the screen (it is a normal-looking return)
    expect(returnScreenDue(ret(s, T + 365 * DAY).report)).toBe(true);
  });

  it("§7.4: data for the 'missed time' line: away minus credited", () => {
    const r = ret(b5(), T + 3 * HOUR + 40 * MIN).report;
    expect(r.awaySeconds - r.creditedSeconds).toBe(100 * 60);
  });

  it("AC9: clock back earns nothing, keeps stamp; later return credits exactly 30 min", () => {
    const s = b5();
    const back = ret(s, T - HOUR);
    expect(back.report.clock).toBe("backward");
    expect(back.state.coins).toBe(s.coins);
    expect(back.state.deposit).toEqual(s.deposit);
    expect(back.state.elapsedSeconds).toBe(s.elapsedSeconds);
    expect(back.state.wallClock.lastSeenMs).toBe(T);
    expect(clockNoteDue(back.report)).toBe(true);
    const later = ret(back.state, T + 30 * MIN);
    expect(later.report.awaySeconds).toBe(1800);
    expect(later.report.creditedSeconds).toBe(1800);
  });

  it("AC10: forward a year then real time: one cap, 24 h debt, then normal", () => {
    const s = b5();
    const fwd = ret(s, T + 365 * DAY);
    expect(fwd.report.clock).toBe("forwardCapped");
    expect(fwd.state.deposit.amount).toBeCloseTo(48_000, 6);
    expect(fwd.state.elapsedSeconds).toBe(s.elapsedSeconds + 2_592_000);
    const s1 = ok(collectDeposit(fwd.state)); // even after collecting, the debt pauses offline earnings
    const r2 = ret(s1, T + HOUR);
    expect(r2.report.creditedSeconds).toBe(0);
    expect(r2.state.wallClock.lastSeenMs).toBe(T + HOUR + DAY);
    const r3 = ret(r2.state, T + 26 * HOUR);
    expect(r3.report.creditedSeconds).toBe(3600);
    expect(r3.state.deposit.amount).toBeCloseTo(24_000, 6);
  });

  it("AC10 variant: repeated forward/back clock cycles give at most one cap per forward step and never lower game time", () => {
    let s = b5();
    let lastElapsed = s.elapsedSeconds;
    let totalEarned = 0;
    for (let i = 0; i < 10; i++) {
      const f = ret(s, T + 30 * DAY);
      totalEarned += f.report.earned;
      s = f.state.deposit.amount > 0 ? ok(collectDeposit(f.state)) : f.state;
      const b = ret(s, T);
      s = b.state;
      expect(s.elapsedSeconds).toBeGreaterThanOrEqual(lastElapsed);
      lastElapsed = s.elapsedSeconds;
    }
    // Accepted by §7.5: each forward clock change yields at most one cap (the 24 h debt only bites
    // when the player stays at real time). 10 forward steps -> at most 10 caps.
    expect(totalEarned).toBeLessThanOrEqual(10 * 48_000 + 1e-6);
  });

  it("AC11 (sample): after every kind of return a tap 1 s later succeeds; taps are never in the future", () => {
    let s: GameState = withLineFields(createInitialState(2), "bicycle", { level: 5, hasMechanic: false, repairing: false, progress: 0 });
    s = noteWallClock(s, T);
    for (let i = 0; i < 10; i++) s = ok(tapLine(s, "bicycle"));
    for (const when of [T - DAY, T, T + 5 * SEC, T + 2 * HOUR, T + 400 * DAY, T]) {
      s = ret(s, when).state;
      for (const t of s.recentTapTimes) expect(t).toBeLessThanOrEqual(s.elapsedSeconds);
      const later = tick(s, 1);
      expect(tapLine(later, "bicycle").ok).toBe(true);
    }
  });

  it("AC14: loader rejects broken structure and clamps ranges", () => {
    const good = JSON.parse(serializeSave(ret(b5(), T + HOUR).state)) as Record<string, any>;
    const mk = (f: (o: any) => void) => {
      const o = structuredClone(good);
      f(o);
      return JSON.stringify(o);
    };
    expect(parseSave(mk((o) => (o.coins = "abc"))).ok).toBe(false);
    expect(parseSave(mk((o) => (o.coins = 1e309)))).toMatchObject({ ok: false }); // JSON gives Infinity
    expect(parseSave(mk((o) => delete o.deposit)).ok).toBe(false);
    expect(parseSave(mk((o) => (o.saveVersion = 99)))).toMatchObject({ ok: false, reason: "newerVersion" });
    expect(parseSave("{not json").ok).toBe(false);
    expect(() => parseSave("null")).not.toThrow();
    expect(parseSave("null").ok).toBe(false);
    expect(parseSave(mk((o) => (o.wallClock = null))).ok).toBe(false);
    expect(parseSave(mk((o) => (o.wallClock.lastSeenMs = "x"))).ok).toBe(false);

    const load = (f: (o: any) => void) => {
      const r = parseSave(mk(f));
      if (!r.ok) throw new Error(r.error);
      return r.state;
    };
    expect(load((o) => (o.coins = -1)).coins).toBe(0);
    expect(load((o) => (o.coins = 2e300)).coins).toBe(1e300);
    expect(load((o) => (o.lines.bicycle.level = 1e308)).lines.bicycle!.level).toBe(100_000);
    expect(load((o) => (o.lines.bicycle.level = 1.5)).lines.bicycle!.level).toBe(1);
    expect(load((o) => (o.lines.bicycle.progress = 1)).lines.bicycle!.progress).toBe(0);
    expect(load((o) => (o.deposit.capLevel = 99)).deposit.capLevel).toBe(5);
    expect(load((o) => (o.deposit.capLevel = -3)).deposit.capLevel).toBe(0);
    expect(load((o) => (o.deposit.capLevel = 2.7)).deposit.capLevel).toBe(2);
    expect(load((o) => (o.deposit.filledSeconds = 1e9)).deposit.filledSeconds).toBe(7200);
    expect(load((o) => ((o.deposit.filledSeconds = 1e9), (o.deposit.capLevel = 99))).deposit.filledSeconds).toBe(8 * 3600);
    expect(load((o) => (o.deposit.amount = -5)).deposit.amount).toBe(0);
    expect(load((o) => (o.deposit.amount = 5e300)).deposit.amount).toBe(1e300);
    expect(load((o) => (o.wallClock.lastSeenMs = -1)).wallClock.lastSeenMs).toBe(0);
  });

  it("AC14 tamper: lastSeenMs far in the future loads and costs at most 24 h of offline time", () => {
    const o = JSON.parse(serializeSave(b5()));
    o.wallClock.lastSeenMs = 8.64e15;
    const r = parseSave(JSON.stringify(o));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const back = ret(r.state, T);
    expect(back.report.mode).toBe("none");
    expect(back.state.wallClock.lastSeenMs).toBe(T + DAY);
    expect(ret(back.state, T + DAY + 2 * HOUR).report.creditedSeconds).toBe(7200);
  });

  it("AC14 tamper: lastSeenMs 0 (epoch) or firstSeenMs in the future gives one cap and sane analytics", () => {
    const s = { ...b5(), wallClock: { lastSeenMs: 0, firstSeenMs: T + 10 * DAY } };
    const r = ret(s, T);
    expect(r.report.clock).toBe("forwardCapped");
    expect(r.state.deposit.amount).toBeCloseTo(48_000, 6);
    const returned = r.events.find((e) => e.type === "returned") as Extract<GameEvent, { type: "returned" }>;
    expect(returned.daysSinceInstall).toBe(0);
  });

  it("AC15: an M1 (v2) save migrates with deposit and wall clock defaults", () => {
    const v3 = withLineFields(createInitialState(9), "bicycle", { level: 7, hasMechanic: true, repairing: true, progress: 0.25 });
    const v2: Record<string, unknown> = { ...JSON.parse(serializeSave({ ...v3, coins: 1234.5 })), saveVersion: 2 };
    delete v2.deposit;
    delete v2.wallClock;
    const r = parseSave(JSON.stringify(v2));
    expect(r).toMatchObject({ ok: true, migratedFrom: 2 });
    if (!r.ok) return;
    expect(r.state.coins).toBe(1234.5);
    expect(r.state.lines.bicycle).toEqual(v3.lines.bicycle);
    expect(r.state.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    expect(r.state.wallClock).toEqual({ lastSeenMs: null, firstSeenMs: null });
    expect(JSON.parse(serializeSave(r.state)).saveVersion).toBe(10);
    expect(SAVE_VERSION).toBe(10);
    // First boot after the update credits nothing (no stamp yet), as the UI doc §2 says.
    expect(ret(r.state, T).report.mode).toBe("none");
  });

  it("AC16: prestige classification of the M2 fields", () => {
    expect(PRESTIGE_RULES["deposit.capLevel"]).toBe("kept");
    expect(PRESTIGE_RULES["wallClock.lastSeenMs"]).toBe("kept");
    expect(PRESTIGE_RULES["wallClock.firstSeenMs"]).toBe("kept");
    expect(PRESTIGE_RULES["deposit.amount"]).toBe("reset");
    expect(PRESTIGE_RULES["deposit.filledSeconds"]).toBe("reset");
    expect(PRESTIGE_RULES.coins).toBe("reset");
    expect(PRESTIGE_RULES.lines).toBe("reset");
  });

  it("AC17: repairsCompleted earned sums equal the coin change over many random ticks", () => {
    let s = withLineFields(createInitialState(4), "bicycle", { level: 30, hasMechanic: true, repairing: true, progress: 0.3 });
    s = { ...s, coins: 1e6 };
    s = ok(unlockLine(s, "scooter"));
    s = ok(buyLevels(s, "scooter", 10));
    s = ok(hireMechanic(s, "scooter"));
    for (const dt of [0, 0.016, 0.25, 1.49, 7, 100, 3600]) {
      const r = tickWithEvents(s, dt);
      const sum = r.events.filter((e) => e.type === "repairsCompleted").reduce((a, e) => a + (e as { earned: number }).earned, 0);
      expect(sum).toBeCloseTo(r.state.coins - s.coins, 4);
      s = r.state;
    }
  });

  it("AC18: analytics order for the M2 sequence, and clock_anomaly for a 365-day jump", () => {
    let s = noteWallClock({ ...createInitialState(5), coins: 1e6 }, T);
    const events: GameEvent[] = [];
    const push = (r: ReturnType<typeof tapLine>) => {
      if (!r.ok) throw new Error(r.reason);
      events.push(...r.events);
      s = r.state;
    };
    push(tapLine(s, "bicycle"));
    push(unlockLine(s, "scooter"));
    push(buyLevels(s, "bicycle", 4));
    push(hireMechanic(s, "bicycle"));
    const away = ret(s, T + 3 * HOUR);
    events.push(...away.events);
    s = away.state;
    push(collectDeposit(s));
    push(buyDepositCap(s));
    const names = toAnalytics(events, s).map((e) => e.name);
    expect(names).toEqual([
      "first_tap",
      "line_unlocked",
      "mechanic_hired",
      "first_mechanic",
      "session_start",
      "offline_return",
      "deposit_collected",
      "deposit_cap_upgraded",
    ]);
    const all = toAnalytics(events, s);
    expect(all.find((e) => e.name === "offline_return")!.params).toMatchObject({ away_s: 10_800, credited_s: 7200, capped: true });
    expect(all.find((e) => e.name === "deposit_cap_upgraded")!.params).toEqual({ hours: 3 });
    // No personal data / only primitive params
    for (const e of all) for (const v of Object.values(e.params)) expect(["string", "number", "boolean"]).toContain(typeof v);

    const jump = ret(s, T + 365 * DAY);
    expect(toAnalytics(jump.events, jump.state).map((e) => e.name)).toContain("clock_anomaly");
  });
});

describe("M2 QA: edge cases", () => {
  it("many short hide/show cycles pay coins about the same as staying online", () => {
    const s0 = b5();
    let s = s0;
    for (let i = 1; i <= 120; i++) s = ret(s, T + i * 30 * SEC).state; // 120 × 30 s = 1 h
    const online = tick(s0, 3600);
    expect(s.coins).toBeCloseTo(online.coins, 3);
    expect(s.deposit.amount).toBe(0);
  });

  it("splitting a 2 h absence into many 1-minute absences deposits the same as one 2 h absence", () => {
    const one = ret(b5(), T + 2 * HOUR).state.deposit.amount;
    let s = b5();
    for (let i = 1; i <= 120; i++) s = ret(s, T + i * MIN).state;
    expect(s.deposit.amount).toBeCloseTo(one, 3);
    // and it is full: one more minute adds nothing
    expect(ret(s, T + 121 * MIN).report.earned).toBe(0);
  });

  it("returning twice at the same wall time changes nothing the second time", () => {
    const a = ret(b5(), T + 2 * HOUR).state;
    const b = ret(a, T + 2 * HOUR);
    expect(b.report.awaySeconds).toBe(0);
    expect(b.state).toEqual(a);
  });

  it("noteWallClock before a save does not swallow the absence (stamp then return)", () => {
    // The game stamps on hide; the return must measure from that stamp.
    let s = b5();
    s = noteWallClock(s, T + 10 * MIN);
    const r = ret(s, T + 50 * MIN);
    expect(r.report.awaySeconds).toBe(2400);
  });

  it("a fully maxed state away 30 days at the coin limit stays finite and saveable, and collect stays finite", () => {
    const s = maxedState();
    const r = ret(s, T + 30 * DAY);
    expect(Number.isFinite(r.state.deposit.amount)).toBe(true);
    expect(() => serializeSave(r.state)).not.toThrow();
    const c = collectDeposit(r.state);
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(Number.isFinite(c.state.coins)).toBe(true);
    expect(() => serializeSave(c.state)).not.toThrow();
    // and it still loads
    expect(parseSave(serializeSave(c.state)).ok).toBe(true);
  });

  it("a deposit at the coin limit keeps filling across absences without becoming Infinity", () => {
    let s: GameState = { ...maxedState(), deposit: { amount: 1e300, filledSeconds: 0, capLevel: 5 } };
    for (let i = 1; i <= 5; i++) s = ret(s, T + i * 9 * HOUR).state;
    expect(Number.isFinite(s.deposit.amount)).toBe(true);
    expect(() => serializeSave(s)).not.toThrow();
  });

  it("save/load round trip after returns, collects and cap buys is exact", () => {
    let s: GameState = { ...b5(), coins: 30_000 };
    s = ok(buyDepositCap(s));
    s = ret(s, T + 1 * HOUR + 123).state;
    s = ret(s, T + 2 * HOUR + 7).state;
    s = ok(buyDepositCap(s));
    s = ret(s, T + 5 * HOUR).state;
    const r = parseSave(serializeSave(s));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state).toEqual(s);
    s = ok(collectDeposit(s));
    const r2 = parseSave(serializeSave(s));
    if (r2.ok) expect(r2.state).toEqual(s);
    else throw new Error(r2.error);
  });

  it("an empty deposit (no mechanic, nothing in progress) never uses up the cap", () => {
    let s = noteWallClock(createInitialState(1), T);
    s = ret(s, T + 5 * HOUR).state;
    expect(s.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    s = withLineFields(s, "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0 });
    const r = ret(s, T + 7 * HOUR);
    expect(r.report.creditedSeconds).toBe(7200);
  });

  it("returnFromAway does not mutate its input and rejects a non-finite wall time", () => {
    const s = b5();
    expect(() => returnFromAway(s, T + HOUR)).not.toThrow();
    expect(() => returnFromAway(s, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("getDepositView: canUpgrade with exactly enough coins, not with a cent less; none at max", () => {
    const s = b5();
    expect(getDepositView({ ...s, coins: 2000 }).canUpgrade).toBe(true);
    expect(getDepositView({ ...s, coins: 1999.99 }).canUpgrade).toBe(false);
    const top = { ...s, coins: 1e12, deposit: { ...s.deposit, capLevel: 5 } };
    expect(getDepositView(top)).toMatchObject({ canUpgrade: false, nextCapHours: null, nextCapCost: null });
  });

  it("buying shop items between leaving and returning is not possible to exploit: offline uses the state at return time", () => {
    // Informational: production while away uses modifiers present when returnFromAway runs.
    // If a player could buy a pay item after the deposit is credited, it must not change the deposit.
    let s: GameState = { ...b5(), coins: 1000 };
    const r = ret(s, T + HOUR).state;
    s = ok(buyShopItem(r, "proWrench"));
    expect(s.deposit.amount).toBe(r.deposit.amount);
  });
});
