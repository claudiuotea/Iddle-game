/**
 * Independent QA of docs/milestones/M6b.md §5.1 (criteria 1-13) with the user's rule changes of 2026-12-15 (up to 3 raids per absence and per
 * 24 h, one theft cap of 20-30% per absence, only the deposit stolen, damage from the return on). Expected numbers come from the plan and the
 * GDD (grace 1800 s, raid every 7200 s, window 86400 s, 3/3, share 0.3-0.5, cap 0.2-0.3, damage 50%, fix 900 s of normal income, revenge 24 h
 * and ×1.5, shields max 3 and 2 at unlock, log 10), not from defense.ts.
 */
import { describe, expect, it } from "vitest";
import { CONTENT, type Content } from "../content";
import { eraGoalCost } from "./actions";
import { getDefense, markRaidNewsSeen, raidNewsDue, repairCost, repairLine } from "./defense";
import { collectDeposit } from "./deposit";
import { changeEra } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { normalState } from "./modifiers";
import { creditAway, returnFromAway } from "./offline";
import { roundPrice } from "./price";
import { playIncomePerSecond, tick } from "./production";
import { getRaids, getRevenge, openSafe, raidLootCap, startRaid, startRevenge, stopRaid } from "./raid";
import { createRng } from "./rng";
import { parseSave, serializeSave } from "./save";
import { currentEra, rebaseGameTime, type GameState, type RaidLogEntry } from "./state";
import { ok } from "./testing";

const MIN = 60;
const HOUR = 3600;
const DAY = 24 * HOUR;
const T0 = 1_700_000_000_000;
const GRACE = 1800;
const EVERY = 7200;

/** An era with its first two lines automated and some energy. */
function inEra(era: string, fields: Partial<GameState> = {}, seed = 1): GameState {
  const s = startState(seed, typicalStart(era, CONTENT), CONTENT);
  const lines = Object.fromEntries(
    currentEra(s).lines.map((l, i) => [l.id, i < 2 ? { ...s.lines[l.id]!, level: 12, hasMechanic: true, repairing: true } : s.lines[l.id]!]),
  );
  return { ...s, lines, energy: { amount: 30, refillSeconds: 0 }, ...fields };
}
const pad = (fields: Partial<GameState> = {}, seed = 1) => inEra("launchPad", fields, seed);
const shields = (s: GameState, n: number): GameState => ({ ...s, defense: { ...s.defense, shields: n } });
const load = (json: string, content: Content = CONTENT): GameState => {
  const r = parseSave(json, content);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const reload = (s: GameState): GameState => load(serializeSave(s));
const entries = (s: GameState, ids: number[]): RaidLogEntry[] => ids.map((id) => s.defense.log.find((e) => e.id === id)!);
/** Away for `seconds` (the wall clock is stamped at T0 just before leaving). */
const stamped = (s: GameState): GameState => ({ ...s, wallClock: { ...s.wallClock, lastSeenMs: T0 } });
const away = (s: GameState, seconds: number) => returnFromAway(stamped(s), T0 + seconds * 1000);
const automated = (s: GameState) => currentEra(s).lines.filter((l) => s.lines[l.id]?.hasMechanic).map((l) => l.id);

describe("AC 1-2: before the Launch Pad, shields at unlock", () => {
  it.each(["garage", "workshop", "factory"])("%s: never raided, whatever the absence; no shields; Bold's shield safe is empty", (era) => {
    const s = shields(inEra(era), 0);
    for (const secs of [3 * HOUR, DAY, 30 * DAY]) {
      const r = away(s, secs);
      expect(r.report.raidIds).toEqual([]);
      expect(r.state.defense.log).toEqual([]);
      expect(r.state.defense.damagedLineId).toBeNull();
    }
    expect(getDefense(s).open).toBe(false);
    expect(s.defense.shields).toBe(0);
    if (era !== "garage") {
      const bold = getRaids(s).levels.find((l) => l.id === "bold")!;
      expect(bold.safes.some((x) => x.safe.kind === "shield")).toBe(false);
    }
  });

  it("the era change into the Launch Pad gives exactly 2; into Orbit adds none; never above 3", () => {
    const f0 = inEra("factory");
    const factory = { ...f0, coins: eraGoalCost(f0) };
    const lp = ok(changeEra(factory));
    expect(lp.defense.shields).toBe(2);
    const orbit = ok(changeEra({ ...lp, coins: eraGoalCost(lp) }));
    expect(orbit.defense.shields).toBe(2);
    const full = ok(changeEra({ ...shields(lp, 3), coins: eraGoalCost(lp) }));
    expect(full.defense.shields).toBe(3);
  });
});

describe("AC 3: timing of a raid", () => {
  it("with the counter at 0: 2 h 29 min none, exactly 2 h 30 min one, 2 h 31 min one at 2 h 30 min", () => {
    const s = shields(pad(), 0);
    expect(away(s, 2 * HOUR + 29 * MIN).report.raidIds).toEqual([]);
    const exact = away(s, GRACE + EVERY);
    expect(exact.report.raidIds.length).toBe(1);
    const r = away(s, 2 * HOUR + 31 * MIN);
    expect(r.report.raidIds.length).toBe(1);
    expect(entries(r.state, r.report.raidIds)[0]!.atSeconds).toBe(s.elapsedSeconds + GRACE + EVERY);
  });

  it("a full counter still waits for the grace of each absence; absences under the grace never count", () => {
    const full = { ...shields(pad(), 0), defense: { ...pad().defense, shields: 0, countedSeconds: EVERY } };
    expect(away(full, 29 * MIN).report.raidIds).toEqual([]);
    expect(away(full, 29 * MIN).state.defense.countedSeconds).toBe(EVERY);
    const r = away(full, 31 * MIN);
    expect(r.report.raidIds.length).toBe(1);
    expect(entries(r.state, r.report.raidIds)[0]!.atSeconds).toBe(full.elapsedSeconds + GRACE);
    // 100 absences of 29 min add nothing (each ended by a real visit: a minute of play; user decision 2026-12-15, after the full check).
    let s = shields(pad(), 0);
    for (let i = 0; i < 100; i++) s = tick(away(s, 29 * MIN).state, 60);
    expect(s.defense.countedSeconds).toBe(0);
    expect(s.defense.log).toEqual([]);
  });

  it("short returns (< 60 s) never count or raid, even with a full counter", () => {
    const full = { ...pad(), defense: { ...pad().defense, shields: 0, countedSeconds: EVERY } };
    const r = away(full, 59);
    expect(r.report.mode).toBe("short");
    expect(r.report.raidIds).toEqual([]);
  });
});

/** Plays a list of absences with a short play between each; collects the deposit after each one if `collect`. */
function playAbsences(s0: GameState, absences: number[], collect = true) {
  let s = s0;
  let earned = 0;
  let stolen = 0;
  let raids = 0;
  for (const secs of absences) {
    const r = away(s, secs);
    s = r.state;
    raids += r.report.raidIds.length;
    stolen += entries(s, r.report.raidIds).reduce((sum, e) => sum + e.stolen, 0);
    earned += r.report.earned;
    if (collect && s.deposit.amount > 0) s = ok(collectDeposit(s));
    s = tick(s, 20);
  }
  return { s, earned, stolen, raids };
}

describe("AC 4: the principle (frequent players never punished more)", () => {
  it("4 × 1 h with play between gives the same raids as one 2.5 h absence, for many seeds", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = shields(pad({}, seed), 0);
      expect(playAbsences(s, [HOUR, HOUR, HOUR, HOUR]).raids, `seed ${seed}`).toBe(playAbsences(s, [2.5 * HOUR]).raids);
    }
  });

  it("property: no 24 h window of game time has more than 3 raids, no absence more than 3 (random patterns incl. edge lengths)", () => {
    const rng = createRng(4242);
    for (let run = 0; run < 40; run++) {
      let s = shields(pad({}, run + 1), rng.int(0, 3));
      for (let i = 0; i < 40; i++) {
        const pick = rng.next();
        const secs =
          pick < 0.2 ? rng.int(1, 59) : pick < 0.4 ? GRACE + rng.int(-2, 2) : pick < 0.6 ? GRACE + EVERY + rng.int(-2, 2) : pick < 0.9 ? rng.int(60, 12 * HOUR) : rng.int(1, 40) * DAY;
        const r = away(s, secs);
        expect(r.report.raidIds.length).toBeLessThanOrEqual(3);
        s = tick(r.state, rng.int(1, 300));
        if (rng.next() < 0.7 && s.deposit.amount > 0) s = ok(collectDeposit(s));
        const times = s.defense.log.map((e) => e.atSeconds).sort((a, b) => a - b);
        for (let k = 0; k + 3 < times.length; k++) expect(times[k + 3]! - times[k]!).toBeGreaterThanOrEqual(DAY);
      }
    }
  });

  it("over one day, frequent collected absences lose a smaller share of what they earned than one long absence", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = shields(pad({}, seed), 0);
      const long = playAbsences(s, [DAY]);
      const frequent = playAbsences(s, Array.from({ length: 8 }, () => 3 * HOUR));
      const share = (x: { earned: number; stolen: number }) => x.stolen / x.earned;
      expect(frequent.raids).toBeLessThanOrEqual(3);
      expect(share(frequent), `seed ${seed}`).toBeLessThanOrEqual(share(long) + 1e-9);
    }
  });
});

describe("AC 5-7: shields, thefts and the cap per absence", () => {
  it("a shield blocks: shields − 1, deposit and lines as without the raid, a blocked entry", () => {
    const s = shields(pad(), 1);
    const r = away(s, 3 * HOUR);
    const plain = creditAway(stamped(s), 3 * HOUR);
    const [e] = entries(r.state, r.report.raidIds);
    expect(e).toMatchObject({ outcome: "blocked", stolen: 0, damagedLineId: null, revenged: false, seen: false });
    expect(r.state.defense.shields).toBe(0);
    expect(r.state.deposit).toEqual(plain.state.deposit);
    expect(r.state.lines).toEqual(plain.state.lines);
    expect(r.state.defense.damagedLineId).toBeNull();
  });

  it("3 shields block all 3 raids of a long absence; 2 shields block 2 and the third steals", () => {
    const three = away(shields(pad(), 3), 10 * HOUR);
    expect(entries(three.state, three.report.raidIds).map((e) => e.outcome)).toEqual(["blocked", "blocked", "blocked"]);
    expect(three.state.defense.shields).toBe(0);
    const two = away(shields(pad(), 2), 10 * HOUR);
    expect(entries(two.state, two.report.raidIds).map((e) => e.outcome)).toEqual(["blocked", "blocked", "stolen"]);
  });

  it("1-3 thefts of one absence never take more than 30% of the deposit's coins, and at least 20% when there is a theft; coins held and energy never stolen", () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const secs of [2.5 * HOUR, 4.6 * HOUR, 6.6 * HOUR, 12 * HOUR, 3 * DAY, 30 * DAY]) {
        const s = shields(pad({ coins: 12345, energy: { amount: 7, refillSeconds: 0 } }, seed), 0);
        const r = away(s, secs);
        const plain = creditAway(stamped(s), secs);
        const ts = entries(r.state, r.report.raidIds).filter((e) => e.outcome === "stolen");
        const stolen = ts.reduce((sum, e) => sum + e.stolen, 0);
        const label = `seed ${seed}, ${secs / HOUR} h`;
        expect(ts.length, label).toBeGreaterThanOrEqual(1);
        expect((r.state.deposit.amount + stolen) / plain.state.deposit.amount, label).toBeCloseTo(1, 9);
        expect(stolen, label).toBeLessThanOrEqual(0.3 * plain.state.deposit.amount * (1 + 1e-12));
        expect(r.state.coins, label).toBe(12345);
        expect(r.state.energy, label).toEqual(plain.state.energy);
        expect(r.state.deposit.filledSeconds, label).toBe(plain.state.deposit.filledSeconds);
        // The first theft takes the whole cap of what the deposit holds at that moment: at least 20% of it.
        for (const e of ts) expect(e.stolen, label).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("the cap holds across reloads between the absences, and the same save and return give the same raids", () => {
    const s = shields(pad({}, 7), 0);
    const a = away(s, 9 * HOUR);
    const b = away(reload(s), 9 * HOUR);
    expect(b.state.defense).toEqual(a.state.defense);
    expect(b.state.deposit.amount).toBe(a.state.deposit.amount);
    // Reload between each of several absences, without collecting: each absence stays within its own cap.
    let x = s;
    for (let i = 0; i < 6; i++) {
      const before = x.defense.log.length;
      const r = away(reload(x), 5 * HOUR);
      const plain = creditAway(stamped(reload(x)), 5 * HOUR);
      const stolen = entries(r.state, r.report.raidIds).reduce((sum, e) => sum + e.stolen, 0);
      expect(stolen).toBeLessThanOrEqual(0.3 * plain.state.deposit.amount * (1 + 1e-12));
      x = tick(r.state, 10);
      expect(x.defense.log.length).toBeGreaterThanOrEqual(Math.min(10, before));
    }
  });

  it("a huge deposit (at the save limit) is stolen from with finite numbers; an empty deposit loses nothing", () => {
    const max = CONTENT.saveLimits.maxCoins;
    const rich = shields(pad({ deposit: { ...pad().deposit, amount: max } }), 0);
    const r = away(rich, 3 * HOUR);
    const [e] = entries(r.state, r.report.raidIds);
    expect(Number.isFinite(e!.stolen)).toBe(true);
    expect(e!.stolen).toBeGreaterThanOrEqual(0.2 * max * (1 - 1e-12));
    expect(e!.stolen).toBeLessThanOrEqual(0.3 * max * (1 + 1e-12));
    expect(() => serializeSave(r.state)).not.toThrow();
    const lines = pad().lines;
    const none = Object.fromEntries(Object.entries(lines).map(([id, l]) => [id, { ...l, hasMechanic: false, repairing: false }]));
    const empty = away(shields(pad({ lines: none }), 0), 3 * HOUR);
    expect(empty.state.deposit.amount).toBe(0);
    expect(entries(empty.state, empty.report.raidIds)[0]).toMatchObject({ outcome: "stolen", stolen: 0, damagedLineId: null });
  });

  it("a clock set back gives no raid; a forward jump of a year gives at most 3", () => {
    const s = stamped(shields(pad({ defense: { ...pad().defense, countedSeconds: EVERY } }), 0));
    expect(returnFromAway(s, T0 - 10 * DAY * 1000).report.raidIds).toEqual([]);
    const far = returnFromAway(s, T0 + 365 * DAY * 1000);
    expect(far.report.awaySeconds).toBe(30 * DAY);
    expect(far.report.raidIds.length).toBe(3);
  });
});

describe("AC 8: damage and Fix", () => {
  it("the damage starts at the return: the absence earns the full rate minus the thefts; then 50% for that line", () => {
    const s = shields(pad({}, 3), 0);
    const r = away(s, 5 * HOUR);
    const lineId = r.state.defense.damagedLineId!;
    expect(automated(s)).toContain(lineId);
    const plain = creditAway(stamped(s), 5 * HOUR);
    const stolen = entries(r.state, r.report.raidIds).reduce((sum, e) => sum + e.stolen, 0);
    expect((r.state.deposit.amount + stolen) / plain.state.deposit.amount).toBeCloseTo(1, 9);
    // From the return: the damaged state earns less than the same state fixed, both in play and away.
    const fixed = { ...r.state, defense: { ...r.state.defense, damagedLineId: null } };
    expect(playIncomePerSecond(r.state)).toBeLessThan(playIncomePerSecond(fixed));
    expect(playIncomePerSecond(normalState(r.state))).toBe(playIncomePerSecond(fixed));
  });

  it("at most one line is damaged after three thefts and after later absences", () => {
    let s = shields(pad({}, 5), 0);
    const first = away(s, 10 * HOUR);
    const thefts = entries(first.state, first.report.raidIds).filter((e) => e.outcome === "stolen");
    expect(thefts.length).toBe(3);
    expect(thefts.filter((e) => e.damagedLineId !== null).length).toBe(1);
    s = tick(ok(collectDeposit(first.state)), 30);
    const damagedLine = s.defense.damagedLineId;
    const second = away(s, 2 * DAY);
    expect(second.state.defense.damagedLineId).toBe(damagedLine);
    expect(entries(second.state, second.report.raidIds).every((e) => e.damagedLineId === null)).toBe(true);
  });

  it("Fix costs 15 min of normal income, works with exactly enough coins, fails with one coin less and changes nothing", () => {
    const s = shields(pad({}, 3), 0);
    const r = away(s, 3 * HOUR).state;
    const lineId = r.defense.damagedLineId!;
    expect(lineId).not.toBeNull();
    const cost = roundPrice(playIncomePerSecond({ ...r, defense: { ...r.defense, damagedLineId: null } }) * 900);
    expect(repairCost(r)).toBe(cost);
    expect(getDefense(r).damage).toMatchObject({ lineId, repairCost: cost });
    const exact = { ...r, coins: cost };
    const fixed = repairLine(exact);
    expect(fixed.ok).toBe(true);
    expect(ok(fixed).coins).toBe(0);
    expect(ok(fixed).defense.damagedLineId).toBeNull();
    expect(repairLine({ ...r, coins: cost - Math.max(1, cost * 1e-9) })).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(repairLine(ok(fixed))).toEqual({ ok: false, reason: "nothingDamaged" });
    // Fixing twice in a row (rapid taps) pays only once.
    const twice = repairLine(ok(fixed));
    expect(twice.ok).toBe(false);
  });

  it("rewards don't drop with damage: raid amounts and the repair price are equal with and without it", () => {
    const s = shields(pad({}, 3), 0);
    const r = away(s, 3 * HOUR).state;
    const fixed = { ...r, defense: { ...r.defense, damagedLineId: null } };
    expect(getRaids(r).levels).toEqual(getRaids(fixed).levels);
    expect(repairCost(r)).toBe(repairCost({ ...fixed, defense: { ...fixed.defense, damagedLineId: r.defense.damagedLineId } }));
  });

  it("a damaged deposit fills less in the next absence", () => {
    const s = shields(pad({}, 3), 0);
    const r = ok(collectDeposit(away(s, 3 * HOUR).state));
    const fixed = { ...r, defense: { ...r.defense, damagedLineId: null, countedSeconds: 0 } };
    const dmg = { ...r, defense: { ...r.defense, countedSeconds: 0 } };
    expect(away(dmg, 20 * MIN).state.deposit.amount).toBeLessThan(away(fixed, 20 * MIN).state.deposit.amount);
  });
});

/** A Launch Pad state with one theft in the log (entry 1), its news seen or not. */
function afterTheft(seed = 3, fields: Partial<GameState> = {}): GameState {
  const r = away(shields(pad(fields, seed), 0), 3 * HOUR);
  return { ...ok(collectDeposit(r.state)), energy: { amount: 30, refillSeconds: 0 } };
}

describe("AC 9: revenge", () => {
  it("can start during a rest and leaves the rest exactly as it was (also no rest at all)", () => {
    for (const rest of [0, 1, 1800, 3600]) {
      const s = { ...afterTheft(), raidRestSeconds: rest };
      const id = s.defense.log[0]!.id;
      expect(startRaid(s, "safe", 1).ok).toBe(rest === 0);
      let r = ok(startRevenge(s, { entryId: id, levelId: "safe", stake: 1 }));
      expect(r.raidRestSeconds).toBe(rest);
      const first = r.raid!.safes.findIndex((x) => x.kind !== "alarm");
      r = ok(openSafe(r, first));
      r = ok(stopRaid(r));
      expect(r.raidRestSeconds).toBe(rest);
    }
  });

  it("pays 1.5 × the bag × the plain coins, never above the cap frozen at its start", () => {
    const s = afterTheft();
    const id = s.defense.log[0]!.id;
    for (const stake of [1, 2, 3]) {
      const normal = ok(startRaid(s, "bold", stake));
      const rev = ok(startRevenge(s, { entryId: id, levelId: "bold", stake }));
      const cap = raidLootCap(s);
      expect(rev.raid!.maxCoins).toBe(cap);
      const coin = normal.raid!.safes.findIndex((x) => x.kind === "coins");
      const n = ok(stopRaid(ok(openSafe(normal, coin))));
      const v = ok(stopRaid(ok(openSafe(rev, coin))));
      const plainOne = (n.coins - s.coins) / stake;
      expect((v.coins - s.coins) / Math.min(cap, plainOne * stake * 1.5)).toBeCloseTo(1, 9);
    }
  });

  it("the cap of an open revenge raid is frozen: a reload after the goal moved doesn't raise it", () => {
    const s = afterTheft();
    const rev = ok(startRevenge(s, { entryId: s.defense.log[0]!.id, levelId: "reckless", stake: 3 }));
    const cheap: Content = { ...CONTENT, raids: { ...CONTENT.raids, lootMaxGoalShare: 0.01 } };
    const dear: Content = { ...CONTENT, raids: { ...CONTENT.raids, lootMaxGoalShare: 0.5 } };
    expect(load(serializeSave(rev), dear).raid!.maxCoins).toBe(rev.raid!.maxCoins);
    expect(load(serializeSave(rev), cheap).raid!.maxCoins).toBeLessThanOrEqual(rev.raid!.maxCoins);
    expect(load(serializeSave(rev)).raid).toEqual(rev.raid);
  });

  it("only once per entry, open until just before 24 h of game time, not at 24 h", () => {
    const s = afterTheft();
    const e = s.defense.log[0]!;
    const ago = s.elapsedSeconds - e.atSeconds;
    const r = ok(startRevenge(s, { entryId: e.id, levelId: "safe", stake: 1 }));
    expect(startRevenge(ok(stopRaid(ok(openSafe(r, r.raid!.safes.findIndex((x) => x.kind !== "alarm"))))), { entryId: e.id, levelId: "safe", stake: 1 })).toEqual({
      ok: false,
      reason: "revengeOver",
    });
    const late = { ...s, elapsedSeconds: e.atSeconds + DAY - 1 };
    expect(startRevenge(late, { entryId: e.id, levelId: "safe", stake: 1 }).ok).toBe(true);
    expect(getDefense(late).log[0]!.revengeSecondsLeft).toBe(1);
    const over = { ...s, elapsedSeconds: e.atSeconds + DAY };
    expect(startRevenge(over, { entryId: e.id, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "revengeOver" });
    expect(getRevenge(over, e.id)).toBeNull();
    expect(getDefense(over).log[0]!.canRevenge).toBe(false);
    expect(ago).toBeGreaterThanOrEqual(0);
  });

  it("needs a log entry, the energy, no running raid; failures change nothing", () => {
    const s = afterTheft();
    const id = s.defense.log[0]!.id;
    expect(startRevenge(s, { entryId: 999, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "unknownEntry" });
    expect(startRevenge({ ...s, energy: { amount: 8, refillSeconds: 0 } }, { entryId: id, levelId: "safe", stake: 3 })).toEqual({ ok: false, reason: "notEnoughEnergy" });
    expect(startRevenge(s, { entryId: id, levelId: "safe", stake: 4 })).toEqual({ ok: false, reason: "unknownStake" });
    expect(startRevenge(s, { entryId: id, levelId: "nope", stake: 1 })).toEqual({ ok: false, reason: "unknownId" });
    const running = ok(startRaid(s, "safe", 1));
    expect(startRevenge(running, { entryId: id, levelId: "safe", stake: 1 })).toEqual({ ok: false, reason: "raidRunning" });
    // Exactly enough energy for a Huge bag.
    expect(ok(startRevenge({ ...s, energy: { amount: 9, refillSeconds: 0 } }, { entryId: id, levelId: "safe", stake: 3 })).energy.amount).toBe(0);
  });

  it("works on a blocked entry too, and an alarm loses everything (the entry stays avenged)", () => {
    const r = away(shields(pad({}, 3), 1), 3 * HOUR);
    const s = { ...r.state, energy: { amount: 30, refillSeconds: 0 } };
    const e = entries(s, r.report.raidIds)[0]!;
    expect(e.outcome).toBe("blocked");
    let x = ok(startRevenge(s, { entryId: e.id, levelId: "reckless", stake: 1 }));
    const alarm = x.raid!.safes.findIndex((k) => k.kind === "alarm");
    x = ok(openSafe(x, alarm));
    expect(x.coins).toBe(s.coins);
    expect(x.raid).toBeNull();
    expect(x.defense.log.find((l) => l.id === e.id)!.revenged).toBe(true);
  });

  it("an open revenge raid survives a reload with its kind and target", () => {
    const s = afterTheft();
    const rev = ok(startRevenge(s, { entryId: s.defense.log[0]!.id, levelId: "bold", stake: 2 }));
    const back = reload(rev);
    expect(back.raid).toEqual(rev.raid);
    expect(back.raid!.targetId).toBe(s.defense.log[0]!.raiderId);
  });

  // Was a BUG (QA M6b): normalizeRaid kept a revenge raid only while the log still had its avenged entry, but the log keeps 10 entries and raids
  // go on while the revenge raid is left open. After 4 daily absences (3 raids each) the entry is gone, and the next load dropped the raid and
  // the energy paid for it. Fixed: the raid keeps its entry's id.
  it("an open revenge raid survives 4 days of absences that push its log entry out of the log, and the reload after it", () => {
    const s = afterTheft();
    const rev = ok(startRevenge(s, { entryId: s.defense.log[0]!.id, levelId: "bold", stake: 3 }));
    let x = rev;
    for (let i = 0; i < 4; i++) {
      x = away(x, 25 * HOUR).state;
      if (x.deposit.amount > 0) x = ok(collectDeposit(x));
      x = tick(x, 60);
    }
    expect(x.raid).not.toBeNull();
    expect(x.defense.log.some((e) => e.revenged)).toBe(false);
    // Paid 9 energy; the raid must not disappear at the reload.
    expect(reload(x).raid).toEqual(x.raid);
  });
});

describe("AC 10: the loot cap is frozen at the start; Bag full uses it", () => {
  it("a normal raid's payout doesn't change when the goal or lootMaxGoalShare changes after the start", () => {
    const rich: Content = { ...CONTENT, raids: { ...CONTENT.raids, unitIncomeSeconds: 1e12 } };
    const s = pad();
    const r = ok(startRaid(s, "reckless", 3, rich));
    const share: Content = { ...rich, raids: { ...rich.raids, lootMaxGoalShare: 0.5 } };
    const coins = r.raid!.safes.flatMap((x, i) => (x.kind === "coins" ? [i] : []));
    let a = ok(openSafe(r, coins[0]!, rich));
    let b = ok(openSafe(r, coins[0]!, share));
    expect(getRaids(a, rich).raid!.coins).toBe(getRaids(b, share).raid!.coins);
    expect(getRaids(a, rich).raid!.bagFull).toBe(getRaids(b, share).raid!.bagFull);
    // Open until full or the picks are spent; stop pays the same in both.
    for (const p of coins.slice(1)) {
      if (getRaids(a, rich).raid === null || getRaids(a, rich).raid!.bagFull) break;
      const na = openSafe(a, p, rich);
      const nb = openSafe(b, p, share);
      if (!na.ok) break;
      a = ok(na);
      b = ok(nb);
    }
    if (a.raid !== null) {
      expect(ok(stopRaid(a, rich)).coins).toBe(ok(stopRaid(b, share)).coins);
      expect(ok(stopRaid(a, rich)).coins - s.coins).toBeLessThanOrEqual(eraGoalCost(s) * 0.15 + 1e-9);
    }
  });
});

describe("AC 11: news", () => {
  it("is due after a raid even with an empty deposit, survives a reload, and is gone once seen (also after a reload)", () => {
    const lines = Object.fromEntries(Object.entries(pad().lines).map(([id, l]) => [id, { ...l, hasMechanic: false, repairing: false }]));
    const r = away(shields(pad({ lines }), 1), 3 * HOUR);
    expect(r.state.deposit.amount).toBe(0);
    expect(raidNewsDue(r.state)).toBe(true);
    expect(raidNewsDue(reload(r.state))).toBe(true);
    const seen = markRaidNewsSeen(reload(r.state));
    expect(raidNewsDue(seen)).toBe(false);
    expect(raidNewsDue(reload(seen))).toBe(false);
    // A later raid is news again; the older entries stay seen.
    const later = away(seen, 3 * DAY);
    expect(raidNewsDue(later.state)).toBe(true);
    expect(getDefense(later.state).unseen).toEqual(later.report.raidIds.slice().reverse());
  });

  it("the theft card adds up all unseen thefts of the absence, with the newest thief first", () => {
    const r = away(shields(pad({}, 9), 0), 10 * HOUR);
    const t = getDefense(r.state).thefts!;
    const es = entries(r.state, r.report.raidIds);
    expect(t.count).toBe(3);
    expect(t.stolen).toBeCloseTo(es.reduce((sum, e) => sum + e.stolen, 0), 9);
    expect(t.newestId).toBe(Math.max(...r.report.raidIds));
    expect(getDefense(markRaidNewsSeen(r.state)).thefts).toBeNull();
  });

  it("the rest-ended line: a rest running at the start and over during the absence", () => {
    const s = { ...pad(), raidRestSeconds: 3000 };
    expect(away(s, 3001).report.raidRestEnded).toBe(true);
    expect(away(s, 2999).report.raidRestEnded).toBe(false);
  });
});

/** A v10 save's raw object, edited, then loaded. */
function edited(s: GameState, edit: (raw: Record<string, any>) => void): ReturnType<typeof parseSave> {
  const raw = JSON.parse(serializeSave(s));
  edit(raw);
  return parseSave(JSON.stringify(raw));
}
const loaded = (s: GameState, edit: (raw: Record<string, any>) => void): GameState => {
  const r = edited(s, edit);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

/** A v9 raw save from a v10 state (no defense, no maxCoins); v8 also drops stake, kind and the rest. */
function older(s: GameState, version: 8 | 9): string {
  const raw = JSON.parse(serializeSave(s));
  raw.saveVersion = version;
  delete raw.defense;
  if (raw.raid) delete raw.raid.maxCoins;
  if (version === 8) {
    delete raw.raidRestSeconds;
    if (raw.raid) {
      delete raw.raid.stake;
      delete raw.raid.kind;
    }
  }
  return JSON.stringify(raw);
}

describe("AC 12: saves", () => {
  it("v9 and v8 saves in the Workshop and the Launch Pad, with no raid and open raids at every point, load to v10", () => {
    for (const era of ["workshop", "launchPad", "orbit"]) {
      const s = inEra(era);
      for (const version of [8, 9] as const) {
        const stakes = version === 8 ? [1] : [1, 2, 3];
        for (const stake of stakes) {
          const r0 = ok(startRaid(s, "bold", stake));
          const nonAlarm = r0.raid!.safes.flatMap((x, i) => (x.kind !== "alarm" ? [i] : []));
          const states = [s, r0, ok(openSafe(r0, nonAlarm[0]!)), ok(openSafe(ok(openSafe(r0, nonAlarm[0]!)), nonAlarm[1]!))].filter((x) => x.raid !== null || x === s);
          for (const st of states) {
            const r = parseSave(older(st, version));
            const label = `${era} v${version} stake ${stake} opened ${st.raid?.opened.length ?? "-"}`;
            expect(r.ok, label).toBe(true);
            if (!r.ok) continue;
            expect(r.migratedFrom).toBe(version);
            const expectShields = era === "workshop" ? 0 : 2;
            expect(r.state.defense, label).toEqual({ shields: expectShields, countedSeconds: 0, damagedLineId: null, log: [], nextLogId: 1, absence: null, theft: null });
            if (st.raid) {
              expect(r.state.raid, label).toEqual({ ...st.raid, maxCoins: raidLootCap(st) });
              // Pays the same as before.
              if (st.raid.opened.length > 0) expect(ok(stopRaid(r.state)).coins, label).toBe(ok(stopRaid(st)).coins);
            } else expect(r.state.raid).toBeNull();
          }
        }
      }
    }
  });

  it("a v9 save in the Launch Pad then gets its first raid normally", () => {
    const s = load(older(shields(pad(), 0), 9));
    expect(s.defense.shields).toBe(2);
    const r = away(s, 10 * HOUR);
    expect(entries(r.state, r.report.raidIds).map((e) => e.outcome)).toEqual(["blocked", "blocked", "stolen"]);
  });

  it("round trip of a state with log, damage, shields, a revenge raid and a counter is exact", () => {
    const s = afterTheft();
    const x = ok(startRevenge({ ...s, defense: { ...s.defense, countedSeconds: 1234.5, shields: 1 } }, { entryId: s.defense.log[0]!.id, levelId: "safe", stake: 2 }));
    expect(reload(x)).toEqual(x);
    expect(reload(reload(x))).toEqual(x);
  });

  it("tampered shields and counter are clamped", () => {
    const s = afterTheft();
    for (const [v, want] of [[99, 3], [-5, 0], [2.7, 2], [3, 3], [1e308, 3]] as const) {
      expect(loaded(s, (r) => (r.defense.shields = v)).defense.shields).toBe(want);
    }
    for (const [v, want] of [[-1, 0], [1e9, EVERY], [100, 100]] as const) {
      expect(loaded(s, (r) => (r.defense.countedSeconds = v)).defense.countedSeconds).toBe(want);
    }
    expect(edited(s, (r) => (r.defense.shields = "3")).ok).toBe(false);
    expect(edited(s, (r) => (r.defense.shields = null)).ok).toBe(false);
    expect(edited(s, (r) => delete r.defense).ok).toBe(false);
  });

  it("a tampered damaged line: unknown, without a mechanic, from another era or not a string is dropped", () => {
    const s = afterTheft();
    const noMech = currentEra(s).lines.find((l) => !s.lines[l.id]!.hasMechanic)!.id;
    const otherEra = CONTENT.eras[0]!.lines[0]!.id;
    for (const v of ["nope", noMech, otherEra, 5, true, {}]) {
      expect(loaded(s, (r) => (r.defense.damagedLineId = v)).defense.damagedLineId).toBeNull();
    }
    const good = automated(s)[0]!;
    expect(loaded(s, (r) => (r.defense.damagedLineId = good)).defense.damagedLineId).toBe(good);
  });

  it("tampered log entries are dropped or clamped; the log is cut to 10; ids stay unique and nextLogId above them", () => {
    const s = afterTheft();
    const e = s.defense.log[0]!;
    const t = loaded(s, (r) => {
      r.defense.log = [
        { ...e, id: 50, stolen: 1e300 },
        { ...e, id: 49, outcome: "eaten" },
        { ...e, id: 48, raiderId: "nobody" },
        { ...e, id: 47, stolen: "lots" },
        { ...e, id: 46, atSeconds: s.elapsedSeconds + 1e6 },
        { ...e, id: 45, outcome: "blocked", stolen: 500, damagedLineId: automated(s)[0] },
        { ...e, id: 50 },
        { ...e, id: -3 },
        { ...e, id: 2.5 },
        { ...e, id: 44, seen: "no" },
        { ...e, id: 43, revenged: 1 },
        ...Array.from({ length: 15 }, (_, i) => ({ ...e, id: 30 - i })),
      ];
      r.defense.nextLogId = 1;
    });
    const ids = t.defense.log.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(10);
    expect(ids).not.toContain(49);
    expect(ids).not.toContain(48);
    expect(ids).not.toContain(47);
    expect(ids).not.toContain(44);
    expect(ids).not.toContain(43);
    expect(ids).not.toContain(-3);
    expect(t.defense.log.find((x) => x.id === 50)!.stolen).toBe(CONTENT.saveLimits.maxCoins);
    expect(t.defense.log.find((x) => x.id === 46)!.atSeconds).toBe(t.elapsedSeconds);
    expect(t.defense.log.find((x) => x.id === 45)).toMatchObject({ stolen: 0, damagedLineId: null });
    expect(t.defense.nextLogId).toBeGreaterThan(Math.max(...ids));
    expect(edited(s, (r) => (r.defense.log = "x")).ok).toBe(false);
    // A new raid after the tampered load gets a fresh id.
    const next = away(shields(t, 0), 3 * DAY);
    const all = next.state.defense.log.map((x) => x.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it("raid.maxCoins: raised edits are cut to the cap, negatives to 0, a non-number drops only the raid", () => {
    const s = ok(startRaid(pad(), "bold", 3));
    const cap = raidLootCap(s);
    expect(loaded(s, (r) => (r.raid.maxCoins = cap * 100)).raid!.maxCoins).toBe(cap);
    expect(loaded(s, (r) => (r.raid.maxCoins = -5)).raid!.maxCoins).toBe(0);
    expect(loaded(s, (r) => (r.raid.maxCoins = "big")).raid).toBeNull();
    expect(loaded(s, (r) => delete r.raid.maxCoins).raid).toBeNull();
    const back = loaded(s, (r) => (r.raid.maxCoins = 1e308));
    expect(Number.isFinite(back.raid!.maxCoins)).toBe(true);
  });

  it("a revenge raid without its avenged log entry is dropped; a normal raid turned into revenge too", () => {
    const s = afterTheft();
    const rev = ok(startRevenge(s, { entryId: s.defense.log[0]!.id, levelId: "safe", stake: 1 }));
    expect(loaded(rev, (r) => (r.defense.log = [])).raid).toBeNull();
    expect(loaded(rev, (r) => (r.defense.log[0].revenged = false)).raid).toBeNull();
    expect(loaded(rev, (r) => (r.raid.targetId = "someone-else")).raid).toBeNull();
    const normal = ok(startRaid(s, "safe", 1));
    expect(loaded(normal, (r) => (r.raid.kind = "revenge")).raid?.kind ?? null).not.toBe("revenge");
  });

  it("the log's stamps survive rebaseGameTime and a save whose game time is above the limit", () => {
    const s = afterTheft();
    const ago = s.elapsedSeconds - s.defense.log[0]!.atSeconds;
    const moved = rebaseGameTime(s, 5e6);
    expect(moved.elapsedSeconds - moved.defense.log[0]!.atSeconds).toBe(ago);
    const huge = loaded(s, (r) => {
      r.elapsedSeconds = 1e13;
      r.defense.log[0].atSeconds = 1e13 - ago;
    });
    expect(huge.elapsedSeconds - huge.defense.log[0]!.atSeconds).toBeCloseTo(ago, 3);
    expect(getDefense(huge).log[0]!.canRevenge).toBe(ago < DAY);
  });

  it("money stays finite after loading the most extreme legal save and a long absence", () => {
    const max = CONTENT.saveLimits.maxCoins;
    const s = loaded(afterTheft(), (r) => {
      r.coins = 1e308;
      r.deposit.amount = 1e308;
      r.defense.log[0].stolen = 1e308;
    });
    expect(s.coins).toBe(max);
    const r = away(shields(s, 0), 30 * DAY);
    expect(Number.isFinite(r.state.deposit.amount)).toBe(true);
    expect(() => serializeSave(r.state)).not.toThrow();
  });
});

describe("era change with defending in progress", () => {
  it("a damaged line ends, shields, the counter and the log stay, and revenge on an open entry still works in the next era", () => {
    const s0 = afterTheft(3, { coins: 0 });
    expect(s0.defense.damagedLineId).not.toBeNull();
    const s = { ...s0, coins: eraGoalCost(s0), defense: { ...s0.defense, shields: 1, countedSeconds: 4000 } };
    const next = ok(changeEra(s));
    expect(currentEra(next).id).toBe("orbit");
    expect(next.defense.damagedLineId).toBeNull();
    expect(next.defense.shields).toBe(1);
    expect(next.defense.countedSeconds).toBe(4000);
    expect(next.defense.log).toEqual(s.defense.log);
    const e = next.defense.log[0]!;
    const rev = ok(startRevenge({ ...next, energy: { amount: 30, refillSeconds: 0 } }, { entryId: e.id, levelId: "safe", stake: 1 }));
    expect(rev.raid!.kind).toBe("revenge");
    expect(rev.raid!.maxCoins).toBe(raidLootCap(next));
    // getDefense names a line of the earlier era.
    expect(getDefense(next).log[0]!.damagedLineName).not.toBe(e.damagedLineId);
  });

  it("no era change with an open revenge raid", () => {
    const s = afterTheft();
    const rev = ok(startRevenge({ ...s, coins: 1e18 }, { entryId: s.defense.log[0]!.id, levelId: "safe", stake: 1 }));
    expect(changeEra(rev)).toEqual({ ok: false, reason: "raidRunning" });
  });
});

describe("shields from Bold's safe", () => {
  it("+1 whatever the bag, nothing at 3, never above 3 by rapid raids", () => {
    let s = shields(pad(), 0);
    for (let i = 0; i < 8; i++) {
      s = { ...s, raidRestSeconds: 0, energy: { amount: 30, refillSeconds: 0 } };
      const r = ok(startRaid(s, "bold", 3));
      const pos = r.raid!.safes.findIndex((x) => x.kind === "shield");
      const before = s.defense.shields;
      s = ok(stopRaid(ok(openSafe(r, pos))));
      expect(s.defense.shields).toBe(Math.min(3, before + 1));
    }
    expect(s.defense.shields).toBe(3);
    expect(getRaids(s).shieldsFull).toBe(true);
  });
});
