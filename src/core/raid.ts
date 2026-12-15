/**
 * Raids (GDD §8, docs/milestones/M5a.md §3, M6a.md §3.3): pay energy, open safes one by one, and after each one stop with the loot or
 * risk all of it. What is in the safes is fixed at the start by the saved seed, so closing the game can't roll it again.
 * A bigger bag (stake) costs more energy and multiplies the loot; one raid's coins are capped at a share of the era goal.
 * After a raid ends, the next normal one waits for a rest.
 */
import { CONTENT, type Content, type RaidLevelDef, type SafeDef } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { addEnergy, refillEnergy, secondsUntilEnergy } from "./energy";
import type { GameEvent } from "./events";
import { normalState } from "./modifiers";
import { addEarnings, playIncomePerSecond } from "./production";
import { createRng, type Rng } from "./rng";
import { RAID_KINDS, eraReached, type DefenseState, type GameState, type RaidKind, type RaidLogEntry, type RaidState } from "./state";

/** What one kind of safe of a level pays, for a raid started now with one bag size. */
export interface SafeView {
  safe: SafeDef;
  coins: number;
  energy: number;
  /** A shield safe's shields: 1 whatever the bag size (at the max the player gets nothing; RaidsView.shieldsFull). */
  shields: number;
  count: number;
}

/** One safe of a running raid and what it pays in it: coins and energy with the bag size (coins at most the raid's cap), and shields. */
export interface OpenedSafe {
  safe: SafeDef;
  coins: number;
  energy: number;
  shields: number;
}

/** A level with one bag size: its energy and what its safes pay, already multiplied (and capped). The screen never multiplies. */
export interface RaidStakeView {
  stake: number;
  energy: number;
  /** False during the rest, with too little energy, or while a raid is open. */
  canStart: boolean;
  /** Seconds until the refill brings enough energy for it: 0 if there is enough, null if the refill can't reach it. */
  secondsToEnergy: number | null;
  safes: SafeView[];
}

export interface RaidLevelView {
  id: string;
  name: string;
  /** The plain cost (bag size 1). */
  energy: number;
  /** What is in the safes, with the coins a plain raid started now would pay. */
  safes: SafeView[];
  /** A plain raid can start. */
  canStart: boolean;
  /** One per bag size, the plain one first. */
  stakes: RaidStakeView[];
}

export interface RunningRaidView {
  levelId: string;
  stake: number;
  kind: RaidKind;
  targetId: string;
  targetName: string;
  /** By position; null = closed. A closed safe's content is never in the view. */
  safes: (OpenedSafe | null)[];
  picksLeft: number;
  /** The loot so far, with the bag size (and at most maxCoins). */
  coins: number;
  energy: number;
  /** Shields the loot so far would add (none beyond the max, none before the era of defending). */
  shields: number;
  /** The next safe is an alarm in `alarmsLeft` of `closedLeft` cases. */
  alarmsLeft: number;
  closedLeft: number;
  canStop: boolean;
  /** The most coins this raid can bring home (fixed when it started). */
  maxCoins: number;
  /** The coins have reached maxCoins: no safe can be opened any more, only stopping (closed energy safes are given up). */
  bagFull: boolean;
}

export interface RaidsView {
  /** The player has reached the era of raids. */
  open: boolean;
  energy: { amount: number; max: number; /** null: nothing refills. */ secondsToNext: number | null };
  levels: RaidLevelView[];
  raid: RunningRaidView | null;
  /** The rest after the last raid: what is left, its length, and the energy there will be when it ends. Null: no rest. */
  rest: { secondsLeft: number; length: number; energyAtEnd: number } | null;
  /** Energy the cheapest plain raid needs. */
  minEnergy: number;
  /** The player holds the most shields: a shield safe gives nothing now ("Shields full"). */
  shieldsFull: boolean;
}

const findLevel = (levelId: string, content: Content): RaidLevelDef | undefined => content.raids.levels.find((l) => l.id === levelId);

const EMPTY: SafeDef = { kind: "empty" };

/** The level's safes as they are in this state: a shield safe is empty before the era of defending. */
export function levelSafes(level: RaidLevelDef, state: Pick<GameState, "eraIndex">, content: Content = CONTENT): RaidLevelDef["safes"] {
  if (eraReached(state, content.defense.era, content)) return level.safes;
  return level.safes.map(({ safe, count }) => ({ safe: safe.kind === "shield" ? EMPTY : safe, count }));
}

/** The level's safes (as levelSafes gives them) in a random order. */
function shuffledSafes(level: RaidLevelDef, state: Pick<GameState, "eraIndex">, rng: Rng, content: Content): SafeDef[] {
  const safes = levelSafes(level, state, content).flatMap(({ safe, count }) => Array.from({ length: count }, () => safe));
  for (let i = safes.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [safes[i], safes[j]] = [safes[j]!, safes[i]!];
  }
  return safes;
}

/**
 * A computer-controlled raider of the eras reached so far: the target of the player's raid, or who raids the player (defense.ts).
 * Real players come in here later.
 */
export function pickRaider(state: Pick<GameState, "eraIndex">, rng: Rng, content: Content): string {
  const targets = content.raids.targets.filter((t) => eraReached(state, t.era, content));
  return targets[rng.int(0, targets.length - 1)]!.id;
}

/**
 * The safes that a seed gives with this content, by position (to replay a raid from its event). A running raid has its own in `raid.safes`.
 * `state`: the era the raid ran in (a shield safe is empty before the era of defending); without it, the safes are as in content.
 */
export function raidLayout(raid: Pick<RaidState, "levelId" | "seed">, content: Content = CONTENT, state?: Pick<GameState, "eraIndex">): SafeDef[] {
  return shuffledSafes(findLevel(raid.levelId, content)!, state ?? { eraIndex: content.eras.length - 1 }, createRng(raid.seed), content);
}

/**
 * Everything in a raid's safes with its coins and energy (with the bag size), by position; an opened safe's coins are what went into the bag
 * (within the cap). For the end of the raid: while it runs the screen must not show the closed ones. `maxCoins`: the loot cap, by default the
 * raid's own (fixed when it started).
 */
export function raidContents(raid: RaidState, maxCoins = raid.maxCoins, content: Content = CONTENT): OpenedSafe[] {
  const contents = raid.safes.map((safe) => ({ safe, ...safeLoot([safe], raid, maxCoins, content) }));
  // An opened safe shows what went into the bag: the one that filled it only the room that was left, later ones nothing (UI check, finding 4).
  let room = maxCoins;
  for (const position of raid.opened) {
    const opened = contents[position]!;
    const coins = Math.max(0, Math.min(room, opened.coins));
    contents[position] = { ...opened, coins };
    room -= coins;
  }
  return contents;
}

/** The shields that `found` shield safes add now: none beyond the max, none before the era of defending. */
function shieldsGained(state: GameState, found: number, content: Content): number {
  if (!eraReached(state, content.defense.era, content)) return 0;
  return Math.max(0, Math.min(content.shields.max, state.defense.shields + found) - state.defense.shields);
}

/** How much a raid's coins are multiplied by: its bag size, and the revenge bonus for revenge (GDD §8.3). Energy gets only the bag size. */
export function lootFactor(raid: Pick<RaidState, "stake" | "kind">, content: Content = CONTENT): number {
  return raid.stake * (raid.kind === "revenge" ? content.defense.revengeBonus : 1);
}

/**
 * The most coins one raid started in this state can bring home. A running raid keeps the cap it started with (`raid.maxCoins`), so neither a
 * new goal price nor an update of the content changes it (M6a review, finding 3).
 */
export function raidLootCap(state: Pick<GameState, "eraIndex" | "lastEraRuns">, content: Content = CONTENT): number {
  return eraGoalCost(state, content) * content.raids.lootMaxGoalShare;
}

/**
 * What these safes pay together in this raid: the coins with the bag size (and the revenge bonus), at most `maxCoins`, the energy with the bag
 * size (a whole number), and the shields (one per shield safe, never multiplied: M6b decision E). The only place that multiplies the loot and
 * applies the cap: the view, the end and a reload all go through here.
 */
export function safeLoot(
  safes: readonly SafeDef[],
  raid: Pick<RaidState, "unit" | "stake" | "kind">,
  maxCoins: number,
  content: Content = CONTENT,
): { coins: number; energy: number; shields: number } {
  const factor = lootFactor(raid, content);
  let units = 0;
  let energy = 0;
  let shields = 0;
  for (const safe of safes) {
    units += unitsOf(safe);
    if (safe.kind === "energy") energy += safe.energy;
    if (safe.kind === "shield") shields++;
  }
  return { coins: Math.min(maxCoins, units * raid.unit * factor), energy: energy * raid.stake, shields };
}

/** Coins per unit of loot for a raid that starts now. */
function lootUnit(state: GameState, content: Content): number {
  const { unitIncomeSeconds, unitMaxGoalShare } = content.raids;
  return Math.min(playIncomePerSecond(normalState(state), content) * unitIncomeSeconds, eraGoalCost(state, content) * unitMaxGoalShare);
}

const unitsOf = (safe: SafeDef): number => (safe.kind === "coins" ? safe.units : 0);

const openedSafes = (raid: RaidState): SafeDef[] => raid.opened.map((position) => raid.safes[position]!);

/** The loot so far: what it pays, and its plain units (for analytics). */
function lootOf(raid: RaidState, content: Content): { coins: number; units: number; energy: number; shields: number } {
  const safes = openedSafes(raid);
  return { ...safeLoot(safes, raid, raid.maxCoins, content), units: safes.reduce((sum, safe) => sum + unitsOf(safe), 0) };
}

/** The loot's coins have reached the raid's cap, so another safe could only add risk (user, 2026-12-15). Never before a safe is opened. */
function bagIsFull(raid: RaidState, content: Content): boolean {
  return raid.opened.length > 0 && lootOf(raid, content).coins >= raid.maxCoins;
}

/**
 * The levels and bag sizes of a raid of this kind started now, with what their safes pay (already multiplied and capped). `free`: nothing
 * but the energy stops a start. The one place that builds the amounts, for normal raids and for revenge.
 */
function levelViews(state: GameState, kind: RaidKind, free: boolean, content: Content): RaidLevelView[] {
  const unit = lootUnit(state, content);
  const maxCoins = raidLootCap(state, content);
  const stakeView = (level: RaidLevelDef, stake: number): RaidStakeView => {
    const raid = { unit, stake, kind };
    const energy = level.energy * stake;
    return {
      stake,
      energy,
      canStart: free && state.energy.amount >= energy,
      secondsToEnergy: secondsUntilEnergy(state, energy, content),
      safes: levelSafes(level, state, content).map(({ safe, count }) => ({ safe, ...safeLoot([safe], raid, maxCoins, content), count })),
    };
  };
  return content.raids.levels.map((l): RaidLevelView => {
    const stakes = content.raids.stakes.map((s) => stakeView(l, s));
    const plain = stakes.find((s) => s.stake === 1) ?? stakeView(l, 1);
    return { id: l.id, name: l.name, energy: l.energy, safes: plain.safes, canStart: plain.canStart, stakes };
  });
}

export function getRaids(state: GameState, content: Content = CONTENT): RaidsView {
  const open = eraReached(state, content.raids.era, content);
  const { amount, refillSeconds } = state.energy;
  const { max, refillSeconds: perEnergy } = content.raids.energy;
  const levels = levelViews(state, "normal", open && state.raid === null && state.raidRestSeconds === 0, content);
  const rest = open && state.raidRestSeconds > 0 ? state.raidRestSeconds : 0;
  return {
    open,
    energy: { amount, max, secondsToNext: open && amount < max ? perEnergy - refillSeconds : null },
    levels,
    raid: state.raid && runningView(state, state.raid, content),
    rest: rest > 0 ? { secondsLeft: rest, length: content.raids.restSeconds, energyAtEnd: refillEnergy(state, rest, content).amount } : null,
    minEnergy: Math.min(...content.raids.levels.map((l) => l.energy)),
    shieldsFull: state.defense.shields >= content.shields.max,
  };
}

function runningView(state: GameState, raid: RaidState, content: Content): RunningRaidView {
  const { safes } = raid;
  const { coins, energy, shields } = lootOf(raid, content);
  const contents = raidContents(raid, raid.maxCoins, content);
  const target = content.raids.targets.find((t) => t.id === raid.targetId) ?? content.raids.targets[0]!;
  return {
    levelId: raid.levelId,
    stake: raid.stake,
    kind: raid.kind,
    targetId: target.id,
    targetName: target.name,
    safes: safes.map((_, i) => (raid.opened.includes(i) ? contents[i]! : null)),
    picksLeft: content.raids.picks - raid.opened.length,
    coins,
    energy,
    shields: shieldsGained(state, shields, content),
    // An opened alarm ends the raid, so all of them are still closed.
    alarmsLeft: safes.filter((s) => s.kind === "alarm").length,
    closedLeft: safes.length - raid.opened.length,
    canStop: raid.opened.length > 0,
    maxCoins: raid.maxCoins,
    bagFull: bagIsFull(raid, content),
  };
}

/** Pays the energy (the level's cost × the bag size) and fixes the loot's unit and the safes. */
export function startRaid(state: GameState, levelId: string, stake = 1, content: Content = CONTENT): ActionResult {
  if (!eraReached(state, content.raids.era, content)) return fail("raidsLocked");
  if (state.raid !== null) return fail("raidRunning");
  const level = findLevel(levelId, content);
  if (!level) return fail("unknownId");
  if (!content.raids.stakes.includes(stake)) return fail("unknownStake");
  if (state.raidRestSeconds > 0) return fail("raidResting");
  if (state.energy.amount < level.energy * stake) return fail("notEnoughEnergy");
  return beginRaid(state, level, stake, null, content);
}

/**
 * The revenge sheet for a raid log entry: the levels and bag sizes with the revenge bonus in the amounts, startable during a rest.
 * Null when revenge on it is over (taken, or too long ago) or there is no such entry.
 */
export function getRevenge(state: GameState, entryId: number, content: Content = CONTENT): RaidLevelView[] | null {
  const entry = state.defense.log.find((e) => e.id === entryId);
  if (!entry || !revengeOpen(state, entry, content)) return null;
  return levelViews(state, "revenge", state.raid === null, content);
}

/** Whether revenge on this log entry can still be taken: once, within defense.revengeSeconds of game time after the raid. */
export function revengeOpen(state: Pick<GameState, "elapsedSeconds">, entry: RaidLogEntry, content: Content = CONTENT): boolean {
  return !entry.revenged && state.elapsedSeconds - entry.atSeconds < content.defense.revengeSeconds;
}

/**
 * Revenge on the raider of a raid log entry (GDD §8.3, M6b §3.6): a raid on that raider, with the same levels and bag sizes, that pays the
 * revenge bonus on its coins. It doesn't wait for the rest, and never changes it. The entry is marked as avenged when the raid starts.
 */
export function startRevenge(state: GameState, choice: { entryId: number; levelId: string; stake: number }, content: Content = CONTENT): ActionResult {
  if (state.raid !== null) return fail("raidRunning");
  const entry = state.defense.log.find((e) => e.id === choice.entryId);
  if (!entry) return fail("unknownEntry");
  if (!revengeOpen(state, entry, content)) return fail("revengeOver");
  const level = findLevel(choice.levelId, content);
  if (!level) return fail("unknownId");
  if (!content.raids.stakes.includes(choice.stake)) return fail("unknownStake");
  if (state.energy.amount < level.energy * choice.stake) return fail("notEnoughEnergy");
  const log = state.defense.log.map((e) => (e.id === entry.id ? { ...e, revenged: true } : e));
  return beginRaid({ ...state, defense: { ...state.defense, log } }, level, choice.stake, entry, content);
}

/**
 * Starts a raid whose checks have passed: pays the energy, and fixes the safes, the target (the raider of the `avenged` log entry for
 * revenge, a random one for a normal raid), the loot's unit and the loot cap. Everything random in a raid is rolled here, once.
 */
function beginRaid(state: GameState, level: RaidLevelDef, stake: number, avenged: RaidLogEntry | null, content: Content): ActionResult {
  const energy = level.energy * stake;
  const seed = state.rngState;
  const rng = createRng(seed);
  const safes = shuffledSafes(level, state, rng, content);
  const kind: RaidKind = avenged === null ? "normal" : "revenge";
  const target = avenged?.raiderId ?? pickRaider(state, rng, content);
  const raid: RaidState = { levelId: level.id, targetId: target, unit: lootUnit(state, content), stake, kind, safes, seed, opened: [], maxCoins: raidLootCap(state, content) };
  // Revenge keeps its entry's id: the entry may leave the log while the raid is open.
  if (avenged !== null) raid.revengeEntryId = avenged.id;
  return {
    ok: true,
    state: { ...state, rngState: rng.getState(), energy: { ...state.energy, amount: state.energy.amount - energy }, raid },
    events: [{ type: "raidStarted", levelId: level.id, stake, kind, energy }],
  };
}

/** Opens a safe. Refused once the bag is full. An alarm ends the raid without loot; the last allowed safe ends it with all of it. */
export function openSafe(state: GameState, position: number, content: Content = CONTENT): ActionResult {
  if (state.raid === null) return fail("noRaid");
  const safe = state.raid.safes[position];
  if (!safe) return fail("unknownId");
  if (state.raid.opened.includes(position)) return fail("safeOpen");
  if (bagIsFull(state.raid, content)) return fail("bagFull");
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

/**
 * Pays the loot (none after an alarm): coins, energy and shields (up to the max, and only from the era of defending). After a normal raid the
 * rest starts, whatever the outcome; a revenge raid never starts, restarts or shortens it (M6a review, finding 1).
 */
function endRaid(state: GameState, raid: RaidState, outcome: "stopped" | "finished" | "alarm", before: GameEvent[], content: Content): ActionResult {
  const { coins, units, energy, shields } = outcome === "alarm" ? { coins: 0, units: 0, energy: 0, shields: 0 } : lootOf(raid, content);
  const { levelId, seed, opened } = raid;
  const gained = shieldsGained(state, shields, content);
  const ended = {
    ...state,
    raid: null,
    raidRestSeconds: raid.kind === "normal" ? content.raids.restSeconds : state.raidRestSeconds,
    energy: addEnergy(state.energy, energy, content),
    defense: { ...state.defense, shields: state.defense.shields + gained },
  };
  const events: GameEvent[] = [...before, { type: "raidEnded", levelId, outcome, stake: raid.stake, kind: raid.kind, coins, units, energy, seed, opened }];
  if (gained > 0) events.push({ type: "shieldsGained", amount: gained, source: "safe" });
  return { ok: true, state: addEarnings(ended, coins, content), events };
}

/**
 * The raid of a loaded save, or null if the game could never have saved it. Its unit and loot cap are never above what a raid can pay. Its
 * safes needn't match today's content (an update may have changed the level); they only have to be within saveLimits.
 */
export function normalizeRaid(state: GameState, content: Content): RaidState | null {
  const { raid } = state;
  if (raid === null || !eraReached(state, content.raids.era, content) || !findLevel(raid.levelId, content)) return null;
  const { safes, opened, stake } = raid;
  if (!Number.isInteger(stake) || stake < 1 || stake > content.saveLimits.maxRaidStake || !RAID_KINDS.includes(raid.kind)) return null;
  if (!Number.isFinite(raid.maxCoins)) return null;
  const { picks } = content.raids;
  const { maxRaidSafes, maxSafeUnits } = content.saveLimits;
  // With fewer safes than picks the raid would never end by itself.
  const safesPossible = safes.length >= picks && safes.length <= maxRaidSafes && safes.every((s) => safeWithin(s, maxSafeUnits, content.raids.energy.maxWithRewards));
  const openedPossible = opened.length < picks && new Set(opened).size === opened.length && opened.every((p) => safes[p] !== undefined && safes[p].kind !== "alarm");
  if (!safesPossible || !openedPossible) return null;
  const { revengeEntryId, ...plain } = raid;
  const avenged = raid.kind === "revenge" ? avengedEntryId(raid, state.defense, content) : null;
  if (raid.kind === "revenge" && avenged === null) return null;
  const maxUnit = eraGoalCost(state, content) * content.raids.unitMaxGoalShare;
  // Like the unit: an edit can lower the cap but never raise it above what a raid started now could bring home.
  const maxCoins = Math.min(raidLootCap(state, content), Math.max(0, raid.maxCoins));
  const fitted: RaidState = { ...plain, unit: Math.min(maxUnit, Math.max(0, raid.unit)), seed: raid.seed >>> 0, maxCoins };
  return avenged === null ? fitted : { ...fitted, revengeEntryId: avenged };
}

/**
 * The log entry a loaded revenge raid avenges, or null if the game can't have saved it (M6a review, finding 2; QA M6 §2.1). The entry is
 * either still in the log, avenged and of the raid's raider, or it has left the log: then the log is full and the id is older than all of
 * it. A revenge raid saved before the raid kept the id takes the newest avenged entry of its raider in the log.
 */
function avengedEntryId(raid: RaidState, defense: DefenseState, content: Content): number | null {
  const { log } = defense;
  const id = raid.revengeEntryId;
  if (id === undefined) return log.find((e) => e.raiderId === raid.targetId && e.revenged)?.id ?? null;
  if (!Number.isInteger(id) || id < 1 || id >= defense.nextLogId) return null;
  const entry = log.find((e) => e.id === id);
  if (entry) return entry.revenged && entry.raiderId === raid.targetId ? id : null;
  const full = log.length >= Math.min(content.defense.logSize, content.saveLimits.maxRaidLog);
  return full && log.every((e) => e.id > id) ? id : null;
}

/** The rest of a loaded save: within [0, the rest's length], and none before the era of raids. */
export function normalizeRaidRest(state: Pick<GameState, "raidRestSeconds" | "eraIndex">, content: Content): number {
  if (!eraReached(state, content.raids.era, content)) return 0;
  return Math.min(content.raids.restSeconds, Math.max(0, state.raidRestSeconds));
}

function safeWithin(safe: SafeDef, maxUnits: number, maxEnergy: number): boolean {
  // "shield", "empty" and "alarm" have nothing to check.
  if (safe.kind === "coins") return safe.units >= 0 && safe.units <= maxUnits;
  if (safe.kind === "energy") return Number.isInteger(safe.energy) && safe.energy >= 0 && safe.energy <= maxEnergy;
  return true;
}
