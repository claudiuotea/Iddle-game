import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { startState, typicalStart } from "../core/eraStart";
import { noteWallClock, returnFromAway } from "../core/offline";
import { tick } from "../core/production";
import { currentEra, type GameState } from "../core/state";
import { presetJobs, runJob } from "./crowd";
import { checkRaidRules, newRaidRuleTally, withoutIncomingRaids } from "./m6";
import type { RecordedAction, SimOptions } from "./simulate";
import { simulatePlayer } from "./simulate";
import { findPreset } from "./players";

const options = (m6: boolean, content = CONTENT): SimOptions => ({
  content,
  seed: 7,
  mode: "fast",
  until: { kind: "era", era: "orbit" },
  start: typicalStart("launchPad", content),
  m6,
});
const play = (preset: string, o: SimOptions, count = 5) => presetJobs(preset, count, o).map(runJob);

describe("being raided in the simulator (M6b §3.9: the game's rules, measured)", () => {
  it("measures only with the option, and with it the money still adds up and the losses fit the income", () => {
    const off = play("casual", options(false));
    expect(off.every((r) => r.eras.every((e) => e.m6 === undefined))).toBe(true);
    const on = play("casual", options(true));
    // The measurement doesn't change the game: the same players, the same results.
    expect(on.map((r) => r.total)).toEqual(off.map((r) => r.total));
    for (const run of on) {
      expect(run.brokenRules).toEqual([]);
      for (const e of run.eras) {
        const m = e.m6!;
        expect(m.thefts + m.blocked).toBeGreaterThan(0);
        expect(m.stolen + m.damageLost).toBeLessThanOrEqual(m.offlineGross);
        expect(m.worstShare).toBeLessThan(1);
        // The thefts of one absence never take more than the top of the absence cap (user decision 2026-12-15).
        expect(m.worstTheftShare).toBeLessThanOrEqual(CONTENT.defense.absenceTheftCap[1] + 1e-9);
        expect(m.worstTheftShare).toBeLessThanOrEqual(m.worstShare);
      }
    }
  });

  it("nobody is raided without the rules, and the deposit then earns what offlineGross says", () => {
    const none = play("idle", options(true, withoutIncomingRaids(CONTENT)), 2);
    for (const e of none.flatMap((r) => r.eras)) {
      expect(e.m6!).toMatchObject({ thefts: 0, blocked: 0, stolen: 0, damageLost: 0, repairs: 0, revenges: 0 });
      expect(e.m6!.offlineGross).toBeCloseTo(e.depositEarned, -Math.floor(Math.log10(e.depositEarned)) + 6);
    }
  });

  it("players repair, take revenge with their bag rule, and are deterministic", () => {
    const record: RecordedAction[] = [];
    const run = simulatePlayer(findPreset("idle"), { ...options(true), seed: 3 }, record);
    expect(run.brokenRules).toEqual([]);
    expect(record.some((a) => a.kind === "repair")).toBe(true);
    expect(record.some((a) => a.kind === "raid" && typeof a.step === "object" && "revenge" in a.step)).toBe(true);
    const m = run.eras.map((e) => e.m6!);
    expect(m.reduce((n, x) => n + x.repairs, 0)).toBe(record.filter((a) => a.kind === "repair").length);
    expect(simulatePlayer(findPreset("idle"), { ...options(true), seed: 3 })).toEqual(run);
  });
});

describe("broken-rule checks of being raided (M6 exploit finding 6)", () => {
  const T0 = 1_700_000_000_000;
  const HOUR = 3600;
  const start = (shields = 0): GameState => {
    const s = startState(7, typicalStart("launchPad", CONTENT), CONTENT);
    const lines = Object.fromEntries(currentEra(s).lines.map((l, i) => [l.id, i < 2 ? { ...s.lines[l.id]!, level: 40, hasMechanic: true, repairing: true } : s.lines[l.id]!]));
    return noteWallClock({ ...s, lines, defense: { ...s.defense, shields } }, T0);
  };
  const away = (s: GameState, hours: number) => returnFromAway(s, (s.wallClock.lastSeenMs ?? T0) + hours * HOUR * 1000);

  it("finds nothing in the game's own returns", () => {
    let s = start();
    let tally = newRaidRuleTally();
    for (let i = 0; i < 12; i++) {
      const back = away(s, 9);
      const checked = checkRaidRules(tally, s, back, CONTENT);
      expect(checked.broken).toEqual([]);
      tally = checked.tally;
      s = tick(back.state, 60);
    }
    expect(tally.stolenSinceCollect).toBeGreaterThan(0);
  });

  it("reports each broken rule", () => {
    const s = start();
    const back = away(s, 30);
    const raided = back.events.filter((e) => e.type === "raided");
    expect(raided).toHaveLength(3);
    const check = (forged: Partial<typeof back>, tally = newRaidRuleTally(), before = s) => checkRaidRules(tally, before, { ...back, ...forged }, CONTENT).broken;
    expect(check({})).toEqual([]);
    // A fourth raid in the same absence (and the same day).
    expect(check({ events: [...back.events, raided[0]!] })).toEqual(["at most 3 raids in an absence", "at most 3 raids in any 24 h"]);
    // The same absence went on from a return that already had raids.
    const open = { ...s, defense: { ...s.defense, absence: { seconds: 3600, raids: 1, visitSeconds: 0 } } };
    expect(check({}, { ...newRaidRuleTally(), absenceRaids: 1 }, open)).toEqual(["at most 3 raids in an absence"]);
    // Raids of the last day count in the window.
    const at = back.state.defense.log.map((e) => e.atSeconds);
    expect(check({}, { ...newRaidRuleTally(), raidTimes: [Math.min(...at) - 60] })).toEqual(["at most 3 raids in any 24 h"]);
    expect(check({}, { ...newRaidRuleTally(), raidTimes: [Math.min(...at) - 86400] })).toEqual([]);
    // A theft above the cap, or above the deposit; coins held and energy taken.
    const big = back.events.map((e) => (e.type === "raided" ? { ...e, stolen: back.state.deposit.amount } : e));
    expect(check({ events: big })).toEqual(["the thefts since the last collect stay within the theft cap"]);
    expect(check({ state: { ...back.state, deposit: { ...back.state.deposit, amount: -1 } } })).toContain("a theft is never above the deposit");
    expect(check({ events: back.events.map((e) => (e.type === "raided" ? { ...e, stolen: -1 } : e)) })).toContain("a theft is never negative");
    expect(check({ state: { ...back.state, coins: s.coins * 0.9 } })).toEqual(["being raided never takes the coins held"]);
    expect(check({ state: { ...back.state, energy: { ...back.state.energy, amount: s.energy.amount - 1 } } })).toEqual(["being raided never takes energy"]);
    // Earlier thefts on the same deposit count against the cap.
    expect(check({}, { ...newRaidRuleTally(), stolenSinceCollect: back.state.deposit.amount })).toEqual(["the thefts since the last collect stay within the theft cap"]);
  });
});
