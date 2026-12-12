/**
 * Visible help for a player who makes no progress (docs/milestones/M4b.md §3.2): first a hint, then a rush order. The same
 * rules for everyone. An offer isn't stored: it follows from the state, and accepting it fixes the pay.
 */
import { CONTENT, type Content, type LineId } from "../content";
import { eraGoalCost, fail, type ActionResult } from "./actions";
import { withoutBoosts } from "./modifiers";
import { playIncomePerSecond } from "./production";
import { currentEra, type GameState } from "./state";
import { getGoal } from "./view";

export type HelpView =
  | { kind: "none" }
  /** "Save 2 min for Motorbike!" */
  | { kind: "hint"; waitSeconds: number }
  | { kind: "offer"; lineId: LineId; lineName: string; pays: number }
  | { kind: "running"; lineId: LineId; lineName: string; pays: number; secondsLeft: number; runSeconds: number };

/** What help there is right now. A goal that can be bought always comes first (an accepted order still runs and pays). */
export function getHelp(state: GameState, content: Content = CONTENT): HelpView {
  const goal = getGoal(state, content);
  if (goal.canBuy) return { kind: "none" };
  const { stuckSeconds, pauseSeconds, order } = state.help;
  const rules = content.help;
  const { lines } = currentEra(state, content);
  if (order) {
    const lineName = lines.find((l) => l.id === order.lineId)!.name;
    return { kind: "running", ...order, lineName, runSeconds: rules.orderRunSeconds };
  }
  if (stuckSeconds >= rules.orderAfterSeconds && pauseSeconds === 0) {
    // The newest vehicle: the first line is always unlocked.
    const line = lines.filter((l) => (state.lines[l.id]?.level ?? 0) >= 1).at(-1)!;
    const income = playIncomePerSecond(withoutBoosts(state), content);
    const pays = Math.min(income * rules.orderPaySeconds, eraGoalCost(state, content) * rules.orderMaxGoalShare);
    return { kind: "offer", lineId: line.id, lineName: line.name, pays };
  }
  const hintAfter = state.eraIndex === 0 ? rules.firstEraHintSeconds : rules.hintSeconds;
  if (stuckSeconds >= hintAfter && goal.etaSeconds !== null && goal.etaSeconds <= rules.hintMaxWaitSeconds) {
    return { kind: "hint", waitSeconds: goal.etaSeconds };
  }
  return { kind: "none" };
}

/** Accepts the offered rush order. It pays what the offer showed, once, after orderRunSeconds of play. */
export function acceptRushOrder(state: GameState, content: Content = CONTENT): ActionResult {
  const offer = getHelp(state, content);
  if (offer.kind !== "offer") return fail("noOffer");
  const { lineId, pays } = offer;
  const { orderRunSeconds, orderPauseSeconds } = content.help;
  return {
    ok: true,
    state: { ...state, help: { ...state.help, pauseSeconds: orderPauseSeconds, order: { lineId, pays, secondsLeft: orderRunSeconds } } },
    events: [{ type: "rushOrderAccepted", lineId, pays }],
  };
}
