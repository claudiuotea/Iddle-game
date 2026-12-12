/**
 * Messages about something that just happened: most are seen once (docs/milestones/M4a.md §5.5), the landing of the capsule at
 * every flight. They hang on a moment between two states, so nothing about them is saved. Pure.
 */
import { CONTENT } from "../content";
import { nextLockedLineId } from "../core/actions";
import { currentEra, type GameState } from "../core/state";

/** 1aa, the first amount with the new letters (format.ts): K, M, B and T are the four steps before it. */
const FIRST_LETTERS = 1000 ** 5;

/** Messages for what happened between two states of the same run. `seesCapsule`: its sheet is open and shows the landing itself. */
export function oneTimeMessages(before: GameState, after: GameState, seesCapsule = false): string[] {
  if (before.eraIndex !== after.eraIndex) return [];
  const messages: string[] = [];
  const next = CONTENT.eras[1];
  if (after.eraIndex === 0 && next && nextLockedLineId(before) !== null && nextLockedLineId(after) === null) {
    messages.push(`Next: ${next.phrase.the}! Tap ${currentEra(after).name.toUpperCase()} to see it.`);
  }
  const second = currentEra(after).lines[1];
  if (currentEra(after).id === CONTENT.raids.era && second && nextLockedLineId(before) === second.id && nextLockedLineId(after) !== second.id) {
    messages.push("New: raids! Tap RAID and open someone's safes.");
  }
  if (currentEra(after).id === CONTENT.capsule.era && second && nextLockedLineId(before) === second.id && nextLockedLineId(after) !== second.id) {
    messages.push("New: the capsule! Tap CAPSULE to send it away for money.");
  }
  if (!seesCapsule && before.capsule !== null && before.capsule.secondsLeft > 0 && after.capsule?.secondsLeft === 0) messages.push("Your capsule is back! Tap it to collect.");
  const lettersEra = CONTENT.eras.findIndex((e) => e.goal.cost >= FIRST_LETTERS);
  const passed = before.stats.coinsEarnedThisRun < FIRST_LETTERS && after.stats.coinsEarnedThisRun >= FIRST_LETTERS;
  if (after.eraIndex === lettersEra && passed) messages.push("New letters! After T comes aa: 1,000T = 1aa");
  return messages;
}
