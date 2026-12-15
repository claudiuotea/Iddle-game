/**
 * Analytics interface (GDD §15.1). Core turns game events into analytics events, so the game and the
 * simulator emit the same ones. The real provider and consent come in M8 (src/game/). No personal
 * data in any event.
 */
import { CONTENT, type Content } from "../content";
import type { GameEvent } from "./events";
import { normalState } from "./modifiers";
import { playIncomePerSecond } from "./production";
import { currentEra, type GameState } from "./state";

const SECONDS_PER_MINUTE = 60;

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

/** What a paid prize mostly was (shields, then Turbo, energy, coins). */
function prizeKind(gift: { coins: number; energy: number; turbo: boolean; shields: number }): string {
  if (gift.shields > 0) return "shields";
  if (gift.turbo) return "turbo";
  if (gift.energy > 0) return "energy";
  return "coins";
}

/**
 * The analytics events for a list of game events, in order. Frequent events (repairs, taps after the
 * first, level buys) are not sent. `state` is the state after the events.
 */
export function toAnalytics(events: GameEvent[], state: GameState, content: Content = CONTENT): AnalyticsEvent[] {
  const out: AnalyticsEvent[] = [];
  const add = (name: string, params: AnalyticsParams = {}) => out.push({ name, params });
  const era = () => currentEra(state, content).id;
  const streak = () => state.daily.streak.count;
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
        // Once per player: every later era starts without mechanics again.
        if (e.mechanicsOwned === 1 && state.eraIndex === 0) add("first_mechanic", { line: e.lineId });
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
      case "eraChanged":
        // The era that begins, and how long it took to get there.
        add("era_changed", {
          era: e.to.id,
          run: e.to.run,
          blueprints: e.blueprints,
          game_minutes: Math.round(state.elapsedSeconds / SECONDS_PER_MINUTE),
        });
        break;
      case "rushOrderAccepted":
        add("rush_order_accepted", { line: e.lineId });
        break;
      case "turboFull":
        add("turbo_full");
        break;
      case "turboCardPicked":
        add("turbo_card_picked", { card: e.card });
        break;
      case "raidStarted":
        add(e.kind === "revenge" ? "revenge_started" : "raid_started", { level: e.levelId, stake: e.stake, kind: e.kind, energy: e.energy });
        break;
      case "raided": {
        // The theft in minutes of normal income, comparable over eras.
        const perMinute = playIncomePerSecond(normalState(state), content) * SECONDS_PER_MINUTE;
        add("raided", { outcome: e.outcome, stolen_minutes: perMinute > 0 ? Math.round((e.stolen / perMinute) * 10) / 10 : 0, shields_left: e.shieldsLeft, damaged: e.damagedLineId !== null });
        break;
      }
      case "lineRepaired":
        add("line_repaired", { line: e.lineId });
        break;
      case "shieldsGained":
        add("shields_gained", { amount: e.amount, source: e.source });
        break;
      case "raidEnded":
        add("raid_ended", { level: e.levelId, stake: e.stake, kind: e.kind, outcome: e.outcome, opened: e.opened.length, loot_units: e.units, loot_energy: e.energy, seed: e.seed, picks: e.opened.join(",") });
        break;
      case "capsuleSent":
        add("capsule_sent", { hours: e.hours });
        break;
      case "capsuleCollected":
        add("capsule_collected", { hours: e.hours });
        break;
      // The daily events (M7 §3.9), with the streak and the era.
      case "dayStarted":
        add("day_started", { days_played: e.daysPlayed, streak: e.streak, era: era() });
        break;
      case "streakBroken":
        add("streak_broken", { was: e.was, win_back_possible: e.winBackPossible, era: era() });
        break;
      case "streakWonBack":
        add("streak_won_back", { streak: e.count, via: e.via, era: era() });
        break;
      case "streakMilestone":
        add("streak_milestone", { day: e.day, new_perk: e.perk !== null, era: era() });
        break;
      case "dayGiftClaimed":
        add("day_gift_claimed", { days_played: e.daysPlayed, streak: streak(), shields: e.gift.shields, era: era() });
        break;
      case "giftClaimed":
        add("visit_gift", { number: e.number, streak: streak(), era: era() });
        break;
      case "missionDone":
        add("mission_done", { mission: e.id, slot: e.slot, streak: streak(), era: era() });
        break;
      case "allMissionsDone":
        add("all_missions_done", { prize: e.prize, prize_kind: prizeKind(e.gift), streak: streak(), era: era() });
        break;
      case "reviewAskDue":
        add("review_ask_due", { moment: e.moment, era: era() });
        break;
      case "safeOpened":
      case "rushOrderDone":
      case "repairsCompleted":
      case "levelsBought":
        break;
    }
  }
  return out;
}
