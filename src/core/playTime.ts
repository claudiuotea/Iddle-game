/**
 * Everything that runs in seconds of play: help (help.ts), the Turbo meter and its cards (turbo.ts), the visit that ends an
 * absence (defense.ts) and makes a real visit for the day (daily.ts). Called for every tick and tap. Time away only lets the Turbo rest (restWhileAway).
 */
import type { Content, LineId } from "../content";
import type { GameEvent } from "./events";
import { drawCards } from "./turboDraw";
import { eraReached, type DailyState, type DefenseState, type GameState, type TurboState } from "./state";

/** Adds to the meter, up to full; then its cards are drawn. Nothing is added while it rests or before its era. */
function charged(state: GameState, turbo: TurboState, amount: number, content: Content): { turbo: TurboState; rngState: number; events: GameEvent[] } {
  const { era, tapsToFill } = content.turbo;
  if (amount <= 0 || turbo.restSeconds > 0 || turbo.charge >= tapsToFill || !eraReached(state, era, content)) return { turbo, rngState: state.rngState, events: [] };
  const charge = Math.min(tapsToFill, turbo.charge + amount);
  if (charge < tapsToFill) return { turbo: { ...turbo, charge }, rngState: state.rngState, events: [] };
  const { cards, rngState } = drawCards({ ...state, turbo }, content);
  return { turbo: { ...turbo, charge, cards }, rngState, events: [{ type: "turboFull" }] };
}

/** Lets dtSeconds of play pass. `taps`: averaged taps of the simulator's fast mode. `earned`: a finished rush order. */
export function advancePlayTime(
  state: GameState,
  dtSeconds: number,
  taps: number,
  content: Content,
): { state: GameState; earned: number; events: GameEvent[] } {
  if (dtSeconds === 0) return { state, earned: 0, events: [] };
  const left = (seconds: number) => Math.max(0, seconds - dtSeconds);
  const events: GameEvent[] = [];
  let earned = 0;

  let { order } = state.help;
  if (order) {
    order = { ...order, secondsLeft: left(order.secondsLeft) };
    if (order.secondsLeft === 0) {
      earned = order.pays;
      events.push({ type: "rushOrderDone", lineId: order.lineId, pays: order.pays });
      order = null;
    }
  }
  const help = { stuckSeconds: state.help.stuckSeconds + dtSeconds, pauseSeconds: left(state.help.pauseSeconds), order };

  const { restSeconds, boostSeconds, sale } = state.turbo;
  // The meter fills only in the part of the step after the rest.
  const awakeSeconds = Math.max(0, dtSeconds - restSeconds);
  const meter = charged(
    state,
    {
      ...state.turbo,
      restSeconds: left(restSeconds),
      boostSeconds: left(boostSeconds),
      sale: sale?.started ? (left(sale.secondsLeft) > 0 ? { ...sale, secondsLeft: left(sale.secondsLeft) } : null) : sale,
    },
    awakeSeconds * content.turbo.chargePerSecond + (taps * awakeSeconds) / dtSeconds,
    content,
  );
  return {
    state: {
      ...state,
      help,
      turbo: meter.turbo,
      rngState: meter.rngState,
      defense: visited(state.defense, dtSeconds, content),
      daily: visitedToday(state.daily, dtSeconds, content),
    },
    earned,
    events: [...events, ...meter.events],
  };
}

/** Play counts towards a real visit: once it has lasted defense.visitSeconds, the absence is over (defense.ts, user decision 2026-12-15). */
function visited(defense: DefenseState, dtSeconds: number, content: Content): DefenseState {
  const { absence } = defense;
  if (absence === null) return defense;
  const visitSeconds = absence.visitSeconds + dtSeconds;
  return { ...defense, absence: visitSeconds >= content.defense.visitSeconds ? null : { ...absence, visitSeconds } };
}

/** The same visit rule for the day (daily.ts): a day and its streak day start only on a real visit, and visit gifts come only on one. */
function visitedToday(daily: DailyState, dtSeconds: number, content: Content): DailyState {
  if (daily.visitSeconds === null) return daily;
  const visitSeconds = daily.visitSeconds + dtSeconds;
  return { ...daily, visitSeconds: visitSeconds >= content.defense.visitSeconds ? null : visitSeconds };
}

/**
 * Fills the Turbo meter at once (a daily reward), and draws its cards. Nothing happens before its era, while it rests, or when it is full:
 * `filled` says whether it did.
 */
export function fillTurbo(state: GameState, content: Content): { state: GameState; filled: boolean; events: GameEvent[] } {
  const { turbo, rngState, events } = charged(state, state.turbo, content.turbo.tapsToFill - state.turbo.charge, content);
  if (turbo === state.turbo) return { state, filled: false, events: [] };
  return { state: { ...state, turbo, rngState }, filled: true, events };
}

/** An accepted tap: fills the meter, and moves a rush order on this vehicle forward (the next tick pays it). */
export function tapPlayTime(state: GameState, lineId: LineId, content: Content): { state: GameState; events: GameEvent[] } {
  const { turbo, rngState, events } = charged(state, state.turbo, 1, content);
  const { order } = state.help;
  const help =
    order?.lineId === lineId ? { ...state.help, order: { ...order, secondsLeft: Math.max(0, order.secondsLeft - content.help.orderTapSeconds) } } : state.help;
  return { state: { ...state, turbo, rngState, help }, events };
}

export function restWhileAway(state: GameState, awaySeconds: number): GameState {
  if (state.turbo.restSeconds === 0) return state;
  return { ...state, turbo: { ...state.turbo, restSeconds: Math.max(0, state.turbo.restSeconds - awaySeconds) } };
}
