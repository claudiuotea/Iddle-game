import { describe, expect, it } from "vitest";
import { CONTENT, type Content, type SafeDef } from "../content";
import { toAnalytics } from "./analytics";
import { changeEra, previewEraChange } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { creditAway, noteWallClock, returnFromAway } from "./offline";
import { tick } from "./production";
import { getRaids, openSafe, raidContents, raidLayout, raidLootCap, startRaid, stopRaid } from "./raid";
import { parseSave, serializeSave } from "./save";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok } from "./testing";
import { pickTurboCard } from "./turbo";

const RAIDS = CONTENT.raids;
const REFILL = RAIDS.energy.refillSeconds;
const inEra = (era: string, fields: Partial<GameState> = {}, seed = 1): GameState => ({ ...startState(seed, typicalStart(era, CONTENT), CONTENT), ...fields });
const workshop = (fields: Partial<GameState> = {}, seed = 1) => inEra("workshop", fields, seed);
const energy = (amount: number, refillSeconds = 0) => ({ energy: { amount, refillSeconds } });
const reload = (s: GameState): GameState => {
  const loaded = parseSave(serializeSave(s));
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.state;
};
const positionOf = (s: GameState, test: (safe: SafeDef) => boolean) => raidLayout(s.raid!).findIndex((safe, i) => test(safe) && !s.raid!.opened.includes(i));
const isAlarm = (safe: SafeDef) => safe.kind === "alarm";
/** A started raid of a level, the first seed that fits. */
const started = (levelId: string, fields: Partial<GameState> = {}) => ok(startRaid(workshop({ ...energy(10), ...fields }), levelId));

describe("energy", () => {
  it("doesn't exist before the Workshop, and is there to start with (AC 1)", () => {
    const garage = createInitialState(1);
    expect(getRaids(garage)).toMatchObject({ open: false, energy: { secondsToNext: null } });
    expect(tick(garage, 10 * REFILL).energy).toEqual({ amount: RAIDS.energy.start, refillSeconds: 0 });
    expect(startRaid(garage, "safe")).toEqual({ ok: false, reason: "raidsLocked" });
    expect(workshop().energy.amount).toBe(RAIDS.energy.start);
    const { energy: _e, raid: _r, ...old } = inEra("orbit");
    const loaded = parseSave(JSON.stringify({ ...old, saveVersion: 5 }));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: 5, state: { energy: { amount: RAIDS.energy.start, refillSeconds: 0 }, raid: null } });
  });

  it("refills the same in one step, many steps and while away, and stops at the maximum (AC 2)", () => {
    const s = workshop(energy(2, 100));
    const seconds = 3 * REFILL + 50;
    let small = s;
    for (let i = 0; i < seconds * 4; i++) small = tick(small, 0.25);
    const big = tick(s, seconds);
    expect(big.energy).toEqual({ amount: 5, refillSeconds: 150 });
    expect(small.energy.amount).toBe(5);
    expect(small.energy.refillSeconds).toBeCloseTo(150, 6);
    expect(creditAway(s, seconds).state.energy).toEqual(big.energy);
    expect(tick(s, 100 * REFILL).energy).toEqual({ amount: RAIDS.energy.max, refillSeconds: 0 });
    // Energy from rewards stays, and nothing refills on top.
    expect(tick(workshop(energy(14)), 5 * REFILL).energy).toEqual({ amount: 14, refillSeconds: 0 });
  });
});

describe("raids", () => {
  it("cost their energy once and pay what was shown, once, whatever is reloaded in between (AC 3, 4)", () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const level of RAIDS.levels) {
        const before = workshop(energy(10), seed);
        const shown = getRaids(before).levels.find((l) => l.id === level.id)!;
        let s = reload(ok(startRaid(before, level.id)));
        expect(s.energy.amount).toBe(10 - level.energy);
        const layout = raidLayout(s.raid!);
        let coins = 0;
        let last: GameState = s;
        for (const position of [8, 0, 4]) {
          if (s.raid === null) break;
          const safe = layout[position]!;
          if (safe.kind === "coins") coins += shown.safes.find((x) => x.safe.kind === "coins" && x.safe.units === safe.units)!.coins;
          if (safe.kind === "alarm") coins = 0;
          last = s;
          s = reload(ok(openSafe(s, position)));
          if (s.raid) expect(raidLayout(s.raid)).toEqual(layout);
          if (s.raid) expect(getRaids(s).raid!.coins).toBeCloseTo(coins, 6);
        }
        expect(s.raid).toBeNull();
        expect(s.coins - last.coins).toBeCloseTo(coins, 4);
        expect(stopRaid(s)).toEqual({ ok: false, reason: "noRaid" });
        expect(openSafe(s, 1)).toEqual({ ok: false, reason: "noRaid" });
      }
    }
  });

  it("stopping keeps the loot; at least one safe has to be opened", () => {
    const s = started("reckless");
    expect(stopRaid(s)).toEqual({ ok: false, reason: "nothingOpened" });
    const jackpot = positionOf(s, (x) => x.kind === "coins" && x.units === 25);
    const one = ok(openSafe(s, jackpot));
    expect(openSafe(one, jackpot)).toEqual({ ok: false, reason: "safeOpen" });
    expect(openSafe(one, 9)).toEqual({ ok: false, reason: "unknownId" });
    const stopped = stopRaid(one);
    expect(stopped).toMatchObject({ ok: true, events: [{ type: "raidEnded", outcome: "stopped", units: 25, opened: [jackpot] }] });
    expect(ok(stopped).coins - s.coins).toBeCloseTo(25 * s.raid!.unit, 6);
    expect(ok(stopped).stats.coinsEarnedThisRun - s.stats.coinsEarnedThisRun).toBeCloseTo(25 * s.raid!.unit, 6);
  });

  it("an alarm takes this raid's loot, energy included, and nothing else (AC 6)", () => {
    const s = started("bold", { coins: 5000 });
    const withEnergy = ok(openSafe(ok(openSafe(s, positionOf(s, (x) => x.kind === "energy"))), positionOf(s, (x) => x.kind === "coins")));
    expect(getRaids(withEnergy).raid).toMatchObject({ energy: 3, picksLeft: 1 });
    const alarm = openSafe(withEnergy, positionOf(withEnergy, isAlarm));
    expect(alarm).toMatchObject({ ok: true, events: [{ type: "safeOpened" }, { type: "raidEnded", outcome: "alarm", coins: 0, units: 0, energy: 0 }] });
    expect(ok(alarm)).toEqual({ ...withEnergy, raid: null, raidRestSeconds: RAIDS.restSeconds });
  });

  it("energy from a safe can go above the maximum of the refill", () => {
    const s = started("bold", energy(12));
    const paid = ok(stopRaid(ok(openSafe(s, positionOf(s, (x) => x.kind === "energy")))));
    expect(paid.energy).toEqual({ amount: 12, refillSeconds: 0 });
  });

  it("pays on average what the plan says, and alarms come as often as shown (AC 5, 12)", () => {
    const RAIDS_PLAYED = 12_000;
    const expected = { safe: { units: 15, alarm: 0 }, bold: { units: 15, alarm: 1 / 3 }, reckless: { units: 14.3, alarm: 7 / 12 } };
    for (const level of RAIDS.levels) {
      let s = workshop(energy(10), 7);
      let units = 0;
      let alarms = 0;
      let shownRisk = 0;
      for (let i = 0; i < RAIDS_PLAYED; i++) {
        s = ok(startRaid({ ...s, ...energy(10), raidRestSeconds: 0 }, level.id));
        for (let position = 0; s.raid !== null; position++) {
          const { alarmsLeft, closedLeft } = getRaids(s).raid!;
          shownRisk += alarmsLeft / closedLeft;
          const result = openSafe(s, position);
          s = ok(result);
          if (!result.ok) continue;
          for (const e of result.events) {
            if (e.type !== "raidEnded") continue;
            // 1 energy is worth 5 units here.
            units += e.units + 5 * e.energy;
            if (e.outcome === "alarm") alarms++;
          }
        }
      }
      const target = expected[level.id as keyof typeof expected];
      expect(Math.abs(units / RAIDS_PLAYED - target.units), level.id).toBeLessThan(0.04 * target.units);
      expect(Math.abs(alarms / RAIDS_PLAYED - target.alarm), level.id).toBeLessThan(0.015);
      expect(Math.abs(alarms - shownRisk) / RAIDS_PLAYED, level.id).toBeLessThan(0.015);
    }
  });

  it("the unit ignores a boost, is fixed at the start and never above its limit (AC 7)", () => {
    const s = workshop(energy(10));
    const boosted = { ...s, turbo: { ...s.turbo, boostSeconds: 100 } };
    expect(ok(startRaid(boosted, "safe")).raid).toEqual(ok(startRaid(s, "safe")).raid);
    const line = Object.keys(s.lines)[0]!;
    const strong = { ...s, lines: { ...s.lines, [line]: { ...s.lines[line]!, level: 3000, hasMechanic: true, repairing: true } } };
    const limit = CONTENT.eras[1]!.goal.cost * RAIDS.unitMaxGoalShare;
    expect(ok(startRaid(s, "safe")).raid!.unit).toBeLessThan(limit);
    expect(ok(startRaid(strong, "safe")).raid!.unit).toBeCloseTo(limit, 6);
    const running = ok(startRaid(s, "safe"));
    expect(tick({ ...running, lines: strong.lines }, 60).raid).toEqual(running.raid);
  });

  it("no era change during a raid; energy moves along (AC 8)", () => {
    const rich = workshop({ ...energy(8, 300), coins: CONTENT.eras[1]!.goal.cost });
    const raiding = ok(startRaid(rich, "safe"));
    expect(previewEraChange(raiding).canChange).toBe(false);
    expect(changeEra(raiding)).toEqual({ ok: false, reason: "raidRunning" });
    expect(ok(changeEra(rich)).energy).toEqual({ amount: 8, refillSeconds: 300 });
  });

  it("never shows what is in a closed safe", () => {
    const view = getRaids(started("reckless")).raid!;
    expect(view.safes).toEqual(Array.from({ length: 9 }, () => null));
    expect(view).toMatchObject({ coins: 0, energy: 0, alarmsLeft: 2, closedLeft: 9, canStop: false });
    expect(JSON.stringify(view)).not.toContain("seed");
  });

  it("drops or clamps edited raids and energy, and refuses broken ones (AC 9)", () => {
    const s = started("reckless");
    const load = (raw: object) => parseSave(JSON.stringify({ ...JSON.parse(serializeSave(s)), ...raw }));
    const raidAfter = (change: object) => {
      const loaded = load({ raid: { ...s.raid, ...change } });
      return loaded.ok ? loaded.state.raid : "broken";
    };
    const alarm = positionOf(s, isAlarm);
    const good = positionOf(s, (x) => !isAlarm(x));
    for (const change of [{ levelId: "easy" }, { opened: [0, 1, 2] }, { opened: [good, good] }, { opened: [alarm] }, { opened: [-1] }, { opened: [0.5] }, { opened: [0, 1, 2, 3, 4, 5, 6, 7, 8, 0] }]) {
      expect(raidAfter(change), JSON.stringify(change)).toBeNull();
    }
    expect(raidAfter({ unit: 1e300 })).toMatchObject({ unit: CONTENT.eras[1]!.goal.cost * RAIDS.unitMaxGoalShare });
    expect(raidAfter({ unit: -5 })).toMatchObject({ unit: 0 });
    expect(raidAfter({ opened: "0" })).toBe("broken");
    expect(load({ energy: undefined }).ok).toBe(false);
    const edited = load({ energy: { amount: 1e9, refillSeconds: -1e300 } });
    expect(edited.ok && edited.state.energy).toEqual({ amount: RAIDS.energy.maxWithRewards, refillSeconds: 0 });
    const garage = parseSave(serializeSave({ ...createInitialState(1), raid: s.raid }));
    expect(garage.ok && garage.state.raid).toBeNull();
  });

  it("keeps an open raid as it was when an update changes the levels, the targets or the odds", () => {
    const s = ok(openSafe(started("reckless"), positionOf(started("reckless"), (x) => !isAlarm(x))));
    const updated: Content = {
      ...CONTENT,
      raids: { ...RAIDS, targets: [...RAIDS.targets].reverse(), levels: RAIDS.levels.map((l) => ({ ...l, safes: [{ safe: { kind: "alarm" as const }, count: 9 }] })) },
    };
    const loaded = parseSave(serializeSave(s), updated);
    expect(loaded).toEqual({ ok: true, state: s });
    expect(getRaids(s, updated).raid).toEqual(getRaids(s).raid);
    expect(stopRaid(s, updated)).toEqual(stopRaid(s));
  });
});

describe("M6a saves: bag size, kind and rest (M6a §3.2)", () => {
  /** The same state as a version 8 save: no bag size, no kind, no rest. */
  const asV8 = (s: GameState): string => {
    const { raidRestSeconds: _r, ...raw } = JSON.parse(serializeSave(s)) as Record<string, unknown> & { raid: Record<string, unknown> | null };
    const raid = raw.raid && Object.fromEntries(Object.entries(raw.raid).filter(([key]) => key !== "stake" && key !== "kind"));
    return JSON.stringify({ ...raw, saveVersion: 8, raid });
  };
  const coinsAt = (s: GameState) => raidLayout(s.raid!).flatMap((safe, i) => (safe.kind === "coins" ? [i] : []));

  it("a version 8 raid at 0, 1 or 2 opened safes loads as a plain normal raid and pays what v8 paid", () => {
    for (const levelId of ["safe", "bold", "reckless"]) {
      for (let opened = 0; opened <= 2; opened++) {
        let s = started(levelId, { coins: 1000 });
        const picks = coinsAt(s).slice(0, 3);
        for (const p of picks.slice(0, opened)) s = ok(openSafe(s, p));
        const loaded = parseSave(asV8(s));
        if (!loaded.ok) throw new Error(loaded.error);
        expect(loaded.migratedFrom).toBe(8);
        const v9 = loaded.state;
        expect(v9.raid).toEqual({ ...s.raid, stake: 1, kind: "normal" });
        expect(v9.raidRestSeconds).toBe(0);
        // v8 paid the units of the opened safes times the unit.
        let end = v9;
        for (const p of picks.slice(opened)) end = end.raid ? ok(openSafe(end, p)) : end;
        const units = picks.reduce((sum, p) => sum + (raidLayout(s.raid!)[p] as { units: number }).units, 0);
        expect(end.raid).toBeNull();
        expect(end.coins - 1000, `${levelId} ${opened}`).toBeCloseTo(units * s.raid!.unit, 6);
      }
    }
  });

  it("a version 8 save without a raid loads with no rest", () => {
    const loaded = parseSave(asV8(workshop(energy(4))));
    expect(loaded.ok && [loaded.state.raid, loaded.state.raidRestSeconds]).toEqual([null, 0]);
  });

  it("an edited bag size or kind drops the raid, not the save", () => {
    const s = started("reckless");
    const raw = JSON.parse(serializeSave(s)) as { raid: Record<string, unknown> };
    const raidWith = (change: Record<string, unknown>) => {
      const loaded = parseSave(JSON.stringify({ ...raw, raid: { ...raw.raid, ...change } }));
      if (!loaded.ok) throw new Error(loaded.error);
      return loaded.state.raid;
    };
    for (const stake of [0, 4, 2.5, -1, 1e300, "x", "2", null, true, [2], undefined]) expect(raidWith({ stake }), String(stake)).toBeNull();
    for (const kind of ["revenge", "", 5, null, undefined, "Normal"]) expect(raidWith({ kind }), String(kind)).toBeNull();
    for (const stake of [1, 2, 3]) expect(raidWith({ stake })).toEqual({ ...s.raid, stake });
  });

  it("the rest is clamped to [0, 3600] and is 0 before the Workshop; a rest that isn't a number breaks the save", () => {
    const load = (s: GameState, raidRestSeconds: unknown) => parseSave(JSON.stringify({ ...JSON.parse(serializeSave(s)), raidRestSeconds }));
    const rest = (s: GameState, value: unknown) => {
      const loaded = load(s, value);
      return loaded.ok ? loaded.state.raidRestSeconds : "broken";
    };
    const s = workshop();
    expect(rest(s, -5)).toBe(0);
    expect(rest(s, 1e300)).toBe(RAIDS.restSeconds);
    expect(rest(s, 3600.5)).toBe(3600);
    expect(rest(s, 1800.25)).toBe(1800.25);
    expect(rest(createInitialState(1), 1800)).toBe(0);
    for (const bad of ["x", null, undefined, {}]) expect(rest(s, bad), String(bad)).toBe("broken");
  });

  it("round-trips a raid with a bag size and a rest", () => {
    const bold = started("bold");
    const s = ok(openSafe(bold, coinsAt(bold)[0]!));
    const withStake: GameState = { ...s, raid: { ...s.raid!, stake: 3 } };
    expect(reload(withStake)).toEqual(withStake);
    const resting = { ...workshop(), raidRestSeconds: 1234.5 };
    expect(reload(resting)).toEqual(resting);
  });
});

describe("M6a rules: bag size, rest and loot cap (M6a §3.3, §5.1)", () => {
  const REST = RAIDS.restSeconds;
  const T = 1_700_000_000_000;
  const coinsAt = (s: GameState) => raidLayout(s.raid!).flatMap((safe, i) => (safe.kind === "coins" ? [i] : []));
  /** Lines strong enough that the unit is at its limit (0.25% of the goal). */
  const strong = (s: GameState): GameState => ({
    ...s,
    lines: Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, { ...l, level: 3000, hasMechanic: true, repairing: true }])),
  });
  const ended = (s: GameState) => ok(stopRaid(ok(openSafe(s, coinsAt(s)[0]!))));

  it("costs 3, 6 or 9 energy at every level; other bag sizes fail; too little energy fails and changes nothing (AC 1)", () => {
    for (const level of RAIDS.levels) {
      for (const stake of [1, 2, 3]) {
        const s = workshop(energy(10));
        expect(ok(startRaid(s, level.id, stake)).energy.amount, `${level.id} ×${stake}`).toBe(10 - 3 * stake);
        expect(ok(startRaid(s, level.id, stake)).raid).toMatchObject({ stake, kind: "normal" });
        expect(startRaid(workshop(energy(3 * stake - 1)), level.id, stake)).toEqual({ ok: false, reason: "notEnoughEnergy" });
      }
      for (const stake of [0, 4, 1.5, -1, NaN]) expect(startRaid(workshop(energy(50)), level.id, stake)).toEqual({ ok: false, reason: "unknownStake" });
    }
    expect(startRaid(workshop(energy(9)), "safe", 3).ok).toBe(true);
    // The default is a plain raid.
    expect(ok(startRaid(workshop(energy(10)), "safe")).raid!.stake).toBe(1);
  });

  it("checks in order: era, open raid, level, bag size, rest, energy", () => {
    const resting = workshop({ ...energy(0), raidRestSeconds: 10 });
    expect(startRaid({ ...createInitialState(1), raidRestSeconds: 10 }, "x", 9)).toEqual({ ok: false, reason: "raidsLocked" });
    expect(startRaid({ ...started("safe"), raidRestSeconds: 10 }, "x", 9)).toEqual({ ok: false, reason: "raidRunning" });
    expect(startRaid(resting, "x", 9)).toEqual({ ok: false, reason: "unknownId" });
    expect(startRaid(resting, "safe", 9)).toEqual({ ok: false, reason: "unknownStake" });
    expect(startRaid(resting, "safe", 1)).toEqual({ ok: false, reason: "raidResting" });
    expect(startRaid({ ...resting, raidRestSeconds: 0 }, "safe", 1)).toEqual({ ok: false, reason: "notEnoughEnergy" });
  });

  it("a bag of 2 or 3 pays exactly 2× or 3× the plain raid, coins and energy (AC 2)", () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const level of RAIDS.levels) {
        const s = workshop({ ...energy(10), coins: 0 }, seed);
        const paid = (stake: number) => {
          let x = ok(startRaid(s, level.id, stake));
          for (const position of [seed % 9, (seed + 4) % 9, (seed + 7) % 9]) if (x.raid) x = ok(openSafe(x, position));
          return { coins: x.coins, energy: x.energy.amount - (10 - 3 * stake) };
        };
        const plain = paid(1);
        for (const stake of [2, 3]) {
          const big = paid(stake);
          expect(big.coins, `${level.id} ${seed}`).toBeCloseTo(stake * plain.coins, 6);
          expect(big.energy).toBe(stake * plain.energy);
        }
      }
    }
    // Bold's energy safe gives +3 plain, +9 with a bag of 3.
    const bold = started("bold");
    const big = ok(startRaid(workshop(energy(10)), "bold", 3));
    const e = raidLayout(big.raid!).findIndex((x) => x.kind === "energy");
    expect(ok(stopRaid(ok(openSafe(big, e)))).energy.amount).toBe(1 + 9);
    expect(ok(stopRaid(ok(openSafe(bold, raidLayout(bold.raid!).findIndex((x) => x.kind === "energy"))))).energy.amount).toBe(7 + 3);
  });

  it("starts a 3600 s rest after every end; at 3600 s a raid can start again; energy refills as without it (AC 4)", () => {
    const s = started("bold", { ...energy(4, 0) });
    const stopped = ended(s);
    const alarm = ok(openSafe(s, positionOf(s, isAlarm)));
    let finished = s;
    for (const p of coinsAt(s).slice(0, 3)) finished = ok(openSafe(finished, p));
    expect(finished.raid).toBeNull();
    for (const after of [stopped, alarm, finished]) {
      expect(after.raidRestSeconds).toBe(REST);
      const full = { ...after, ...energy(10) };
      expect(startRaid(full, "safe")).toEqual({ ok: false, reason: "raidResting" });
      expect(startRaid(tick(full, REST - 0.5), "safe")).toEqual({ ok: false, reason: "raidResting" });
      expect(tick(full, REST).raidRestSeconds).toBe(0);
      expect(startRaid(tick(full, REST), "safe").ok).toBe(true);
      // Energy: the same as if there were no rest.
      expect(tick(after, REST).energy).toEqual(tick({ ...after, raidRestSeconds: 0 }, REST).energy);
    }
    expect(getRaids({ ...stopped, ...energy(10) }).levels.every((l) => !l.canStart)).toBe(true);
    expect(getRaids(tick({ ...stopped, ...energy(10) }, REST)).levels.every((l) => l.canStart)).toBe(true);
  });

  it("the rest runs out the same in one step, many steps, in play and away, short and long absences (AC 5)", () => {
    const resting = noteWallClock({ ...ended(started("safe")), ...energy(2, 0) }, T);
    for (const seconds of [30, 59, 61, 1800, 3599.5, 3600, 4000, 5 * 3600]) {
      const expected = Math.max(0, REST - seconds);
      expect(tick(resting, seconds).raidRestSeconds, `${seconds} in one step`).toBeCloseTo(expected, 6);
      let small = resting;
      for (let i = 0; i < 100; i++) small = tick(small, seconds / 100);
      expect(small.raidRestSeconds, `${seconds} in steps`).toBeCloseTo(expected, 6);
      expect(returnFromAway(resting, T + seconds * 1000).state.raidRestSeconds, `${seconds} away`).toBeCloseTo(expected, 6);
      expect(creditAway(resting, seconds).state.raidRestSeconds).toBeCloseTo(expected, 6);
    }
    // Float noise of many tiny steps never leaves a sliver of rest.
    let frames = resting;
    for (let i = 0; i < 3600 * 60; i++) frames = tick(frames, 1 / 60);
    expect(frames.raidRestSeconds).toBe(0);
  });

  it("a raid with any bag size reloads at any point to the same raid and pays the same (AC 6)", () => {
    for (const stake of [1, 2, 3]) {
      for (const level of RAIDS.levels) {
        let s = ok(startRaid(workshop(energy(10), stake * 11), level.id, stake));
        let plain = s;
        for (const p of coinsAt(s).slice(0, 2)) {
          s = reload(ok(openSafe(reload(s), p)));
          plain = ok(openSafe(plain, p));
          expect(s.raid).toEqual(plain.raid);
          expect(getRaids(s).raid).toEqual(getRaids(plain).raid);
        }
        expect(reload(ok(stopRaid(s)))).toEqual(ok(stopRaid(plain)));
      }
    }
  });

  it("one raid's coins are capped at 15% of the era goal: a 3× Reckless raid at the unit limit, reloaded halfway (AC 6, decision H)", () => {
    const s = strong(workshop({ ...energy(10), coins: 0 }));
    const goal = CONTENT.eras[1]!.goal.cost;
    const cap = goal * RAIDS.lootMaxGoalShare;
    let raid = ok(startRaid(s, "reckless", 3));
    expect(raid.raid!.unit).toBeCloseTo(goal * RAIDS.unitMaxGoalShare, 6);
    const [a, b] = raidLayout(raid.raid!).flatMap((x, i) => (x.kind === "coins" && x.units === 25 ? [i] : []));
    raid = reload(ok(openSafe(raid, a!)));
    // 3 × 25 units = 18.75% of the goal, shown and paid as 15%.
    expect(getRaids(raid).raid!.coins).toBeCloseTo(cap, 6);
    expect(getRaids(raid).raid!.safes[a!]!.coins).toBeCloseTo(cap, 6);
    expect(getRaids(raid).raid!.maxCoins).toBeCloseTo(cap, 6);
    raid = reload(raid);
    // The bag is full: the second jackpot can't be opened; stop with the loot.
    expect(openSafe(raid, b!)).toEqual({ ok: false, reason: "bagFull" });
    const paid = ok(stopRaid(raid));
    expect(paid.coins).toBeCloseTo(cap, 6);
    expect(paid.stats.coinsEarnedThisRun).toBeCloseTo(cap, 6);
    expect(raidContents(raid.raid!, raidLootCap(raid)).every((c) => c.coins <= cap * (1 + 1e-12))).toBe(true);
    // A plain raid at the unit limit isn't cut: its best is 58 units = 14.5%.
    let plain = ok(startRaid(s, "reckless", 1));
    for (const p of [a!, b!]) plain = ok(openSafe(plain, p));
    expect(ok(stopRaid(plain)).coins).toBeCloseTo(50 * goal * RAIDS.unitMaxGoalShare, 6);
  });

  it("keeps the loot cap it started with when the cap's share or the goal changes later (M6b AC 10, finding 3)", () => {
    const s = strong(workshop({ ...energy(10), coins: 0 }));
    const cap = raidLootCap(s);
    const raid = ok(startRaid(s, "reckless", 3));
    expect(raid.raid!.maxCoins).toBe(cap);
    const [a, b] = raidLayout(raid.raid!).flatMap((x, i) => (x.kind === "coins" && x.units === 25 ? [i] : []));
    const opened = ok(openSafe(raid, a!));
    // An update halves the share, or doubles the era goal: the open raid still pays, shows and fills its bag at its own cap.
    const halfShare: Content = { ...CONTENT, raids: { ...RAIDS, lootMaxGoalShare: RAIDS.lootMaxGoalShare / 2 } };
    const eras = CONTENT.eras.map((e, i) => (i === 1 ? { ...e, goal: { ...e.goal, cost: e.goal.cost * 2 } } : e));
    for (const content of [CONTENT, halfShare, { ...CONTENT, eras }]) {
      expect(getRaids(opened, content).raid!.maxCoins).toBe(cap);
      expect(getRaids(opened, content).raid!.coins).toBeCloseTo(cap, 6);
      expect(getRaids(opened, content).raid!.bagFull).toBe(true);
      expect(openSafe(opened, b!, content)).toEqual({ ok: false, reason: "bagFull" });
      expect(ok(stopRaid(opened, content)).coins).toBeCloseTo(cap, 6);
      expect(raidContents(opened.raid!)[a!]!.coins).toBeCloseTo(cap, 6);
    }
    // A raid that starts after the change gets the new cap.
    expect(ok(startRaid(s, "reckless", 3, halfShare)).raid!.maxCoins).toBe(cap / 2);
  });

  describe("bag full (user, 2026-12-15): at the loot cap only stopping is left", () => {
    const goal = CONTENT.eras[1]!.goal.cost;
    const cap = goal * RAIDS.lootMaxGoalShare;
    const closed = (s: GameState) => s.raid!.safes.flatMap((_, i) => (s.raid!.opened.includes(i) ? [] : [i]));
    const refusesEveryOpen = (s: GameState) => {
      deepFreeze(s);
      const before = serializeSave(s);
      for (const p of closed(s)) expect(openSafe(s, p), `position ${p}`).toEqual({ ok: false, reason: "bagFull" });
      expect(serializeSave(s)).toBe(before);
    };

    it("is not full before a safe is opened or below the cap", () => {
      const s = ok(startRaid(strong(workshop(energy(10))), "reckless", 3));
      expect(getRaids(s).raid!.bagFull).toBe(false);
      const small = ok(openSafe(s, positionOf(s, (x) => x.kind === "coins" && x.units === 3)));
      expect(getRaids(small).raid!.bagFull).toBe(false);
      expect(openSafe(small, positionOf(small, (x) => x.kind === "coins" && x.units === 8)).ok).toBe(true);
    });

    it("refuses every closed safe, changes nothing, and still pays the cap on stop, also after a reload", () => {
      const s = ok(startRaid(strong(workshop({ ...energy(10), coins: 0 })), "reckless", 3));
      const full = reload(ok(openSafe(s, positionOf(s, (x) => x.kind === "coins" && x.units === 25))));
      expect(getRaids(full).raid).toMatchObject({ bagFull: true, canStop: true, picksLeft: 2 });
      expect(getRaids(full).raid!.coins).toBeCloseTo(cap, 6);
      refusesEveryOpen(full);
      const paid = ok(stopRaid(full));
      expect(paid.coins).toBeCloseTo(cap, 6);
      expect(paid.raid).toBeNull();
      expect(paid.raidRestSeconds).toBe(REST);
      expect(stopRaid(full)).toMatchObject({ ok: true });
    });

    it("gives up the energy safes left closed (Bold ×3)", () => {
      let s = ok(startRaid(strong(workshop({ ...energy(10), coins: 0 })), "bold", 3));
      for (let i = 0; i < 2; i++) s = ok(openSafe(s, positionOf(s, (x) => x.kind === "coins" && x.units === 10.5)));
      expect(getRaids(s).raid!.bagFull).toBe(true);
      expect(openSafe(s, positionOf(s, (x) => x.kind === "energy"))).toEqual({ ok: false, reason: "bagFull" });
      const paid = ok(stopRaid(s));
      expect(paid.energy.amount).toBe(1);
      expect(paid.coins).toBeCloseTo(cap, 6);
    });

    it("the safe that fills the bag shows only what went into it; the opened safes add up to the loot (UI check, finding 4)", () => {
      let s = ok(startRaid(strong(workshop({ ...energy(10), coins: 0 })), "bold", 3));
      const a = positionOf(s, (x) => x.kind === "coins" && x.units === 10.5);
      s = ok(openSafe(s, a));
      const first = getRaids(s).raid!.safes[a]!.coins;
      expect(first).toBeLessThan(cap);
      const second = positionOf(s, (x) => x.kind === "coins" && x.units === 10.5);
      s = ok(openSafe(s, second));
      const view = getRaids(s).raid!;
      expect(view.bagFull).toBe(true);
      // Its own amount would have been the same as the first's; only the room left went in.
      expect(raidContents({ ...s.raid!, opened: [] })[second]!.coins).toBeCloseTo(first, 6);
      expect(view.safes[second]!.coins).toBeCloseTo(cap - first, 6);
      expect(raidContents(s.raid!)[second]!.coins).toBeCloseTo(cap - first, 6);
      expect(view.safes[a]!.coins + view.safes[second]!.coins).toBeCloseTo(view.coins, 6);
      // Closed safes keep their own amounts for the end page.
      const closedCoins = closed(s).filter((p) => s.raid!.safes[p]!.kind === "coins");
      for (const p of closedCoins) expect(raidContents(s.raid!)[p]!.coins).toBeGreaterThan(0);
    });

    it("every level and bag size at the unit limit: full exactly when the coins reach the cap", () => {
      for (const level of RAIDS.levels) {
        for (const stake of RAIDS.stakes) {
          let s = ok(startRaid(strong(workshop({ ...energy(10), coins: 0 })), level.id, stake));
          const unit = s.raid!.unit;
          // The best coins first, so the cap is reached as early as the level allows.
          const order = raidLayout(s.raid!)
            .flatMap((x, i) => (x.kind === "coins" ? [{ i, units: x.units }] : []))
            .sort((a, b) => b.units - a.units);
          let units = 0;
          let wasFull = false;
          for (const { i, units: u } of order) {
            if (s.raid === null) break;
            const view = getRaids(s).raid!;
            expect(view.bagFull, `${level.id} ×${stake} at ${units} units`).toBe(units > 0 && units * unit * stake >= cap);
            if (view.bagFull) {
              wasFull = true;
              refusesEveryOpen(reload(s));
              expect(ok(stopRaid(reload(s))).coins).toBeCloseTo(cap, 6);
              break;
            }
            s = ok(openSafe(s, i));
            units += u;
          }
          // A small bag never fills (its best is 58 units = 14.5%); a huge bag fills at every level that has coins.
          if (stake === 1) expect(wasFull, level.id).toBe(false);
          if (stake === 3 && level.id !== "safe") expect(wasFull, `${level.id} ×3`).toBe(true);
        }
      }
    });

    it("holds for a raid from an older save already past the cap", () => {
      const s = ok(startRaid(strong(workshop({ ...energy(10), coins: 0 })), "reckless", 3));
      const jackpots = raidLayout(s.raid!).flatMap((x, i) => (x.kind === "coins" && x.units === 25 ? [i] : []));
      // Saved before this rule: two jackpots opened in a Huge bag.
      const old = reload({ ...s, raid: { ...s.raid!, opened: jackpots } });
      expect(getRaids(old).raid!.bagFull).toBe(true);
      refusesEveryOpen(old);
      expect(ok(stopRaid(old)).coins).toBeCloseTo(cap, 6);
    });
  });

  it("a version 8 raid starts the rest when it ends (AC 7)", () => {
    const s = started("safe");
    const { raidRestSeconds: _r, ...raw } = JSON.parse(serializeSave(s)) as Record<string, unknown> & { raid: Record<string, unknown> };
    const { stake: _s, kind: _k, ...raid } = raw.raid;
    const loaded = parseSave(JSON.stringify({ ...raw, saveVersion: 8, raid }));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(ended(loaded.state).raidRestSeconds).toBe(REST);
  });

  it("an era change keeps the rest (AC 9, decision E)", () => {
    const rich = { ...ended(started("safe")), coins: CONTENT.eras[1]!.goal.cost };
    const moved = ok(changeEra(tick(rich, 100)));
    expect(moved.raidRestSeconds).toBeCloseTo(REST - 100, 6);
    expect(startRaid({ ...moved, ...energy(10) }, "safe")).toEqual({ ok: false, reason: "raidResting" });
  });

  it("the Turbo energy card still gives +1 during the rest and never changes it (AC 10)", () => {
    const factory = inEra("factory", energy(4));
    const before: GameState = { ...ended(ok(startRaid(factory, "safe"))), turbo: { ...factory.turbo, charge: 50, cards: ["boost", "bag", "energy"] } };
    const picked = ok(pickTurboCard(before, "energy"));
    expect(picked.energy.amount).toBe(before.energy.amount + 1);
    expect(picked.raidRestSeconds).toBe(REST);
  });
});

describe("M6a view, events and analytics (M6a §3.4, §3.5)", () => {
  const coinsAt = (s: GameState) => raidLayout(s.raid!).flatMap((safe, i) => (safe.kind === "coins" ? [i] : []));

  it("shows each level's bag sizes with their energy and the safes' amounts, already multiplied", () => {
    const s = workshop(energy(7, 200));
    const view = getRaids(s);
    expect(view.minEnergy).toBe(3);
    expect(view.rest).toBeNull();
    for (const level of view.levels) {
      expect(level.energy).toBe(3);
      expect(level.stakes.map((x) => [x.stake, x.energy, x.canStart])).toEqual([[1, 3, true], [2, 6, true], [3, 9, false]]);
      expect(level.stakes.map((x) => x.secondsToEnergy)).toEqual([0, 0, 2 * REFILL - 200]);
      expect(level.safes).toEqual(level.stakes[0]!.safes);
      expect(level.canStart).toBe(true);
      for (const { stake, safes } of level.stakes) {
        safes.forEach((x, i) => {
          expect(x.coins).toBeCloseTo(stake * level.safes[i]!.coins, 6);
          expect(x.energy).toBe(stake * (x.safe.kind === "energy" ? x.safe.energy : 0));
        });
      }
    }
    expect(getRaids(workshop(energy(10))).levels[0]!.stakes.map((x) => x.secondsToEnergy)).toEqual([0, 0, 0]);
    // Before the Workshop nothing starts or refills.
    const garage = getRaids(createInitialState(1)).levels[0]!.stakes;
    expect(garage.map((x) => [x.canStart, x.secondsToEnergy])).toEqual([[false, 0], [false, null], [false, null]]);
  });

  it("what the view shows for a level and bag size is exactly what the opened safes pay (AC 3)", () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const level of RAIDS.levels) {
        for (const stake of [1, 2, 3]) {
          for (const s of [workshop({ ...energy(10), coins: 0 }, seed), { ...workshop({ ...energy(10), coins: 0 }, seed), lines: strongLines(workshop()) }]) {
            const shown = getRaids(s).levels.find((l) => l.id === level.id)!.stakes.find((x) => x.stake === stake)!.safes;
            let x = ok(startRaid(s, level.id, stake));
            const position = coinsAt(x)[seed % 3]!;
            const safe = raidLayout(x.raid!)[position]!;
            x = ok(stopRaid(ok(openSafe(x, position))));
            expect(x.coins).toBeCloseTo(shown.find((v) => v.safe.kind === "coins" && safe.kind === "coins" && v.safe.units === safe.units)!.coins, 6);
          }
        }
      }
    }
  });

  it("during the rest no bag size can start, and the rest says what is left and the energy by then", () => {
    const s = { ...workshop(energy(4, 100)), raidRestSeconds: 1500 };
    const view = getRaids(s);
    expect(view.rest).toEqual({ secondsLeft: 1500, length: RAIDS.restSeconds, energyAtEnd: 5 });
    expect(view.levels.flatMap((l) => l.stakes).every((x) => !x.canStart)).toBe(true);
    expect(view.levels.every((l) => !l.canStart)).toBe(true);
    expect(getRaids({ ...s, raidRestSeconds: 3600 }).rest!.energyAtEnd).toBe(7);
  });

  it("a running raid shows its bag size and kind; its loot includes the bag size", () => {
    let s = ok(startRaid(workshop(energy(10)), "safe", 2));
    const p = coinsAt(s)[0]!;
    s = ok(openSafe(s, p));
    const view = getRaids(s).raid!;
    expect(view).toMatchObject({ stake: 2, kind: "normal" });
    expect(view.coins).toBeCloseTo(2 * 7.5 * s.raid!.unit, 6);
    expect(view.safes[p]!.coins).toBeCloseTo(view.coins, 6);
  });

  it("an opened energy safe carries its energy with the bag size, in the running view and in raidContents", () => {
    let s = ok(startRaid(workshop(energy(10)), "bold", 3));
    const p = raidLayout(s.raid!).findIndex((x) => x.kind === "energy");
    const plain = (raidLayout(s.raid!)[p] as { energy: number }).energy;
    s = ok(openSafe(s, p));
    const view = getRaids(s).raid!;
    expect(view.safes[p]).toMatchObject({ coins: 0, energy: 3 * plain });
    expect(view.energy).toBe(3 * plain);
    expect(raidContents(s.raid!, view.maxCoins)[p]).toMatchObject({ coins: 0, energy: 3 * plain });
    // Coin safes and alarms carry no energy.
    expect(raidContents(s.raid!, view.maxCoins).filter((c) => c.safe.kind !== "energy").every((c) => c.energy === 0)).toBe(true);
  });

  it("events and analytics carry the bag size and the kind; raid_started has the energy paid", () => {
    const started3 = startRaid(workshop(energy(10)), "bold", 3);
    expect(started3).toMatchObject({ ok: true, events: [{ type: "raidStarted", levelId: "bold", stake: 3, kind: "normal", energy: 9 }] });
    const s = ok(started3);
    const p = coinsAt(s)[0]!;
    const ended = stopRaid(ok(openSafe(s, p)));
    expect(ended).toMatchObject({ ok: true, events: [{ type: "raidEnded", stake: 3, kind: "normal", outcome: "stopped" }] });
    const analytics = toAnalytics([...(started3.ok ? started3.events : []), ...(ended.ok ? ended.events : [])], ok(ended));
    expect(analytics.find((e) => e.name === "raid_started")?.params).toMatchObject({ level: "bold", stake: 3, kind: "normal", energy: 9 });
    expect(analytics.find((e) => e.name === "raid_ended")?.params).toMatchObject({ level: "bold", stake: 3, kind: "normal", outcome: "stopped", opened: 1 });
  });
});

function strongLines(s: GameState): GameState["lines"] {
  return Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, { ...l, level: 3000, hasMechanic: true, repairing: true }]));
}
