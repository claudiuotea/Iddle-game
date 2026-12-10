/**
 * The running game without its screen: holds the state, credits time away, saves, and sends analytics. It lives outside
 * the Phaser scene, so the scene can be rebuilt without touching the state. No game rules here (they are in
 * src/core/) and no Phaser, so it is unit-tested.
 */
import type { ActionResult } from "../core/actions";
import { toAnalytics, type Analytics } from "../core/analytics";
import type { GameEvent } from "../core/events";
import { noteWallClock, returnFromAway, type AwayReport } from "../core/offline";
import { tickWithEvents } from "../core/production";
import { createInitialState, type GameState } from "../core/state";
import type { WallClock } from "./clock";
import type { LoadOutcome, SaveSlot } from "./storage";

const AUTOSAVE_SECONDS = 5;

export interface SessionStart {
  outcome: LoadOutcome;
  error?: string;
  /** What the time since the last save brought; null for a save from a newer game version. */
  report: AwayReport | null;
}

export class GameSession {
  private current!: GameState;
  private sinceSaveSeconds = 0;
  private newerVersion = false;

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

  /** Runs the game for a frame and autosaves. Returns what happened, for feedback on screen. */
  tick(seconds: number): GameEvent[] {
    if (this.newerVersion) return [];
    const ticked = tickWithEvents(this.current, seconds);
    this.apply(ticked.state, ticked.events);
    this.sinceSaveSeconds += seconds;
    if (this.sinceSaveSeconds >= AUTOSAVE_SECONDS) this.save();
    return ticked.events;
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
    this.apply(result.state, result.events);
    if (options.save) this.save();
    return result;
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
    this.current = createInitialState(this.clock.now()); // random seed only
    this.slot.overwrite(this.current);
  }

  private creditAway(): AwayReport {
    const back = returnFromAway(this.current, this.clock.now());
    this.apply(back.state, back.events);
    this.save();
    return back.report;
  }

  private apply(state: GameState, events: GameEvent[]): void {
    this.current = state;
    for (const e of toAnalytics(events, state)) this.analytics.track(e);
  }
}
