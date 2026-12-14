/**
 * Raids (GDD §8, docs/milestones/M5a.md §3): pay energy, open safes one by one, and after each one stop with the loot or
 * risk all of it. What is in the safes is fixed at the start by the saved seed, so closing the game can't roll it again.
 */
import { CONTENT, type Content, type RaidLevelDef, type SafeDef } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { addEnergy } from "./energy";
import type { GameEvent } from "./events";
import { withoutBoosts } from "./modifiers";
import { addEarnings, playIncomePerSecond } from "./production";
import { createRng, type Rng } from "./rng";
import { RAID_KINDS, eraReached, type GameState, type RaidState } from "./state";

export interface RaidLevelView {
  id: string;
  name: string;
  energy: number;
  /** What is in the safes, with the coins a raid started now would pay. */
  safes: { safe: SafeDef; coins: number; count: number }[];
  canStart: boolean;
}

export interface RunningRaidView {
  levelId: string;
  targetId: string;
  targetName: string;
  /** By position; null = closed. A closed safe's content is never in the view. */
  safes: ({ safe: SafeDef; coins: number } | null)[];
  picksLeft: number;
  /** The loot so far. */
  coins: number;
  energy: number;
  /** The next safe is an alarm in `alarmsLeft` of `closedLeft` cases. */
  alarmsLeft: number;
  closedLeft: number;
  canStop: boolean;
}

export interface RaidsView {
  /** The player has reached the era of raids. */
  open: boolean;
  energy: { amount: number; max: number; /** null: nothing refills. */ secondsToNext: number | null };
  levels: RaidLevelView[];
  raid: RunningRaidView | null;
}

const findLevel = (levelId: string, content: Content): RaidLevelDef | undefined => content.raids.levels.find((l) => l.id === levelId);

/** The level's safes in a random order. */
function shuffledSafes(level: RaidLevelDef, rng: Rng): SafeDef[] {
  const safes = level.safes.flatMap(({ safe, count }) => Array.from({ length: count }, () => safe));
  for (let i = safes.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [safes[i], safes[j]] = [safes[j]!, safes[i]!];
  }
  return safes;
}

/** Who is raided: one of the computer-controlled targets of the eras reached so far (real players come in here later). */
function pickTarget(state: GameState, rng: Rng, content: Content): string {
  const targets = content.raids.targets.filter((t) => eraReached(state, t.era, content));
  return targets[rng.int(0, targets.length - 1)]!.id;
}

/** The safes that a seed gives with this content, by position (to replay a raid from its event). A running raid has its own in `raid.safes`. */
export function raidLayout(raid: Pick<RaidState, "levelId" | "seed">, content: Content = CONTENT): SafeDef[] {
  return shuffledSafes(findLevel(raid.levelId, content)!, createRng(raid.seed));
}

/** Everything in a raid's safes with its coins, by position. For the end of the raid: while it runs the screen must not show it. */
export function raidContents(raid: RaidState): { safe: SafeDef; coins: number }[] {
  return raid.safes.map((safe) => ({ safe, coins: unitsOf(safe) * raid.unit }));
}

/** Coins per unit of loot for a raid that starts now. */
function lootUnit(state: GameState, content: Content): number {
  const { unitIncomeSeconds, unitMaxGoalShare } = content.raids;
  return Math.min(playIncomePerSecond(withoutBoosts(state), content) * unitIncomeSeconds, eraGoalCost(state, content) * unitMaxGoalShare);
}

const unitsOf = (safe: SafeDef): number => (safe.kind === "coins" ? safe.units : 0);

function lootOf(raid: RaidState): { units: number; energy: number } {
  let units = 0;
  let energy = 0;
  for (const position of raid.opened) {
    const safe = raid.safes[position]!;
    units += unitsOf(safe);
    if (safe.kind === "energy") energy += safe.energy;
  }
  return { units, energy };
}

export function getRaids(state: GameState, content: Content = CONTENT): RaidsView {
  const open = eraReached(state, content.raids.era, content);
  const { amount, refillSeconds } = state.energy;
  const { max, refillSeconds: perEnergy } = content.raids.energy;
  const unit = lootUnit(state, content);
  return {
    open,
    energy: { amount, max, secondsToNext: open && amount < max ? perEnergy - refillSeconds : null },
    levels: content.raids.levels.map((l) => ({
      id: l.id,
      name: l.name,
      energy: l.energy,
      safes: l.safes.map(({ safe, count }) => ({ safe, coins: unitsOf(safe) * unit, count })),
      canStart: open && state.raid === null && amount >= l.energy,
    })),
    raid: state.raid && runningView(state.raid, content),
  };
}

function runningView(raid: RaidState, content: Content): RunningRaidView {
  const { safes } = raid;
  const { units, energy } = lootOf(raid);
  const target = content.raids.targets.find((t) => t.id === raid.targetId) ?? content.raids.targets[0]!;
  return {
    levelId: raid.levelId,
    targetId: target.id,
    targetName: target.name,
    safes: safes.map((safe, i) => (raid.opened.includes(i) ? { safe, coins: unitsOf(safe) * raid.unit } : null)),
    picksLeft: content.raids.picks - raid.opened.length,
    coins: units * raid.unit,
    energy,
    // An opened alarm ends the raid, so all of them are still closed.
    alarmsLeft: safes.filter((s) => s.kind === "alarm").length,
    closedLeft: safes.length - raid.opened.length,
    canStop: raid.opened.length > 0,
  };
}

/** Pays the energy and fixes the loot's unit and the safes. */
export function startRaid(state: GameState, levelId: string, content: Content = CONTENT): ActionResult {
  if (!eraReached(state, content.raids.era, content)) return fail("raidsLocked");
  if (state.raid !== null) return fail("raidRunning");
  const level = findLevel(levelId, content);
  if (!level) return fail("unknownId");
  if (state.energy.amount < level.energy) return fail("notEnoughEnergy");
  const seed = state.rngState;
  // Everything random in a raid is rolled here, once.
  const rng = createRng(seed);
  const safes = shuffledSafes(level, rng);
  const targetId = pickTarget(state, rng, content);
  return {
    ok: true,
    state: {
      ...state,
      rngState: rng.getState(),
      energy: { ...state.energy, amount: state.energy.amount - level.energy },
      raid: { levelId, targetId, unit: lootUnit(state, content), stake: 1, kind: "normal", safes, seed, opened: [] },
    },
    events: [{ type: "raidStarted", levelId, energy: level.energy }],
  };
}

/** Opens a safe. An alarm ends the raid without loot; the last allowed safe ends it with all of it. */
export function openSafe(state: GameState, position: number, content: Content = CONTENT): ActionResult {
  if (state.raid === null) return fail("noRaid");
  const safe = state.raid.safes[position];
  if (!safe) return fail("unknownId");
  if (state.raid.opened.includes(position)) return fail("safeOpen");
  const raid = { ...state.raid, opened: [...state.raid.opened, position] };
  const opened: GameEvent = { type: "safeOpened", position, safe };
  if (safe.kind === "alarm") return endRaid(state, raid, "alarm", [opened], content);
  if (raid.opened.length >= content.raids.picks) return endRaid(state, raid, "finished", [opened], content);
  return { ok: true, state: { ...state, raid }, events: [opened] };
}

/** Keeps the loot and ends the raid. */
export function stopRaid(state: GameState, content: Content = CONTENT): ActionResult {
  if (state.raid === null) return fail("noRaid");
  if (state.raid.opened.length === 0) return fail("nothingOpened");
  return endRaid(state, state.raid, "stopped", [], content);
}

function endRaid(state: GameState, raid: RaidState, outcome: "stopped" | "finished" | "alarm", before: GameEvent[], content: Content): ActionResult {
  const { units, energy } = outcome === "alarm" ? { units: 0, energy: 0 } : lootOf(raid);
  const coins = units * raid.unit;
  const { levelId, seed, opened } = raid;
  return {
    ok: true,
    state: addEarnings({ ...state, raid: null, energy: addEnergy(state.energy, energy, content) }, coins, content),
    events: [...before, { type: "raidEnded", levelId, outcome, coins, units, energy, seed, opened }],
  };
}

/**
 * The raid of a loaded save, or null if the game could never have saved it. Its unit is never above what a raid can pay. Its
 * safes needn't match today's content (an update may have changed the level); they only have to be within saveLimits.
 */
export function normalizeRaid(state: GameState, content: Content): RaidState | null {
  const { raid } = state;
  if (raid === null || !eraReached(state, content.raids.era, content) || !findLevel(raid.levelId, content)) return null;
  const { safes, opened, stake } = raid;
  if (!Number.isInteger(stake) || stake < 1 || stake > content.saveLimits.maxRaidStake || !RAID_KINDS.includes(raid.kind)) return null;
  const { picks } = content.raids;
  const { maxRaidSafes, maxSafeUnits } = content.saveLimits;
  // With fewer safes than picks the raid would never end by itself.
  const safesPossible = safes.length >= picks && safes.length <= maxRaidSafes && safes.every((s) => safeWithin(s, maxSafeUnits, content.raids.energy.maxWithRewards));
  const openedPossible = opened.length < picks && new Set(opened).size === opened.length && opened.every((p) => safes[p] !== undefined && safes[p].kind !== "alarm");
  if (!safesPossible || !openedPossible) return null;
  const maxUnit = eraGoalCost(state, content) * content.raids.unitMaxGoalShare;
  return { ...raid, unit: Math.min(maxUnit, Math.max(0, raid.unit)), seed: raid.seed >>> 0 };
}

/** The rest of a loaded save: within [0, the rest's length], and none before the era of raids. */
export function normalizeRaidRest(state: Pick<GameState, "raidRestSeconds" | "eraIndex">, content: Content): number {
  if (!eraReached(state, content.raids.era, content)) return 0;
  return Math.min(content.raids.restSeconds, Math.max(0, state.raidRestSeconds));
}

function safeWithin(safe: SafeDef, maxUnits: number, maxEnergy: number): boolean {
  if (safe.kind === "coins") return safe.units >= 0 && safe.units <= maxUnits;
  if (safe.kind === "energy") return Number.isInteger(safe.energy) && safe.energy >= 0 && safe.energy <= maxEnergy;
  return true;
}
