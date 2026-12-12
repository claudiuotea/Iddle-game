/** What the capsule's button and sheet say (docs/milestones/M5c.md §2). Pure, so it is unit-tested. */
import type { CapsuleView } from "../core/capsule";
import { formatMoney, formatTime } from "./format";

export interface CapsuleButtonTexts {
  kind: "home" | "flying" | "back";
  label: string;
}

/** null before the capsule's era: nothing is drawn. */
export function capsuleButtonTexts({ open, flight }: CapsuleView): CapsuleButtonTexts | null {
  if (!open) return null;
  if (flight === null) return { kind: "home", label: "CAPSULE" };
  return flight.landed ? { kind: "back", label: "BACK!" } : { kind: "flying", label: formatTime(flight.secondsLeft) };
}

export interface CapsuleSheetTexts {
  kind: CapsuleButtonTexts["kind"];
  subtitle: string;
  /** The flights to choose from; empty while one is away. */
  flights: { hours: number; title: string; pays: string }[];
  /** While flying: the time left and how far it is (0..1). */
  status: string;
  progress: number;
  /** While away: what it brings. */
  reward: string;
  hint: string;
}

export function capsuleSheetTexts({ flights, flight }: CapsuleView): CapsuleSheetTexts {
  if (flight === null) {
    return {
      kind: "home",
      subtitle: "Send it away. It comes back with money!",
      flights: flights.map(({ hours, pays }) => ({ hours, title: `${hours} hours`, pays: `+${formatMoney(pays, "down")}` })),
      status: "",
      progress: 0,
      reward: "",
      hint: "It flies on while you're away, and waits for you.",
    };
  }
  const { landed, pays, secondsLeft, flightSeconds } = flight;
  const money = formatMoney(pays, "down");
  return {
    kind: landed ? "back" : "flying",
    subtitle: landed ? "It's back!" : "It's on its way.",
    flights: [],
    status: landed ? "Safe landing!" : `Back in ${formatTime(secondsLeft)}`,
    progress: 1 - secondsLeft / flightSeconds,
    reward: landed ? `COLLECT ${money}` : `Brings ${money}`,
    hint: landed ? "Then you can send it away again." : "You can close the game. It waits for you after landing.",
  };
}
