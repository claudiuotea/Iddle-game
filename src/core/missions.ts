/**
 * Daily missions (docs/milestones/M7.md §3.4): the draw of a day's missions, and what each counter counts. Paying them is trackDaily's
 * (daily.ts). A mission counts one counter of game events (MissionCount), so no mission needs code of its own.
 */
import { CONTENT, type Content, type MissionCount, type MissionDef } from "../content";
import type { GameEvent } from "./events";
import { createRng } from "./rng";
import { currentEra, eraReached, type DailyMission, type GameState } from "./state";

/** The counters that count a raid: at most one of them a day. */
const RAID_COUNTS: ReadonlySet<MissionCount> = new Set(["raids", "bigBag", "safes"]);

export function isRaidMission(def: Pick<MissionDef, "count">): boolean {
  return RAID_COUNTS.has(def.count);
}

export function findMission(id: string, content: Content = CONTENT): MissionDef | undefined {
  return content.daily.missions.find((m) => m.id === id);
}

/** Whether the mission's condition holds now (MissionCheck), so that it can be finished. */
export function missionPossible(state: GameState, def: MissionDef, content: Content = CONTENT): boolean {
  const lines = Object.values(state.lines);
  switch (def.possible) {
    case undefined:
      return true;
    case "unownedShopItems":
      return currentEra(state, content).shop.filter((i) => !state.shopOwned.includes(i.id)).length >= def.target;
    case "lineWithoutMechanic":
      return lines.some((l) => !l.hasMechanic);
    case "lockedLine":
      return lines.some((l) => l.level === 0);
  }
}

/**
 * Draws a day's missions (M7 §3.4) with the state's seeded rng. Only open missions (basic, or of an era reached) whose condition holds; on
 * a win-back day only one-visit missions (§11), so a once-a-day player can win the streak back. Slot 1 comes from the current era's own
 * missions (from all open ones if none of them can be drawn); the other slots from all open ones. Never two with the same counter, at most
 * one raid mission. Fewer than missionsPerDay only if the pool has too few (a content test prevents it).
 */
export function drawMissions(
  state: GameState,
  winBackDay: boolean,
  content: Content = CONTENT,
): { missions: DailyMission[]; rngState: number } {
  const rng = createRng(state.rngState);
  const eraId = currentEra(state, content).id;
  const open = content.daily.missions.filter(
    (m) => (m.era === null || eraReached(state, m.era, content)) && (!winBackDay || m.oneVisit) && missionPossible(state, m, content),
  );
  const picked: MissionDef[] = [];
  const fits = (m: MissionDef) => !picked.some((p) => p.count === m.count || (isRaidMission(p) && isRaidMission(m)));
  const pick = (from: MissionDef[]): boolean => {
    const candidates = from.filter(fits);
    if (candidates.length > 0) picked.push(candidates[rng.int(0, candidates.length - 1)]!);
    return candidates.length > 0;
  };
  for (let slot = 0; slot < content.daily.missionsPerDay; slot++) {
    const drawn = (slot === 0 && pick(open.filter((m) => m.era === eraId))) || pick(open);
    if (!drawn) break;
  }
  return { missions: picked.map((m) => ({ id: m.id, progress: 0 })), rngState: rng.getState() };
}

/** How much one event counts towards a mission's counter. */
export function missionCount(def: Pick<MissionDef, "count">, e: GameEvent, content: Content = CONTENT): number {
  switch (def.count) {
    case "taps":
      return e.type === "tapped" ? 1 : 0;
    case "levels":
      return e.type === "levelsBought" ? e.count : 0;
    case "bonusLevels":
      // The level bonuses (speed or pay) the purchase crossed.
      return e.type === "levelsBought" ? content.lines.milestones.filter((m) => m.level > e.level - e.count && m.level <= e.level).length : 0;
    case "shopItems":
      return e.type === "shopItemBought" ? 1 : 0;
    case "mechanics":
      return e.type === "mechanicHired" ? 1 : 0;
    case "unlocks":
      return e.type === "lineUnlocked" ? 1 : 0;
    case "raids":
      return e.type === "raidEnded" && e.coins > 0 ? 1 : 0;
    case "bigBag":
      return e.type === "raidStarted" && e.stake >= 2 ? 1 : 0;
    case "safes":
      return e.type === "raidEnded" && e.opened.length >= 2 && e.coins > 0 ? 1 : 0;
    case "turboCards":
      return e.type === "turboCardPicked" ? 1 : 0;
    case "collects":
      return e.type === "depositCollected" ? 1 : 0;
    case "capsules":
      return e.type === "capsuleSent" ? 1 : 0;
  }
}
