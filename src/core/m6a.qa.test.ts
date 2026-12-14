/**
 * Independent QA of docs/milestones/M6a.md §5.1 (criteria 1-10) and §8 (decision H: one raid's coins at most 15% of the era goal).
 * Expected numbers come from the plan (costs 3/6/9, rest 3600 s, cap 0.15 × goal, unit cap 0.0025 × goal), not from raid.ts.
 */
import { describe, expect, it } from "vitest";
import { CONTENT, type Content } from "../content";
import { eraGoalCost } from "./actions";
import { changeEra } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { noteWallClock, returnFromAway } from "./offline";
import { tick } from "./production";
import { getRaids, openSafe, raidContents, startRaid, stopRaid } from "./raid";
import { parseSave, serializeSave } from "./save";
import type { GameState } from "./state";
import { ok } from "./testing";
import { pickTurboCard } from "./turbo";

const REST = 3600;
const REFILL = 20 * 60;
const T0 = 1_700_000_000_000;
const LEVELS = ["safe", "bold", "reckless"];

const at = (era: string, amount = 10, fields: Partial<GameState> = {}, seed = 1): GameState => ({
  ...startState(seed, typicalStart(era, CONTENT), CONTENT),
  energy: { amount, refillSeconds: 0 },
  ...fields,
});
const load = (json: string, content: Content = CONTENT): GameState => {
  const r = parseSave(json, content);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const reload = (s: GameState, content: Content = CONTENT): GameState => load(serializeSave(s), content);
const positions = (s: GameState, pred: (k: string, units: number) => boolean): number[] =>
  s.raid!.safes.flatMap((safe, i) => (pred(safe.kind, safe.kind === "coins" ? safe.units : 0) ? [i] : []));
/** Content where income is so high that every raid's unit sits at the 0.25% cap. */
const RICH: Content = { ...CONTENT, raids: { ...CONTENT.raids, unitIncomeSeconds: 1e12 } };

describe("AC 1: costs and failures", () => {
  it.each(LEVELS)("%s costs 3, 6, 9; unknown stakes fail; too little energy changes nothing", (id) => {
    for (const [stake, cost] of [[1, 3], [2, 6], [3, 9]] as const) {
      const s = ok(startRaid(at("workshop", 10), id, stake));
      expect(s.energy.amount).toBe(10 - cost);
      expect(s.raid).toMatchObject({ stake, kind: "normal" });
      const poor = at("workshop", cost - 1);
      expect(startRaid(poor, id, stake)).toEqual({ ok: false, reason: "notEnoughEnergy" });
      expect(ok(startRaid(at("workshop", cost), id, stake)).energy.amount).toBe(0);
    }
    for (const bad of [0, 4, 2.5, -1, NaN, Infinity]) expect(startRaid(at("workshop", 50), id, bad)).toEqual({ ok: false, reason: "unknownStake" });
  });

  it("view: plain cost 3, stakes 6 and 9 in the view, minEnergy 3", () => {
    const v = getRaids(at("workshop", 5));
    expect(v.minEnergy).toBe(3);
    for (const l of v.levels) {
      expect(l.energy).toBe(3);
      expect(l.stakes.map((x) => [x.stake, x.energy, x.canStart])).toEqual([[1, 3, true], [2, 6, false], [3, 9, false]]);
    }
  });
});

describe("AC 2/3: a bigger bag pays exactly ×2/×3, and the view shows what is paid", () => {
  it.each(LEVELS)("%s: same seed and picks, all outcomes", (id) => {
    for (let seed = 1; seed <= 60; seed++) {
      const base = at("factory", 10, {}, seed);
      const results: { coins: number; energy: number; outcome: string }[] = [];
      for (const stake of [1, 2, 3]) {
        const shown = getRaids(base).levels.find((l) => l.id === id)!.stakes.find((x) => x.stake === stake)!;
        let s = ok(startRaid(base, id, stake));
        const before = { coins: s.coins, energy: s.energy.amount };
        let expectedCoins = 0;
        let expectedEnergy = 0;
        let outcome = "stopped";
        for (const p of [seed % 9, (seed + 4) % 9, (seed + 7) % 9]) {
          if (!s.raid) break;
          const safe = s.raid.safes[p]!;
          const row = shown.safes.find((r) => JSON.stringify(r.safe) === JSON.stringify(safe))!;
          const r = openSafe(s, p);
          s = ok(r);
          if (safe.kind === "alarm") {
            outcome = "alarm";
            expectedCoins = 0;
            expectedEnergy = 0;
            break;
          }
          expectedCoins += row.coins;
          expectedEnergy += row.energy;
        }
        if (s.raid) s = ok(stopRaid(s));
        expect(s.coins - before.coins).toBeCloseTo(expectedCoins, 6);
        expect(s.energy.amount - before.energy).toBe(expectedEnergy);
        expect(s.raidRestSeconds).toBe(REST);
        results.push({ coins: s.coins - before.coins, energy: s.energy.amount - before.energy, outcome });
      }
      expect(new Set(results.map((r) => r.outcome)).size).toBe(1);
      for (const k of [2, 3]) {
        expect(results[k - 1]!.coins).toBeCloseTo(results[0]!.coins * k, 4);
        expect(results[k - 1]!.energy).toBe(results[0]!.energy * k);
      }
    }
  });

  it("Bold's energy safe gives +3, +6, +9", () => {
    for (const stake of [1, 2, 3]) {
      let s = ok(startRaid(at("workshop", 10), "bold", stake));
      s = ok(stopRaid(ok(openSafe(s, positions(s, (k) => k === "energy")[0]!))));
      expect(s.energy.amount).toBe(10 - 3 * stake + 3 * stake);
    }
  });
});

describe("Decision H: the cap of 15% of the era goal, at the unit limit, reloaded halfway", () => {
  for (const era of ["workshop", "orbit", "galaxy"]) {
    it(`${era}: Huge bag Reckless, one jackpot fills the bag, the rest is refused, reloaded after each step`, () => {
      const base = at(era, 10, {}, 3);
      const goal = eraGoalCost(base, RICH);
      const cap = goal * 0.15;
      const view = getRaids(base, RICH);
      const huge = view.levels.find((l) => l.id === "reckless")!.stakes.find((x) => x.stake === 3)!;
      for (const row of huge.safes) expect(row.coins).toBeLessThanOrEqual(cap + 1e-6);
      let s = reload(ok(startRaid(base, "reckless", 3, RICH)), RICH);
      expect(s.raid!.unit).toBeCloseTo(goal * 0.0025, 6);
      const jackpots = positions(s, (k, u) => k === "coins" && u === 25);
      const eight = positions(s, (k, u) => k === "coins" && u === 8)[0]!;
      s = reload(ok(openSafe(s, jackpots[0]!, RICH)), RICH);
      // One jackpot: 25U × 3 = 75U = 18.75% of the goal: capped already.
      expect(getRaids(s, RICH).raid!.coins).toBeCloseTo(cap, 6);
      expect(getRaids(s, RICH).raid!.maxCoins).toBeCloseTo(cap, 6);
      // Bag full (user, 2026-12-15): the second jackpot and the 8U are refused; only stopping is left.
      expect(getRaids(s, RICH).raid!.bagFull).toBe(true);
      expect(openSafe(s, jackpots[1]!, RICH)).toEqual({ ok: false, reason: "bagFull" });
      expect(openSafe(s, eight, RICH)).toEqual({ ok: false, reason: "bagFull" });
      s = reload(s, RICH);
      for (const c of raidContents(s.raid!, getRaids(s, RICH).raid!.maxCoins)) expect(c.coins).toBeLessThanOrEqual(cap + 1e-6);
      const before = s.coins;
      const r = stopRaid(s, RICH);
      const end = ok(r);
      expect(end.raid).toBeNull();
      expect(end.coins - before).toBeCloseTo(cap, 4);
      const e = r.ok ? r.events.at(-1) : undefined;
      expect(e).toMatchObject({ type: "raidEnded", outcome: "stopped", stake: 3 });
      if (e?.type === "raidEnded") expect(e.coins).toBeCloseTo(cap, 4);
    });
  }

  it("AC 6: a unit edited far above the limit is clamped, and a 3× raid still pays at most the cap", () => {
    let s = ok(startRaid(at("workshop", 10, {}, 5), "reckless", 3));
    const goal = eraGoalCost(s);
    s = load(serializeSave({ ...s, raid: { ...s.raid!, unit: 1e300 } }));
    expect(s.raid!.unit).toBeCloseTo(goal * 0.0025, 6);
    const p = positions(s, (k, u) => k === "coins" && u === 8)[0]!;
    s = reload(ok(openSafe(s, p)));
    // 8U × 3 at the unit limit = 6% of the goal: under the cap.
    expect(getRaids(s).raid!.coins).toBeCloseTo(goal * 0.0025 * 8 * 3, 4);
    const before = s.coins;
    const end = ok(stopRaid(s));
    expect(end.coins - before).toBeCloseTo(goal * 0.0025 * 24, 4);
  });

  it("a plain raid at the unit limit never reaches the cap (best 58U = 14.5%)", () => {
    const base = at("workshop", 10, {}, 8);
    const goal = eraGoalCost(base, RICH);
    let s = ok(startRaid(base, "reckless", 1, RICH));
    const best = [...positions(s, (k, u) => k === "coins" && u === 25), positions(s, (_k, u) => u === 8)[0]!];
    const c0 = s.coins;
    for (const p of best) s = ok(openSafe(s, p, RICH));
    expect(s.coins - c0).toBeCloseTo(goal * 0.0025 * 58, 4);
  });
});

describe("AC 4/5: the rest", () => {
  const ended = (outcome: "stop" | "finish" | "alarm"): GameState => {
    let s = ok(startRaid(at("workshop", 10, {}, 11), "reckless", 2));
    if (outcome === "alarm") return ok(openSafe(s, positions(s, (k) => k === "alarm")[0]!));
    const good = positions(s, (k) => k === "coins");
    s = ok(openSafe(s, good[0]!));
    if (outcome === "stop") return ok(stopRaid(s));
    for (const p of good.slice(1, 3)) s = ok(openSafe(s, p));
    return s;
  };

  it.each(["stop", "finish", "alarm"] as const)("after %s: no raid for 3600 s of game time, then one can", (how) => {
    const s = ended(how);
    expect(s.raid).toBeNull();
    expect(s.raidRestSeconds).toBe(REST);
    const rich = { ...s, energy: { amount: 30, refillSeconds: 0 } };
    for (const level of LEVELS) for (const stake of [1, 2, 3]) expect(startRaid(rich, level, stake)).toEqual({ ok: false, reason: "raidResting" });
    expect(getRaids(rich).levels.every((l) => l.stakes.every((x) => !x.canStart))).toBe(true);
    expect(getRaids(rich).rest).toMatchObject({ secondsLeft: REST, length: REST });
    expect(startRaid(tick(rich, REST - 0.01), "safe").ok).toBe(false);
    expect(startRaid(tick(rich, REST), "safe").ok).toBe(true);
    expect(getRaids(tick(rich, REST)).rest).toBeNull();
  });

  it("the rest is the same in one long step, in 1 s steps and in 0.016 s steps", () => {
    const s = ended("stop");
    const one = tick(s, REST);
    let many = s;
    for (let i = 0; i < REST; i++) many = tick(many, 1);
    let frames = s;
    for (let i = 0; i < REST / 0.016; i++) frames = tick(frames, 0.016);
    expect(one.raidRestSeconds).toBe(0);
    expect(many.raidRestSeconds).toBe(0);
    expect(frames.raidRestSeconds).toBe(0);
    let half = s;
    for (let i = 0; i < 1000; i++) half = tick(half, 1.8);
    expect(half.raidRestSeconds).toBeCloseTo(REST / 2, 6);
  });

  it("energy refills during the rest exactly as without it", () => {
    const s = { ...ended("alarm"), energy: { amount: 1, refillSeconds: 300 } };
    const free = { ...s, raidRestSeconds: 0 };
    for (const dt of [10, REFILL, REST, 5 * REST]) expect(tick(s, dt).energy).toEqual(tick(free, dt).energy);
    expect(getRaids(s).rest!.energyAtEnd).toBe(tick(free, REST).energy.amount);
  });

  it("the rest runs away: short and deposit absences, many short ones, a month", () => {
    const s = noteWallClock(ended("stop"), T0);
    const short = returnFromAway(s, T0 + 30_000);
    expect(short.report.mode).toBe("short");
    expect(short.state.raidRestSeconds).toBeCloseTo(REST - 30, 6);
    let step = s;
    for (let i = 1; i <= 120; i++) step = returnFromAway(step, T0 + i * 30_000).state;
    expect(step.raidRestSeconds).toBe(0);
    const deposit = returnFromAway(s, T0 + 20 * 60_000);
    expect(deposit.report.mode).toBe("deposit");
    expect(deposit.state.raidRestSeconds).toBeCloseTo(REST - 1200, 6);
    expect(returnFromAway(s, T0 + REST * 1000).state.raidRestSeconds).toBe(0);
    const month = returnFromAway(s, T0 + 31 * 24 * REST * 1000).state;
    expect(month.raidRestSeconds).toBe(0);
    expect(startRaid(month, "reckless", 3).ok).toBe(true);
    // A clock set back doesn't count down the rest.
    expect(returnFromAway(s, T0 - 10 * REST * 1000).state.raidRestSeconds).toBe(REST);
  });

  it("rapid repeated starts after the rest: only one raid starts, then a rest again", () => {
    let s = tick({ ...ended("stop"), energy: { amount: 30, refillSeconds: 0 } }, REST);
    s = ok(startRaid(s, "safe", 3));
    expect(startRaid(s, "safe", 3)).toEqual({ ok: false, reason: "raidRunning" });
    s = ok(stopRaid(ok(openSafe(s, 0))));
    expect(startRaid(s, "safe", 1)).toEqual({ ok: false, reason: "raidResting" });
  });
});

describe("AC 6/7: saves", () => {
  it("an open raid at every point and every stake reloads to the same raid and pays the same", () => {
    for (const id of LEVELS) {
      for (const stake of [1, 2, 3]) {
        const s0 = ok(startRaid(at("launchPad", 10, {}, 21), id, stake));
        const safe = positions(s0, (k) => k !== "alarm");
        let a = s0;
        let b = reload(s0);
        expect(b.raid).toEqual(a.raid);
        for (const p of safe.slice(0, 2)) {
          if (!a.raid) break;
          a = ok(openSafe(a, p));
          b = reload(ok(openSafe(b, p)));
          expect(b.raid).toEqual(a.raid);
          expect(getRaids(b).raid).toEqual(getRaids(a).raid);
        }
        if (a.raid) {
          if (a.raid.opened.length === 0) continue;
          a = ok(stopRaid(a));
          b = ok(stopRaid(b));
        }
        expect(b.coins).toBeCloseTo(a.coins, 6);
        expect(b.energy).toEqual(a.energy);
        expect(b.raidRestSeconds).toBe(REST);
      }
    }
  });

  it("v8 saves with an open raid at 0, 1, 2 opened load with stake 1, pay the v8 amount (units × unit), and start a rest", () => {
    for (const id of LEVELS) {
      const start = ok(startRaid(at("orbit", 10, {}, 31), id));
      const good = positions(start, (k) => k === "coins" || k === "empty" || k === "energy");
      for (let opened = 0; opened <= 2; opened++) {
        let s = start;
        for (const p of good.slice(0, opened)) s = ok(openSafe(s, p));
        const v8 = JSON.parse(serializeSave(s));
        v8.saveVersion = 8;
        delete v8.raidRestSeconds;
        delete v8.raid.stake;
        delete v8.raid.kind;
        const loaded = parseSave(JSON.stringify(v8));
        if (!loaded.ok) throw new Error(loaded.error);
        expect(loaded.migratedFrom).toBe(8);
        let l = loaded.state;
        expect(l.raid).toEqual({ ...s.raid, stake: 1, kind: "normal" });
        expect(l.raidRestSeconds).toBe(0);
        const p = good[opened]!;
        l = ok(openSafe(l, p));
        if (l.raid) l = ok(stopRaid(l));
        const units = [...s.raid!.opened, p].reduce((u, q) => u + (s.raid!.safes[q]!.kind === "coins" ? (s.raid!.safes[q] as { units: number }).units : 0), 0);
        expect((l.coins - s.coins) / Math.max(1, units * s.raid!.unit)).toBeCloseTo(units > 0 ? 1 : 0, 9);
        expect(l.raidRestSeconds).toBe(REST);
      }
    }
  });

  it("a v8 save without a raid has no rest; level ids unchanged", () => {
    const v8 = JSON.parse(serializeSave(at("workshop")));
    v8.saveVersion = 8;
    delete v8.raidRestSeconds;
    const l = load(JSON.stringify(v8));
    expect(l.raid).toBeNull();
    expect(l.raidRestSeconds).toBe(0);
    expect(CONTENT.raids.levels.map((x) => x.id)).toEqual(LEVELS);
  });
});

describe("AC 8: edited saves", () => {
  const withRaid = ok(startRaid(at("workshop", 10, {}, 41), "bold", 2));
  const edit = (f: (raw: Record<string, any>) => void) => {
    const raw = JSON.parse(serializeSave(withRaid));
    f(raw);
    return parseSave(JSON.stringify(raw));
  };

  it.each([0, 4, 2.5, -1, "x", "2", null, true, 1e308, [2]])("stake %s loads without the raid", (stake) => {
    const r = edit((raw) => (raw.raid.stake = stake));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.raid).toBeNull();
      expect(Number.isFinite(r.state.coins)).toBe(true);
      expect(r.state.energy).toEqual(withRaid.energy);
    }
  });

  it("a missing stake or kind, or an unknown kind, loads without the raid", () => {
    for (const f of [(raw: any) => delete raw.raid.stake, (raw: any) => delete raw.raid.kind, (raw: any) => (raw.raid.kind = "revenge"), (raw: any) => (raw.raid.kind = 1), (raw: any) => (raw.raid.kind = "")]) {
      const r = edit(f);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.state.raid).toBeNull();
    }
  });

  it("stakes 1, 2, 3 survive; a stake that leaves the content but is within maxRaidStake still loads", () => {
    for (const stake of [1, 2, 3]) {
      const r = edit((raw) => (raw.raid.stake = stake));
      expect(r.ok && r.state.raid?.stake).toBe(stake);
    }
    const fewer: Content = { ...CONTENT, raids: { ...CONTENT.raids, stakes: [1] } };
    const r = parseSave(serializeSave(withRaid), fewer);
    expect(r.ok && r.state.raid?.stake).toBe(2);
  });

  it.each([
    [-5, 0],
    [-1e308, 0],
    [0, 0],
    [1800.5, 1800.5],
    [3600, 3600],
    [3601, 3600],
    [1e308, 3600],
  ])("rest %s is clamped to %s", (rest, want) => {
    const r = parseSave(JSON.stringify({ ...JSON.parse(serializeSave(at("workshop"))), raidRestSeconds: rest }));
    expect(r.ok && r.state.raidRestSeconds).toBe(want);
  });

  it("a rest that is not a finite number refuses the save (like every other number); a rest before the raids' era is 0", () => {
    for (const rest of ["x", null, "1e999"]) expect(parseSave(JSON.stringify({ ...JSON.parse(serializeSave(at("workshop"))), raidRestSeconds: rest })).ok).toBe(false);
    expect(parseSave(serializeSave(at("workshop")).replace('"raidRestSeconds":0', '"raidRestSeconds":1e999')).ok).toBe(false);
    const garage = JSON.parse(serializeSave(at("garage")));
    expect(load(JSON.stringify({ ...garage, raidRestSeconds: 2000 })).raidRestSeconds).toBe(0);
  });

  it("an edited save with a raid open and a rest running: the raid still ends, then a full rest", () => {
    let s = load(JSON.stringify({ ...JSON.parse(serializeSave(withRaid)), raidRestSeconds: 100 }));
    expect(s.raid).not.toBeNull();
    s = ok(stopRaid(ok(openSafe(s, positions(s, (k) => k !== "alarm")[0]!))));
    expect(s.raidRestSeconds).toBe(REST);
  });
});

describe("AC 9/10: era change and the Turbo energy card", () => {
  it("the rest is kept through an era change and keeps counting in the new era", () => {
    let s = ok(stopRaid(ok(openSafe(ok(startRaid(at("workshop", 10, {}, 51), "safe")), 0))));
    s = tick(s, 600);
    const left = s.raidRestSeconds;
    expect(left).toBeCloseTo(REST - 600, 6);
    const moved = ok(changeEra({ ...s, coins: eraGoalCost(s) * 2 }));
    expect(moved.raidRestSeconds).toBe(left);
    expect(startRaid({ ...moved, energy: { amount: 30, refillSeconds: 0 } }, "safe")).toEqual({ ok: false, reason: "raidResting" });
    expect(reload(moved).raidRestSeconds).toBe(left);
    expect(tick(moved, left).raidRestSeconds).toBe(0);
  });

  it("no era change while a raid is open, at any stake", () => {
    for (const stake of [1, 2, 3]) {
      const s = ok(startRaid(at("workshop", 10), "safe", stake));
      expect(changeEra({ ...s, coins: eraGoalCost(s) * 2 })).toEqual({ ok: false, reason: "raidRunning" });
    }
  });

  it("the Turbo energy card gives +1 during the rest and never changes it", () => {
    const rested = ok(stopRaid(ok(openSafe(ok(startRaid(at("factory", 4, {}, 61), "safe")), 0))));
    const full = { ...rested, turbo: { ...rested.turbo, charge: CONTENT.turbo.tapsToFill, restSeconds: 0, cards: ["energy" as const] } };
    const r = pickTurboCard(full, "energy");
    const s = ok(r);
    expect(s.energy.amount).toBe(full.energy.amount + 1);
    expect(s.raidRestSeconds).toBe(full.raidRestSeconds);
    expect(startRaid(s, "safe")).toEqual({ ok: false, reason: "raidResting" });
  });
});
