/**
 * Balance sanity check: `npm run sim` (docs/milestones/M1.md §3.9).
 *
 * A scripted player taps 5 times per second on the first line that is repairing or idle and, once
 * per second, buys the cheapest affordable thing (unlock, level, mechanic or Shop item). It plays
 * 60 game minutes in 0.2 s steps and prints when things happened. Deterministic: same output every run.
 * This is not the M3 simulator (player types, event jumping).
 */
import { CONTENT } from "../content";
import {
  buyLevels,
  buyShopItem,
  findShopItem,
  hireMechanic,
  levelCost,
  nextLockedLineId,
  shopItemLineLocked,
  tapLine,
  unlockLine,
  type ActionResult,
} from "../core/actions";
import { incomePerSecond, tick } from "../core/production";
import { createInitialState, currentEra, type GameState } from "../core/state";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
const money = (n: number) => `$${compact.format(n)}`;

const STEP_SECONDS = 0.2;
const RUN_SECONDS = 60 * 60;
const TAPS_PER_SECOND = 5;
const REPORT_COINS_AT_SECONDS = 20 * 60;

interface Option {
  label: string;
  cost: number;
  buy: (s: GameState) => ActionResult;
}

/** Everything the player could buy right now, affordable or not. */
function options(s: GameState): Option[] {
  const era = currentEra(s);
  const result: Option[] = [];
  const next = nextLockedLineId(s);
  if (next !== null) {
    const def = era.lines.find((l) => l.id === next)!;
    result.push({ label: `unlock ${def.name}`, cost: def.unlockCost, buy: (st) => unlockLine(st, next) });
  }
  for (const def of era.lines) {
    const line = s.lines[def.id]!;
    if (line.level < 1) continue;
    result.push({ label: `level ${def.name}`, cost: levelCost(s, def.id, 1), buy: (st) => buyLevels(st, def.id, 1) });
    if (!line.hasMechanic && line.level >= CONTENT.lines.mechanicLevel) {
      result.push({ label: `mechanic ${def.name}`, cost: def.mechanicCost, buy: (st) => hireMechanic(st, def.id) });
    }
  }
  for (const item of era.shop) {
    if (s.shopOwned.includes(item.id) || shopItemLineLocked(s, item)) continue;
    result.push({ label: `shop ${item.name}`, cost: item.cost, buy: (st) => buyShopItem(st, item.id) });
  }
  return result;
}

const events: { t: number; what: string }[] = [];
const note = (t: number, what: string) => events.push({ t, what });

let s = createInitialState(42);
let coinsAt20Min = -1;
let earnedAt20Min = 0;
const stepsPerSecond = Math.round(1 / STEP_SECONDS);
const tapEverySteps = stepsPerSecond / TAPS_PER_SECOND;
const totalSteps = Math.round(RUN_SECONDS / STEP_SECONDS);
let levelBuys = 0;
const start = performance.now();

for (let step = 0; step < totalSteps; step++) {
  if (step % tapEverySteps === 0) {
    const target = currentEra(s).lines.find((l) => (s.lines[l.id]?.level ?? 0) >= 1 && (!s.lines[l.id]!.hasMechanic));
    const tapId = target?.id ?? currentEra(s).lines[0]!.id;
    const r = tapLine(s, tapId);
    if (r.ok) s = r.state;
  }
  if (step % stepsPerSecond === 0) {
    // Buy the cheapest affordable thing (one purchase per second).
    const pick = options(s)
      .filter((o) => o.cost <= s.coins)
      .sort((a, b) => a.cost - b.cost)[0];
    const r = pick?.buy(s);
    if (pick && r?.ok) {
      s = r.state;
      if (pick.label.startsWith("level")) levelBuys++;
      else note(s.elapsedSeconds, pick.label);
    }
  }
  s = tick(s, STEP_SECONDS);
  if (coinsAt20Min < 0 && s.elapsedSeconds >= REPORT_COINS_AT_SECONDS - 1e-9) {
    coinsAt20Min = s.coins;
    earnedAt20Min = s.stats.coinsEarnedThisRun;
  }
}
const ms = performance.now() - start;

const clock = (t: number) => {
  const m = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

console.log("M1 scripted player: taps 5/s on the first manual line, buys the cheapest affordable thing each second.\n");
for (const e of events) console.log(`  ${clock(e.t)}  ${e.what}`);
const firstMechanic = events.find((e) => e.what.startsWith("mechanic"));
const notOwned = currentEra(s).shop.filter((i) => !s.shopOwned.includes(i.id)).map((i) => findShopItem(s, i.id)!.name);
console.log("");
console.log(`First mechanic:       ${firstMechanic ? clock(firstMechanic.t) : "never"}`);
console.log(`At 20 min:            coins ${money(coinsAt20Min)}, earned ${money(earnedAt20Min)}`);
console.log(`After 60 min:         coins ${money(s.coins)}, earned ${money(s.stats.coinsEarnedThisRun)}, income ${money(incomePerSecond(s))}/s`);
console.log(`Levels:               ${currentEra(s).lines.map((l) => `${l.name} ${s.lines[l.id]!.level}`).join(", ")} (${levelBuys} level buys)`);
console.log(`Shop items not owned: ${notOwned.length === 0 ? "none" : notOwned.join(", ")}`);
console.log(`Taps accepted:        ${s.stats.totalTaps}`);
// Timing goes to stderr so stdout stays identical between runs.
console.error(`(simulated ${RUN_SECONDS / 60} game minutes in ${ms.toFixed(0)} ms)`);
