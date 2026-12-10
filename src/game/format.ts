/**
 * Number and time formatting for the whole game (docs/ui/style-guide.md §7). Pure functions.
 */

const NAMED_SUFFIXES = ["", "K", "M", "B", "T"];

/** Suffix for 1000^tier: K, M, B, T, then aa, ab, … az, ba, … */
export function suffix(tier: number): string {
  if (tier < NAMED_SUFFIXES.length) return NAMED_SUFFIXES[tier]!;
  const i = tier - NAMED_SUFFIXES.length;
  return String.fromCharCode(97 + Math.floor(i / 26) % 26) + String.fromCharCode(97 + (i % 26));
}

export type Rounding = "down" | "up";

// Guards floor/ceil against binary noise such as 1.23 * 100 = 123.00000000000001.
const NOISE = 1e-9;

function roundTo(x: number, decimals: number, rounding: Rounding): number {
  const f = 10 ** decimals;
  return (rounding === "down" ? Math.floor(x * f + NOISE) : Math.ceil(x * f - NOISE)) / f;
}

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/**
 * Money: whole numbers below 1,000, then 3 significant digits with a suffix ("$1.23K", "$4.5M").
 * Amounts you have round down; prices (rounding "up") round up, so a price never looks affordable when it isn't.
 * `smallDecimals`: show one decimal below $10 when it isn't whole (pay per repair, rates).
 */
export function formatMoney(n: number, rounding: Rounding = "down", smallDecimals = false): string {
  if (!Number.isFinite(n)) return n > 0 ? "$∞" : "$0";
  if (n < 0) return "-" + formatMoney(-n, rounding === "down" ? "up" : "down", smallDecimals);
  if (smallDecimals && n < 10) {
    const v = roundTo(n, 1, rounding);
    if (v < 10) return "$" + trimZeros(v.toFixed(1));
  }
  const whole = roundTo(n, 0, rounding);
  if (whole < 1000) return "$" + whole;

  let tier = Math.max(1, Math.floor(Math.log10(n) / 3));
  let scaled = n / 1000 ** tier;
  if (scaled >= 1000) {
    // log10 can land just below a power of 1000.
    tier++;
    scaled /= 1000;
  }
  const decimals = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  const v = roundTo(scaled, decimals, rounding);
  if (v >= 1000) return "$1" + suffix(tier + 1);
  return "$" + trimZeros(v.toFixed(decimals)) + suffix(tier);
}

/** Counts (Blueprints): whole numbers below 1,000, then like money without the "$" ("1.23K"). Rounds down. */
export function formatCount(n: number): string {
  return formatMoney(n).slice(1);
}

/** An income bonus, given as a share (0.3 = +30%): "+30%" up to "+999%", then the multiplier: "×11.3". Rounds down. */
export function formatBonus(bonus: number): string {
  const percent = Math.floor(bonus * 100 + NOISE);
  if (percent < 1000) return `+${percent}%`;
  const times = 1 + percent / 100;
  // One decimal, so that one more era change (+25% or more) is always visible.
  return `×${times < 1000 ? Math.floor(times * 10 + NOISE) / 10 : formatCount(times)}`;
}

/** Income per second: "$1.5/s", "$45/s", "$1.23K/s" (rounds down). */
export function formatRate(perSecond: number): string {
  return formatMoney(perSecond, "down", true) + "/s";
}

/** Durations: "1.5 s", "45 s", "3m 20s", "2h 05m", "1d 4h". */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—";
  const s = Math.max(0, seconds);
  if (s < 10) return `${trimZeros((Math.ceil(s * 10 - NOISE) / 10).toFixed(1))} s`;
  const total = Math.ceil(s - NOISE);
  if (total < 60) return `${total} s`;
  if (total < 3600) return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s`;
  if (total < 86400) return `${Math.floor(total / 3600)}h ${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}m`;
  return `${Math.floor(total / 86400)}d ${Math.floor((total % 86400) / 3600)}h`;
}

/** A deposit cap or other whole-hour duration: "2h", "8h"; other durations as formatTime. */
export function formatHours(seconds: number): string {
  return Number.isInteger(seconds / 3600) && seconds > 0 ? `${seconds / 3600}h` : formatTime(seconds);
}

/**
 * Durations in whole minutes from 1 minute up (the return screen, deposit-and-return.md §11 #7):
 * "45 s" under a minute (as formatTime), then "45m", "2h 05m", "1d 4h". Minutes round down.
 */
export function formatTimeMinutes(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—";
  const s = Math.max(0, seconds);
  // formatTime rounds seconds up, so anything that would read "1m 00s" reads "1m" here.
  if (Math.ceil(s - NOISE) < 60) return formatTime(s);
  const minutes = Math.max(1, Math.floor(s / 60 + NOISE));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(minutes / (24 * 60))}d ${Math.floor((minutes % (24 * 60)) / 60)}h`;
}
