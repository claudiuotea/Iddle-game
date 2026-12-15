/**
 * What the main screen says, from the view (docs/ui/garage-screen.md, docs/ui/era-change.md §2, §5.1, §7). Pure, so it is
 * unit-tested; the components in ui/ only draw it.
 */
import { CONTENT } from "../content";
import type { HelpView } from "../core/help";
import type { GarageView, LineView } from "../core/view";
import { formatCount, formatMoney, formatRate, formatTime } from "./format";
import { saleMark } from "./turboTexts";

/** "Galaxy", and in its repeated runs "Galaxy 2", "Galaxy 3", … */
export function eraTitle(name: string, run: number): string {
  return run > 1 ? `${name} ${run}` : name;
}

export interface IncomeTexts {
  /** Lines with a mechanic: "+$45.6/s". */
  auto: string | null;
  /** Lines without one, while the player keeps them running: "by hand +$2.5/s". */
  hand: string | null;
  /** Before the first repair of an era: what to do. */
  hint: string | null;
}

export function incomeTexts(view: Pick<GarageView, "incomePerSecond" | "handIncomePerSecond" | "lines">): IncomeTexts {
  const auto = view.incomePerSecond > 0 ? `+${formatRate(view.incomePerSecond)}` : null;
  const started = view.lines.some((l) => l.repairing || l.repairsCompleted > 0);
  if (auto === null && !started) return { auto, hand: null, hint: "Tap a vehicle to earn!" };
  const hand = view.handIncomePerSecond > 0 ? `by hand +${formatRate(view.handIncomePerSecond)}` : null;
  return { auto, hand, hint: null };
}

export interface EraButtonTexts {
  name: string;
  /** Number of Blueprints; null before the first era change. */
  count: string | null;
  /** A button that opens "Your journey"; before the last Garage line is unlocked only the name. */
  active: boolean;
}

export function eraButtonTexts(view: Pick<GarageView, "era" | "blueprints" | "lines">): EraButtonTexts {
  const { era, blueprints, lines } = view;
  return {
    name: eraTitle(era.name, era.run).toUpperCase(),
    count: blueprints > 0 ? formatCount(blueprints) : null,
    active: era.index > 0 || blueprints > 0 || lines.every((l) => l.status !== "locked"),
  };
}

/** The second line of the level button. `bonus`: the purchase reaches bonus levels that multiply the line's income by this. */
export function levelGainText(line: LineView): { text: string; bonus: number | null } {
  // Without a mechanic a line earns per repair; "/s" would be a promise only a constant tapper gets.
  if (line.status !== "automated") return { text: `+${formatMoney(line.payGain, "down", true)} / repair`, bonus: null };
  const text = `+${formatRate(line.incomeGain)}`;
  const reachesBonus = line.nextMilestone !== null && line.level + line.levelCount >= line.nextMilestone.level;
  if (!reachesBonus) return { text, bonus: null };
  // Income grows with the level; what is left of the growth is the bonus.
  const growth = (line.incomePerSecond + line.incomeGain) / line.incomePerSecond;
  return { text, bonus: Math.round((growth * line.level) / (line.level + line.levelCount)) };
}

export interface GoalStripData {
  /** Unique id of the goal, to animate when it changes. */
  key: string;
  /** "Next: Unlock Motorbike", or "Unlock Motorbike!" when it can be paid. */
  label: string;
  /** Coins the player has: only fills the bar (not shown as a number; the HUD shows coins). */
  have: number;
  price: number;
  /** "~6m 10s"; null without income, and when it can be paid. */
  wait: string | null;
  affordable: boolean;
  /** Orange for things to buy, purple for the next era. */
  look: "goal" | "house" | "rocket";
  /** A line instead of the bar, while affordable. */
  call: string | null;
  /** Tapping the strip opens something: "›" shows it while affordable. */
  opensSheet: boolean;
  icon: "goal" | "house" | "rocket" | "piggy" | "rush";
  /** The Turbo sale lowers the price noticeably: the same rule as the mark on the buttons. */
  onSale: boolean;
  /** A rush order on offer: what it pays, with an ACCEPT button instead of the bar and the price. */
  offer: string | null;
}

/** Eras one flies to: the strip shows a rocket instead of a house. */
const SPACE_ERAS = ["orbit", "galaxy"];

const NO_HELP: HelpView = { kind: "none" };

/** What to save for, in a sentence: "Motorbike", "the Launch Pad", "the next Galaxy". */
function goalInSentence(goal: GarageView["goal"]): string {
  if (goal.kind !== "eraGoal") return goal.name;
  const [id, run] = goal.id.split(":");
  const era = CONTENT.eras.find((e) => e.id === id);
  if (!era) return goal.name;
  return Number(run) > 1 ? `the next ${era.name}` : era.phrase.the;
}

/** The strip: the goal, or help for a stuck player in its place (docs/ui/era-change.md §10). */
export function goalStripData(view: Pick<GarageView, "goal" | "coins">, help: HelpView = NO_HELP): GoalStripData {
  const g = view.goal;
  const what = g.kind === "unlockLine" ? `Unlock ${g.name}` : g.kind === "shopItem" ? `Buy ${g.name}` : g.name;
  const toSpace = SPACE_ERAS.includes(g.id.split(":")[0]!);
  const look = g.kind !== "eraGoal" ? "goal" : toSpace ? "rocket" : "house";
  const goal: GoalStripData = {
    key: `${g.kind}:${g.id}`,
    label: g.canBuy ? `${what}!` : `Next: ${what}`,
    have: view.coins,
    price: g.cost,
    wait: g.canBuy || g.etaSeconds === null ? null : `~${formatTime(g.etaSeconds)}`,
    affordable: g.canBuy,
    look,
    call: g.kind === "eraGoal" ? "Tap to see what you get" : null,
    opensSheet: g.kind !== "unlockLine",
    icon: look,
    onSale: saleMark(g.saleOff) !== null,
    offer: null,
  };
  if (g.canBuy || help.kind === "none") return goal;
  if (help.kind === "hint") {
    const name = goalInSentence(g);
    const minutes = Math.ceil(help.waitSeconds / 60);
    return { ...goal, label: help.waitSeconds < 60 ? `Almost there: ${name}!` : `Save ${minutes} min for ${name}!`, icon: "piggy" };
  }
  const order = { ...goal, label: `Rush order: ${help.lineName}`, look: "goal", icon: "rush", call: null, opensSheet: false, onSale: false } as const;
  if (help.kind === "offer") return { ...order, key: "rushOffer", wait: null, offer: `Pays ${formatMoney(help.pays, "down")}` };
  return {
    ...order,
    key: "rushOrder",
    // The bar runs to the end of the order; the number on the right is what it pays.
    have: (help.pays * (help.runSeconds - help.secondsLeft)) / help.runSeconds,
    price: help.pays,
    wait: `${Math.ceil(help.secondsLeft)} s`,
  };
}

/**
 * The places of the bottom bar's buttons after the Shop, in priority order (Raid, Turbo, Capsule, Log; user decision 2026-12-15): each shown
 * one takes the next free place (1, 2, …), so there are no gaps; hidden ones get null.
 */
export function navPlaces(shown: readonly boolean[]): (number | null)[] {
  let next = 1;
  return shown.map((s) => (s ? next++ : null));
}
