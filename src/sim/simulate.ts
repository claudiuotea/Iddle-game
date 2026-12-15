/**
 * One simulated player (docs/milestones/M3.md §3.6, M4a.md §5.2), through one era or several. The player looks at the screen every few seconds, buys what they
 * decided on, starts idle manual lines and taps in bursts; between visits the real offline rules run.
 *
 * Exact mode makes every tap a real tapLine call. Fast mode does the same until the era's first mechanic, then jumps to the
 * first look at which something happens, with averaged taps and restarts (tickWithPlay). Both use the same decisions
 * and the same random numbers. Purchases, starts at looks, collecting, absences and era changes are always real core calls.
 */
import type { Content, LineId } from "../content";
import { cannotPay, eraGoalCost, tapLine, type ActionResult } from "../core/actions";
import { toAnalytics } from "../core/analytics";
import { repairCost, repairLine } from "../core/defense";
import { collectDeposit } from "../core/deposit";
import { changeEra, previewEraChange } from "../core/eraChange";
import { isMeaningful, type GameEvent } from "../core/events";
import { acceptRushOrder, getHelp } from "../core/help";
import { withoutBoosts } from "../core/modifiers";
import { noteWallClock, returnFromAway } from "../core/offline";
import { energyRefill } from "../core/perks";
import { lineStats, tapProgress, tickWithEvents, tickWithPlay } from "../core/production";
import { applyPurchase, type PurchaseOption } from "../core/purchases";
import { capsuleWorth, collectCapsule, sendCapsule } from "../core/capsule";
import { getRaids, getRevenge, openSafe, revengeOpen, startRaid, startRevenge, stopRaid } from "../core/raid";
import type { Rng } from "../core/rng";
import { claimDayGift } from "../core/daily";
import { findMission } from "../core/missions";
import { createInitialState, currentEra, eraReached, type GameState } from "../core/state";
import { getTurbo, pickTurboCard, type TurboCard } from "../core/turbo";
import { getGoal } from "../core/view";
import { WALL_START_MS, applyDaily, newDailyStats, noteDaily } from "./daily";
import { INCOME_SAMPLE_SECONDS, type EraMetrics, type RepeatRun, type RunMetrics, type RunTotals } from "./metrics";
import { VARIATION, playerStreams, vary, varyTraits, type PlayerTraits } from "./players";
import { checkRaidRules, damageCostPerHour, newM6Stats, newRaidRuleTally, withoutIncomingRaids } from "./m6";
import { eraIndexOf, startState, type EraStart } from "../core/eraStart";
import {
  cheapestCost,
  chooseCard,
  chooseNext,
  stopsRaid,
  estimateIncome,
  idleManualLines,
  steadyPlay,
  tapTarget,
  tapTime,
  tapsBefore,
  type Choice,
} from "./strategy";

export interface SimOptions {
  /** Plain data, so it can be sent to workers. */
  content: Content;
  seed: number;
  mode: "fast" | "exact";
  /** "era": stop when the goal of this era is affordable (or at the limit). "days": play on for this many days, also through repeated runs of the last era. */
  until: { kind: "era"; era: string } | { kind: "days"; days: number };
  /** Start at the beginning of this era. Default: a new game. */
  start?: EraStart;
  /** Take the M6 study's measurements (src/sim/m6.ts): being raided, repairs, revenge, wasted energy. The rules are the game's either way. */
  m6?: boolean;
  /** Every streak perk from the start (M7 §3.3): how much can they change the pacing? */
  allPerks?: boolean;
}

/** The same state owning every streak perk of the content (a streak as long as the last milestone with a perk). */
export function withAllPerks(state: GameState, content: Content): GameState {
  const perks = content.daily.streak.milestones.filter((m) => m.perk !== null).map((m) => m.day);
  const best = Math.max(state.daily.streak.best, ...perks);
  return { ...state, daily: { ...state.daily, streak: { ...state.daily.streak, best, perks } } };
}

/** A real action of an exact run, at its game time (for the replay test). */
export type RecordedAction =
  | { atSeconds: number; kind: "tap"; lineId: LineId }
  | { atSeconds: number; kind: "buy"; option: PurchaseOption }
  | { atSeconds: number; kind: "order" }
  | { atSeconds: number; kind: "card"; card: TurboCard }
  | { atSeconds: number; kind: "raid"; step: { start: string; stake: number } | { revenge: number; start: string; stake: number } | { open: number } | "stop" }
  | { atSeconds: number; kind: "repair" }
  | { atSeconds: number; kind: "capsule"; step: { send: number } | "collect" }
  /** Visit gifts come by themselves (startDay); only the day gift is claimed. */
  | { atSeconds: number; kind: "daily"; step: "dayGift" };

/** Players who pick a Big bag while a mission asks for one (M7 §3.11). */
const BIG_BAG_FOR_MISSIONS: ReadonlySet<string> = new Set(["active", "optimizer"]);
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const HOURS_PER_DAY = 24;
const SECONDS_PER_DAY = HOURS_PER_DAY * 3600;
/** A run until an era's goal gives up in the Garage after this; a first visit "until the goal" also ends after the active limit. */
const MAX_ACTIVE_SECONDS = 3 * 3600;
const MAX_ELAPSED_SECONDS = 7 * SECONDS_PER_DAY;
/** The same for each later era, which is played in visits: only the calendar counts. */
export const MAX_LATER_ERA_SECONDS = 30 * SECONDS_PER_DAY;
/** Players stay at least this long in a new era before they leave. */
const MIN_NEW_ERA_SECONDS = 3 * SECONDS_PER_MINUTE;
/** Fast mode plays the start of a later era exactly: until the first mechanic, but at most this much active time. */
export const EXACT_START_SECONDS = 10 * SECONDS_PER_MINUTE;
/** The end of the run counts as reached this close to it (wall-clock milliseconds are rounded). */
const END_TOLERANCE_SECONDS = 1;
/** Largest relative error in the sums of money: float noise of many additions. */
const MONEY_TOLERANCE = 1e-6;

const canPay = (state: GameState, cost: number): boolean => cannotPay(state, cost) === null;

/** Plays one player with the given traits (varied by the seed). With `record`, every tap and purchase is added to it. */
export function simulatePlayer(traits: PlayerTraits, options: SimOptions, record?: RecordedAction[]): RunMetrics {
  return new PlayerRun(traits, options, record).play();
}

/** Running totals of the era being played; everything starts over with a new era. */
const newEraTally = (active: number, state: GameState) => ({
  start: { active, elapsed: state.elapsedSeconds, coins: state.coins },
  timeline: [] as EraMetrics["timeline"],
  firstPurchase: null as number | null,
  /** Active time in the era of the last meaningful purchase. */
  lastMeaningful: 0,
  longestBroke: 0,
  visits: 0,
  visitsWithPurchase: 0,
  /** Visits without a meaningful purchase in a row: up to now, and the most. */
  emptyRun: 0,
  longestEmptyRun: 0,
  income: [] as number[],
  tapEarned: 0,
  depositEarned: 0,
  ordersEarned: 0,
  cardsWorth: 0,
  raidsEarned: 0,
  capsuleEarned: 0,
  returns: { count: 0, countLost: 0, lostSeconds: 0 },
  m6: newM6Stats(),
  analytics: {} as Record<string, number>,
  earned: 0,
  spent: 0,
});

class PlayerRun {
  private readonly content: Content;
  private readonly traits: PlayerTraits;
  private readonly decisions: Rng;
  private readonly visitRng: Rng;
  private readonly savingRng: Rng;
  private state: GameState;

  /** Active time at the start of the current visit, and seconds into the visit. */
  private visitStart = 0;
  private visitSeconds = 0;
  private visitHadPurchase = false;
  /** In this visit the player keeps the money once the next return will pay the goal. */
  private savesThisVisit = false;

  /** What the player waits for; everything below it is fixed until the next purchase. */
  private choice: Choice = { option: null, cost: Number.POSITIVE_INFINITY };
  private cheapest = Number.POSITIVE_INFINITY;
  private target: LineId = "";
  /** Progress one tap adds, and the pay of a whole repair of the target line. */
  private perTap = 0;
  private targetPay = 0;

  /** A sale was active when the player decided: its end changes the prices. */
  private decidedOnSale = false;
  private visitEnd = 0;

  private lostToCap = false;
  /** Active time since when nothing is affordable, or null. */
  private brokeSince: number | null = null;
  /** For players who wait before changing era: the visit in which the goal became affordable. */
  private waitingSinceVisit: number | null = null;
  /** The goal of the last era to play is reached. */
  private done = false;

  private era: ReturnType<typeof newEraTally>;
  private readonly eras: EraMetrics[] = [];
  private readonly repeats: RepeatRun[] = [];
  private readonly brokenRules = new Set<string>();

  // Totals of the whole run.
  private readonly startCoins: number;
  private earned = 0;
  private spent = 0;
  private leftBehind = 0;
  private highestCoins = 0;
  private purchases = 0;
  private decisionCount = 0;
  private orders = 0;
  private cards = 0;
  private raids = 0;
  private alarms = 0;
  private visits = 0;

  /** The content without raids on the player, for the M6 study's "what the absence would have earned". */
  private readonly noRaids: Content;
  /** Being raided, for the broken-rule checks (m6.ts, checkRaidRules). */
  private raidRules = newRaidRuleTally();
  /** What the daily systems gave (daily.ts). */
  private readonly daily = newDailyStats();

  constructor(
    private readonly preset: PlayerTraits,
    private readonly options: SimOptions,
    private readonly record: RecordedAction[] | undefined,
  ) {
    const streams = playerStreams(options.seed);
    this.content = options.content;
    this.traits = varyTraits(preset, streams.traits);
    this.decisions = streams.decisions;
    this.visitRng = streams.visits;
    this.savingRng = streams.saving;
    this.noRaids = withoutIncomingRaids(options.content);
    const first = options.start ? startState(options.seed, options.start, options.content) : createInitialState(options.seed, options.content);
    this.state = options.allPerks ? withAllPerks(first, options.content) : first;
    const { until } = options;
    if (until.kind === "era" && eraIndexOf(until.era, options.content) < this.state.eraIndex) throw new Error(`the run starts after "${until.era}"`);
    this.startCoins = this.state.coins;
    this.highestCoins = this.state.coins;
    this.era = newEraTally(0, this.state);
  }

  play(): RunMetrics {
    this.comeBack(0);
    const { perDay, firstMinutes, laterMinutes } = this.preset.visits;
    for (;;) {
      const first = this.visits === 0;
      const minutes = first && this.state.eraIndex === 0 ? firstMinutes : laterMinutes;
      const length = minutes === null ? MAX_ACTIVE_SECONDS : minutes * SECONDS_PER_MINUTE * vary(this.visitRng, VARIATION.visitLength);
      // A run that starts in a later era starts right after the era change.
      this.playVisit(first && this.state.eraIndex > 0 ? Math.max(length, MIN_NEW_ERA_SECONDS) : length, minutes === null);
      if (this.over()) break;
      const gap = (SECONDS_PER_DAY / perDay) * vary(this.visitRng, VARIATION.visitGap);
      this.comeBack(Math.min(gap, this.elapsedLimit - this.state.elapsedSeconds));
      if (this.over()) break;
    }
    if (!this.done) this.endEra(false);
    const { eras, repeats, options } = this;
    const gaveUp = !this.done && options.until.kind === "era";
    this.checkMoney("the whole run", this.startCoins + this.earned, this.state.coins + this.spent + this.leftBehind);
    return { preset: this.preset.id, seed: options.seed, eras, repeats, gaveUp, brokenRules: [...this.brokenRules], total: this.totals(), daily: this.daily };
  }

  private get activeSeconds(): number {
    return this.visitStart + this.visitSeconds;
  }

  /** Active time since the era began. */
  private get eraSeconds(): number {
    return this.activeSeconds - this.era.start.active;
  }

  /** Until an era: every era has its own limits. */
  private get elapsedLimit(): number {
    const { until } = this.options;
    if (until.kind === "days") return until.days * SECONDS_PER_DAY;
    return this.state.eraIndex === 0 ? MAX_ELAPSED_SECONDS : this.era.start.elapsed + MAX_LATER_ERA_SECONDS;
  }

  private get activeLimit(): number {
    return this.options.until.kind === "era" && this.state.eraIndex === 0 ? MAX_ACTIVE_SECONDS : Number.POSITIVE_INFINITY;
  }

  private over(): boolean {
    return this.done || this.activeSeconds >= this.activeLimit || this.state.elapsedSeconds >= this.elapsedLimit - END_TOLERANCE_SECONDS;
  }

  // ---------- Visits ----------

  /** `sitting`: the visit lasts until the era goal. */
  private playVisit(length: number, sitting: boolean): void {
    const left = () => this.visitSeconds + this.elapsedLimit - this.state.elapsedSeconds;
    let end = Math.min(length, left(), this.activeLimit - this.visitStart);
    this.visits++;
    this.era.visits++;
    this.visitHadPurchase = false;
    this.savesThisVisit = this.savingRng.next() < this.traits.savesBetweenVisits;
    this.decide();
    const { lookSeconds } = this.traits;
    for (let look = 0; ; ) {
      if (this.changesEraNow()) {
        this.endEra(true);
        if (this.done) return;
        this.enterNextEra();
        const stay = this.visitSeconds + MIN_NEW_ERA_SECONDS;
        end = Math.min(sitting ? stay : Math.max(end, stay), left());
        sitting = false;
      }
      if (this.visitSeconds >= end || (sitting && this.waitingSinceVisit !== null)) break;
      this.visitEnd = end;
      this.lookAtScreen();
      look = this.nextLook(look, end);
      this.playUntil(Math.min(look * lookSeconds, end));
    }
    this.sendCapsuleAway();
    // A visit counts as a whole when it ends; the visit that reaches the goal is already counted in its era.
    if (this.visitHadPurchase) this.era.visitsWithPurchase++;
    this.era.emptyRun = this.visitHadPurchase ? 0 : this.era.emptyRun + 1;
    this.era.longestEmptyRun = Math.max(this.era.longestEmptyRun, this.era.emptyRun);
  }

  /** Time away: the game's own path (last stamp, return with the raids on the player, collect, repair), with a fake wall clock. */
  private comeBack(awaySeconds: number): void {
    this.visitStart += this.visitSeconds;
    this.visitSeconds = 0;
    const wallNow = WALL_START_MS + this.state.elapsedSeconds * MS_PER_SECOND;
    if (this.state.wallClock.lastSeenMs !== null) this.state = noteWallClock(this.state, wallNow, this.content);
    const wallBack = wallNow + awaySeconds * MS_PER_SECOND;
    const back = returnFromAway(this.state, wallBack, this.content);
    if (this.options.m6) this.measureAway(this.state, wallBack, back);
    const checked = checkRaidRules(this.raidRules, this.state, back, this.content);
    this.raidRules = checked.tally;
    for (const rule of checked.broken) this.brokenRules.add(rule);
    this.accept(back.state, back.events);
    const { mode, notStoredSeconds, earned } = back.report;
    if (mode === "none") return;
    if (mode === "short") this.addEarned(earned);
    this.era.returns.count++;
    // Without a mechanic the deposit never fills, so nothing is lost.
    this.lostToCap = notStoredSeconds > 0 && this.state.deposit.amount > 0;
    if (this.lostToCap) {
      this.era.returns.countLost++;
      this.era.returns.lostSeconds += notStoredSeconds;
    }
    const collected = collectDeposit(this.state, this.content);
    if (collected.ok) {
      this.accept(collected.state, collected.events);
      this.raidRules = { ...this.raidRules, stolenSinceCollect: 0 };
    }
    this.repairDamage();
    this.claimDayGift();
  }

  /** Every player takes today's day gift at once (visit gifts come by themselves). */
  private claimDayGift(): void {
    const { daily } = this.state;
    if (daily.day === null || daily.giftClaimed) return;
    const claimed = claimDayGift(this.state, this.content);
    if (!claimed.ok) throw new Error(`day gift failed: ${claimed.reason}`);
    this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "daily", step: "dayGift" });
    this.accept(claimed.state, claimed.events);
  }

  /** An open mission of today with this counter, or null. */
  private openMission(count: string): { remaining: number } | null {
    for (const m of this.state.daily.missions) {
      const def = findMission(m.id, this.content);
      if (def?.count === count && m.progress < def.target) return { remaining: def.target - m.progress };
    }
    return null;
  }

  /** Fast mode's averaged taps as tap events, for a taps mission (only as many as it still needs). */
  private averagedTaps(count: number, lineId: LineId): GameEvent[] {
    const open = count > 0 ? this.openMission("taps") : null;
    if (open === null) return [];
    const totalTaps = this.state.stats.totalTaps;
    return Array.from({ length: Math.min(count, open.remaining) }, () => ({ type: "tapped", lineId, totalTaps }));
  }


  /**
   * The M6 study: what the raids of this absence took. The same return without raids on the player and without a damaged line gives what the
   * absence would have earned; thefts and damage are the difference.
   */
  private measureAway(before: GameState, wallBack: number, back: ReturnType<typeof returnFromAway>): void {
    const m6 = this.era.m6;
    m6.returns++;
    if (back.report.awaySeconds >= this.content.offline.returnScreenSeconds) m6.longReturns++;
    let stolen = 0;
    let thefts = 0;
    for (const e of back.events) {
      if (e.type !== "raided") continue;
      if (e.outcome === "blocked") m6.blocked++;
      else thefts++;
      stolen += e.stolen;
    }
    if (back.report.mode !== "deposit") return;
    const plain = { ...before, defense: { ...before.defense, damagedLineId: null } };
    const gross = returnFromAway(plain, wallBack, this.noRaids).report.earned;
    const damage = Math.max(0, gross - back.report.earned);
    m6.thefts += thefts;
    m6.stolen += stolen;
    m6.damageLost += damage;
    m6.offlineGross += gross;
    if (thefts > 0) m6.returnsRaided++;
    if (gross > 0) m6.worstShare = Math.max(m6.worstShare, (stolen + damage) / gross);
    if (gross > 0) m6.worstTheftShare = Math.max(m6.worstTheftShare, stolen / gross);
  }

  /** On return the player repairs a damaged line, if the coins pay for it (else they try again at the next return). */
  private repairDamage(): void {
    const lineId = this.state.defense.damagedLineId;
    if (lineId === null) return;
    const cost = repairCost(this.state, this.content);
    const m6 = this.era.m6;
    if (!canPay(this.state, cost)) {
      if (this.options.m6) m6.repairsUnaffordable++;
      return;
    }
    const perHour = damageCostPerHour(this.state, lineId, this.content);
    const repaired = repairLine(this.state, this.content);
    if (!repaired.ok) throw new Error(`repair failed: ${repaired.reason}`);
    this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "repair" });
    if (this.options.m6) {
      m6.repairs++;
      m6.repairCost += cost;
      if (perHour > 0) m6.repairHoursSum += cost / perHour;
    }
    this.accept(repaired.state, repaired.events);
  }

  // ---------- Looks and purchases ----------

  /** Buys what was chosen (as often as a look allows) and starts idle manual lines. */
  private lookAtScreen(): void {
    this.claimDayGift();
    if (this.decidedOnSale !== (this.state.turbo.sale !== null)) this.decide();
    this.takeHelpAndCards();
    this.collectLandedCapsule();
    while (this.wantsRaid(this.state)) this.playRaid();
    if (this.brokeSince !== null && canPay(this.state, this.cheapest)) this.endBroke();
    for (let i = 0; i < this.traits.buysPerLook; i++) {
      const { option, cost } = this.choice;
      if (option === null || !canPay(this.state, cost) || this.holdsBack()) break;
      const bought = applyPurchase(this.state, option, this.content);
      if (!bought.ok) throw new Error(`purchase failed: ${bought.reason} (${JSON.stringify(option)})`);
      this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "buy", option });
      if (option.kind === "depositCap") this.lostToCap = false;
      const { sale } = this.state.turbo;
      if (sale) this.era.cardsWorth += sale.savingLeft - (bought.state.turbo.sale?.savingLeft ?? 0);
      this.accept(bought.state, bought.events);
      this.decide();
    }
    if (this.brokeSince === null && this.choice.option !== null && !canPay(this.state, this.cheapest)) this.brokeSince = this.activeSeconds;
    for (const lineId of idleManualLines(this.state, this.content)) this.tap(lineId);
  }

  /** A rush order can be accepted once this long without a meaningful purchase, and after the pause. */
  private secondsToOffer(state: GameState): number {
    return Math.max(this.content.help.orderAfterSeconds - state.help.stuckSeconds, state.help.pauseSeconds);
  }

  /** The player who tries to live from rush orders: waits for the next one, unless the goal can be bought (then none comes). */
  private holdsBack(): boolean {
    return this.traits.waitsForOrders && this.state.help.pauseSeconds === 0 && this.secondsToOffer(this.state) > 0 && !getGoal(this.state, this.content).canBuy;
  }

  private takeHelpAndCards(): void {
    if (this.secondsToOffer(this.state) <= 0 && getHelp(this.state, this.content).kind === "offer") {
      const accepted = acceptRushOrder(this.state, this.content);
      if (!accepted.ok) throw new Error(`rush order failed: ${accepted.reason}`);
      this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "order" });
      this.orders++;
      this.accept(accepted.state, accepted.events);
    }
    if (this.state.turbo.charge < this.content.turbo.tapsToFill) return;
    const turbo = getTurbo(this.state, this.content);
    if (!turbo.full) return;
    const card = chooseCard(turbo, this.choice, this.visitEnd - this.visitSeconds, this.state.energy.amount >= energyRefill(this.state, this.content).max);
    const picked = pickTurboCard(this.state, card, this.content);
    if (!picked.ok) throw new Error(`card failed: ${picked.reason}`);
    this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "card", card });
    this.cards++;
    if (card === "boost") this.era.cardsWorth += (turbo.boost.multiplier - 1) * turbo.boost.seconds * estimateIncome(this.state, this.traits, this.content);
    this.accept(picked.state, picked.events);
    if (card === "sale") this.decide();
  }

  /** Whether the player starts a raid now: revenge if one is open, else a normal raid (one, then the rest). */
  private wantsRaid(state: GameState): boolean {
    return this.nextRaid(state) !== null;
  }

  /**
   * The raid the player would start now, or null: revenge on the oldest raider that can still be avenged first (it doesn't wait for the rest),
   * else a normal raid. The bag size is the player's (plain, or the biggest the energy pays for); the player's habit of spending energy holds
   * for both.
   */
  private nextRaid(state: GameState): { entryId: number | null; stake: number } | null {
    const { era, levels } = this.content.raids;
    const { level, spends } = this.traits.raids;
    // Cheap checks first: this runs at every look.
    if (!eraReached(state, era, this.content) || state.raid !== null) return null;
    if (state.energy.amount < Math.min(...levels.map((l) => l.energy))) return null;
    if (spends === "lateInEra" ? state.coins < eraGoalCost(state, this.content) / 2 : spends !== "atOnce" && state.energy.amount < energyRefill(state, this.content).max) return null;
    // Active players and optimizers take a Big bag (or bigger) while a mission asks for it.
    const big = BIG_BAG_FOR_MISSIONS.has(this.preset.id) && this.openMission("bigBag") !== null;
    const bag = (stakes: { stake: number; canStart: boolean }[]) =>
      stakes.filter((s) => s.canStart && (this.traits.raids.stake === "biggest" || s.stake === 1 || (big && s.stake === 2))).at(-1)?.stake ?? null;
    for (const entry of [...state.defense.log].reverse()) {
      if (!revengeOpen(state, entry, this.content)) continue;
      const stake = bag(getRevenge(state, entry.id, this.content)!.find((l) => l.id === level)!.stakes);
      if (stake !== null) return { entryId: entry.id, stake };
    }
    if (state.raidRestSeconds > 0) return null;
    const stake = bag(getRaids(state, this.content).levels.find((l) => l.id === level)!.stakes);
    return stake === null ? null : { entryId: null, stake };
  }

  private collectLandedCapsule(): void {
    if (this.state.capsule?.secondsLeft !== 0) return;
    const collected = collectCapsule(this.state, this.content);
    if (!collected.ok) throw new Error(`capsule failed: ${collected.reason}`);
    this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "capsule", step: "collect" });
    this.accept(collected.state, collected.events);
  }

  /** Before leaving: the longest flight that is back by the usual next visit, otherwise the shortest. */
  private sendCapsuleAway(): void {
    if (this.state.capsule !== null || !eraReached(this.state, this.content.capsule.era, this.content)) return;
    const gapHours = HOURS_PER_DAY / this.preset.visits.perDay;
    const hours = this.content.capsule.flights.map((f) => f.hours).sort((a, b) => a - b);
    const flight = hours.filter((h) => h <= gapHours).at(-1) ?? hours[0]!;
    const sent = sendCapsule(this.state, flight, this.content);
    if (!sent.ok) throw new Error(`capsule failed: ${sent.reason}`);
    this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "capsule", step: { send: flight } });
    this.accept(sent.state, sent.events);
  }

  /** A whole raid at one look; its few seconds are left out. Safes are opened from the first position on: the order is random anyway. */
  private playRaid(): void {
    const { content } = this;
    const act = (result: ActionResult, step: Extract<RecordedAction, { kind: "raid" }>["step"]) => {
      if (!result.ok) throw new Error(`raid failed: ${result.reason}`);
      this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "raid", step });
      this.accept(result.state, result.events);
    };
    const { level, nerves } = this.traits.raids;
    const { entryId, stake } = this.nextRaid(this.state) ?? { entryId: null, stake: 1 };
    const started = entryId === null ? startRaid(this.state, level, stake, content) : startRevenge(this.state, { entryId, levelId: level, stake }, content);
    if (!started.ok) {
      // The player only raids when the view says a raid can start: core refusing it is a broken rule (M6a §5.1, AC 12).
      this.brokenRules.add(`a raid starts only when the rules allow it (${started.reason})`);
      return;
    }
    this.raids++;
    act(started, entryId === null ? { start: level, stake } : { revenge: entryId, start: level, stake });
    if (entryId !== null && this.options.m6) this.era.m6.revenges++;
    for (let position = 0; this.state.raid !== null; position++) {
      const view = getRaids(this.state, content).raid!;
      // A full bag can only be taken home.
      if (view.bagFull || (nerves === "stopsWell" && stopsRaid(view, content))) act(stopRaid(this.state, content), "stop");
      else act(openSafe(this.state, position, content), { open: position });
    }
    if (this.options.m6) this.era.m6.raids++;
  }

  private endBroke(): void {
    this.era.longestBroke = Math.max(this.era.longestBroke, this.activeSeconds - this.brokeSince!);
    this.brokeSince = null;
  }

  /** Picks the next purchase, and caches what stays the same until then. */
  private decide(): void {
    const gap = this.savesThisVisit ? SECONDS_PER_DAY / this.preset.visits.perDay : null;
    const context = { lostToCap: this.lostToCap, savesForReturnAfter: gap };
    this.choice =
      this.waitingSinceVisit === null
        ? chooseNext(this.state, this.traits, context, this.decisions, this.content)
        : { option: null, cost: Number.POSITIVE_INFINITY };
    this.decisionCount++;
    this.cheapest = cheapestCost(this.state, this.content);
    this.target = tapTarget(this.state, this.content);
    this.perTap = tapProgress(this.state, this.content);
    this.targetPay = lineStats(withoutBoosts(this.state), this.target, this.content).payPerRepair;
    this.decidedOnSale = this.state.turbo.sale !== null;
    // Saving for the goal on purpose isn't "nothing affordable" (T9 leaves the final saving out).
    if (this.choice.option === null) this.brokeSince = null;
  }

  // ---------- Era change ----------

  /** Whether the player changes era at this look: the first one with enough money, or one absence after it. */
  private changesEraNow(): boolean {
    if (!canPay(this.state, eraGoalCost(this.state, this.content))) return false;
    const { waitsForReturn } = this.traits;
    if (waitsForReturn === "never" || (waitsForReturn === "firstEra" && this.state.eraIndex > 0)) return true;
    if (this.waitingSinceVisit !== null) return this.visits > this.waitingSinceVisit;
    this.waitingSinceVisit = this.visits;
    this.decide();
    return false;
  }

  /** Stores the results of the era: at its goal (before paying it), or at the end of the run. */
  private endEra(finished: boolean): void {
    const { start, earned, spent } = this.era;
    this.checkMoney(currentEra(this.state, this.content).id, start.coins + earned, this.state.coins + spent);
    if (this.state.lastEraRuns > 0) this.repeats.push(this.repeatRun(finished));
    else this.eras.push(this.eraMetrics(finished));
    const { until } = this.options;
    this.done = finished && until.kind === "era" && until.era === currentEra(this.state, this.content).id;
  }

  private enterNextEra(): void {
    const promised = previewEraChange(this.state, this.content);
    // Like the deposit, the era change brings the capsule in: money earned, then spent or left behind.
    this.earned += capsuleWorth(this.state);
    const changed = changeEra(this.state, this.content);
    if (!changed.ok) throw new Error(`era change failed: ${changed.reason}`);
    // The deposit starts over, and with it its thefts.
    this.raidRules = { ...this.raidRules, stolenSinceCollect: 0 };
    const { blueprints, coins } = changed.state;
    if (blueprints !== promised.blueprintsAfter || coins !== promised.carried) this.brokenRules.add("the era change gives what the screen promised");
    this.state = changed.state;
    this.era = newEraTally(this.activeSeconds, this.state);
    this.era.visits = 1;
    this.visitHadPurchase = false;
    this.brokeSince = null;
    this.waitingSinceVisit = null;
    this.accept(changed.state, changed.events);
    this.decide();
  }

  private checkMoney(where: string, came: number, went: number): void {
    const error = Math.abs(came - went) / Math.max(1, came);
    if (!(error <= MONEY_TOLERANCE)) this.brokenRules.add(`money adds up in ${where}`);
  }

  // ---------- Time ----------

  /**
   * Fast mode jumps from the era's first mechanic on. Before it, whole taps and waiting times matter most, so it plays
   * exactly: in the Garage for as long as it takes (M3), later for a limited time.
   */
  private get jumping(): boolean {
    if (this.options.mode !== "fast") return false;
    return (this.state.eraIndex > 0 && this.eraSeconds >= EXACT_START_SECONDS) || Object.values(this.state.lines).some((l) => l.hasMechanic);
  }

  /** The next look at which something can happen: the next one, or in fast mode the first one with enough money. */
  private nextLook(look: number, visitLength: number): number {
    if (!this.jumping) return look + 1;
    let cost = this.choice.cost;
    if (this.waitingSinceVisit === null) cost = Math.min(cost, eraGoalCost(this.state, this.content));
    if (this.brokeSince !== null) cost = Math.min(cost, this.cheapest);
    const { lookSeconds } = this.traits;
    const last = Math.ceil(visitLength / lookSeconds);
    // Also stop where a rush order can be accepted, the meter is full, a sale ends, or the capsule lands.
    const { turbo } = this.state;
    const waitsForOffer = this.secondsToOffer(this.state) > 0;
    const fills = turbo.charge < this.content.turbo.tapsToFill;
    const raids = this.wantsRaid(this.state);
    const { capsule } = this.state;
    const flying = capsule !== null && capsule.secondsLeft > 0;
    // The daily rewards come when the visit becomes real, and when a taps mission is done: a jump stops there, as exact play would.
    const realIn = this.state.daily.visitSeconds === null ? null : this.content.defense.visitSeconds - this.state.daily.visitSeconds;
    const tapsLeft = this.openMission("taps")?.remaining ?? null;
    const tapsBy = (n: number) => tapsBefore(Math.min(n * lookSeconds, visitLength), this.traits) - tapsBefore(this.visitSeconds, this.traits);
    const enoughAt = (n: number) => {
      const { state } = this.jump(Math.min(n * lookSeconds, visitLength));
      return (
        (realIn !== null && state.daily.visitSeconds === null) ||
        (tapsLeft !== null && tapsBy(n) >= tapsLeft) ||
        canPay(state, cost) ||
        (waitsForOffer && this.secondsToOffer(state) <= 0) ||
        (fills && state.turbo.charge >= this.content.turbo.tapsToFill) ||
        (turbo.sale !== null && state.turbo.sale === null) ||
        (!raids && this.wantsRaid(state)) ||
        (flying && state.capsule?.secondsLeft === 0)
      );
    };

    const income = estimateIncome(this.state, this.traits, this.content);
    let wait = (cost - this.state.coins) / income;
    if (waitsForOffer) wait = Math.min(wait, this.secondsToOffer(this.state));
    if (turbo.sale?.started) wait = Math.min(wait, turbo.sale.secondsLeft);
    if (fills && eraReached(this.state, this.content.turbo.era, this.content)) {
      const perSecond = this.content.turbo.chargePerSecond + this.traits.tapsPerSecond * this.traits.tapShare;
      wait = Math.min(wait, turbo.restSeconds + (this.content.turbo.tapsToFill - turbo.charge) / perSecond);
    }
    if (flying) wait = Math.min(wait, capsule.secondsLeft);
    if (realIn !== null) wait = Math.min(wait, realIn);
    if (tapsLeft !== null) wait = Math.min(wait, tapsLeft / (this.traits.tapsPerSecond * this.traits.tapShare));
    // The end of the rest, or the next energy once the rest is over.
    const { refillSeconds } = energyRefill(this.state, this.content);
    if (!raids && this.state.raidRestSeconds > 0) wait = Math.min(wait, this.state.raidRestSeconds);
    else if (!raids && this.wantsRaid({ ...this.state, energy: { amount: this.state.energy.amount + 1, refillSeconds: 0 } })) {
      wait = Math.min(wait, refillSeconds - this.state.energy.refillSeconds);
    }
    const guess = look + Math.ceil(wait / lookSeconds);
    let next = Math.min(last, Math.max(look + 1, guess));
    // The guess can be a few looks late: go back to the first look with enough money. If it is early, the player
    // looks there without buying, and the next guess starts with the money actually made.
    if (enoughAt(next)) while (next > look + 1 && enoughAt(next - 1)) next--;
    return next;
  }

  /** Averaged play from now until `toSeconds` into the visit. */
  private jump(toSeconds: number): ReturnType<typeof tickWithPlay> {
    const play = steadyPlay(this.state, this.traits, this.target, this.visitSeconds, toSeconds, this.content);
    return tickWithPlay(this.state, toSeconds - this.visitSeconds, play, this.content);
  }

  private playUntil(toSeconds: number): void {
    this.sampleIncome(this.visitStart + toSeconds);
    if (this.jumping) {
      const { state, events, tapEarned } = this.jump(toSeconds);
      this.era.tapEarned += tapEarned;
      const taps = tapsBefore(toSeconds, this.traits) - tapsBefore(this.visitSeconds, this.traits);
      this.accept(state, [...events, ...this.averagedTaps(taps, this.target)]);
    } else {
      const end = tapsBefore(toSeconds, this.traits);
      for (let n = tapsBefore(this.visitSeconds, this.traits); n < end; n++) {
        this.tickTo(tapTime(n, this.traits));
        this.tap(this.target);
      }
      this.tickTo(toSeconds);
    }
    this.visitSeconds = toSeconds;
  }

  private tickTo(toSeconds: number): void {
    const { state, events } = tickWithEvents(this.state, Math.max(0, toSeconds - this.visitSeconds), this.content);
    this.accept(state, events);
    this.visitSeconds = toSeconds;
  }

  /** A real tap; refused ones (the tap limit) change nothing. */
  private tap(lineId: LineId): void {
    const before = this.state.lines[lineId]!;
    const tapped = tapLine(this.state, lineId, this.content);
    if (!tapped.ok) return;
    this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "tap", lineId });
    const boost = this.state.turbo.boostSeconds > 0 ? this.content.turbo.boostMultiplier : 1;
    // Only taps on the target line hit a running repair: the others are starts of idle lines.
    if (before.repairing) this.era.tapEarned += (before.hasMechanic ? this.perTap : Math.min(this.perTap, 1 - before.progress)) * this.targetPay * boost;
    this.accept(tapped.state, tapped.events);
  }

  private sampleIncome(activeEnd: number): void {
    if (this.state.lastEraRuns > 0) return;
    const { income, start } = this.era;
    while ((income.length + 1) * INCOME_SAMPLE_SECONDS <= activeEnd - start.active) {
      income.push(estimateIncome(this.state, this.traits, this.content));
    }
  }

  // ---------- Bookkeeping ----------

  /** Every change of the state goes through here: the game's daily rules run after it, as in GameSession (daily.ts). */
  private accept(changed: GameState, given: GameEvent[]): void {
    const { state, events } = applyDaily(changed, given, this.content);
    this.setState(state);
    if (state.coins > this.highestCoins) this.highestCoins = state.coins;
    if (events.length > 0) this.track(events);
  }

  /** Every new state; in the M6 study it also counts energy that couldn't refill because it was at its limit. */
  private setState(state: GameState): void {
    const before = this.state;
    this.state = state;
    const seconds = state.elapsedSeconds - before.elapsedSeconds;
    if (!this.options.m6 || seconds <= 0 || !eraReached(before, this.content.raids.era, this.content)) return;
    // Only refills happen while time passes: what the time could refill, minus what it did.
    const { refillSeconds } = energyRefill(before, this.content);
    const refilled = state.energy.amount - before.energy.amount + (state.energy.refillSeconds - before.energy.refillSeconds) / refillSeconds;
    this.era.m6.energyWasted += Math.max(0, seconds / refillSeconds - refilled);
  }

  private addEarned(amount: number): void {
    this.earned += amount;
    this.era.earned += amount;
  }

  private track(events: GameEvent[]): void {
    const { analytics } = this.era;
    for (const e of toAnalytics(events, this.state, this.content)) analytics[e.name] = (analytics[e.name] ?? 0) + 1;
    // Daily rewards are paid in coins (also the fallbacks of what can't be given yet).
    this.addEarned(noteDaily(this.daily, events, this.state, this.content));
    for (const e of events) {
      if (e.type === "repairsCompleted") {
        if (e.via !== "away") this.addEarned(e.earned);
      } else if (e.type === "depositCollected") {
        this.addEarned(e.amount);
        this.era.depositEarned += e.amount;
      } else if (e.type === "rushOrderDone") {
        this.addEarned(e.pays);
        this.era.ordersEarned += e.pays;
      } else if (e.type === "raidEnded") {
        this.addEarned(e.coins);
        this.era.raidsEarned += e.coins;
        if (e.outcome === "alarm") this.alarms++;
      } else if (e.type === "capsuleCollected") {
        this.addEarned(e.pays);
        this.era.capsuleEarned += e.pays;
      } else if (e.type === "turboCardPicked") {
        if (e.card === "bag") {
          this.addEarned(e.amount);
          this.era.cardsWorth += e.amount;
        }
      } else if (e.type === "lineRepaired") {
        // Not a purchase: money spent to undo the damage.
        if (!(e.cost > 0)) this.brokenRules.add("no repair is free");
        this.spent += e.cost;
        this.era.spent += e.cost;
      } else if (e.type === "eraChanged") {
        // Not a purchase of the era. Nothing is in the deposit here: every return collects it.
        this.spent += e.cost;
        this.leftBehind += e.leftBehind;
      } else if ("cost" in e) {
        if (!(e.cost > 0)) this.brokenRules.add("no purchase is free");
        this.spent += e.cost;
        this.era.spent += e.cost;
        this.purchases++;
        this.era.firstPurchase ??= this.eraSeconds;
        const what = this.meaningfulName(e);
        if (what !== null) this.noteMeaningful(what);
      }
    }
  }

  /** The name of a meaningful purchase (§3.7), or null for ordinary levels. */
  private meaningfulName(e: GameEvent): string | null {
    if (!isMeaningful(e, this.content)) return null;
    switch (e.type) {
      case "lineUnlocked":
        return `unlock ${e.lineId}`;
      case "mechanicHired":
        return `mechanic ${e.lineId}`;
      case "shopItemBought":
        return `shop ${e.itemId}`;
      case "depositCapUpgraded":
        return `cap ${e.hours}h`;
      case "levelsBought": {
        const reached = this.content.lines.milestones.filter((m) => m.level <= e.level && m.level > e.level - e.count);
        return `${e.lineId} level ${reached[reached.length - 1]!.level}`;
      }
      default:
        return null;
    }
  }

  private noteMeaningful(what: string): void {
    this.visitHadPurchase = true;
    if (this.state.lastEraRuns > 0) return;
    const { timeline, lastMeaningful, start, visits } = this.era;
    const active = this.eraSeconds;
    timeline.push({ what, active, elapsed: this.state.elapsedSeconds - start.elapsed, visit: visits, waited: active - lastMeaningful });
    this.era.lastMeaningful = active;
  }

  private totals(): RunTotals {
    return {
      activeSeconds: this.activeSeconds,
      elapsedSeconds: this.state.elapsedSeconds,
      visits: this.visits,
      purchases: this.purchases,
      decisions: this.decisionCount,
      orders: this.orders,
      cards: this.cards,
      raids: this.raids,
      alarms: this.alarms,
      taps: this.state.stats.totalTaps,
      coins: this.state.coins,
      earned: this.earned,
      spent: this.spent,
      leftBehind: this.leftBehind,
      blueprints: this.state.blueprints,
      highestCoins: this.highestCoins,
    };
  }

  private repeatRun(finished: boolean): RepeatRun {
    const { start, visits, visitsWithPurchase, longestEmptyRun } = this.era;
    return {
      finished,
      active: this.eraSeconds,
      elapsed: this.state.elapsedSeconds - start.elapsed,
      visits,
      visitsWithPurchase: visitsWithPurchase + (finished ? 1 : 0),
      longestEmptyRun,
      blueprints: finished ? previewEraChange(this.state, this.content).blueprints : 0,
    };
  }

  /** The era up to now: at its goal, or at the end of an unfinished run. */
  private eraMetrics(finished: boolean): EraMetrics {
    const { era, state } = this;
    const active = this.eraSeconds;
    const elapsed = state.elapsedSeconds - era.start.elapsed;
    const stalls = [...era.timeline, { what: finished ? "goal" : "end (goal not reached)", waited: active - era.lastMeaningful }];
    const longest = stalls.reduce((a, b) => (b.waited > a.waited ? b : a));
    // Saving for the goal isn't "nothing affordable", so the time up to the goal doesn't count.
    const broke = finished || this.brokeSince === null ? 0 : this.activeSeconds - this.brokeSince;
    const change = previewEraChange(state, this.content);
    return {
      era: currentEra(state, this.content).id,
      start: era.start,
      active,
      elapsed,
      finished,
      goalActive: finished ? active : null,
      goalElapsed: finished ? elapsed : null,
      firstPurchase: era.firstPurchase,
      timeline: era.timeline,
      longestStall: { seconds: longest.waited, before: longest.what },
      longestBroke: Math.max(era.longestBroke, broke),
      visits: era.visits,
      // Reaching the goal makes its visit worth it too; an unfinished run has counted all its visits.
      visitsWithPurchase: era.visitsWithPurchase + (finished ? 1 : 0),
      longestEmptyRun: era.longestEmptyRun,
      income: era.income,
      levels: Object.fromEntries(currentEra(state, this.content).lines.map((l) => [l.id, state.lines[l.id]!.level])),
      shopItems: state.shopOwned.length,
      tapEarned: era.tapEarned,
      depositEarned: era.depositEarned,
      ordersEarned: era.ordersEarned,
      cardsWorth: era.cardsWorth,
      raidsEarned: era.raidsEarned,
      capsuleEarned: era.capsuleEarned,
      returns: era.returns,
      ...(this.options.m6 ? { m6: era.m6 } : {}),
      capHours: this.content.deposit.capLevels[state.deposit.capLevel]!.hours,
      analytics: era.analytics,
      earned: era.earned,
      spent: era.spent,
      coins: state.coins,
      earnedPerGoal: era.earned / change.cost,
      blueprints: finished ? change.blueprints : 0,
      carried: finished ? change.carried : 0,
    };
  }
}
