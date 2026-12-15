import { describe, expect, it } from "vitest";
import { CONTENT, type MissionCount, type MissionDef } from "../content";
import type { GameEvent } from "./events";
import { drawMissions, findMission, isRaidMission, missionCount, missionPossible } from "./missions";
import { startState, typicalStart } from "./eraStart";
import { currentEra, eraReached, type GameState } from "./state";
import { deepFreeze } from "./testing";

const inEra = (era: string, seed = 1): GameState => startState(seed, typicalStart(era, CONTENT), CONTENT);
const defs = (ids: { id: string }[]): MissionDef[] => ids.map((m) => findMission(m.id)!);

describe("drawMissions (M7 §3.4, AC 11)", () => {
  it("draws 3 missions in every era: slot 1 from the era's own, no repeated counter, at most one raid mission, only open ones", () => {
    for (const era of CONTENT.eras) {
      for (let seed = 1; seed <= 40; seed++) {
        const s = inEra(era.id, seed);
        const drawn = defs(drawMissions(deepFreeze(s), false).missions);
        expect(drawn.length, era.id).toBe(CONTENT.daily.missionsPerDay);
        expect(drawn[0]!.era, `${era.id} seed ${seed}`).toBe(era.id);
        expect(new Set(drawn.map((m) => m.count)).size).toBe(drawn.length);
        expect(drawn.filter(isRaidMission).length).toBeLessThanOrEqual(1);
        for (const m of drawn) {
          expect(m.era === null || eraReached(s, m.era), m.id).toBe(true);
          expect(missionPossible(s, m), m.id).toBe(true);
        }
      }
    }
  });

  it("starts every mission at 0, and is the same for the same random state (seeded)", () => {
    const s = inEra("factory", 7);
    const a = drawMissions(s, false);
    expect(drawMissions(s, false)).toEqual(a);
    expect(a.missions.every((m) => m.progress === 0)).toBe(true);
    expect(a.rngState).not.toBe(s.rngState);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) seen.add(drawMissions(inEra("factory", seed), false).missions.map((m) => m.id).join(","));
    expect(seen.size).toBeGreaterThan(3);
  });

  it("draws only one-visit missions on a win-back day; in the Launch Pad slot 1 then comes from all open ones (§11)", () => {
    for (const era of CONTENT.eras) {
      for (let seed = 1; seed <= 30; seed++) {
        const drawn = defs(drawMissions(inEra(era.id, seed), true).missions);
        expect(drawn.length, era.id).toBe(CONTENT.daily.missionsPerDay);
        expect(drawn.every((m) => m.oneVisit), era.id).toBe(true);
      }
    }
    const pad = defs(drawMissions(inEra("launchPad"), true).missions);
    expect(pad.map((m) => m.id)).not.toContain("collects");
  });

  it("never draws a mission that can't be finished", () => {
    const garage = inEra("garage");
    const allOwned = { ...garage, shopOwned: currentEra(garage).shop.map((i) => i.id) };
    const allBuilt: GameState = {
      ...garage,
      lines: Object.fromEntries(Object.entries(garage.lines).map(([id, l]) => [id, { ...l, level: 30, hasMechanic: true }])),
    };
    for (let seed = 1; seed <= 40; seed++) {
      expect(drawMissions({ ...allOwned, rngState: seed }, false).missions.map((m) => m.id)).not.toContain("shopItems");
      const ids = drawMissions({ ...allBuilt, rngState: seed }, false).missions.map((m) => m.id);
      expect(ids).not.toContain("mechanic");
      expect(ids).not.toContain("unlock");
      // With nothing of its own left, slot 1 comes from the open basic missions.
      expect(ids.length).toBe(CONTENT.daily.missionsPerDay);
    }
  });

  it("draws none when content asks for none", () => {
    const none = { ...CONTENT, daily: { ...CONTENT.daily, missionsPerDay: 0 } };
    expect(drawMissions(inEra("garage"), false, none).missions).toEqual([]);
  });

  it("checks the conditions: unowned Shop items (as many as the target), a line without a mechanic, a locked line", () => {
    const galaxy = inEra("galaxy");
    const shop4 = findMission("shopItems4")!;
    const items = currentEra(galaxy).shop.map((i) => i.id);
    expect(missionPossible(galaxy, shop4)).toBe(true);
    expect(missionPossible({ ...galaxy, shopOwned: items.slice(0, items.length - 3) }, shop4)).toBe(false);
    expect(missionPossible({ ...galaxy, shopOwned: items.slice(0, items.length - 4) }, shop4)).toBe(true);
    const garage = inEra("garage");
    expect(missionPossible(garage, findMission("mechanic")!)).toBe(true);
    expect(missionPossible(garage, findMission("unlock")!)).toBe(true);
    expect(missionPossible(garage, findMission("taps")!)).toBe(true);
  });
});

describe("missionCount: each counter counts its event (M7 §3.4, AC 11)", () => {
  const raidEnded = (fields: Partial<Extract<GameEvent, { type: "raidEnded" }>>): GameEvent => ({
    type: "raidEnded",
    levelId: "safe",
    outcome: "stopped",
    stake: 1,
    kind: "normal",
    coins: 100,
    units: 1,
    energy: 0,
    seed: 1,
    opened: [0],
    ...fields,
  });
  const cases: [MissionCount, GameEvent, number][] = [
    ["taps", { type: "tapped", lineId: "x", totalTaps: 5 }, 1],
    ["levels", { type: "levelsBought", lineId: "x", count: 10, cost: 1, level: 12 }, 10],
    ["shopItems", { type: "shopItemBought", itemId: "x", cost: 1 }, 1],
    ["mechanics", { type: "mechanicHired", lineId: "x", cost: 1, mechanicsOwned: 1 }, 1],
    ["unlocks", { type: "lineUnlocked", lineId: "x", cost: 1 }, 1],
    ["raids", raidEnded({}), 1],
    ["raids", raidEnded({ outcome: "alarm", coins: 0 }), 0],
    ["raids", raidEnded({ kind: "revenge" }), 1],
    ["bigBag", { type: "raidStarted", levelId: "safe", stake: 2, kind: "normal", energy: 4 }, 1],
    ["bigBag", { type: "raidStarted", levelId: "safe", stake: 3, kind: "revenge", energy: 6 }, 1],
    ["bigBag", { type: "raidStarted", levelId: "safe", stake: 1, kind: "normal", energy: 2 }, 0],
    ["safes", raidEnded({ opened: [0, 4] }), 1],
    ["safes", raidEnded({ opened: [0] }), 0],
    ["safes", raidEnded({ opened: [0, 4], outcome: "alarm", coins: 0 }), 0],
    ["turboCards", { type: "turboCardPicked", card: "boost", amount: 0 }, 1],
    ["collects", { type: "depositCollected", amount: 5 }, 1],
    ["capsules", { type: "capsuleSent", hours: 4, pays: 1 }, 1],
    ["taps", { type: "depositCollected", amount: 5 }, 0],
  ];
  it.each(cases)("%s counts %o as %i", (count, event, expected) => {
    expect(missionCount({ count }, event)).toBe(expected);
  });

  it("bonusLevels counts the level bonuses a purchase crossed", () => {
    const [first, second] = CONTENT.lines.milestones;
    const bought = (from: number, to: number): GameEvent => ({ type: "levelsBought", lineId: "x", count: to - from, cost: 1, level: to });
    expect(missionCount({ count: "bonusLevels" }, bought(first!.level - 1, first!.level))).toBe(1);
    expect(missionCount({ count: "bonusLevels" }, bought(first!.level, first!.level + 1))).toBe(0);
    expect(missionCount({ count: "bonusLevels" }, bought(first!.level - 1, second!.level))).toBe(second!.level === first!.level ? 1 : 2);
  });
});
