import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { hireMechanic } from "./actions";
import { capsuleWorth, collectCapsule, getCapsule, sendCapsule } from "./capsule";
import { changeEra, previewEraChange } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { creditAway, noteWallClock, returnFromAway } from "./offline";
import { playIncomePerSecond, tick } from "./production";
import { parseSave, serializeSave } from "./save";
import { currentEra, type GameState } from "./state";
import { ok } from "./testing";

const HOUR = 3600;
const T0 = 1_700_000_000_000;
/** The first line earns by itself, so every flight pays something. */
function inEra(era: string, fields: Partial<GameState> = {}): GameState {
  const s = startState(1, typicalStart(era, CONTENT), CONTENT);
  const first = currentEra(s).lines[0]!.id;
  return { ...s, lines: { ...s.lines, [first]: { ...s.lines[first]!, level: 10, hasMechanic: true, repairing: true } }, ...fields };
}
const orbit = (fields: Partial<GameState> = {}) => inEra("orbit", fields);
const load = (raw: object): GameState => {
  const loaded = parseSave(JSON.stringify(raw));
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.state;
};

describe("capsule (M5c)", () => {
  it("is open from Orbit on (AC 1)", () => {
    for (const era of CONTENT.eras) {
      const s = inEra(era.id);
      const open = era.id === "orbit" || era.id === "galaxy";
      expect(getCapsule(s).open, era.id).toBe(open);
      if (open) expect(sendCapsule(s, 2).ok).toBe(true);
      else expect(sendCapsule(s, 2)).toEqual({ ok: false, reason: "capsuleLocked" });
    }
    expect(sendCapsule(orbit(), 3)).toEqual({ ok: false, reason: "unknownId" });
  });

  it("offers more for longer flights, but less per hour, at normal income and under the share of the goal", () => {
    const s = orbit();
    const { flights } = getCapsule(s);
    const income = playIncomePerSecond(s);
    expect(flights.map((f) => f.pays / income)).toEqual([600, 1080, 1800].map((v) => expect.closeTo(v, 6)));
    expect(flights.map((f) => f.hours)).toEqual([2, 4, 8]);
    expect(getCapsule({ ...s, turbo: { ...s.turbo, boostSeconds: 100 } }).flights).toEqual(flights);
    const rich = inEra("orbit", { blueprints: 1e6 });
    const first = currentEra(rich).lines[0]!.id;
    const capped = getCapsule({ ...rich, lines: { ...rich.lines, [first]: { ...rich.lines[first]!, level: 2000 } } }).flights;
    expect(capped.map((f) => f.pays / currentEra(rich).goal.cost)).toEqual([0.025, 0.045, 0.075].map((v) => expect.closeTo(v, 6)));
  });

  it("pays exactly what was shown, once, whatever changed in between (AC 2, 4)", () => {
    const s = orbit({ coins: 1e300 });
    const shown = getCapsule(s).flights[1]!.pays;
    let flying = ok(sendCapsule(s, 4));
    expect(sendCapsule(flying, 2)).toEqual({ ok: false, reason: "capsuleAway" });
    expect(collectCapsule(flying)).toEqual({ ok: false, reason: "capsuleNotBack" });
    const second = currentEra(s).lines[1]!.id;
    flying = { ...flying, lines: { ...flying.lines, [second]: { ...flying.lines[second]!, level: 50 } } };
    flying = ok(hireMechanic(flying, second));
    const back = { ...creditAway(flying, 400 * HOUR).state, coins: 1000 };
    expect(getCapsule(back).flight).toMatchObject({ landed: true, secondsLeft: 0, pays: shown });
    expect(sendCapsule(back, 2)).toEqual({ ok: false, reason: "capsuleAway" });
    const got = ok(collectCapsule(back));
    expect(got.coins).toBe(1000 + shown);
    expect(got.stats.coinsEarnedThisRun - back.stats.coinsEarnedThisRun).toBeCloseTo(shown, -3);
    expect(collectCapsule(got)).toEqual({ ok: false, reason: "capsuleNotBack" });
    expect(sendCapsule(got, 2).ok).toBe(true);
  });

  it("lands after the same game time, played, away or both (AC 3)", () => {
    const sent = ok(sendCapsule(orbit(), 2));
    let played = sent;
    for (let i = 0; i < 2 * 3600 * 10 - 1; i++) played = tick(played, 0.1);
    expect(getCapsule(played).flight!.landed).toBe(false);
    expect(getCapsule(tick(played, 0.1)).flight!.landed).toBe(true);
    const mixed = tick(creditAway(sent, 1.5 * HOUR).state, 0.25 * HOUR);
    expect(mixed.capsule!.secondsLeft).toBeCloseTo(0.25 * HOUR, 6);
    expect(creditAway(mixed, 0.25 * HOUR).state.capsule!.secondsLeft).toBe(0);
  });

  it("turning the clock back gives no flight time (AC 3)", () => {
    const sent = noteWallClock(ok(sendCapsule(orbit(), 2)), T0);
    const back = returnFromAway(sent, T0 - 5 * HOUR * 1000).state;
    expect(back.capsule).toEqual(sent.capsule);
    expect(returnFromAway(back, T0).state.capsule).toEqual(sent.capsule);
    expect(returnFromAway(back, T0 + HOUR * 1000).state.capsule!.secondsLeft).toBe(HOUR);
  });

  it("an era change gets the flown part, like money in the deposit (AC 6)", () => {
    const goal = currentEra(orbit()).goal.cost;
    const s = orbit({ coins: goal * 1.0001, stats: { coinsEarnedThisRun: goal, totalTaps: 0 } });
    const before = previewEraChange(s);
    const sent = ok(sendCapsule(s, 8));
    expect(capsuleWorth(sent)).toBe(0);
    expect(previewEraChange(sent)).toEqual(before);
    const half = { ...sent, capsule: { ...sent.capsule!, secondsLeft: 4 * HOUR } };
    const landed = { ...sent, capsule: { ...sent.capsule!, secondsLeft: 0 } };
    const { pays } = sent.capsule!;
    expect(previewEraChange(half).leftover - before.leftover).toBeCloseTo(pays / 2, -Math.floor(Math.log10(goal)) + 12);
    // Collecting first or not makes no difference.
    expect(previewEraChange(landed)).toEqual(previewEraChange(ok(collectCapsule(landed))));
    const preview = previewEraChange(half);
    const next = ok(changeEra(half));
    expect(next).toMatchObject({ capsule: null, coins: preview.carried, blueprints: preview.blueprintsAfter });
  });

  it("is saved, migrated and repaired (AC 5, 7)", () => {
    const sent = ok(sendCapsule(orbit(), 4));
    const raw = JSON.parse(serializeSave(sent)) as Record<string, unknown>;
    expect(load(raw)).toEqual(sent);
    const { capsule: _c, ...v7 } = raw;
    expect(load({ ...v7, saveVersion: 7 })).toEqual({ ...sent, capsule: null });
    const capsule = (c: object) => load({ ...raw, capsule: { flightSeconds: 7200, secondsLeft: 60, pays: 5, ...c } }).capsule;
    expect(capsule({ secondsLeft: 1e9 })).toEqual({ flightSeconds: 7200, secondsLeft: 7200, pays: 5 });
    expect(capsule({ flightSeconds: 1e9, secondsLeft: -5, pays: -5 })).toEqual({ flightSeconds: 8 * HOUR, secondsLeft: 0, pays: 0 });
    expect(capsule({ flightSeconds: 0 })).toBeNull();
    for (const broken of [undefined, 3, {}, { flightSeconds: "1", secondsLeft: 0, pays: 1 }]) expect(parseSave(JSON.stringify({ ...raw, capsule: broken })).ok).toBe(false);
    // Not before its era.
    const workshop = JSON.parse(serializeSave(inEra("workshop"))) as object;
    expect(load({ ...workshop, capsule: sent.capsule }).capsule).toBeNull();
  });
});
