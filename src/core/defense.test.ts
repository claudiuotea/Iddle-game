import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { getCapsule } from "./capsule";
import { toAnalytics } from "./analytics";
import { creditAwayWithRaids, getDefense, markRaidNewsSeen, raidNewsDue, repairCost, repairLine } from "./defense";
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

  it("never more than 2 raids or 1 theft in any 24 h of game time, nor 2 thefts in one absence, for random absences (AC 4, 5)", () => {
    const rng = createRng(11);
    for (let run = 0; run < 60; run++) {
      const list = Array.from({ length: 40 }, () => (rng.next() < 0.5 ? rng.int(1, 120) * MIN : rng.int(2, 30) * HOUR));
      const { raids, perAbsence } = absences(withShields(launchPad(), rng.int(0, 3)), list, rng.int(10, 3000));
      const all = absences(withShields(launchPad(), 0), list, 60).state;
      for (const log of [raids, all.defense.log]) {
        for (const e of log) {
          const inDay = log.filter((x) => x.atSeconds > e.atSeconds - D.windowSeconds && x.atSeconds <= e.atSeconds);
          expect(inDay.length).toBeLessThanOrEqual(D.maxRaidsPerWindow);
          expect(inDay.filter((x) => x.outcome === "stolen").length).toBeLessThanOrEqual(D.maxTheftsPerWindow);
        }
      }
      for (const outcomes of perAbsence) expect(outcomes.filter((o) => o === "stolen").length).toBeLessThanOrEqual(1);
    }
  });

  it("a raid comes only when it could steal: not after a theft in the same absence, never just to use a shield (AC 5)", () => {
    const s = withShields(launchPad(), 0);
    // A long absence without shields: one theft, then nothing.
    expect(creditAwayWithRaids(s, 30 * HOUR).raidIds).toEqual([1]);
    // With 3 shields: two blocks (the day's limit), a third block when the first leaves the window, then the theft.
    const shielded = creditAwayWithRaids(withShields(s, 3), 30 * HOUR).state.defense.log;
    expect(shielded.map((e) => e.outcome)).toEqual(["stolen", "blocked", "blocked", "blocked"]);
    expect(shielded.map((e) => e.atSeconds - s.elapsedSeconds).reverse()).toEqual([2.5 * HOUR, 4.5 * HOUR, 26.5 * HOUR, 28.5 * HOUR]);
    // After a theft, shields wait: no raid comes while the theft is in the window.
    const robbed = creditAwayWithRaids(s, 3 * HOUR).state;
    const again = creditAwayWithRaids({ ...withShields(robbed, 3), defense: { ...robbed.defense, shields: 3 } }, 20 * HOUR);
    expect(again.raidIds).toEqual([]);
    expect(again.state.defense.shields).toBe(3);
    expect(again.state.defense.countedSeconds).toBe(D.raidEverySeconds);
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

  it("a theft takes 30-50% of the deposit at that moment, keeps its filled time, damages a line, and is the same every time (AC 7, 8)", () => {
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
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(D.stealShare[0]);
    expect(Math.max(...shares)).toBeLessThanOrEqual(D.stealShare[1]);
    expect(new Set(shares).size).toBeGreaterThan(30);
  });

  it("the deposit fills at the damaged rate after the theft, and a second theft damages nothing new (AC 8)", () => {
    const s = withShields(launchPad(), 0);
    const away = creditAwayWithRaids(s, 4 * HOUR).state;
    const atRaid = creditAwayWithRaids(s, 2.5 * HOUR).state;
    expect(away.deposit.amount - atRaid.deposit.amount).toBeCloseTo(creditAway(atRaid, 1.5 * HOUR).earned, 6);
    expect(creditAway(atRaid, 1.5 * HOUR).earned).toBeLessThan(creditAway({ ...atRaid, defense: { ...atRaid.defense, damagedLineId: null } }, 1.5 * HOUR).earned);
    // A day later, with the line still damaged: the next theft only steals.
    const later = creditAwayWithRaids(away, 30 * HOUR).state;
    expect(later.defense.log[0]).toMatchObject({ outcome: "stolen", damagedLineId: null });
    expect(later.defense.damagedLineId).toBe(away.defense.damagedLineId);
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
    for (let i = 0; i < 14; i++) s = creditAwayWithRaids(s, 25 * HOUR).state;
    expect(s.defense.log).toHaveLength(D.logSize);
    expect(s.defense.log.map((e) => e.id)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
    expect(s.defense.nextLogId).toBe(15);
  });

  it("returnFromAway reports the raids and sends their events after 'returned'; short absences and a clock set back have none (AC 13)", () => {
    const s = noteWallClock(withShields(launchPad(), 1), T0);
    const back = returnFromAway(s, T0 + 5 * HOUR * 1000);
    expect(back.report.raidIds).toEqual([1, 2]);
    expect(back.events.map((e) => e.type).slice(0, 3)).toEqual(["returned", "raided", "raided"]);
    expect(returnFromAway(s, T0 + 59_000).report.raidIds).toEqual([]);
    const backward = returnFromAway(noteWallClock(s, T0 + 10 * HOUR * 1000), T0);
    expect(backward.report.raidIds).toEqual([]);
    // A forward jump is capped at 30 days, and then the window's limits hold: one theft at most.
    const jump = returnFromAway(withShields(s, 0), T0 + 400 * 24 * HOUR * 1000);
    expect(jump.report.raidIds).toEqual([1]);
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
