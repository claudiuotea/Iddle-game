/**
 * Where the game gets the real-world time (wall clock) that core's offline rules use.
 *
 * Today this is the device clock, which a player can change (see docs/STATUS.md "Known issues":
 * the clock-rollback trick). When the game gets a server, add a server-backed clock here
 * (with a fallback for no internet) and switch `wallClock` to it; nothing else has to change.
 */
export interface WallClock {
  /** Milliseconds since 1970-01-01 UTC (like Date.now()). */
  now(): number;
  /**
   * The player's time zone now: minutes ahead of UTC (UTC+2 is 120). The daily rules use the local calendar day (core/daily.ts localDay).
   * A clock without it counts in UTC (test clocks).
   */
  utcOffsetMinutes?(): number;
}

export const deviceClock: WallClock = {
  now: () => Date.now(),
  // getTimezoneOffset is UTC minus local time, in minutes.
  utcOffsetMinutes: () => -new Date().getTimezoneOffset(),
};

/** The clock the game uses. */
export const wallClock: WallClock = deviceClock;
