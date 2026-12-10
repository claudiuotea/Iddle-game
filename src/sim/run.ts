/**
 * Balance simulator entry point: `npm run sim`.
 *
 * M0: only proves the core logic runs headless in Node.
 * M3 adds simulated players; M9 the 90-day Monte Carlo runs and HTML report (GDD §14).
 */
import { createInitialState, tick } from "../core/state";

const DAY_SECONDS = 24 * 60 * 60;
const STEP_SECONDS = 60;

let state = createInitialState(42);
const start = performance.now();
for (let t = 0; t < DAY_SECONDS; t += STEP_SECONDS) {
  state = tick(state, STEP_SECONDS);
}
const ms = (performance.now() - start).toFixed(1);

console.log(`Simulated ${state.elapsedSeconds / 3600} h of game time in ${ms} ms.`);
console.log(`Coins: ${state.coins} (the economy is added in M1).`);
