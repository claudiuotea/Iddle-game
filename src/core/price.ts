/**
 * Price rounding (GDD §4.2): a price is charged exactly as the screen shows it. Every price in the game
 * goes through roundPrice in one function: unlockCost, levelCost, mechanicCost, shopItemCost and
 * eraGoalCost (actions.ts), depositCapCost (deposit.ts).
 */

/** Float noise that must not push a price up (1230.0000000001 is 1,230). */
const NOISE = 1e-9;

/** Largest n for which 10 ** n is exact. */
const MAX_EXACT_POWER = 22;

/** The price the screen shows: whole dollars below 1,000, else 3 significant digits, always up. Non-finite stays as is. */
export function roundPrice(n: number): number {
  if (!Number.isFinite(n)) return n;
  const whole = Math.ceil(n - NOISE);
  if (whole < 1000) return whole === 0 ? 0 : whole; // never -0
  // n = digits × 10^exponent with 100 <= digits < 1000.
  let exponent = Math.floor(Math.log10(n)) - 2;
  // log10 can land just below or above a power of 10.
  if (n / 10 ** exponent >= 1000) exponent++;
  else if (n / 10 ** exponent < 100) exponent--;
  let digits = Math.ceil(n / 10 ** exponent - NOISE);
  if (digits >= 1000) {
    digits /= 10;
    exponent++;
  }
  // Powers of 10 are exact only up to 1e22. Above, let the number be read from its digits, as the content files are.
  return exponent <= MAX_EXACT_POWER ? digits * 10 ** exponent : Number(`${digits}e${exponent}`);
}
