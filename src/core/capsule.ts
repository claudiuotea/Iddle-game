/**
 * The capsule (GDD §5, docs/milestones/M5c.md): sent away for some hours, it comes back with a reward that is fixed at the
 * start. It flies in game time, in play and away, and waits after landing.
 */
import { CONTENT, type Content } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { withoutBoosts } from "./modifiers";
import { addEarnings, playIncomePerSecond } from "./production";
import { eraReached, type CapsuleState, type GameState } from "./state";

export interface CapsuleView {
  /** The player has reached its era. */
  open: boolean;
  /** The flights to choose from, with exactly what each would pay now. */
  flights: { hours: number; pays: number }[];
  /** The running or landed flight. */
  flight: { flightSeconds: number; secondsLeft: number; pays: number; landed: boolean } | null;
}

const SECONDS_PER_HOUR = 3600;

export function getCapsule(state: GameState, content: Content = CONTENT): CapsuleView {
  const income = playIncomePerSecond(withoutBoosts(state), content);
  const goal = eraGoalCost(state, content);
  const { capsule } = state;
  return {
    open: eraReached(state, content.capsule.era, content),
    flights: content.capsule.flights.map(({ hours, incomeSeconds, maxGoalShare }) => ({ hours, pays: Math.min(income * incomeSeconds, goal * maxGoalShare) })),
    flight: capsule && { ...capsule, landed: capsule.secondsLeft === 0 },
  };
}

/** Sends the capsule on the flight of so many hours. */
export function sendCapsule(state: GameState, hours: number, content: Content = CONTENT): ActionResult {
  const { open, flights } = getCapsule(state, content);
  if (!open) return fail("capsuleLocked");
  if (state.capsule !== null) return fail("capsuleAway");
  const flight = flights.find((f) => f.hours === hours);
  if (!flight) return fail("unknownId");
  const { pays } = flight;
  const flightSeconds = hours * SECONDS_PER_HOUR;
  return { ok: true, state: { ...state, capsule: { flightSeconds, secondsLeft: flightSeconds, pays } }, events: [{ type: "capsuleSent", hours, pays }] };
}

/** Takes the reward of a landed capsule. */
export function collectCapsule(state: GameState, content: Content = CONTENT): ActionResult {
  const { capsule } = state;
  if (capsule === null || capsule.secondsLeft > 0) return fail("capsuleNotBack");
  const { pays, flightSeconds } = capsule;
  return {
    ok: true,
    state: addEarnings({ ...state, capsule: null }, pays, content),
    events: [{ type: "capsuleCollected", hours: flightSeconds / SECONDS_PER_HOUR, pays }],
  };
}

/** What an era change gets for the capsule: the flown part of its reward. */
export function capsuleWorth({ capsule }: Pick<GameState, "capsule">): number {
  return capsule === null ? 0 : capsule.pays * (1 - capsule.secondsLeft / capsule.flightSeconds);
}

/** The capsule of a loaded save, within the rules. A flight that the content no longer has goes on. */
export function normalizeCapsule(state: Pick<GameState, "capsule" | "eraIndex">, content: Content): CapsuleState | null {
  const { capsule } = state;
  if (capsule === null || capsule.flightSeconds <= 0 || !eraReached(state, content.capsule.era, content)) return null;
  const longest = Math.max(...content.capsule.flights.map((f) => f.hours)) * SECONDS_PER_HOUR;
  const flightSeconds = Math.min(longest, capsule.flightSeconds);
  return {
    flightSeconds,
    secondsLeft: Math.min(flightSeconds, Math.max(0, capsule.secondsLeft)),
    pays: Math.min(content.saveLimits.maxCoins, Math.max(0, capsule.pays)),
  };
}
