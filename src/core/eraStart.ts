/**
 * Starting a simulated player, a test game (game/testSaves.ts) or a save file for testers at the beginning of a later era
 * (docs/milestones/M4a.md §5.2, §5.3). The state is made by the game's own startEra.
 */
import type { Content } from "../content";
import { depositCapOpen } from "./deposit";
import { previewEraChange } from "./eraChange";
import { createInitialState, startEra, type GameState } from "./state";

export interface EraStart {
  /** Id of the era. */
  era: string;
  blueprints: number;
  coins: number;
}

/** A typical player brings this many Blueprints per finished era, and as many again. */
const BLUEPRINTS_PER_ERA = 5;

export function eraIndexOf(eraId: string, content: Content): number {
  const index = content.eras.findIndex((e) => e.id === eraId);
  if (index < 0) throw new Error(`unknown era "${eraId}" (known: ${content.eras.map((e) => e.id).join(", ")})`);
  return index;
}

/** What a typical player brings into an era: the Blueprints of the eras before it, and all the money that can move along. */
export function typicalStart(eraId: string, content: Content, blueprints?: number): EraStart {
  const index = eraIndexOf(eraId, content);
  if (index === 0) return { era: eraId, blueprints: blueprints ?? 0, coins: 0 };
  const before = startEra(createInitialState(0, content), { eraIndex: index - 1, lastEraRuns: 0, blueprints: 0, coins: 0 }, content);
  return { era: eraId, blueprints: blueprints ?? BLUEPRINTS_PER_ERA * (index + 1), coins: previewEraChange(before, content).carryLimit };
}

/** The first moment of an era. The player owns the deposit levels that could be bought in the eras before it. No wall-clock stamp yet. */
export function startState(seed: number, { era, blueprints, coins }: EraStart, content: Content): GameState {
  const eraIndex = eraIndexOf(era, content);
  const state = startEra(createInitialState(seed, content), { eraIndex, lastEraRuns: 0, blueprints, coins }, content);
  if (eraIndex === 0) return state;
  const { capLevels } = content.deposit;
  let capLevel = 0;
  while (capLevel + 1 < capLevels.length && depositCapOpen({ eraIndex: eraIndex - 1 }, capLevel + 1, content)) capLevel++;
  return { ...state, deposit: { ...state.deposit, capLevel } };
}
