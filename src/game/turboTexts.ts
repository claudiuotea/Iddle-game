/** What the Turbo meter, its cards and the row of running effects say (docs/ui/era-change.md §11). Pure, so it is unit-tested. */
import type { TurboCard, TurboView } from "../core/turbo";
import { formatMoney } from "./format";

/** A countdown: "1:42", "0:05". Rounds up, so it never shows 0:00 while it runs. */
export function formatClock(seconds: number): string {
  const total = Math.ceil(Math.max(0, seconds) - 1e-6);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** "−10%", or null if a price isn't (noticeably) lowered. Near the end of a sale's limit it lowers a price by less than its share. */
export function saleMark(off: number): string | null {
  const percent = Math.round(off * 100);
  return percent >= 1 ? `−${percent}%` : null;
}

export interface TurboButtonTexts {
  kind: "filling" | "full" | "resting";
  /** How far the ring is filled, 0..1. */
  fill: number;
  label: string;
  /** Said at a tap; null: the tap opens the cards. */
  message: string | null;
}

/** null before the Turbo's era: nothing is drawn. */
export function turboButtonTexts(t: TurboView): TurboButtonTexts | null {
  if (!t.open) return null;
  if (t.full) return { kind: "full", fill: 1, label: "READY!", message: null };
  if (t.restSeconds > 0) {
    const minutes = Math.ceil(t.restSeconds / 60);
    return {
      kind: "resting",
      fill: 1 - t.restSeconds / t.restLength,
      label: `${minutes}m`,
      message: `The Turbo needs a rest: ${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
    };
  }
  return { kind: "filling", fill: t.charge / t.needed, label: "TURBO", message: `Tap vehicles to fill the Turbo: ${Math.floor(t.charge)}/${t.needed}` };
}

export interface TurboCardTexts {
  card: TurboCard;
  title: string;
  value: string;
  /** Two short lines at the bottom. */
  note: string;
  available: boolean;
}

const minutesOrSeconds = (seconds: number): string => (seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`);

/** The cards on offer. */
export function turboCardTexts(t: TurboView): TurboCardTexts[] {
  const all = allCardTexts(t);
  return t.cards.map((card) => all[card]);
}

function allCardTexts(t: TurboView): Record<TurboCard, TurboCardTexts> {
  const share = saleMark(t.sale.share)!;
  return {
    boost: {
      card: "boost",
      title: `Income ×${t.boost.multiplier}`,
      value: `for ${minutesOrSeconds(t.boost.seconds)}`,
      note: t.boostSecondsLeft > 0 ? "Adds to the time\nstill running" : "Pauses while\nyou're away",
      available: true,
    },
    bag: { card: "bag", title: "Coin bag", value: `+${formatMoney(t.bag.amount, "down")}`, note: "Right now", available: true },
    sale: t.sale.available
      ? {
          card: "sale",
          title: `Sale ${share}`,
          value: `for ${minutesOrSeconds(t.sale.seconds)}`,
          note: `From your first buy.\nSaves up to ${formatMoney(t.sale.maxSaving, "down")}`,
          available: true,
        }
      : { card: "sale", title: `Sale ${share}`, value: t.activeSale ? "Already on" : "Not now", note: t.activeSale ? "One at a time" : "Nothing left to\nbuy with it", available: false },
    energy: { card: "energy", title: "Energy", value: `+${t.energy.amount}`, note: t.energy.available ? "For your raids" : "No more fits", available: t.energy.available },
  };
}

export interface EffectChip {
  key: "boost" | "sale";
  text: string;
  /** Seconds until it ends; null while it waits for the first purchase. */
  secondsLeft: number | null;
}

/** What is active now, for the row above the cards. */
export function effectChips(t: TurboView): EffectChip[] {
  const chips: EffectChip[] = [];
  if (t.boostSecondsLeft > 0) {
    chips.push({ key: "boost", text: `×${t.boost.multiplier} INCOME  ${formatClock(t.boostSecondsLeft)}`, secondsLeft: t.boostSecondsLeft });
  }
  if (t.activeSale) {
    const { started, secondsLeft } = t.activeSale;
    chips.push({ key: "sale", text: `SALE ${saleMark(t.sale.share)}${started ? `  ${formatClock(secondsLeft)}` : ""}`, secondsLeft: started ? secondsLeft : null });
  }
  return chips;
}
