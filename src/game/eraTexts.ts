/**
 * The words and numbers of the era change (docs/ui/era-change.md §3, §5.2, §6): moving screen, welcome title, "Your
 * journey", locked deposit levels. Every amount comes from core (previewEraChange, the view); here they only become
 * sentences. Pure, so it is unit-tested.
 */
import { CONTENT } from "../content";
import { depositCapOpen } from "../core/deposit";
import type { EraChangePreview, EraRef } from "../core/eraChange";
import type { GarageView } from "../core/view";
import { formatBonus, formatCount, formatMoney, formatTime } from "./format";
import { eraTitle } from "./screenTexts";

const era = (ref: Pick<EraRef, "index">) => CONTENT.eras[ref.index]!;
const titleOf = (ref: EraRef): string => eraTitle(era(ref).name, ref.run);

/** "1 Blueprint", "6 Blueprints". */
export const blueprintsText = (n: number): string => `${formatCount(n)} ${n === 1 ? "Blueprint" : "Blueprints"}`;

const jumpsText = (run: number): string => (run === 2 ? "1 jump" : `${formatCount(run - 1)} jumps`);

// ---------- Moving screen ----------

export interface MoveTexts {
  /** The next run of the same era (Galaxy 2, 3, …): a shorter screen. */
  repeat: boolean;
  /** "GALAXY 2 → GALAXY 3" on the shorter screen. */
  route: string;
  /** What is new in the era; null when it is the same era again. */
  news: string | null;
  blueprints: string;
  bonus: string;
  /** Would waiting give more? null while the goal can't be paid yet. */
  wait: string | null;
  /** "This jump: all income ×1.25", for repeated runs. */
  jump: string | null;
  money: string;
  moneyNote: string;
  staysHeader: string;
  /** The move can't be undone, said in a friendly way. */
  fresh: string;
  confirm: string;
  price: string;
  /** What is still missing for the price; null when it can be paid. */
  missing: string | null;
}

/** `capHours`: the deposit the player owns, so that it isn't announced as new. */
export function moveTexts(p: EraChangePreview, capHours = 0): MoveTexts {
  const repeat = p.from.id === p.to.id;
  const atMost = p.maxBlueprints !== null && p.blueprints >= p.maxBlueprints;
  const open = !p.canChange && !atMost; // the number can still grow until the goal is paid
  const before = p.bonusBefore > 0 ? `${formatBonus(p.bonusBefore)} → ` : "";
  const after = formatBonus(p.bonusAfter);
  return {
    repeat,
    route: `${titleOf(p.from)} → ${titleOf(p.to)}`.toUpperCase(),
    news: repeat ? null : newsText(p.to, capHours),
    blueprints: `+${blueprintsText(p.blueprints)}${open ? " or more" : ""}`,
    bonus: open && before === "" ? `At least ${after} income, forever` : `All income ${before}${open ? "at least " : ""}${after}, forever`,
    wait: p.canChange ? waitText(p, atMost) : null,
    jump: repeat && p.canChange ? jumpText(p.incomeFactor) : null,
    ...moneyTexts(p),
    staysHeader: `STAYS ${era(p.from).phrase.in.toUpperCase()}`,
    fresh: repeat ? `You start fresh in the next ${era(p.to).name}!` : "You won't come back here. You start fresh with new vehicles!",
    confirm: repeat ? "JUMP!" : "GET MOVING!",
    price: formatMoney(p.cost, "up"),
    missing: p.canChange ? null : `You need ${formatMoney(p.missingCoins, "up")} more${p.etaSeconds === null ? "" : ` (about ${formatTime(p.etaSeconds)})`}`,
  };
}

/** The raids, the capsule, defending and the deposit level that open there; the last era has nothing new. Never "raiders" in a happy preview. */
function newsText(to: EraRef, capHours: number): string | null {
  const level = CONTENT.deposit.capLevels.find((l) => l.era === to.id);
  if (!level) return "The last stop. Or is it?";
  const news = [to.id === CONTENT.raids.era ? "raids" : null, to.id === CONTENT.capsule.era ? "the capsule" : null, to.id === CONTENT.defense.era ? "shields and revenge" : null, level.hours > capHours ? `deposit up to ${level.hours}h` : null].filter((n) => n !== null);
  return news.length > 0 ? `New here: ${news.join(", ")}` : null;
}

function waitText(p: EraChangePreview, atMost: boolean): string {
  if (atMost) return `All ${era(p.from).name} Blueprints earned. Time to go!`;
  if (p.nextBlueprintSeconds === null) return "Earn more for another Blueprint. Or go now!";
  // At least 1 s: "in about 0 s" would read like a mistake.
  return `Next Blueprint in about ${formatTime(Math.max(1, p.nextBlueprintSeconds))}. Or go now!`;
}

/** The money that moves along. Never the word "lose". */
function moneyTexts(p: EraChangePreview): { money: string; moneyNote: string } {
  const limit = formatMoney(p.carryLimit, "down");
  const room = `The van has room for ${limit}`;
  if (!p.canChange) return { money: `Up to ${limit}`, moneyNote: room };
  const money = formatMoney(p.carried, "down");
  const left = formatMoney(p.leftover, "down");
  if (left === "$0") return { money, moneyNote: room };
  if (p.carried < p.leftover && left !== money) return { money, moneyNote: `After paying: ${money} of ${left} fits in the van` };
  return { money, moneyNote: `All of it fits in the van (limit ${limit})` };
}

/** What one jump does to the income: "×1.25", and for small steps "+0.7%" (never "×1"). Rounds down. */
function jumpText(times: number): string | null {
  const floor = (n: number, perUnit: number): number => Math.floor(n * perUnit + 1e-9) / perUnit;
  if (times >= 1.1) return `This jump: all income ×${floor(times, 100)}`;
  const percent = floor((times - 1) * 100, 10);
  return percent > 0 ? `This jump: all income +${percent}%` : null;
}

// ---------- Arriving ----------

export interface WelcomeTexts {
  small: string;
  big: string;
  under: string;
}

export function welcomeTexts(to: EraRef): WelcomeTexts {
  const again = to.run > 1;
  const article = !again && era(to).phrase.the.startsWith("the ");
  return {
    small: article ? "WELCOME TO THE" : "WELCOME TO",
    big: titleOf(to).toUpperCase(),
    under: again ? jumpsText(to.run) : `Era ${to.index + 1} of ${CONTENT.eras.length}`,
  };
}

/** The stamp on the blueprint sheet: "+30% income, forever", later "+30% → +70% income, forever". */
export function stampText(bonusBefore: number, bonusAfter: number): string {
  return `${bonusBefore > 0 ? `${formatBonus(bonusBefore)} → ` : ""}${formatBonus(bonusAfter)} income, forever`;
}

// ---------- "Your journey" ----------

export interface JourneyTexts {
  subtitle: string;
  blueprints: string;
  bonus: string;
  each: string;
  nodes: { name: string; mark: string; state: "done" | "now" | "later" }[];
}

export function journeyTexts(view: Pick<GarageView, "era" | "blueprints" | "incomeBonus">): JourneyTexts {
  const { index, name, run, count } = view.era;
  const none = view.blueprints === 0;
  return {
    subtitle: run > 1 ? `${eraTitle(name, run)} · ${jumpsText(run)}` : `Era ${index + 1} of ${count} · ${name}`,
    blueprints: none ? "No Blueprints yet" : blueprintsText(view.blueprints),
    bonus: none ? "The first move brings some." : `${formatBonus(view.incomeBonus)} income, forever`,
    each: `Each Blueprint: ${formatBonus(CONTENT.prestige.incomePerBlueprint)} to all income, forever`,
    nodes: CONTENT.eras.map((e, i) => ({
      name: e.name,
      // The last one never ends.
      mark: i < index ? "✓" : i === CONTENT.eras.length - 1 ? "∞" : String(i + 1),
      state: i < index ? "done" : i === index ? "now" : "later",
    })),
  };
}

// ---------- Deposit levels of later eras ----------

/** Per deposit level above the owned ones: the era that opens it, or null when it is open (or owned). */
export function depositLocks(eraIndex: number, capLevel: number): ({ name: string; in: string; the: string } | null)[] {
  return CONTENT.deposit.capLevels.map((level, i) => {
    if (i <= capLevel || depositCapOpen({ eraIndex }, i)) return null;
    const opensIn = CONTENT.eras.find((e) => e.id === level.era)!;
    return { name: opensIn.name, ...opensIn.phrase };
  });
}
