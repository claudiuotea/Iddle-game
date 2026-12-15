import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { getCapsule } from "./capsule";
import { toAnalytics } from "./analytics";
import { creditAwayWithRaids, getDefense, markRaidNewsSeen, raidNewsDue, repairCost, repairLine } from "./defense";
import { collectDeposit } from "./deposit";
import { changeEra } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { getHelp } from "./help";
import { normalState } from "./modifiers";
import { creditAway, noteWallClock, returnFromAway } from "./offline";
import { roundPrice } from "./price";
import { lineStats, playIncomePerSecond, tick } from "./production";
import { getRaids, getRevenge, lootFactor, openSafe, revengeOpen, startRaid, startRevenge, stopRaid } from "./raid";
import { parseSave, serializeSave } from "./save";
import { createRng } from "./rng";
import { currentEra, type GameState, type RaidLogEntry } from "./state";
import { deepFreeze, ok } from "./testing";
import { getTurbo } from "./turbo";
import { getGarageView } from "./view";

const D = CONTENT.defense;

/** An era with its first two lines automated (seed fixed). */
function inEra(era: string, fields: Partial<GameState> = {}): GameState {
  const s = startState(1, typicalStart(era, CONTENT), CONTENT);
  const lines = Object.fromEntries(
    currentEra(s).lines.map((l, i) => [l.id, i < 2 ? { ...s.lines[l.id]!, level: 40, hasMechanic: true, repairing: true } : s.lines[l.id]!]),
  );
  return { ...s, lines, energy: { amount: 30, refillSeconds: 0 }, ...fields };
}
const launchPad = (fields: Partial<GameState> = {}) => inEra("launchPad", fields);
const damaged = (s: GameState, lineId = currentEra(s).lines[0]!.id): GameState => ({ ...s, defense: { ...s.defense, damagedLineId: lineId } });

describe("damage and repair (M6b §3.4, AC 8)", () => {
  it("a damaged line pays half in play and away; the other lines don't change", () => {
    const s = launchPad();
    const [first, second] = currentEra(s).lines.map((l) => l.id);
    const hurt = damaged(s, first);
    expect(lineStats(hurt, first!).payPerRepair).toBeCloseTo(lineStats(s, first!).payPerRepair * D.damagedPay, 9);
    expect(lineStats(hurt, second!).payPerRepair).toBe(lineStats(s, second!).payPerRepair);
    const income = (x: GameState) => tick(x, 600).coins - x.coins;
    const away = (x: GameState) => creditAway(x, 3600).earned;
    const firstShare = lineStats(s, first!).incomePerSecond / (lineStats(s, first!).incomePerSecond + lineStats(s, second!).incomePerSecond);
    expect(income(hurt) / income(s)).toBeCloseTo(1 - firstShare * (1 - D.damagedPay), 2);
    expect(away(hurt) / away(s)).toBeCloseTo(1 - firstShare * (1 - D.damagedPay), 2);
    expect(away(hurt)).toBeLessThan(away(s));
  });

  it("rewards and the repair price ignore damage: raid loot, capsule, coin bag, sale, rush order", () => {
    for (const era of ["launchPad", "orbit"]) {
      const s = inEra(era, { help: { stuckSeconds: 1e6, pauseSeconds: 0, order: null } });
      const hurt = damaged(s);
      expect(ok(startRaid(hurt, "safe")).raid!.unit, era).toBe(ok(startRaid(s, "safe")).raid!.unit);
      expect(getCapsule(hurt).flights, era).toEqual(getCapsule(s).flights);
      expect(getTurbo(hurt).bag, era).toEqual(getTurbo(s).bag);
      expect(getTurbo(hurt).sale.maxSaving, era).toBe(getTurbo(s).sale.maxSaving);
      expect(getHelp(hurt), era).toEqual(getHelp(s));
      expect(getHelp(s).kind, era).toBe("offer");
      expect(repairCost(hurt), era).toBe(repairCost(s));
    }
  });

  it("normalState has no boost and no damage", () => {
    const s = damaged(launchPad({ turbo: { ...launchPad().turbo, boostSeconds: 50 } }));
    expect(normalState(s).turbo.boostSeconds).toBe(0);
    expect(normalState(s).defense.damagedLineId).toBeNull();
    const plain = launchPad();
    expect(normalState(plain)).toBe(plain);
  });

  it("costs 15 minutes of normal income, rounded like every price", () => {
    const s = damaged(launchPad());
    expect(repairCost(s)).toBe(roundPrice(playIncomePerSecond(launchPad()) * D.repairIncomeSeconds));
    expect(D.repairIncomeSeconds).toBe(900);
  });

  it("repairLine pays and clears the damage, or says why it can't", () => {
    const s = deepFreeze(damaged(launchPad({ coins: 0 })));
    const lineId = s.defense.damagedLineId!;
    const cost = repairCost(s);
    expect(cost).toBeGreaterThan(0);
    expect(repairLine(launchPad())).toEqual({ ok: false, reason: "nothingDamaged" });
    expect(repairLine({ ...s, coins: cost * 0.99 })).toEqual({ ok: false, reason: "notEnoughCoins" });
    const r = repairLine({ ...s, coins: cost * 3 });
    expect(r).toEqual({ ok: true, state: { ...s, coins: cost * 3 - cost, defense: { ...s.defense, damagedLineId: null } }, events: [{ type: "lineRepaired", lineId, cost }] });
  });

  it("an era change ends the damage", () => {
    const s = damaged(launchPad({ coins: currentEra(launchPad()).goal.cost }));
    expect(ok(changeEra(s)).defense.damagedLineId).toBeNull();
  });
});

const HOUR = 3600;
const MIN = 60;
const T0 = 1_700_000_000_000;
const withShields = (s: GameState, shields: number): GameState => ({ ...s, defense: { ...s.defense, shields } });
/** A real visit without a collect (a minute of play): the next return starts a new absence. */
const visit = (s: GameState): GameState => tick(s, D.visitSeconds);
/** The deposit as if nobody raided. */
const NO_RAIDS = { ...CONTENT, defense: { ...D, maxRaidsPerWindow: 0 } };

/** Plays a list of absences (seconds), with `play` seconds of play between them, through returnFromAway. */
function absences(start: GameState, list: readonly number[], play = 60): { state: GameState; raids: RaidLogEntry[]; perAbsence: RaidLogEntry["outcome"][][] } {
  let s = noteWallClock(start, T0);
  let wall = T0;
  const perAbsence: RaidLogEntry["outcome"][][] = [];
  for (const seconds of list) {
    wall += seconds * 1000;
    const back = returnFromAway(s, wall);
    s = back.state;
    perAbsence.push(back.report.raidIds.map((id) => s.defense.log.find((e) => e.id === id)?.outcome ?? "stolen"));
    s = noteWallClock(tick(s, play), (wall += play * 1000));
  }
  return { state: s, raids: s.defense.log, perAbsence };
}

describe("raids on the player while away (M6b §3.3)", () => {
  it("never come before the Launch Pad, whatever the absence (AC 1)", () => {
    for (const era of ["garage", "workshop", "factory"]) {
      const s = inEra(era);
      const away = creditAwayWithRaids(s, 30 * 24 * HOUR);
      expect(away.raidIds, era).toEqual([]);
      expect(away.state, era).toEqual(creditAway(s, 30 * 24 * HOUR).state);
      expect(s.defense.shields, era).toBe(0);
    }
  });

  it("come once the counted time reaches 2 h, after 30 min of grace: 2 h 29 min none, 2 h 31 min one at 2 h 30 min (AC 3)", () => {
    const s = withShields(launchPad(), 0);
    const short = creditAwayWithRaids(s, 2 * HOUR + 29 * MIN);
    expect(short.raidIds).toEqual([]);
    expect(short.state.defense.countedSeconds).toBe(HOUR + 59 * MIN);
    const long = creditAwayWithRaids(s, 2 * HOUR + 31 * MIN);
    expect(long.raidIds).toEqual([1]);
    expect(long.state.defense.log).toHaveLength(1);
    expect(long.state.defense.log[0]!.atSeconds).toBeCloseTo(s.elapsedSeconds + 2 * HOUR + 30 * MIN, 6);
    // Under 30 min nothing counts; a counter that is nearly full brings the raid right after the grace.
    expect(creditAwayWithRaids(s, 29 * MIN).state.defense.countedSeconds).toBe(0);
    const nearly = { ...s, defense: { ...s.defense, countedSeconds: 2 * HOUR - 60 } };
    expect(creditAwayWithRaids(nearly, 30 * MIN + 59).raidIds).toEqual([]);
    expect(creditAwayWithRaids(nearly, 30 * MIN + 61).raidIds).toEqual([1]);
  });

  it("count short absences like one long one: 4 × 1 h with play between is 1 raid, like 2.5 h (AC 4)", () => {
    const s = withShields(launchPad(), 0);
    const four = absences(s, [HOUR, HOUR, HOUR, HOUR]);
    const one = absences(s, [2.5 * HOUR]);
    expect(four.raids).toHaveLength(1);
    expect(one.raids).toHaveLength(1);
    expect(four.perAbsence.map((r) => r.length)).toEqual([0, 0, 0, 1]);
    // Coming back within 30 minutes is never raided.
    expect(absences(s, Array.from({ length: 48 }, () => 29 * MIN)).raids).toEqual([]);
  });

  it("never more than 3 raids in any 24 h of game time, nor 3 in one absence, shields included, for random absences (AC 4, 5)", () => {
    expect([D.maxRaidsPerWindow, D.maxRaidsPerAbsence]).toEqual([3, 3]);
    const rng = createRng(11);
    for (let run = 0; run < 60; run++) {
      const list = Array.from({ length: 40 }, () => (rng.next() < 0.5 ? rng.int(1, 120) * MIN : rng.int(2, 30) * HOUR));
      const { raids, perAbsence } = absences(withShields(launchPad(), rng.int(0, 3)), list, rng.int(10, 3000));
      const all = absences(withShields(launchPad(), 0), list, 60).state;
      for (const log of [raids, all.defense.log]) {
        for (const e of log) {
          const inDay = log.filter((x) => x.atSeconds > e.atSeconds - D.windowSeconds && x.atSeconds <= e.atSeconds);
          expect(inDay.length).toBeLessThanOrEqual(D.maxRaidsPerWindow);
        }
      }
      for (const outcomes of perAbsence) expect(outcomes.length).toBeLessThanOrEqual(D.maxRaidsPerAbsence);
    }
  });

  it("a long absence brings up to 3 raids, each after 2 h of counted time; the day's limit holds the next ones back (AC 5)", () => {
    const s = withShields(launchPad(), 0);
    const after = (log: readonly RaidLogEntry[]) => log.map((e) => e.atSeconds - s.elapsedSeconds).reverse();
    // Without shields: three thefts, at 2.5 h, 4.5 h and 6.5 h, then nothing more in this absence.
    const robbed = creditAwayWithRaids(s, 30 * HOUR);
    expect(robbed.raidIds).toEqual([1, 2, 3]);
    expect(robbed.state.defense.log.map((e) => e.outcome)).toEqual(["stolen", "stolen", "stolen"]);
    expect(after(robbed.state.defense.log)).toEqual([2.5 * HOUR, 4.5 * HOUR, 6.5 * HOUR]);
    expect(robbed.state.defense.countedSeconds).toBe(D.raidEverySeconds);
    // Shields count among the 3: one shield blocks the first, the other two steal.
    const one = creditAwayWithRaids(withShields(s, 1), 30 * HOUR).state.defense.log;
    expect(one.map((e) => e.outcome).reverse()).toEqual(["blocked", "stolen", "stolen"]);
    expect(creditAwayWithRaids(withShields(s, 3), 30 * HOUR).state.defense.log.map((e) => e.outcome)).toEqual(["blocked", "blocked", "blocked"]);
    // Two raids in a 5 h absence; the next absence brings only one more within the same day, then waits for the window.
    const first = visit(creditAwayWithRaids(s, 5 * HOUR).state);
    expect(first.defense.log).toHaveLength(2);
    const next = creditAwayWithRaids(first, 20 * HOUR);
    expect(next.raidIds).toHaveLength(1);
    expect(next.state.defense.countedSeconds).toBe(D.raidEverySeconds);
    // Once the first raid leaves the window, the next raid comes at once (its counter is full).
    const later = creditAwayWithRaids(visit(next.state), 10 * HOUR).state.defense.log;
    const firstLater = later.find((e) => e.id === next.state.defense.nextLogId)!;
    expect(firstLater.atSeconds).toBeCloseTo(s.elapsedSeconds + 2.5 * HOUR + D.windowSeconds, 6);
  });

  it("a shield blocks: one shield less, deposit and lines as without the raid, a blocked entry (AC 6)", () => {
    const s = withShields(launchPad(), 2);
    const away = creditAwayWithRaids(s, 3 * HOUR);
    const plain = creditAway(s, 3 * HOUR).state;
    expect(away.state.defense.shields).toBe(1);
    expect(away.state.deposit).toEqual(plain.deposit);
    expect(away.state.lines).toEqual(plain.lines);
    expect(away.state.defense.damagedLineId).toBeNull();
    expect(away.state.defense.log).toEqual([{ id: 1, raiderId: expect.any(String), atSeconds: s.elapsedSeconds + 2.5 * HOUR, outcome: "blocked", stolen: 0, damagedLineId: null, revenged: false, seen: false }]);
    expect(away.events).toEqual([{ type: "raided", entryId: 1, raiderId: away.state.defense.log[0]!.raiderId, outcome: "blocked", stolen: 0, damagedLineId: null, shieldsLeft: 1 }]);
  });

  it("a lone theft takes the absence's cap (20-30%) of the deposit at that moment, keeps its filled time, damages a line, and is the same every time (AC 7, 8)", () => {
    const shares: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const s = withShields({ ...launchPad(), rngState: seed }, 0);
      const before = creditAway(s, 2.5 * HOUR).state.deposit;
      const away = creditAwayWithRaids(s, 2.5 * HOUR);
      const entry = away.state.defense.log[0]!;
      expect(entry.outcome).toBe("stolen");
      expect(away.state.deposit.amount).toBeCloseTo(before.amount - entry.stolen, 6);
      expect(away.state.deposit.filledSeconds).toBe(before.filledSeconds);
      shares.push(entry.stolen / before.amount);
      // The damaged line is one with a mechanic, and it is the state's damaged line.
      expect(away.state.defense.damagedLineId).toBe(entry.damagedLineId);
      expect(s.lines[entry.damagedLineId!]!.hasMechanic).toBe(true);
      expect(creditAwayWithRaids(s, 2.5 * HOUR)).toEqual(away);
      expect(away.state.rngState).not.toBe(s.rngState);
    }
    // The theft's own 30-50% draw is at least the cap's 20-30%, so a lone theft takes exactly the cap.
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(D.absenceTheftCap[0] - 1e-12);
    expect(Math.max(...shares)).toBeLessThanOrEqual(D.absenceTheftCap[1] + 1e-12);
    expect(new Set(shares).size).toBeGreaterThan(30);
    // With a cap above it, the theft's own draw shows: 30-50%.
    const loose = { ...CONTENT, defense: { ...D, absenceTheftCap: [0.9, 0.95] as const } };
    const own = Array.from({ length: 40 }, (_, i) => {
      const s = withShields({ ...launchPad(), rngState: i + 1 }, 0);
      const before = creditAway(s, 2.5 * HOUR).state.deposit.amount;
      return creditAwayWithRaids(s, 2.5 * HOUR, loose).state.defense.log[0]!.stolen / before;
    });
    expect(Math.min(...own)).toBeGreaterThanOrEqual(D.stealShare[0] - 1e-12);
    expect(Math.max(...own)).toBeLessThanOrEqual(D.stealShare[1] + 1e-12);
  });

  it("a theft's damage starts at the return: the rest of the absence earns the full rate, and one line at most is damaged (user, 2026-12-15)", () => {
    for (const hours of [4, 7, 20, 3 * 24]) {
      const s = withShields(launchPad(), 0);
      const away = creditAwayWithRaids(s, hours * HOUR);
      const plain = creditAway(s, hours * HOUR, NO_RAIDS);
      const thefts = away.state.defense.log.filter((e) => e.outcome === "stolen");
      const stolen = thefts.reduce((sum, e) => sum + e.stolen, 0);
      expect(thefts.length, `${hours} h`).toBeGreaterThanOrEqual(1);
      // The same offline income as without damage; the deposit has it minus the thefts.
      expect(away.earned / plain.earned, `${hours} h`).toBeCloseTo(1, 9);
      expect((away.state.deposit.amount + stolen) / plain.state.deposit.amount, `${hours} h`).toBeCloseTo(1, 9);
      expect(away.state.lines, `${hours} h`).toEqual(plain.state.lines);
      // Only the first theft picks a line, and it is damaged after the return.
      expect(thefts.filter((e) => e.damagedLineId !== null), `${hours} h`).toHaveLength(1);
      expect(away.state.defense.damagedLineId, `${hours} h`).toBe(thefts.at(-1)!.damagedLineId);
      const income = (x: GameState) => tick(x, 600).coins - x.coins;
      expect(income(away.state), `${hours} h`).toBeLessThan(income({ ...away.state, defense: { ...away.state.defense, damagedLineId: null } }));
    }
  });

  it("a line damaged before the absence stays damaged in it, and a theft then damages nothing new (AC 8)", () => {
    const s = withShields(launchPad(), 0);
    const away = creditAwayWithRaids(s, 4 * HOUR).state;
    const lineId = away.defense.damagedLineId!;
    expect(lineId).not.toBeNull();
    // The next absence earns at the damaged rate from its start, and its thefts only steal.
    const later = creditAwayWithRaids(away, 30 * HOUR);
    expect(later.state.defense.log.filter((e) => later.raidIds.includes(e.id)).every((e) => e.damagedLineId === null)).toBe(true);
    expect(later.state.defense.damagedLineId).toBe(lineId);
    expect(later.earned).toBeLessThan(creditAway({ ...away, defense: { ...away.defense, damagedLineId: null } }, 30 * HOUR, NO_RAIDS).earned);
  });

  it("the damage after a return survives a reload, and a v9 save (no defense yet) has none until its first theft's return", () => {
    const s = withShields(launchPad(), 0);
    const back = creditAwayWithRaids(s, 5 * HOUR).state;
    const loaded = parseSave(serializeSave(back));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.state.defense.damagedLineId).toBe(back.defense.damagedLineId);
    expect(creditAwayWithRaids(loaded.state, 30 * HOUR)).toEqual(creditAwayWithRaids(back, 30 * HOUR));
    // A v9 save: it loads with no damage; its first absence earns the full rate, and the line is damaged after it.
    const { defense: _d, ...raw } = JSON.parse(serializeSave(s)) as Record<string, unknown>;
    const v9 = parseSave(JSON.stringify({ ...raw, saveVersion: 9 }));
    if (!v9.ok) throw new Error(v9.error);
    expect(v9.state.defense.damagedLineId).toBeNull();
    const first = creditAwayWithRaids(v9.state, 20 * HOUR);
    expect(first.earned / creditAway(v9.state, 20 * HOUR, NO_RAIDS).earned).toBeCloseTo(1, 9);
    expect(first.state.defense.damagedLineId).not.toBeNull();
  });

  it("a theft from an empty deposit takes nothing and still damages; without a mechanic nothing is damaged", () => {
    const s = withShields(launchPad(), 0);
    const empty = { ...s, deposit: { ...s.deposit, amount: 0 }, lines: Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, { ...l, hasMechanic: false, repairing: false }])) };
    const away = creditAwayWithRaids(empty, 3 * HOUR).state;
    expect(away.defense.log[0]).toMatchObject({ outcome: "stolen", stolen: 0, damagedLineId: null });
    expect(away.defense.damagedLineId).toBeNull();
  });

  it("keeps the newest entries of the log, with ids that go on", () => {
    let s = withShields(launchPad(), 0);
    for (let i = 0; i < 5; i++) s = visit(creditAwayWithRaids(s, 25 * HOUR).state);
    expect(s.defense.log).toHaveLength(D.logSize);
    expect(s.defense.log.map((e) => e.id)).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6]);
    expect(s.defense.nextLogId).toBe(16);
  });

  it("returnFromAway reports the raids and sends their events after 'returned'; short absences and a clock set back have none (AC 13)", () => {
    const s = noteWallClock(withShields(launchPad(), 1), T0);
    const back = returnFromAway(s, T0 + 5 * HOUR * 1000);
    expect(back.report.raidIds).toEqual([1, 2]);
    expect(back.events.map((e) => e.type).slice(0, 3)).toEqual(["returned", "raided", "raided"]);
    expect(returnFromAway(s, T0 + 59_000).report.raidIds).toEqual([]);
    const backward = returnFromAway(noteWallClock(s, T0 + 10 * HOUR * 1000), T0);
    expect(backward.report.raidIds).toEqual([]);
    // A forward jump is capped at 30 days, and then the absence's limit holds: 3 raids at most.
    const jump = returnFromAway(withShields(s, 0), T0 + 400 * 24 * HOUR * 1000);
    expect(jump.report.raidIds).toEqual([1, 2, 3]);
    expect(NO_RAIDS.defense.maxRaidsPerWindow).toBe(0);
    expect(returnFromAway(s, T0 + 5 * HOUR * 1000, NO_RAIDS).report.raidIds).toEqual([]);
  });

  it("says when the raid rest ended during the absence (C8 B)", () => {
    const s = noteWallClock({ ...launchPad(), raidRestSeconds: 1800 }, T0);
    expect(returnFromAway(s, T0 + 3600_000).report.raidRestEnded).toBe(true);
    expect(returnFromAway(s, T0 + 600_000).report.raidRestEnded).toBe(false);
    expect(returnFromAway({ ...s, raidRestSeconds: 0 }, T0 + 3600_000).report.raidRestEnded).toBe(false);
  });
});

describe("what counts as a visit (user decision 2026-12-15, after the full M6 check)", () => {
  /** Away `seconds` through returnFromAway, from a stamp at the wall time `wall` (ms). */
  const back = (s: GameState, wall: number, seconds: number) => returnFromAway(noteWallClock(s, wall), wall + seconds * 1000);

  it("a return without a collect or a minute of play continues the absence: its grace isn't given again", () => {
    expect(D.visitSeconds).toBe(60);
    const s = withShields(launchPad(), 0);
    // 20 min, a glimpse of 59 s of play, then 2 h 11 min: one absence of 2 h 31 min, so the raid comes at 2 h 30 min of it.
    const first = back(s, T0, 20 * MIN).state;
    expect(first.defense.absence).toEqual({ seconds: 20 * MIN, raids: 0, visitSeconds: 0 });
    const glimpse = tick(first, 59);
    expect(glimpse.defense.absence).toEqual({ seconds: 20 * MIN, raids: 0, visitSeconds: 59 });
    const later = T0 + 21 * MIN * 1000;
    const second = back(glimpse, later, 2 * HOUR + 11 * MIN);
    expect(second.report.raidIds).toEqual([1]);
    expect(second.state.defense.log[0]!.atSeconds).toBeCloseTo(glimpse.elapsedSeconds + 2 * HOUR + 10 * MIN, 6);
    // With a real visit in between (a minute of play, or a collect), the second absence has its own grace: no raid yet.
    expect(back(tick(first, 60), later, 2 * HOUR + 11 * MIN).report.raidIds).toEqual([]);
    expect(back(ok(collectDeposit(first)), later, 2 * HOUR + 11 * MIN).report.raidIds).toEqual([]);
  });

  it("a minute of play or a collect ends the absence; play in many short ticks counts the same", () => {
    const s = back(withShields(launchPad(), 0), T0, 40 * MIN).state;
    expect(tick(s, 60).defense.absence).toBeNull();
    let frames = s;
    for (let i = 0; i < 60 / 0.25; i++) frames = tick(frames, 0.25);
    expect(frames.defense.absence).toBeNull();
    expect(ok(collectDeposit(s)).defense.absence).toBeNull();
    // A return under a minute (paid into coins) neither ends nor adds to it.
    expect(back(s, T0 + 41 * MIN * 1000, 30).state.defense.absence).toEqual(s.defense.absence);
  });

  it("the raids of an absence count on across glimpses: at most 3 in it", () => {
    let s = withShields(launchPad(), 0);
    let wall = T0;
    const perReturn: number[] = [];
    // 30 h away in returns of 3 h, each followed by 10 s of play and no collect: one absence.
    for (let i = 0; i < 10; i++) {
      const r = back(s, wall, 3 * HOUR);
      perReturn.push(r.report.raidIds.length);
      wall += 3 * HOUR * 1000;
      s = tick(r.state, 10);
      wall += 10_000;
    }
    expect(perReturn.reduce((a, b) => a + b, 0)).toBe(D.maxRaidsPerAbsence);
    expect(s.defense.absence!.raids).toBe(D.maxRaidsPerAbsence);
    // A real visit starts a new absence, with its own raids.
    expect(back(tick(s, 60), wall, 3 * HOUR).report.raidIds.length).toBeGreaterThan(0);
  });

  it("glimpses every 29 minutes meet the same raids as one long absence (exploit finding 2), and a reload keeps the open absence", () => {
    for (const shields of [0, 2]) {
      let s = withShields(launchPad(), shields);
      let wall = T0;
      let raids = 0;
      for (let k = 0; k < 20; k++) {
        const r = back(s, wall, 29 * MIN);
        raids += r.report.raidIds.length;
        wall += 29 * MIN * 1000;
        s = parseSaveOk(serializeSave(r.state));
      }
      const one = creditAwayWithRaids(withShields(launchPad(), shields), 20 * 29 * MIN);
      expect(raids, `shields ${shields}`).toBe(one.raidIds.length);
      expect(raids).toBeGreaterThan(0);
    }
  });

  it("an era change ends the absence and the deposit's thefts", () => {
    const s = back(withShields(launchPad(), 0), T0, 9 * HOUR).state;
    expect(s.defense.absence).not.toBeNull();
    expect(s.defense.theft).not.toBeNull();
    const moved = ok(changeEra({ ...s, coins: currentEra(s).goal.cost }));
    expect(moved.defense.absence).toBeNull();
    expect(moved.defense.theft).toBeNull();
  });
});

function parseSaveOk(json: string): GameState {
  const r = parseSave(json);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/**
 * One absence: every theft in it with the deposit's coins just before it (the same absence cut right after the raid, plus what that raid
 * stole), and the deposit's coins of the whole absence (what it holds at the end plus everything stolen in it).
 */
function theftsOf(s: GameState, seconds: number): { state: GameState; thefts: { stolen: number; before: number }[]; stolen: number; coins: number } {
  const away = creditAwayWithRaids(s, seconds);
  const thefts = away.state.defense.log
    .filter((e) => away.raidIds.includes(e.id) && e.outcome === "stolen")
    .reverse()
    .map((e) => {
      const cut = creditAwayWithRaids(s, Math.min(seconds, e.atSeconds - s.elapsedSeconds + 1e-6));
      expect(cut.raidIds).toContain(e.id);
      return { stolen: e.stolen, before: cut.state.deposit.amount + e.stolen };
    });
  const stolen = thefts.reduce((sum, t) => sum + t.stolen, 0);
  return { state: away.state, thefts, stolen, coins: away.state.deposit.amount + stolen };
}

const [CAP_LOW, CAP_HIGH] = D.absenceTheftCap;
/** The absence's thefts took at most CAP_HIGH of the deposit's coins, and with a theft, at least CAP_LOW of what the deposit held at it. */
function expectWithinCap(t: ReturnType<typeof theftsOf>, label: string): void {
  expect(t.stolen, label).toBeLessThanOrEqual(CAP_HIGH * t.coins * (1 + 1e-9));
  // At every theft, the thefts so far stay within the cap of the coins so far.
  let so = 0;
  for (const x of t.thefts) {
    so += x.stolen;
    const coinsSoFar = x.before + so - x.stolen;
    expect(so, label).toBeLessThanOrEqual(CAP_HIGH * coinsSoFar * (1 + 1e-9));
  }
  // The first theft of a deposit with coins takes the whole cap (its own 30-50% draw is above it).
  const first = t.thefts[0];
  if (first && first.before > 0) expect(first.stolen / first.before, label).toBeGreaterThanOrEqual(CAP_LOW - 1e-9);
}

describe("all thefts since the last collect take at most 20-30% of the deposit (user decisions 2026-12-15)", () => {
  it("is decided as a cap of 20-30% per absence on thefts of 30-50% each", () => {
    expect(D.absenceTheftCap).toEqual([0.2, 0.3]);
    expect(D.stealShare).toEqual([0.3, 0.5]);
  });

  it("a long absence with late raids (held back by the day's limit) keeps at least 70-80% of the deposit's coins", () => {
    for (const seconds of [10 * HOUR, 30 * HOUR, 5 * 24 * HOUR, CONTENT.offline.maxAwaySeconds]) {
      for (let seed = 1; seed <= 10; seed++) {
        const s0 = withShields({ ...launchPad(), rngState: seed }, 0);
        // Three raids in the last day: the first raid of this absence waits for the window, 21 h in, when the deposit is long full.
        const past = [3, 2, 1].map((h, i): RaidLogEntry => ({ id: i + 1, raiderId: "rex", atSeconds: s0.elapsedSeconds - h * HOUR, outcome: "stolen", stolen: 0, damagedLineId: null, revenged: true, seen: true }));
        const s = { ...s0, defense: { ...s0.defense, countedSeconds: D.raidEverySeconds, log: past.reverse(), nextLogId: 4 } };
        const t = theftsOf(s, seconds);
        const label = `${seconds / HOUR} h, seed ${seed}`;
        if (seconds < 21 * HOUR) {
          expect(t.thefts, label).toEqual([]);
          continue;
        }
        expect(t.thefts.length, label).toBeGreaterThanOrEqual(1);
        expect(t.state.defense.log.find((e) => e.id === 4)!.atSeconds - s.elapsedSeconds, label).toBeCloseTo(21 * HOUR, 6);
        expectWithinCap(t, label);
        // The deposit started empty: it keeps at least 70% of everything it earned in the absence.
        expect(t.state.deposit.amount / t.coins, label).toBeGreaterThanOrEqual(1 - CAP_HIGH - 1e-9);
        // And the thefts took at most 30% of what it would hold if nobody had raided.
        expect(t.stolen, label).toBeLessThanOrEqual(CAP_HIGH * creditAway(s, seconds, NO_RAIDS).state.deposit.amount * (1 + 1e-9));
      }
    }
  });

  it("three thefts in one absence share one cap: the later ones take only from what the deposit earned since", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = withShields({ ...launchPad(), rngState: seed }, 0);
      const t = theftsOf(s, 7 * HOUR);
      expect(t.thefts, `seed ${seed}`).toHaveLength(3);
      expectWithinCap(t, `seed ${seed}`);
      // The cap is drawn once: the thefts together are exactly that share of the coins at the last one.
      const atLast = t.thefts[2]!.before + t.thefts[0]!.stolen + t.thefts[1]!.stolen;
      const share = t.stolen / atLast;
      expect(share).toBeGreaterThanOrEqual(CAP_LOW - 1e-9);
      expect(share).toBeLessThanOrEqual(CAP_HIGH + 1e-9);
      expect(t.stolen / t.thefts[0]!.before).toBeCloseTo(share * (atLast / t.thefts[0]!.before), 9);
    }
  });

  it("many absences, collected or not: the thefts since the last collect share one cap, drawn anew after each collect (fix 2)", () => {
    const rng = createRng(5);
    const shares: number[] = [];
    let s = withShields(launchPad(), 1);
    /** Stolen since the last collect, and whether a theft came since. */
    let stolen = 0;
    let drawn = false;
    for (let i = 0; i < 400; i++) {
      const seconds = rng.next() < 0.7 ? rng.int(5, 90) * MIN : rng.int(3, 20) * HOUR;
      const t = theftsOf(s, seconds);
      for (const x of t.thefts) {
        if (!drawn && x.before > 0) shares.push(x.stolen / x.before);
        drawn = true;
        stolen += x.stolen;
        // The coins of the deposit since the last collect, at this theft: what it held then plus what earlier thefts took.
        expect(stolen, `absence ${i}`).toBeLessThanOrEqual(CAP_HIGH * (x.before + stolen - x.stolen) * (1 + 1e-9));
      }
      expect(stolen, `absence ${i}`).toBeLessThanOrEqual(CAP_HIGH * (t.state.deposit.amount + stolen) * (1 + 1e-9));
      expect(t.state.defense.theft?.stolen ?? 0).toBeCloseTo(stolen, 6);
      s = tick(t.state, rng.int(1, 600));
      if (rng.next() < 0.5 && s.deposit.amount > 0) {
        s = ok(collectDeposit(s));
        expect(s.defense.theft).toBeNull();
        stolen = 0;
        drawn = false;
      }
    }
    expect(shares.length).toBeGreaterThan(20);
    for (const share of shares) expect(share).toBeGreaterThanOrEqual(CAP_LOW - 1e-9);
    expect(new Set(shares).size).toBe(shares.length);
  });

  it("absences without a collect between them lose no more than one long absence: at most the cap of the deposit's coins (fix 2)", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let s = withShields({ ...launchPad(), rngState: seed }, 0);
      let stolen = 0;
      // Six 9-hour absences with a real visit (a minute of play) between them and no collect: up to 18 thefts on one deposit.
      for (let i = 0; i < 6; i++) {
        const t = theftsOf(s, 9 * HOUR);
        stolen += t.stolen;
        s = visit(t.state);
      }
      expect(s.defense.log.filter((e) => e.outcome === "stolen").length, `seed ${seed}`).toBeGreaterThan(3);
      expect(stolen, `seed ${seed}`).toBeLessThanOrEqual(s.defense.theft!.cap * (s.deposit.amount + stolen) * (1 + 1e-9));
      expect(stolen / (s.deposit.amount + stolen), `seed ${seed}`).toBeLessThanOrEqual(CAP_HIGH + 1e-9);
      // The cap was drawn once, at the first theft.
      expect(s.defense.theft!.stolen).toBeCloseTo(stolen, 6);
    }
  });

  it("holds in every era from the Launch Pad on; only the deposit is taken, never the coins held or energy", () => {
    const from = CONTENT.eras.findIndex((e) => e.id === D.era);
    for (const era of CONTENT.eras.slice(from).map((e) => e.id)) {
      for (let seed = 1; seed <= 15; seed++) {
        for (const seconds of [2.5 * HOUR, 9 * HOUR, 3 * 24 * HOUR]) {
          const s = withShields({ ...inEra(era), rngState: seed, coins: 1e6, energy: { amount: 2, refillSeconds: 0 } }, 0);
          const t = theftsOf(s, seconds);
          const plain = creditAway(s, seconds, NO_RAIDS).state;
          const label = `${era}, seed ${seed}, ${seconds / HOUR} h`;
          expect(t.thefts.length, label).toBeGreaterThanOrEqual(1);
          expectWithinCap(t, label);
          expect(t.state.deposit.amount, label).toBeGreaterThan(0);
          expect(t.state.energy, label).toEqual(plain.energy);
          expect(t.state.coins, label).toBe(plain.coins);
        }
      }
    }
  });

  it("is the same after a reload: the draws come from the saved rng", () => {
    let s = withShields(launchPad(), 0);
    s = creditAwayWithRaids(s, 2.5 * HOUR).state;
    s = ok(collectDeposit(tick(s, 60)));
    const loaded = parseSave(serializeSave(s));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.state.rngState).toBe(s.rngState);
    const direct = theftsOf(s, 30 * HOUR);
    const reloaded = theftsOf(loaded.state, 30 * HOUR);
    expect(reloaded.thefts).toEqual(direct.thefts);
    expect(reloaded.state.deposit).toEqual(direct.state.deposit);
    expect(direct.thefts.length).toBeGreaterThanOrEqual(1);
    expectWithinCap(direct, "after reload");
  });
});

describe("shields (M6b §3.5)", () => {
  const shieldAt = (s: GameState) => s.raid!.safes.findIndex((x) => x.kind === "shield");
  /** A Bold raid whose shield safe isn't behind an alarm: opens the shield first. */
  const boldWithShield = (s: GameState, stake = 1) => ok(openSafe(ok(startRaid(s, "bold", stake)), shieldAt(ok(startRaid(s, "bold", stake)))));

  it("Bold's shield safe is empty before the Launch Pad, in the list and in a raid (AC 1)", () => {
    const factory = inEra("factory");
    const bold = getRaids(factory).levels.find((l) => l.id === "bold")!;
    expect(bold.safes.map((x) => x.safe.kind)).toEqual(["coins", "coins", "energy", "empty", "alarm"]);
    expect(ok(startRaid(factory, "bold")).raid!.safes.some((x) => x.kind === "shield")).toBe(false);
    const pad = getRaids(launchPad()).levels.find((l) => l.id === "bold")!;
    expect(pad.safes.find((x) => x.safe.kind === "shield")).toMatchObject({ count: 1, shields: 1, coins: 0, energy: 0 });
    expect(pad.stakes[2]!.safes.find((x) => x.safe.kind === "shield")!.shields).toBe(1);
  });

  it("a shield safe gives +1 shield whatever the bag size, nothing at the max, and is lost to an alarm (decision E)", () => {
    for (const stake of [1, 3]) {
      const s = withShields(launchPad(), 1);
      const r = stopRaid(boldWithShield(s, stake));
      expect(r.ok && r.state.defense.shields).toBe(2);
      expect(r.ok && r.events.at(-1)).toEqual({ type: "shieldsGained", amount: 1, source: "safe" });
    }
    const full = withShields(launchPad(), 3);
    expect(getRaids(full).shieldsFull).toBe(true);
    expect(getRaids(withShields(launchPad(), 2)).shieldsFull).toBe(false);
    const r = stopRaid(boldWithShield(full));
    expect(r.ok && r.state.defense.shields).toBe(3);
    expect(r.ok && r.events.some((e) => e.type === "shieldsGained")).toBe(false);
    // An alarm after the shield takes it too.
    const opened = boldWithShield(withShields(launchPad(), 0));
    const alarm = ok(openSafe(opened, opened.raid!.safes.findIndex((x) => x.kind === "alarm")));
    expect(alarm.defense.shields).toBe(0);
  });

  it("reaching the Launch Pad gives 2 shields once, with an event (AC 2)", () => {
    const factory = inEra("factory", { coins: currentEra(inEra("factory")).goal.cost });
    expect(factory.defense.shields).toBe(0);
    const r = changeEra(factory);
    expect(r.ok && r.state.defense.shields).toBe(CONTENT.shields.atUnlock);
    expect(r.ok && r.events.slice(1)).toEqual([{ type: "shieldsGained", amount: 2, source: "unlock" }]);
    const onward = changeEra({ ...launchPad({ coins: currentEra(launchPad()).goal.cost }), defense: { ...launchPad().defense, shields: 3 } });
    expect(onward.ok && onward.state.defense.shields).toBe(3);
    expect(onward.ok && onward.events).toHaveLength(1);
  });
});

describe("revenge (M6b §3.6, AC 9)", () => {
  /** A Launch Pad after a theft by a bot, `ago` seconds ago. */
  const robbed = (ago = HOUR, fields: Partial<GameState> = {}): GameState => {
    const s = creditAwayWithRaids(withShields(launchPad(fields), 0), 2.5 * HOUR).state;
    return { ...s, elapsedSeconds: s.elapsedSeconds + ago };
  };
  const reload = (s: GameState): GameState => {
    const r = parseSave(serializeSave(s));
    if (!r.ok) throw new Error(r.error);
    return r.state;
  };

  it("raids the raider of the entry, marks it, and can be taken once within 24 h", () => {
    const s = robbed();
    const entry = s.defense.log[0]!;
    const r = ok(startRevenge(s, { entryId: entry.id, levelId: "safe", stake: 2 }));
    expect(r.raid).toMatchObject({ kind: "revenge", targetId: entry.raiderId, stake: 2, levelId: "safe" });
    expect(r.defense.log[0]!.revenged).toBe(true);
    expect(r.energy.amount).toBe(s.energy.amount - 6);
    expect(reload(r)).toEqual(r);
    const done = ok(stopRaid(ok(openSafe(r, 0))));
    expect(startRevenge(done, { entryId: entry.id, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "revengeOver" });
    expect(revengeOpen(robbed(D.revengeSeconds - 1), entry)).toBe(true);
    expect(startRevenge(robbed(D.revengeSeconds), { entryId: entry.id, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "revengeOver" });
  });

  it("says why it can't start", () => {
    const s = robbed();
    const id = s.defense.log[0]!.id;
    expect(startRevenge(s, { entryId: 99, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "unknownEntry" });
    expect(startRevenge(s, { entryId: id, levelId: "nope", stake: 1 })).toEqual({ ok: false, reason: "unknownId" });
    expect(startRevenge(s, { entryId: id, levelId: "safe", stake: 4 })).toEqual({ ok: false, reason: "unknownStake" });
    expect(startRevenge({ ...s, energy: { amount: 8, refillSeconds: 0 } }, { entryId: id, levelId: "safe", stake: 3 })).toEqual({ ok: false, reason: "notEnoughEnergy" });
    const running = ok(startRaid(s, "safe"));
    expect(startRevenge(running, { entryId: id, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "raidRunning" });
    // A blocked raid can be avenged too (decision G).
    const blocked = creditAwayWithRaids(withShields(launchPad(), 1), 2.5 * HOUR).state;
    expect(blocked.defense.log[0]!.outcome).toBe("blocked");
    expect(startRevenge(blocked, { entryId: blocked.defense.log[0]!.id, levelId: "safe", stake: 1 }).ok).toBe(true);
  });

  it("starts during a rest and never starts, restarts or shortens it (finding 1)", () => {
    for (const rest of [0, 1234]) {
      const s = { ...robbed(), raidRestSeconds: rest };
      const r = ok(startRevenge(s, { entryId: s.defense.log[0]!.id, levelId: "reckless", stake: 1 }));
      const ended = (x: GameState): GameState => {
        for (let p = 0; x.raid !== null; p++) {
          const opened = openSafe(x, p);
          x = opened.ok ? opened.state : ok(stopRaid(x));
        }
        return x;
      };
      expect(ended(r).raidRestSeconds).toBe(rest);
      expect(ok(stopRaid(ok(openSafe(r, r.raid!.safes.findIndex((x) => x.kind === "coins"))))).raidRestSeconds).toBe(rest);
    }
  });

  it("pays 1.5 × the bag size × the plain loot, within the loot cap; energy gets only the bag size; an alarm loses it", () => {
    const s = robbed();
    const id = s.defense.log[0]!.id;
    for (const stake of [1, 2, 3]) {
      const revenge = ok(startRevenge(s, { entryId: id, levelId: "safe", stake }));
      const plain = ok(startRaid({ ...s, rngState: s.rngState }, "safe", stake));
      expect(revenge.raid!.safes).toEqual(plain.raid!.safes);
      const p = revenge.raid!.safes.findIndex((x) => x.kind === "coins");
      const a = ok(stopRaid(ok(openSafe(revenge, p)))).coins - s.coins;
      const b = ok(stopRaid(ok(openSafe(plain, p)))).coins - s.coins;
      expect(a / b).toBeCloseTo(Math.min(D.revengeBonus, revenge.raid!.maxCoins / b), 9);
      expect(lootFactor(revenge.raid!)).toBe(stake * D.revengeBonus);
    }
    const bold = ok(startRevenge(s, { entryId: id, levelId: "bold", stake: 3 }));
    const e = bold.raid!.safes.findIndex((x) => x.kind === "energy");
    expect(ok(stopRaid(ok(openSafe(bold, e)))).energy.amount).toBe(s.energy.amount - 9 + 9);
    const alarm = ok(openSafe(bold, bold.raid!.safes.findIndex((x) => x.kind === "alarm")));
    expect(alarm.coins).toBe(s.coins);
    expect(alarm.raid).toBeNull();
    // At the unit limit, revenge × Huge bag stops at the cap.
    const rich = robbed(HOUR, { lines: Object.fromEntries(Object.entries(launchPad().lines).map(([k, l]) => [k, { ...l, level: 3000, hasMechanic: true, repairing: true }])) });
    const big = ok(startRevenge(rich, { entryId: rich.defense.log[0]!.id, levelId: "reckless", stake: 3 }));
    const jackpot = big.raid!.safes.findIndex((x) => x.kind === "coins" && x.units === 25);
    expect(ok(stopRaid(ok(openSafe(big, jackpot)))).coins - rich.coins).toBeCloseTo(big.raid!.maxCoins, 0);
  });
});

describe("view, news and analytics (M6b §3.7)", () => {
  it("getDefense shows shields, the damage with its repair, and the log newest first", () => {
    expect(getDefense(inEra("factory"))).toMatchObject({ open: false, shields: 0, maxShields: 3, damage: null, log: [], unseen: [] });
    const s0 = withShields(launchPad(), 1);
    const s = { ...creditAwayWithRaids(s0, 5 * HOUR).state, coins: 0 };
    const view = getDefense(s);
    expect(view).toMatchObject({ open: true, shields: 0, maxShields: 3, unseen: [2, 1] });
    const line = s.defense.damagedLineId!;
    expect(view.damage).toEqual({ lineId: line, lineName: currentEra(s).lines.find((l) => l.id === line)!.name, repairCost: repairCost(s), canRepair: false });
    expect(getDefense({ ...s, coins: repairCost(s) }).damage!.canRepair).toBe(true);
    const [theft, block] = view.log;
    expect(theft).toMatchObject({ id: 2, outcome: "stolen", agoSeconds: 0.5 * HOUR, revengeSecondsLeft: D.revengeSeconds - 0.5 * HOUR, canRevenge: true, revenged: false, seen: false });
    expect(theft!.damagedLineName).toBe(view.damage!.lineName);
    expect(theft!.raiderName).toBe(CONTENT.raids.targets.find((t) => t.id === theft!.raiderId)!.name);
    expect(block).toMatchObject({ id: 1, outcome: "blocked", stolen: 0, damagedLineName: null, agoSeconds: 2.5 * HOUR });
    // Revenge taken, too late, or a raid running.
    const avenged = ok(startRevenge(s, { entryId: 2, levelId: "safe", stake: 1 }));
    expect(getDefense(avenged).log[0]).toMatchObject({ revengeSecondsLeft: null, canRevenge: false, revenged: true });
    expect(getDefense(avenged).log[1]).toMatchObject({ canRevenge: false });
    expect(getDefense({ ...s, elapsedSeconds: s.elapsedSeconds + D.revengeSeconds }).log[1]).toMatchObject({ revengeSecondsLeft: null, canRevenge: false });
    // A line of an earlier era keeps its name in the log.
    const moved = ok(changeEra({ ...s, coins: currentEra(s).goal.cost }));
    expect(getDefense(moved).log[0]!.damagedLineName).toBe(view.damage!.lineName);
    expect(getDefense(moved).damage).toBeNull();
  });

  it("adds up the unseen thefts of the absence for 'Welcome back', and forgets them once seen (user, 2026-12-15)", () => {
    const s = withShields(launchPad(), 1);
    const away = creditAwayWithRaids(s, 7 * HOUR).state;
    const thefts = away.defense.log.filter((e) => e.outcome === "stolen");
    expect(thefts).toHaveLength(2);
    const view = getDefense(away);
    const name = (id: string) => CONTENT.raids.targets.find((t) => t.id === id)!.name;
    expect(view.thefts).toEqual({
      count: 2,
      stolen: thefts[0]!.stolen + thefts[1]!.stolen,
      newestId: thefts[0]!.id,
      raiderNames: [...new Set(thefts.map((e) => name(e.raiderId)))],
      damagedLineName: currentEra(away).lines.find((l) => l.id === away.defense.damagedLineId)!.name,
    });
    expect(getDefense(markRaidNewsSeen(away)).thefts).toBeNull();
    // A blocked raid alone is no theft.
    expect(getDefense(creditAwayWithRaids(withShields(s, 3), 3 * HOUR).state).thefts).toBeNull();
  });

  it("getRevenge has the bonus in the amounts and starts during a rest; null when it's over", () => {
    const s = { ...creditAwayWithRaids(withShields(launchPad(), 0), 3 * HOUR).state, raidRestSeconds: 999 };
    const id = s.defense.log[0]!.id;
    const levels = getRevenge(s, id)!;
    const plain = getRaids(s).levels;
    for (const [i, level] of levels.entries()) {
      for (const [j, bag] of level.stakes.entries()) {
        expect(bag.canStart).toBe(s.energy.amount >= bag.energy);
        expect(plain[i]!.stakes[j]!.canStart).toBe(false);
        for (const [k, safe] of bag.safes.entries()) {
          const before = plain[i]!.stakes[j]!.safes[k]!;
          expect(safe.coins).toBeCloseTo(Math.min(before.coins * D.revengeBonus, ok(startRevenge(s, { entryId: id, levelId: level.id, stake: bag.stake })).raid!.maxCoins), 6);
          expect(safe.energy).toBe(before.energy);
        }
      }
    }
    expect(getRevenge(s, 99)).toBeNull();
    expect(getRevenge(ok(startRevenge(s, { entryId: id, levelId: "safe", stake: 1 })), id)).toBeNull();
  });

  it("marks the damaged line's card", () => {
    const s = launchPad();
    const line = currentEra(s).lines[1]!.id;
    const lines = getGarageView(damaged(s, line)).lines;
    expect(lines.map((l) => l.damaged)).toEqual(currentEra(s).lines.map((l) => l.id === line));
    expect(lines[1]!.payPerRepair).toBeCloseTo(getGarageView(s).lines[1]!.payPerRepair * D.damagedPay, 6);
  });

  it("the news is due until 'Welcome back' marks it seen, and survives a reload (AC 11)", () => {
    const s = noteWallClock(withShields(launchPad(), 0), T0);
    expect(raidNewsDue(s)).toBe(false);
    const back = returnFromAway(s, T0 + 3 * HOUR * 1000).state;
    expect(raidNewsDue(back)).toBe(true);
    // Even with nothing in the deposit to collect.
    expect(raidNewsDue({ ...back, deposit: { ...back.deposit, amount: 0 } })).toBe(true);
    const reloaded = parseSave(serializeSave(back));
    expect(reloaded.ok && raidNewsDue(reloaded.state)).toBe(true);
    const seen = markRaidNewsSeen(back);
    expect(raidNewsDue(seen)).toBe(false);
    expect(seen.defense.log.every((e) => e.seen)).toBe(true);
    expect(markRaidNewsSeen(seen)).toBe(seen);
  });

  it("sends raided, line_repaired, shields_gained and revenge_started", () => {
    const s = noteWallClock(withShields(launchPad(), 1), T0);
    const back = returnFromAway(s, T0 + 5 * HOUR * 1000);
    const sent = toAnalytics(back.events, back.state).filter((e) => e.name === "raided");
    expect(sent.map((e) => e.params.outcome)).toEqual(["blocked", "stolen"]);
    expect(sent[0]!.params).toEqual({ outcome: "blocked", stolen_minutes: 0, shields_left: 0, damaged: false });
    const theft = back.state.defense.log[0]!;
    const perMinute = playIncomePerSecond(normalState(back.state)) * 60;
    expect(sent[1]!.params).toEqual({ outcome: "stolen", stolen_minutes: Math.round((theft.stolen / perMinute) * 10) / 10, shields_left: 0, damaged: true });
    expect(sent[1]!.params.stolen_minutes).toBeGreaterThan(0);
    const rich = { ...back.state, coins: 1e40 };
    const repaired = repairLine(rich);
    expect(repaired.ok && toAnalytics(repaired.events, repaired.state)).toEqual([{ name: "line_repaired", params: { line: theft.damagedLineId } }]);
    const revenge = startRevenge(rich, { entryId: theft.id, levelId: "safe", stake: 1 });
    expect(revenge.ok && toAnalytics(revenge.events, revenge.state)[0]!.name).toBe("revenge_started");
    expect(toAnalytics([{ type: "shieldsGained", amount: 2, source: "unlock" }], s)).toEqual([{ name: "shields_gained", params: { amount: 2, source: "unlock" } }]);
  });
});
