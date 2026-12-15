/**
 * Named sound hooks (docs/ui/style-guide.md §9). The game is silent until M10: the UI calls the hooks so that
 * M10 only has to add the sound files here.
 */
export type SfxHook =
  | "sfx.tap"
  | "sfx.repairDone"
  | "sfx.coin"
  | "sfx.buy"
  | "sfx.nope"
  | "sfx.milestone"
  | "sfx.hire"
  | "sfx.unlock"
  | "sfx.sheetOpen"
  | "sfx.sheetClose"
  | "sfx.toggle"
  | "sfx.welcome"
  | "sfx.coinTick"
  | "sfx.depositFull"
  | "sfx.collect"
  | "sfx.capUp"
  | "sfx.warning"
  | "sfx.goalReady"
  | "sfx.van"
  | "sfx.eraStart"
  | "sfx.blueprint"
  | "sfx.hint"
  | "sfx.rushOrder"
  | "sfx.turboReady"
  | "sfx.turboCard"
  | "sfx.raidStart"
  | "sfx.safeOpen"
  | "sfx.alarm"
  | "sfx.raidLoot"
  | "sfx.restOver"
  | "sfx.shieldBlock"
  | "sfx.shieldGain"
  | "sfx.stolen"
  | "sfx.damage"
  | "sfx.fixed"
  | "sfx.revengeWin"
  | "sfx.giftOpen"
  | "sfx.claim"
  | "sfx.streakBack"
  | "sfx.stamp"
  | "sfx.missionDone"
  | "sfx.surprise"
  | "sfx.newDay";

const MIN_GAP_MS = 50;
const lastPlayed = new Map<SfxHook, number>();

/**
 * Plays a sound hook. `pitch` is in semitones (used by sfx.tap). The same hook plays at most
 * every 50 ms. `nowMs` is the scene clock.
 */
export function playSfx(hook: SfxHook, nowMs: number, _pitch = 0): void {
  const last = lastPlayed.get(hook);
  if (last !== undefined && nowMs - last < MIN_GAP_MS) return;
  lastPlayed.set(hook, nowMs);
  // M10: play the sound file for `hook` here.
}
