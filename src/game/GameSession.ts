/**
 * The running game without its screen: holds the state, credits time away, saves, and sends analytics. It lives outside
 * the Phaser scene, so the scene can be rebuilt without touching the state. No game rules here (they are in
 * src/core/) and no Phaser, so it is unit-tested.
 */
import type { ActionFailure, ActionResult } from "../core/actions";
import { toAnalytics, type Analytics } from "../core/analytics";
import { markRaidNewsSeen } from "../core/defense";
import { localDay, startDay, trackDaily } from "../core/daily";
import { changeEra } from "../core/eraChange";
import type { GameEvent } from "../core/events";
import { noteWallClock, returnFromAway, type AwayReport } from "../core/offline";
import { tickWithEvents } from "../core/production";
import type { GameState } from "../core/state";
import type { WallClock } from "./clock";
import type { LoadOutcome, SaveSlot } from "./storage";

const AUTOSAVE_SECONDS = 5;

export interface SessionStart {
  outcome: LoadOutcome;
  error?: string;
  /** What the time since the last save brought; null for a save from a newer game version. */
  report: AwayReport | null;
}

/** What an era change did: the only source for the moving animation, so it can't show anything else. */
export type EraChanged = Extract<GameEvent, { type: "eraChanged" }>;

/** A full Turbo draws its cards from the saved random state: stored at once, so that a crash can't bring a second draw. */
const drewCards = (events: GameEvent[]): boolean => events.some((e) => e.type === "turboFull");

/** A day started or a daily reward was paid (rewards draw from the saved random state too): stored at once. */
const changedDay = (events: GameEvent[]): boolean =>
  events.some((e) => e.type === "dayStarted" || e.type === "giftClaimed" || e.type === "missionDone" || e.type === "streakWonBack");

/** The events the daily screens show (takeDailyNews). */
const DAILY_NEWS: ReadonlySet<GameEvent["type"]> = new Set<GameEvent["type"]>([
  "dayStarted",
  "streakBroken",
  "streakWonBack",
  "streakMilestone",
  "dayGiftClaimed",
  "giftClaimed",
  "missionDone",
  "allMissionsDone",
]);

export class GameSession {
  private current!: GameState;
  private sinceSaveSeconds = 0;
  private newerVersion = false;
  /** Events of a return (start or comeBack) that the screen hasn't had yet: the next tick returns them. */
  private pending: GameEvent[] = [];
  /** The daily events not yet taken by the daily screens (takeDailyNews). */
  private dailyNews: GameEvent[] = [];

  constructor(
    private readonly slot: SaveSlot,
    private readonly clock: WallClock,
    private readonly analytics: Analytics,
  ) {}

  get state(): GameState {
    return this.current;
  }

  /** The save is from a newer game version: nothing runs and nothing is saved. */
  get blocked(): boolean {
    return this.newerVersion;
  }

  /** Another tab (or dev tools) changed the save: this session no longer saves. */
  get stoppedByOtherTab(): boolean {
    return this.slot.stoppedByExternalChange;
  }

  /** Loads the save (or starts a new game), credits the time since it was last stamped, and saves. */
  start(): SessionStart {
    const loaded = this.slot.load(this.clock.now());
    this.sinceSaveSeconds = 0;
    this.newerVersion = loaded.outcome === "newerVersion";
    this.current = loaded.state;
    const { outcome, error } = loaded;
    // Never start a new game over a save from a newer version (the slot refuses to save it too).
    if (this.newerVersion) return { outcome, error, report: null };
    const report = this.creditAway();
    return { outcome, error, report };
  }

  /** The player's local calendar day now (daily rules). */
  get today(): number {
    return localDay(this.clock.now(), this.clock.utcOffsetMinutes?.() ?? 0);
  }

  /** Seconds until the next local midnight (the Daily sheet's "New day in"). */
  get secondsToMidnight(): number {
    const day = 24 * 3600;
    const local = Math.floor((this.clock.now() + (this.clock.utcOffsetMinutes?.() ?? 0) * 60_000) / 1000);
    return day - (((local % day) + day) % day);
  }

  /**
   * Runs the game for a frame and autosaves. Returns what happened, for feedback on screen: the frame's events, those of the daily rules
   * (a new day after midnight, a visit gift, a mission done), and those of a return that the screen hasn't had yet.
   */
  tick(seconds: number): GameEvent[] {
    if (this.newerVersion) return [];
    const ticked = tickWithEvents(this.current, seconds);
    const events = [...this.pending, ...this.apply(ticked.state, ticked.events)];
    this.pending = [];
    this.sinceSaveSeconds += seconds;
    if (this.sinceSaveSeconds >= AUTOSAVE_SECONDS || drewCards(events) || changedDay(events)) this.save();
    return events;
  }

  /** The game is visible again: credits the hidden time. Returns null, and credits nothing, if another tab took over. */
  comeBack(): AwayReport | null {
    if (this.newerVersion || this.slot.changedOutside()) return null;
    return this.creditAway();
  }

  /** Does a player action. Purchases and collecting save right away; taps leave it to the autosave (`save: false`). */
  run(action: (state: GameState) => ActionResult, options: { save: boolean } = { save: true }): ActionResult {
    const result = action(this.current);
    if (!result.ok) return result;
    const events = this.apply(result.state, result.events);
    if (options.save || drewCards(events) || changedDay(events)) this.save();
    return { ok: true, state: this.current, events };
  }

  /** Like `run`, but refused when another tab has taken over the save: for what must not be played without being stored (era change, raids). */
  runIfSaving(action: (state: GameState) => ActionResult): ActionResult | { ok: false; reason: "otherTab" } {
    return this.slot.changedOutside() ? { ok: false, reason: "otherTab" } : this.run(action);
  }

  /**
   * Moves to the next era and saves at once, before any animation, so a reload or closing the game in the middle loses nothing.
   * (A crash of the whole browser can still lose its last minute: localStorage reaches the disk later. M10 uses native storage.)
   * Refused when another tab has taken over the save: this tab's era change would never be stored.
   */
  changeEra(): { ok: true; change: EraChanged } | { ok: false; reason: ActionFailure | "otherTab" } {
    const result = this.runIfSaving(changeEra);
    if (!result.ok) return result;
    return { ok: true, change: result.events.find((e) => e.type === "eraChanged")! };
  }

  /** "Welcome back" closed: its raid news has been seen, and is saved so it doesn't open again for them (M6b §3.7). */
  seeRaidNews(): void {
    if (this.newerVersion) return;
    const seen = markRaidNewsSeen(this.current);
    if (seen === this.current) return;
    this.current = seen;
    this.save();
  }

  /**
   * The daily events since the last call, from whichever tick, action or return made them (a new day, the day gift, a visit gift, a
   * mission done, the surprise, a milestone, a win-back): the daily screens show them.
   */
  takeDailyNews(): GameEvent[] {
    const news = this.dailyNews;
    this.dailyNews = [];
    return news;
  }

  /** Stamps the wall clock and saves. */
  save(): void {
    if (this.newerVersion) return;
    this.sinceSaveSeconds = 0;
    this.current = noteWallClock(this.current, this.clock.now());
    this.slot.save(this.current);
  }

  /** "Reset save": replaces the save with a new game, whoever wrote it. Call start() afterwards. */
  reset(): void {
    this.current = this.slot.newGame(this.clock.now()); // random seed only
    this.dailyNews = [];
    this.slot.overwrite(this.current);
  }

  private creditAway(): AwayReport {
    const back = returnFromAway(this.current, this.clock.now());
    this.pending.push(...this.apply(back.state, back.events));
    this.save();
    return back.report;
  }

  /**
   * The one place where the game runs the daily rules (M7 §3.6): after every tick, action and return, a new local day may start (on a real
   * visit), a visit gift may come, and the events count into today's missions. Returns all the events, the daily ones included.
   */
  private apply(state: GameState, events: GameEvent[]): GameEvent[] {
    const day = startDay(state, this.today);
    const tracked = trackDaily(day.state, [...events, ...day.events]);
    this.current = tracked.state;
    this.dailyNews.push(...tracked.events.filter((e) => DAILY_NEWS.has(e.type)));
    for (const e of toAnalytics(tracked.events, tracked.state)) this.analytics.track(e);
    return tracked.events;
  }
}
