/**
 * Helpers for the core unit tests (no game rules here).
 */
import type { ActionResult } from "./actions";
import type { GameState } from "./state";

/** Unwraps a successful action, failing the test with the reason otherwise. */
export function ok(result: ActionResult): GameState {
  if (!result.ok) throw new Error(`action failed: ${result.reason}`);
  return result.state;
}

/** Deep-freezes a value so a test fails if a function mutates its input. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** Returns a copy of the state with some line fields replaced. */
export function withLineFields(state: GameState, lineId: string, fields: Partial<GameState["lines"][string]>): GameState {
  return { ...state, lines: { ...state.lines, [lineId]: { ...state.lines[lineId]!, ...fields } } };
}
