/**
 * Game state and the main time step.
 *
 * Rules for everything in src/core/:
 * - no Phaser, DOM or browser APIs (the simulator runs this code in Node);
 * - no Math.random() or Date.now(): randomness comes from an Rng, time is passed in;
 * - the state is plain JSON data, so it can be saved, loaded and copied.
 *
 * M0 only contains the skeleton. Vehicle lines, mechanics, the shop etc. come in M1.
 */

/** Bump when the save format changes, and add a migration in the save loader. */
export const SAVE_VERSION = 1;

export interface GameState {
  saveVersion: number;
  /** Seed state of the game's Rng. */
  rngState: number;
  coins: number;
  /** Total seconds of game time simulated so far. */
  elapsedSeconds: number;
}

export function createInitialState(seed: number): GameState {
  return {
    saveVersion: SAVE_VERSION,
    rngState: seed >>> 0,
    coins: 0,
    elapsedSeconds: 0,
  };
}

/** Advances the game by dtSeconds. Returns a new state; the input is not changed. */
export function tick(state: GameState, dtSeconds: number): GameState {
  if (!Number.isFinite(dtSeconds) || dtSeconds < 0) {
    throw new RangeError(`dtSeconds must be a finite number >= 0, got ${dtSeconds}`);
  }
  return {
    ...state,
    elapsedSeconds: state.elapsedSeconds + dtSeconds,
  };
}
