/**
 * When the game may ask for a store review (docs/milestones/M7.md §3.8). Plain rules: trackDaily (daily.ts) checks them at a good moment and
 * emits reviewAskDue. In M7 it only goes to analytics; the native dialog comes in M10. No reward for a review, and no question first.
 */
import { CONTENT, type Content } from "../content";
import type { GameState } from "./state";

/** The good moments: an era change, a raid with loot, all of today's missions done, a streak milestone. */
export type ReviewMoment = "eraChange" | "raidLoot" | "allMissions" | "milestone";

/**
 * Whether the game may ask now: at least minDaysPlayed days played, no theft or alarm in the last lossQuietSeconds of game time, fewer than
 * maxAsks asks, and at least minDaysBetween local days since the last one.
 */
export function reviewAskDue(state: GameState, content: Content = CONTENT): boolean {
  const { review, daily, elapsedSeconds } = state;
  const rules = content.review;
  if (daily.day === null || daily.daysPlayed < rules.minDaysPlayed || review.asks >= rules.maxAsks) return false;
  if (review.lastLossSeconds !== null && elapsedSeconds - review.lastLossSeconds < rules.lossQuietSeconds) return false;
  return review.lastAskDay === null || daily.day - review.lastAskDay >= rules.minDaysBetween;
}

/** The game asked (today). */
export function markReviewAsked(state: GameState): GameState {
  return { ...state, review: { ...state.review, asks: state.review.asks + 1, lastAskDay: state.daily.day } };
}
