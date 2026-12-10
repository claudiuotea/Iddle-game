/**
 * One simulated player (docs/milestones/M3.md §3.6). The player looks at the screen every few seconds, buys what they
 * decided on, starts idle manual lines and taps in bursts; between visits the real offline rules run.
 *
 * Exact mode makes every tap a real tapLine call. Fast mode does the same until the first mechanic, then jumps to the
 * first look at which something happens, with averaged taps and restarts (tickWithPlay). Both use the same decisions
 * and the same random numbers. Purchases, starts at looks, collecting and absences are always real core calls.
 */
import type { Content, LineId } from "../content";
import { cannotPay, eraGoalCost, tapLine } from "../core/actions";
import { toAnalytics } from "../core/analytics";
import { collectDeposit } from "../core/deposit";
import { previewEraChange } from "../core/eraChange";
import type { GameEvent } from "../core/events";
import { noteWallClock, returnFromAway } from "../core/offline";
import { lineStats, tapProgress, tickWithEvents, tickWithPlay } from "../core/production";
import { applyPurchase, type PurchaseOption } from "../core/purchases";
import type { Rng } from "../core/rng";
import { createInitialState, currentEra, type GameState } from "../core/state";
import { INCOME_SAMPLE_SECONDS, type EraMetrics, type RunMetrics, type RunTotals, type TimelineEntry } from "./metrics";
import { VARIATION, playerStreams, vary, varyTraits, type PlayerTraits } from "./players";
import {
  cheapestCost,
  chooseNext,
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
  /** "goal": stop when the goal is affordable (or at the limit). "days": note the goal and play on. */
  until: { kind: "goal" } | { kind: "days"; days: number };
}

/** A real action of an exact run, at its game time (for the replay test). */
export type RecordedAction =
  | { atSeconds: number; kind: "tap"; lineId: LineId }
  | { atSeconds: number; kind: "buy"; option: PurchaseOption };

/** Fake wall clock at the start (ms since the epoch); the simulator never reads the real clock. */
const WALL_START_MS = 1_700_000_000_000;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_DAY = 24 * 3600;
/** A run until the goal gives up after this; a first visit "until the goal" also ends after the active limit. */
const MAX_ACTIVE_SECONDS = 3 * 3600;
const MAX_ELAPSED_SECONDS = 7 * SECONDS_PER_DAY;
/** The end of the run counts as reached this close to it (wall-clock milliseconds are rounded). */
const END_TOLERANCE_SECONDS = 1;

const canPay = (state: GameState, cost: number): boolean => cannotPay(state, cost) === null;

/** Plays one player with the given traits (varied by the seed). With `record`, every tap and purchase is added to it. */
export function simulatePlayer(traits: PlayerTraits, options: SimOptions, record?: RecordedAction[]): RunMetrics {
  return new PlayerRun(traits, options, record).play();
}

class PlayerRun {
  private readonly content: Content;
  private readonly traits: PlayerTraits;
  private readonly decisions: Rng;
  private readonly visitRng: Rng;
  private readonly elapsedLimit: number;
  private state: GameState;

  /** Active time at the start of the current visit, and seconds into the visit. */
  private visitStart = 0;
  private visitSeconds = 0;

  /** What the player waits for; everything below it is fixed until the next purchase. */
  private choice: Choice = { option: null, cost: Number.POSITIVE_INFINITY };
  private cheapest = Number.POSITIVE_INFINITY;
  private target: LineId = "";
  /** Progress one tap adds, and the pay of a whole repair of the target line. */
  private perTap = 0;
  private targetPay = 0;

  private lostToCap = false;
  /** Metrics frozen when the goal was reached. */
  private atGoal: EraMetrics | null = null;

  // Running totals.
  private timeline: TimelineEntry[] = [];
  private firstPurchase: number | null = null;
  private lastMeaningful = 0;
  private earned = 0;
  private spent = 0;
  private tapEarned = 0;
  private depositEarned = 0;
  private purchases = 0;
  private decisionCount = 0;
  private visits = 0;
  private visitsWithPurchase = 0;
  private visitHadPurchase = false;
  /** Visits without a meaningful purchase in a row: up to now, and the most. */
  private emptyRun = 0;
  private longestEmptyRun = 0;
  /** Active time since when nothing is affordable, or null. */
  private brokeSince: number | null = null;
  private longestBroke = 0;
  private income: number[] = [];
  private returns = { count: 0, lostSeconds: 0, countLost: 0 };
  private analytics: Record<string, number> = {};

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
    this.elapsedLimit = options.until.kind === "days" ? options.until.days * SECONDS_PER_DAY : MAX_ELAPSED_SECONDS;
    this.state = createInitialState(options.seed, options.content);
  }

  play(): RunMetrics {
    this.comeBack(0);
    const { perDay, firstMinutes, laterMinutes } = this.preset.visits;
    for (;;) {
      const minutes = this.visits === 0 ? firstMinutes : laterMinutes;
      const length = minutes === null ? MAX_ACTIVE_SECONDS : minutes * SECONDS_PER_MINUTE * vary(this.visitRng, VARIATION.visitLength);
      this.playVisit(length, minutes === null);
      if (this.over()) break;
      const gap = (SECONDS_PER_DAY / perDay) * vary(this.visitRng, VARIATION.visitGap);
      this.comeBack(Math.min(gap, this.elapsedLimit - this.state.elapsedSeconds));
      if (this.over()) break;
    }
    return { preset: this.preset.id, seed: this.options.seed, eras: [this.atGoal ?? this.snapshot(null)], total: this.totals() };
  }

  private get activeSeconds(): number {
    return this.visitStart + this.visitSeconds;
  }

  private over(): boolean {
    if (this.options.until.kind === "goal" && (this.atGoal !== null || this.activeSeconds >= MAX_ACTIVE_SECONDS)) return true;
    return this.state.elapsedSeconds >= this.elapsedLimit - END_TOLERANCE_SECONDS;
  }

  // ---------- Visits ----------

  private playVisit(length: number, untilGoal: boolean): void {
    let left = Math.min(length, this.elapsedLimit - this.state.elapsedSeconds);
    if (this.options.until.kind === "goal") left = Math.min(left, MAX_ACTIVE_SECONDS - this.visitStart);
    this.visits++;
    this.visitHadPurchase = false;
    this.decide();
    const { lookSeconds } = this.traits;
    for (let look = 0; ; ) {
      if (this.checkGoal() && (untilGoal || this.options.until.kind === "goal")) break;
      if (this.visitSeconds >= left) break;
      this.lookAtScreen();
      look = this.nextLook(look, left);
      this.playUntil(Math.min(look * lookSeconds, left));
    }
    // A visit counts as a whole when it ends; the visit that reaches the goal is already counted in the snapshot.
    if (this.visitHadPurchase) this.visitsWithPurchase++;
    this.emptyRun = this.visitHadPurchase ? 0 : this.emptyRun + 1;
    this.longestEmptyRun = Math.max(this.longestEmptyRun, this.emptyRun);
  }

  /** Time away: the game's own path (last stamp, return, collect), with a fake wall clock. */
  private comeBack(awaySeconds: number): void {
    this.visitStart += this.visitSeconds;
    this.visitSeconds = 0;
    const wallNow = WALL_START_MS + this.state.elapsedSeconds * MS_PER_SECOND;
    if (this.state.wallClock.lastSeenMs !== null) this.state = noteWallClock(this.state, wallNow, this.content);
    const back = returnFromAway(this.state, wallNow + awaySeconds * MS_PER_SECOND, this.content);
    this.state = back.state;
    this.track(back.events);
    const { mode, notStoredSeconds, earned } = back.report;
    if (mode === "none") return;
    if (mode === "short") this.earned += earned;
    this.returns.count++;
    // Without a mechanic the deposit never fills, so nothing is lost.
    this.lostToCap = notStoredSeconds > 0 && this.state.deposit.amount > 0;
    if (this.lostToCap) {
      this.returns.countLost++;
      this.returns.lostSeconds += notStoredSeconds;
    }
    const collected = collectDeposit(this.state, this.content);
    if (collected.ok) this.accept(collected.state, collected.events);
  }

  // ---------- Looks and purchases ----------

  /** Buys what was chosen (as often as a look allows) and starts idle manual lines. */
  private lookAtScreen(): void {
    if (this.brokeSince !== null && canPay(this.state, this.cheapest)) this.endBroke();
    for (let i = 0; i < this.traits.buysPerLook; i++) {
      const { option, cost } = this.choice;
      if (option === null || !canPay(this.state, cost)) break;
      const bought = applyPurchase(this.state, option, this.content);
      if (!bought.ok) throw new Error(`purchase failed: ${bought.reason} (${JSON.stringify(option)})`);
      this.record?.push({ atSeconds: this.state.elapsedSeconds, kind: "buy", option });
      if (option.kind === "depositCap") this.lostToCap = false;
      this.accept(bought.state, bought.events);
      this.decide();
    }
    if (this.brokeSince === null && this.choice.option !== null && !canPay(this.state, this.cheapest)) this.brokeSince = this.activeSeconds;
    for (const lineId of idleManualLines(this.state, this.content)) this.tap(lineId);
  }

  private endBroke(): void {
    this.longestBroke = Math.max(this.longestBroke, this.activeSeconds - this.brokeSince!);
    this.brokeSince = null;
  }

  /** Picks the next purchase, and caches what stays the same until then. */
  private decide(): void {
    const context = { goalPending: this.atGoal === null, lostToCap: this.lostToCap };
    this.choice = chooseNext(this.state, this.traits, context, this.decisions, this.content);
    this.decisionCount++;
    this.cheapest = cheapestCost(this.state, this.content);
    this.target = tapTarget(this.state, this.content);
    this.perTap = tapProgress(this.state, this.content);
    this.targetPay = lineStats(this.state, this.target, this.content).payPerRepair;
    // Saving for the goal on purpose isn't "nothing affordable" (T9 leaves the final saving out).
    if (this.choice.option === null) this.brokeSince = null;
  }

  /** Notes the first look at which the goal is affordable. Returns true on that look only. */
  private checkGoal(): boolean {
    if (this.atGoal !== null || !canPay(this.state, eraGoalCost(this.state, this.content))) return false;
    this.brokeSince = null;
    this.atGoal = this.snapshot(this.activeSeconds);
    this.decide();
    return true;
  }

  // ---------- Time ----------

  /** Fast mode jumps from the first mechanic on. Before it, whole taps and waiting times matter most, so it plays exactly. */
  private get jumping(): boolean {
    return this.options.mode === "fast" && Object.values(this.state.lines).some((l) => l.hasMechanic);
  }

  /** The next look at which something can happen: the next one, or in fast mode the first one with enough money. */
  private nextLook(look: number, visitLength: number): number {
    if (!this.jumping) return look + 1;
    let cost = this.choice.cost;
    if (this.atGoal === null) cost = Math.min(cost, eraGoalCost(this.state, this.content));
    if (this.brokeSince !== null) cost = Math.min(cost, this.cheapest);
    const { lookSeconds } = this.traits;
    const last = Math.ceil(visitLength / lookSeconds);
    const enoughAt = (n: number) => canPay(this.jump(Math.min(n * lookSeconds, visitLength)).state, cost);

    const income = estimateIncome(this.state, this.traits, this.content);
    const guess = look + Math.ceil((cost - this.state.coins) / income / lookSeconds);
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
      this.tapEarned += tapEarned;
      this.accept(state, events);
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
    // Only taps on the target line hit a running repair: the others are starts of idle lines.
    if (before.repairing) this.tapEarned += (before.hasMechanic ? this.perTap : Math.min(this.perTap, 1 - before.progress)) * this.targetPay;
    this.accept(tapped.state, tapped.events);
  }

  private sampleIncome(activeEnd: number): void {
    if (this.atGoal !== null) return;
    while ((this.income.length + 1) * INCOME_SAMPLE_SECONDS <= activeEnd) {
      this.income.push(estimateIncome(this.state, this.traits, this.content));
    }
  }

  // ---------- Bookkeeping ----------

  private accept(state: GameState, events: GameEvent[]): void {
    this.state = state;
    if (events.length > 0) this.track(events);
  }

  private track(events: GameEvent[]): void {
    for (const e of toAnalytics(events, this.state, this.content)) this.analytics[e.name] = (this.analytics[e.name] ?? 0) + 1;
    for (const e of events) {
      if (e.type === "repairsCompleted") {
        if (e.via !== "away") this.earned += e.earned;
      } else if (e.type === "depositCollected") {
        this.earned += e.amount;
        this.depositEarned += e.amount;
      } else if ("cost" in e) {
        this.spent += e.cost;
        this.purchases++;
        this.firstPurchase ??= this.activeSeconds;
        const what = this.meaningfulName(e);
        if (what !== null) this.noteMeaningful(what);
      }
    }
  }

  /** The name of a meaningful purchase (§3.7), or null for ordinary levels. */
  private meaningfulName(e: GameEvent): string | null {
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
        return reached.length > 0 ? `${e.lineId} level ${reached[reached.length - 1]!.level}` : null;
      }
      default:
        return null;
    }
  }

  private noteMeaningful(what: string): void {
    this.visitHadPurchase = true;
    // The timeline ends at the goal, so it stays short however long the run is.
    if (this.atGoal === null) {
      const active = this.activeSeconds;
      this.timeline.push({ what, active, elapsed: this.state.elapsedSeconds, visit: this.visits, waited: active - this.lastMeaningful });
      this.lastMeaningful = active;
    }
  }

  private totals(): RunTotals {
    return {
      activeSeconds: this.activeSeconds,
      elapsedSeconds: this.state.elapsedSeconds,
      visits: this.visits,
      purchases: this.purchases,
      decisions: this.decisionCount,
      taps: this.state.stats.totalTaps,
      coins: this.state.coins,
      earned: this.earned,
      spent: this.spent,
    };
  }

  /** The metrics up to now: at the goal (goalActive = active seconds), or at the end of an unfinished run (null). */
  private snapshot(goalActive: number | null): EraMetrics {
    const finished = goalActive !== null;
    const stalls = [...this.timeline, { what: finished ? "goal" : "end (goal not reached)", waited: this.activeSeconds - this.lastMeaningful }];
    const longest = stalls.reduce((a, b) => (b.waited > a.waited ? b : a));
    const change = previewEraChange(this.state, this.content);
    return {
      era: currentEra(this.state, this.content).id,
      start: { active: 0, elapsed: 0, coins: 0 },
      elapsed: this.state.elapsedSeconds,
      finished,
      goalActive,
      goalElapsed: finished ? this.state.elapsedSeconds : null,
      firstPurchase: this.firstPurchase,
      timeline: this.timeline,
      longestStall: { seconds: longest.waited, before: longest.what },
      longestBroke: Math.max(this.longestBroke, this.brokeSince === null ? 0 : this.activeSeconds - this.brokeSince),
      visits: this.visits,
      // Reaching the goal makes its visit worth it too; an unfinished run has counted all its visits.
      visitsWithPurchase: this.visitsWithPurchase + (finished ? 1 : 0),
      longestEmptyRun: this.longestEmptyRun,
      income: this.income,
      levels: Object.fromEntries(currentEra(this.state, this.content).lines.map((l) => [l.id, this.state.lines[l.id]!.level])),
      shopItems: this.state.shopOwned.length,
      tapEarned: this.tapEarned,
      depositEarned: this.depositEarned,
      returns: { ...this.returns },
      capHours: this.content.deposit.capLevels[this.state.deposit.capLevel]!.hours,
      analytics: { ...this.analytics },
      earned: this.earned,
      spent: this.spent,
      coins: this.state.coins,
      earnedPerGoal: this.earned / change.cost,
      blueprints: finished ? change.blueprints : 0,
      carried: finished ? change.carried : 0,
    };
  }
}
