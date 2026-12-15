/**
 * Independent QA of docs/milestones/M5a.md §7. The expected numbers are written down here from §3 of the plan and
 * calculated by this file, never read from the content or from raid.ts.
 */
import { describe, expect, it } from "vitest";
import { CONTENT, type SafeDef } from "../content";
import { toAnalytics } from "./analytics";
import { eraGoalCost } from "./actions";
import { changeEra, previewEraChange } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { noteWallClock, returnFromAway } from "./offline";
import { tick } from "./production";
import { getRaids, openSafe, raidContents, startRaid, stopRaid } from "./raid";
import { parseSave, serializeSave } from "./save";
import { createInitialState, type GameState } from "./state";
import { ok } from "./testing";

const REFILL = 20 * 60;
const HOUR = 3600;
const T0 = 1_700_000_000_000;

/** §3.2, the nine safes: coins in U, "e" = +3 energy, "x" = alarm. Since M6a (M6a.md §3.1) every level costs 3 and the safes are scaled. */
type Plan = number | "e" | "x";
const PLAN: Record<string, { energy: number; safes: Plan[] }> = {
  safe: { energy: 3, safes: [7.5, 7.5, 7.5, 7.5, 7.5, 7.5, 0, 0, 0] },
  bold: { energy: 3, safes: [10.5, 10.5, 10.5, 4.5, 4.5, 4.5, "e", 0, "x"] },
  reckless: { energy: 3, safes: [25, 25, 8, 8, 8, 3, 3, "x", "x"] },
};
const LEVELS = Object.keys(PLAN);
/** 1 energy counts as 5U in §3.2. */
const worth = (p: Plan): number | null => (p === "x" ? null : p === "e" ? 15 : p);
const asPlan = (s: SafeDef): Plan => (s.kind === "coins" ? s.units : s.kind === "energy" ? "e" : s.kind === "alarm" ? "x" : 0);
const sorted = (list: Plan[]) => list.map(String).sort();

const at = (era: string, amount = 10, fields: Partial<GameState> = {}, seed = 1): GameState => ({
  ...startState(seed, typicalStart(era, CONTENT), CONTENT),
  energy: { amount, refillSeconds: 0 },
  ...fields,
});
const reload = (s: GameState): GameState => {
  const r = parseSave(serializeSave(s));
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const positionsOf = (s: GameState, want: Plan) => raidContents(s.raid!, Infinity).flatMap(({ safe }, i) => (asPlan(safe) === want ? [i] : []));

/** All ways to play: after `stopAfter` safes, or "well": stop when the average of going on is lower. */
type Policy = 1 | 2 | 3 | "well";
const POLICIES: Policy[] = [1, 2, 3, "well"];
const stops = (policy: Policy, closed: Plan[], loot: number, opened: number): boolean =>
  opened > 0 && (opened === 3 || (policy === "well" ? loot > goingOn("well", closed, loot, opened).value : opened >= policy));

/** Exact average and alarm chance when one more safe is opened, every closed safe being equally likely. */
function goingOn(policy: Policy, closed: Plan[], loot: number, opened: number): { value: number; alarm: number } {
  let value = 0;
  let alarm = 0;
  closed.forEach((p, i) => {
    const w = worth(p);
    if (w === null) {
      alarm += 1;
      return;
    }
    const rest = closed.filter((_, j) => j !== i);
    if (stops(policy, rest, loot + w, opened + 1)) value += loot + w;
    else {
      const next = goingOn(policy, rest, loot + w, opened + 1);
      value += next.value;
      alarm += next.alarm;
    }
  });
  return { value: value / closed.length, alarm: alarm / closed.length };
}

describe("M5a QA: AC 1, the start of energy and raids", () => {
  it("the Garage has no raids at all, whatever the energy says", () => {
    const garage = { ...createInitialState(3), energy: { amount: 10, refillSeconds: 0 } };
    expect(getRaids(garage).open).toBe(false);
    for (const id of LEVELS) expect(startRaid(garage, id)).toMatchObject({ ok: false });
    expect(getRaids(garage).levels.every((l) => !l.canStart)).toBe(true);
    const low = { ...garage, energy: { amount: 1, refillSeconds: 0 } };
    expect(tick(low, 50 * HOUR).energy.amount).toBe(1);
  });

  it("the Garage player arrives in the Workshop with 5 and raids open", () => {
    const rich = tick({ ...createInitialState(3), coins: CONTENT.eras[0]!.goal.cost * 2 }, 9 * HOUR);
    const workshop = ok(changeEra(rich));
    expect(workshop.energy).toEqual({ amount: 5, refillSeconds: 0 });
    expect(getRaids(workshop).open).toBe(true);
    expect(tick(workshop, REFILL).energy.amount).toBe(6);
  });

  it("version 5 saves of every era load with 5 energy, no raid, and everything else as it was", () => {
    for (const era of CONTENT.eras) {
      const now = at(era.id, 5, { coins: 12345 });
      const { energy: _e, raid: _r, ...old } = JSON.parse(serializeSave(now)) as Record<string, unknown>;
      const loaded = parseSave(JSON.stringify({ ...old, saveVersion: 5 }));
      expect(loaded, era.id).toMatchObject({ ok: true, migratedFrom: 5 });
      expect(loaded.ok && loaded.state).toEqual(reload(now));
    }
  });

  it("saves of versions 1 to 4 load with 5 energy", () => {
    const { energy: _e, raid: _r, help: _h, turbo: _t, ...v4 } = JSON.parse(serializeSave(createInitialState(9))) as Record<string, unknown>;
    const { blueprints: _b, lastEraRuns: _l, ...v3 } = v4;
    const { deposit: _d, wallClock: _w, ...v2 } = v3;
    const old = [{ saveVersion: 1, rngState: 4, coins: 50, elapsedSeconds: 10 }, { ...v2, saveVersion: 2 }, { ...v3, saveVersion: 3 }, { ...v4, saveVersion: 4 }];
    for (const raw of old) {
      const loaded = parseSave(JSON.stringify(raw));
      expect(loaded.ok && [loaded.state.energy, loaded.state.raid], `v${raw.saveVersion}`).toEqual([{ amount: 5, refillSeconds: 0 }, null]);
    }
  });
});

describe("M5a QA: AC 2, the refill", () => {
  it("is the same in one step, in frames, and in any mix of play, reloads and absences", () => {
    const total = 2.5 * HOUR + 77;
    const expected = { amount: 1 + 7, seconds: total - 7 * REFILL };
    const start = noteWallClock(at("workshop", 1), T0);
    const check = (s: GameState, how: string) => {
      expect(s.energy.amount, how).toBe(expected.amount);
      expect(s.energy.refillSeconds, how).toBeCloseTo(expected.seconds, 3);
    };
    check(tick(start, total), "one step");
    let frames = start;
    for (let i = 0; i < total * 10; i++) frames = tick(frames, 0.1);
    check(frames, "frames");
    check(returnFromAway(start, T0 + total * 1000).state, "away");
    let mixed = start;
    let ms = T0;
    const steps = [0.016, 1199.99, 59, 61, 1800, 0.5, 2400, 13.37];
    for (let left = total, i = 0; left > 1e-9; i++) {
      const step = Math.min(left, steps[i % steps.length]!);
      ms += step * 1000;
      mixed = i % 2 === 0 ? noteWallClock(tick(mixed, step), ms) : reload(returnFromAway(mixed, ms).state);
      left -= step;
    }
    check(mixed, "mixed");
  });

  it("goes on away after the deposit is full (2 h), and stops at exactly 10", () => {
    const start = noteWallClock({ ...at("workshop", 0), deposit: { amount: 0, filledSeconds: 0, capLevel: 0 } }, T0);
    const away = (seconds: number) => returnFromAway(start, T0 + seconds * 1000).state.energy;
    expect(away(3 * HOUR)).toEqual({ amount: 9, refillSeconds: 0 });
    expect(away(10 * REFILL - 1)).toEqual({ amount: 9, refillSeconds: REFILL - 1 });
    expect(away(10 * REFILL)).toEqual({ amount: 10, refillSeconds: 0 });
    expect(away(30 * 24 * HOUR)).toEqual({ amount: 10, refillSeconds: 0 });
  });

  it("starts from zero when energy is paid from full, and keeps its progress when paid below full", () => {
    const full = ok(startRaid(tick(at("workshop", 10), 999), "safe"));
    expect(full.energy).toEqual({ amount: 7, refillSeconds: 0 });
    expect(tick(full, REFILL - 1).energy.amount).toBe(7);
    expect(tick(full, REFILL).energy.amount).toBe(8);
    const some = ok(startRaid(tick(at("workshop", 6), 1000), "reckless"));
    expect(some.energy).toEqual({ amount: 3, refillSeconds: 1000 });
  });

  it("energy from a safe goes above 10, at most to 50", () => {
    for (const [before, after] of [[10, 10], [12, 12], [50, 50], [9, 9]] as const) {
      const s = ok(startRaid(at("workshop", before), "bold"));
      expect(ok(stopRaid(ok(openSafe(s, positionsOf(s, "e")[0]!)))).energy.amount).toBe(after);
    }
    // Refilled to full during the raid: the reward comes on top.
    const s = ok(startRaid(at("workshop", 10), "bold"));
    const waited = tick(ok(openSafe(s, positionsOf(s, "e")[0]!)), 5 * HOUR);
    expect(ok(stopRaid(waited)).energy).toEqual({ amount: 13, refillSeconds: 0 });
  });
});

describe("M5a QA: AC 3, 4, 6, a raid from start to end", () => {
  it("content is the table of the plan", () => {
    const { levels } = getRaids(at("workshop"));
    expect(levels.map((l) => l.id)).toEqual(LEVELS);
    for (const l of levels) {
      expect(l.energy).toBe(PLAN[l.id]!.energy);
      expect(sorted(l.safes.flatMap((s) => Array.from({ length: s.count }, () => asPlan(s.safe))))).toEqual(sorted(PLAN[l.id]!.safes));
    }
  });

  it("pays once what the safes showed, with a reload after every step and time passing; an alarm takes only this loot", () => {
    for (const id of LEVELS) {
      for (let seed = 1; seed <= 150; seed++) {
        for (const stopAfter of [1, 2, 3]) {
          const before = at(CONTENT.eras[1 + (seed % (CONTENT.eras.length - 1))]!.id, 10, { deposit: { amount: 77, filledSeconds: 10, capLevel: 0 } }, seed * 7919);
          const shown = new Map(getRaids(before).levels.find((l) => l.id === id)!.safes.map((s) => [String(asPlan(s.safe)), s.coins]));
          let s = reload(ok(startRaid(before, id)));
          expect(10 - s.energy.amount).toBe(PLAN[id]!.energy);
          const layout = raidContents(s.raid!, Infinity).map((c) => asPlan(c.safe));
          expect(sorted(layout)).toEqual(sorted(PLAN[id]!.safes));
          let coins = 0;
          let energy = 0;
          for (let n = 1; n <= stopAfter; n++) {
            const position = (seed * 5 + n * 4) % 9;
            const p = layout[position]!;
            const last = s;
            const opened = openSafe(s, position);
            // The same choice from the saved copy gives the same result.
            expect(openSafe(reload(s), position)).toEqual(opened);
            s = reload(ok(opened));
            if (p === "x") {
              expect(s).toEqual({ ...last, raid: null, raidRestSeconds: 3600 });
              break;
            }
            coins += shown.get(String(p))!;
            energy += p === "e" ? 3 : 0;
            if (n === 3) {
              expect(s.raid).toBeNull();
              expect((s.coins - last.coins) / Math.max(1, coins)).toBeCloseTo(coins / Math.max(1, coins), 6);
              expect(s.energy.amount - last.energy.amount).toBe(energy);
              expect(s.deposit).toEqual(last.deposit);
              expect(s.lines).toEqual(last.lines);
              break;
            }
            expect(s.coins).toBe(last.coins);
            expect(s.energy).toEqual(last.energy);
            expect(raidContents(s.raid!, Infinity).map((c) => asPlan(c.safe))).toEqual(layout);
            if (n === stopAfter) {
              const ended = reload(ok(stopRaid(s)));
              expect((ended.coins - s.coins) / Math.max(1, coins)).toBeCloseTo(coins / Math.max(1, coins), 6);
              expect(ended.energy.amount - s.energy.amount).toBe(energy);
              expect(stopRaid(ended).ok).toBe(false);
              s = ended;
            }
          }
          expect(s.raid).toBeNull();
          expect([0, 4, 8].some((p) => openSafe(s, p).ok)).toBe(false);
        }
      }
    }
  });

  it("an open raid waits 40 days with the same safes and the same unit", () => {
    const s = noteWallClock(ok(openSafe(ok(startRaid(at("factory"), "safe")), 3)), T0);
    const later = reload(returnFromAway(s, T0 + 40 * 24 * HOUR * 1000).state);
    expect(later.raid).toEqual(s.raid);
    expect(startRaid(later, "safe").ok).toBe(false);
  });

  it("what happens before the raid ends doesn't change the next raid, and the next one is another one", () => {
    const s = ok(startRaid(at("workshop"), "reckless"));
    const next = (x: GameState) => raidContents(ok(startRaid({ ...x, energy: { amount: 10, refillSeconds: 0 }, raidRestSeconds: 0 }, "reckless")).raid!, Infinity).map((c) => asPlan(c.safe));
    const good = positionsOf(s, 8)[0]!;
    const stopped = ok(stopRaid(ok(openSafe(s, good))));
    const alarm = ok(openSafe(s, positionsOf(s, "x")[0]!));
    expect(next(stopped)).toEqual(next(alarm));
    expect(next(stopped)).not.toEqual(raidContents(s.raid!, Infinity).map((c) => asPlan(c.safe)));
  });

  it("raid_ended has level, safes opened, outcome, loot, seed and picks", () => {
    const s = ok(startRaid(at("workshop"), "reckless"));
    const position = positionsOf(s, 8)[0]!;
    const one = ok(openSafe(s, position));
    const ended = stopRaid(one);
    const events = toAnalytics(ended.ok ? ended.events : [], ok(ended));
    expect(events.find((e) => e.name === "raid_ended")?.params).toMatchObject({ level: "reckless", outcome: "stopped", opened: 1, loot_units: 8, seed: s.raid!.seed, picks: String(position) });
  });
});

describe("M5a QA: AC 5 and 12, averages and the chance of an alarm", () => {
  it("the table of the plan, calculated exactly", () => {
    const exact = (id: string, policy: Policy) => goingOn(policy, PLAN[id]!.safes, 0, 0);
    const perEnergy = (id: string, policy: Policy) => exact(id, policy).value / PLAN[id]!.energy;
    expect(perEnergy("safe", 3)).toBeCloseTo(5, 6);
    expect(perEnergy("bold", "well")).toBeCloseTo(5, 1);
    expect(perEnergy("bold", "well")).toBeCloseTo(perEnergy("bold", 3), 9);
    expect(perEnergy("reckless", "well")).toBeCloseTo(5, 1);
    expect(perEnergy("reckless", 3)).toBeCloseTo(4.8, 1);
    expect(exact("bold", 3).alarm).toBeCloseTo(1 / 3, 9);
    expect(exact("reckless", 3).alarm).toBeCloseTo(0.58, 2);
    expect(exact("reckless", "well").alarm).toBeCloseTo(0.5, 2);
  });

  it("the real raids pay that, with each way of playing", () => {
    const N = 15_000;
    for (const id of LEVELS) {
      for (const policy of POLICIES) {
        const exact = goingOn(policy, PLAN[id]!.safes, 0, 0);
        let s = at("orbit", 10, {}, 4242);
        let value = 0;
        let alarms = 0;
        for (let i = 0; i < N; i++) {
          s = ok(startRaid({ ...s, coins: 0, energy: { amount: 10, refillSeconds: 0 }, raidRestSeconds: 0 }, id));
          const { unit } = s.raid!;
          const layout = raidContents(s.raid!, Infinity).map((c) => asPlan(c.safe));
          const left = s.energy.amount;
          const closed = [...PLAN[id]!.safes];
          let loot = 0;
          for (let n = 0; s.raid !== null; n++) {
            if (stops(policy, closed, loot, n)) {
              s = ok(stopRaid(s));
              break;
            }
            const position = (i + n * 2) % 9;
            const p = layout[position]!;
            closed.splice(closed.indexOf(p), 1);
            loot += worth(p) ?? 0;
            s = ok(openSafe(s, position));
            if (p === "x") alarms++;
          }
          value += s.coins / unit + 5 * (s.energy.amount - left);
        }
        expect(Math.abs(value / N / exact.value - 1), `${id} ${policy} pays`).toBeLessThan(0.035);
        expect(Math.abs(alarms / N - exact.alarm), `${id} ${policy} alarm`).toBeLessThan(0.016);
      }
    }
  });

  it("no position is better than another, for first raids of new players and for later raids", () => {
    const N = 18_000;
    const first = Array.from({ length: 9 }, () => 0);
    const later = Array.from({ length: 9 }, () => 0);
    let s = at("workshop", 10, {}, 99);
    const base = at("workshop", 10);
    for (let i = 0; i < N; i++) {
      for (const p of positionsOf(ok(startRaid({ ...base, rngState: i }, "reckless")), "x")) first[p]!++;
      s = ok(startRaid({ ...s, raid: null, energy: { amount: 10, refillSeconds: 0 } }, "reckless"));
      for (const p of positionsOf(s, "x")) later[p]!++;
    }
    for (const n of [...first, ...later]) expect(Math.abs(n / N - 2 / 9)).toBeLessThan(0.014);
  });

  it("the shown chance is the share of alarms among the closed safes, at every point", () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const id of LEVELS) {
        let s = ok(startRaid(at("workshop", 10, {}, seed), id));
        for (let position = 0; s.raid !== null; position++) {
          const { opened } = s.raid;
          const closed = raidContents(s.raid, Infinity).filter((_, i) => !opened.includes(i));
          const view = getRaids(s).raid!;
          expect([view.alarmsLeft, view.closedLeft]).toEqual([closed.filter((c) => c.safe.kind === "alarm").length, closed.length]);
          s = ok(openSafe(s, position));
        }
      }
    }
  });
});

describe("M5a QA: AC 7, the unit", () => {
  const strong = (s: GameState, level: number): GameState => ({
    ...s,
    lines: Object.fromEntries(Object.keys(s.lines).map((id) => [id, { level, hasMechanic: true, repairing: true, progress: 0, repairsCompleted: 0 }])),
  });

  it("is one minute of what the lines really earn, with and without a boost", () => {
    const s = strong(at("workshop", 10, { coins: 0 }), 10);
    const hours = 50;
    const earned = tick(s, hours * HOUR).coins / (hours * 60);
    const boosted = { ...s, turbo: { ...s.turbo, boostSeconds: 500 } };
    for (const x of [s, boosted]) expect(ok(startRaid(x, "bold")).raid!.unit / earned).toBeCloseTo(1, 2);
    expect(getRaids(boosted).levels).toEqual(getRaids(s).levels);
    const raid = ok(startRaid(s, "bold"));
    expect(getRaids({ ...raid, turbo: boosted.turbo }).raid).toEqual(getRaids(raid).raid);
  });

  it("never exceeds 0.25% of the goal, in any era and in later Galaxy runs; nothing cuts the loot later", () => {
    for (const era of CONTENT.eras.slice(1)) {
      for (const lastEraRuns of era.id === "galaxy" ? [0, 1, 40] : [0]) {
        for (const level of [1, 50, 400, 2000]) {
          const s = { ...strong(at(era.id, 10, { coins: 0, lastEraRuns }), level) };
          const { unit } = ok(startRaid(s, "reckless")).raid!;
          const limit = 0.0025 * eraGoalCost(s);
          expect(unit).toBeLessThanOrEqual(limit * (1 + 1e-12));
          if (level === 2000 && lastEraRuns === 0) expect(unit / limit).toBeCloseTo(1, 9);
          const r = ok(startRaid(s, "reckless"));
          const [a, b] = positionsOf(r, 25);
          const c = positionsOf(r, 8)[0]!;
          const done = [a!, b!, c].reduce((x, p) => reload(ok(openSafe(x, p))), r);
          expect(done.coins / (58 * unit)).toBeCloseTo(1, 9);
        }
      }
    }
  });
});

describe("M5a QA: AC 8, the era change", () => {
  it("waits for the raid in every era, with any number of opened safes, also after a reload; energy moves along", () => {
    for (const era of CONTENT.eras.slice(1)) {
      const rich = at(era.id, 37, {});
      const s = { ...rich, coins: eraGoalCost(rich) * 1.5 };
      let raid = ok(startRaid(s, "safe"));
      for (const position of [1, 2, 3]) {
        expect(previewEraChange(raid).canChange).toBe(false);
        expect(changeEra(reload(raid))).toEqual({ ok: false, reason: "raidRunning" });
        raid = ok(openSafe(raid, position));
      }
      const moved = ok(changeEra(raid));
      expect(moved.energy).toEqual({ amount: 34, refillSeconds: 0 });
      expect(moved.raid).toBeNull();
      const low = ok(changeEra({ ...s, energy: { amount: 3, refillSeconds: 700 } }));
      expect(low.energy).toEqual({ amount: 3, refillSeconds: 700 });
      expect(tick(low, 500).energy.amount).toBe(4);
    }
  });
});

describe("M5a QA: AC 9, edited saves", () => {
  it("load clamped or without the raid, and can be played on with finite money", () => {
    const s = ok(startRaid(at("workshop"), "bold"));
    const raw = JSON.parse(serializeSave(s)) as Record<string, unknown>;
    const raids: unknown[] = [];
    for (const levelId of ["bold", "reckless", "nope", "", "__proto__", "constructor"]) {
      for (const unit of [-1, 0, 1e-320, 1e30, 1.7e308]) {
        for (const seed of [0, -1, 0.5, 2 ** 32, 1e300]) {
          for (const opened of [[], [0], [0, 1], [1, 1], [0, 1, 2], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [-1], [9], [1.5], [1e300]]) raids.push({ ...s.raid, levelId, unit, seed, opened });
        }
      }
    }
    for (const raid of raids) {
      for (const energy of [{ amount: -5, refillSeconds: 1e300 }, { amount: 1e300, refillSeconds: -1 }, { amount: 3.7, refillSeconds: 5000 }]) {
        const loaded = parseSave(JSON.stringify({ ...raw, raid, energy }));
        if (!loaded.ok) throw new Error(`${JSON.stringify(raid)}: ${loaded.error}`);
        let x = loaded.state;
        expect(Number.isInteger(x.energy.amount) && x.energy.amount >= 0 && x.energy.amount <= 50).toBe(true);
        expect(x.energy.refillSeconds).toBeGreaterThanOrEqual(0);
        expect(x.energy.refillSeconds).toBeLessThanOrEqual(REFILL);
        if (x.raid) {
          expect(LEVELS).toContain(x.raid.levelId);
          expect(x.raid.opened.length).toBeLessThan(3);
          expect(x.raid.unit).toBeLessThanOrEqual(0.0025 * 2.5e12 * (1 + 1e-12));
        }
        const before = x.coins;
        for (let p = 0; x.raid !== null && p < 9; p++) {
          const r = openSafe(x, p);
          if (r.ok) x = r.state;
        }
        expect(x.raid).toBeNull();
        expect(Number.isFinite(x.coins) && x.coins - before <= 58 * 0.0025 * 2.5e12 * (1 + 1e-9)).toBe(true);
        expect(() => serializeSave(tick(x, 5000))).not.toThrow();
      }
    }
  });

  it("wrong types never throw", () => {
    const raw = JSON.parse(serializeSave(ok(startRaid(at("workshop"), "bold")))) as Record<string, unknown>;
    const real = raw.raid as object;
    for (const bad of [5, "x", [], {}, true, { ...real, levelId: 3 }, { ...real, unit: null }, { ...real, opened: ["0"] }, { ...real, targetId: 1 }, { ...real, safes: {} }]) {
      expect(parseSave(JSON.stringify({ ...raw, raid: bad })).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});
