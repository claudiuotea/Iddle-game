/**
 * Analytics interface (GDD §15.1). Core turns game events into analytics events, so the game and the
 * simulator emit the same ones. The real provider and consent come in M8 (src/game/). No personal
 * data in any event.
 */
import { CONTENT, type Content } from "../content";
import type { GameEvent } from "./events";
import type { GameState } from "./state";

export type AnalyticsParams = Record<string, string | number | boolean>;

export interface AnalyticsEvent {
  name: string;
  params: AnalyticsParams;
}

export interface Analytics {
  track(event: AnalyticsEvent): void;
}

/** Drops every event (the game's sink until a provider exists). */
export class NoopAnalytics implements Analytics {
  track(_event: AnalyticsEvent): void {}
}

/** Keeps every event in a list (tests and the simulator). */
export class RecordingAnalytics implements Analytics {
  readonly events: AnalyticsEvent[] = [];
  track(event: AnalyticsEvent): void {
    this.events.push(event);
  }
}

/**
 * The analytics events for a list of game events, in order. Frequent events (repairs, taps after the
 * first, level buys) are not sent. `state` and `content` are the state after the events; M2's mapping
 * needs neither, they are part of the interface for later events.
 */
export function toAnalytics(events: GameEvent[], _state: GameState, _content: Content = CONTENT): AnalyticsEvent[] {
  const out: AnalyticsEvent[] = [];
  const add = (name: string, params: AnalyticsParams = {}) => out.push({ name, params });
  for (const e of events) {
    switch (e.type) {
      case "returned": {
        const r = e.report;
        if (r.mode === "deposit" || r.clock === "first") {
          add("session_start", { away_s: Math.round(r.awaySeconds), days_since_install: e.daysSinceInstall, clock: r.clock });
        }
        if (r.mode === "deposit") {
          add("offline_return", {
            away_s: Math.round(r.awaySeconds),
            credited_s: Math.round(r.creditedSeconds),
            earned: r.earned,
            capped: r.creditedSeconds < r.awaySeconds,
          });
        }
        if (r.clock === "backward" || r.clock === "forwardCapped") {
          add("clock_anomaly", { kind: r.clock, seconds: Math.round(r.rawDeltaSeconds ?? 0) });
        }
        break;
      }
      case "tapped":
        if (e.totalTaps === 1) add("first_tap");
        break;
      case "lineUnlocked":
        add("line_unlocked", { line: e.lineId });
        break;
      case "mechanicHired":
        add("mechanic_hired", { line: e.lineId });
        if (e.mechanicsOwned === 1) add("first_mechanic", { line: e.lineId });
        break;
      case "shopItemBought":
        add("shop_item_bought", { item: e.itemId });
        break;
      case "depositCollected":
        add("deposit_collected", { amount: e.amount, multiplier: 1 });
        break;
      case "depositCapUpgraded":
        add("deposit_cap_upgraded", { hours: e.hours });
        break;
      case "repairsCompleted":
      case "levelsBought":
        break;
    }
  }
  return out;
}
