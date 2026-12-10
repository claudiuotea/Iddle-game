/**
 * Balance sanity check: `npm run sim` (docs/milestones/M1.md §3.9, M2.md §3.11).
 *
 * A scripted player taps 5 times per second on the first line that is repairing or idle and, once
 * per second, buys the cheapest affordable thing (unlock, level, mechanic, Shop item or deposit cap).
 * It plays 60 minutes in 0.2 s steps and prints when things happened. After 20 minutes of play it
 * leaves for 3 h, comes back, collects the deposit and buys the next cap if it can; after 10 more
 * minutes it leaves for 8 h, comes back and collects. Time away uses a fake wall clock (no real clock).
 * Every game event goes through toAnalytics into a RecordingAnalytics.
 * Deterministic: same output every run. This is not the M3 simulator (player types, event jumping).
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
import { RecordingAnalytics, toAnalytics } from "../core/analytics";
import { buyDepositCap, collectDeposit } from "../core/deposit";
import type { GameEvent } from "../core/events";
import { noteWallClock, returnFromAway } from "../core/offline";
import { incomePerSecond, tickWithEvents } from "../core/production";
import { createInitialState, currentEra, type GameState } from "../core/state";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
const money = (n: number) => `$${compact.format(n)}`;

const STEP_SECONDS = 0.2;
const RUN_SECONDS = 60 * 60;
const TAPS_PER_SECOND = 5;
const REPORT_COINS_AT_SECONDS = 20 * 60;
/** Fake wall clock start (ms since the epoch); the simulator never reads the real clock. */
const WALL_START_MS = 1_700_000_000_000;
/** Absences: after this many seconds of play, leave for awaySeconds. */
const ABSENCES = [
  { afterPlaySeconds: 20 * 60, awaySeconds: 3 * 3600 },
  { afterPlaySeconds: 30 * 60, awaySeconds: 8 * 3600 },
];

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
  const nextCap = CONTENT.deposit.capLevels[s.deposit.capLevel + 1];
  if (nextCap) result.push({ label: `deposit cap ${nextCap.hours}h`, cost: nextCap.cost, buy: (st) => buyDepositCap(st) });
  return result;
}

const events: { t: number; what: string }[] = [];
const note = (t: number, what: string) => events.push({ t, what });
const analytics = new RecordingAnalytics();

let s = createInitialState(42);
let wallMs = WALL_START_MS;
/** Applies a step's game events: analytics sees every one. */
const track = (gameEvents: GameEvent[]) => {
  for (const e of toAnalytics(gameEvents, s)) analytics.track(e);
};
/** Applies an action if it succeeds; returns whether it did. */
const act = (r: ActionResult): boolean => {
  if (!r.ok) return false;
  s = r.state;
  track(r.events);
  return true;
};

const first = returnFromAway(s, wallMs);
s = first.state;
track(first.events);

let coinsAt20Min = -1;
let earnedAt20Min = 0;
const stepsPerSecond = Math.round(1 / STEP_SECONDS);
const tapEverySteps = stepsPerSecond / TAPS_PER_SECOND;
const totalSteps = Math.round(RUN_SECONDS / STEP_SECONDS);
let levelBuys = 0;
const returns: string[] = [];
const start = performance.now();

for (let step = 0; step < totalSteps; step++) {
  const absence = ABSENCES.find((a) => Math.round(a.afterPlaySeconds / STEP_SECONDS) === step);
  if (absence) {
    s = noteWallClock(s, wallMs);
    wallMs += absence.awaySeconds * 1000;
    const back = returnFromAway(s, wallMs);
    s = back.state;
    track(back.events);
    const r = back.report;
    const deposit = s.deposit.amount;
    act(collectDeposit(s));
    const capBought = act(buyDepositCap(s));
    returns.push(
      `away ${absence.awaySeconds / 3600}h: credited ${r.creditedSeconds / 3600}h, deposit ${money(deposit)} collected` +
        (capBought ? `, bought deposit cap ${CONTENT.deposit.capLevels[s.deposit.capLevel]!.hours}h` : ""),
    );
    note(s.elapsedSeconds, `back after ${absence.awaySeconds / 3600}h, collected ${money(deposit)}`);
  }
  if (step % tapEverySteps === 0) {
    const target = currentEra(s).lines.find((l) => (s.lines[l.id]?.level ?? 0) >= 1 && (!s.lines[l.id]!.hasMechanic));
    const tapId = target?.id ?? currentEra(s).lines[0]!.id;
    act(tapLine(s, tapId));
  }
  if (step % stepsPerSecond === 0) {
    // Buy the cheapest affordable thing (one purchase per second).
    const pick = options(s)
      .filter((o) => o.cost <= s.coins)
      .sort((a, b) => a.cost - b.cost)[0];
    if (pick && act(pick.buy(s))) {
      if (pick.label.startsWith("level")) levelBuys++;
      else note(s.elapsedSeconds, pick.label);
    }
  }
  const ticked = tickWithEvents(s, STEP_SECONDS);
  s = ticked.state;
  track(ticked.events);
  wallMs += STEP_SECONDS * 1000;
  if (coinsAt20Min < 0 && (step + 1) * STEP_SECONDS >= REPORT_COINS_AT_SECONDS - 1e-9) {
    coinsAt20Min = s.coins;
    earnedAt20Min = s.stats.coinsEarnedThisRun;
  }
}
const ms = performance.now() - start;

const clock = (t: number) => {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = Math.floor(t % 60);
  return `${String(h).padStart(2)}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

const counts = new Map<string, number>();
for (const e of analytics.events) counts.set(e.name, (counts.get(e.name) ?? 0) + 1);

console.log("M2 scripted player: taps 5/s on the first manual line, buys the cheapest affordable thing each second,");
console.log("leaves for 3 h after 20 min of play and for 8 h after 30 min, collecting the deposit each time.");
console.log("Times are game time (h:mm:ss), which includes time away.\n");
for (const e of events) console.log(`  ${clock(e.t)}  ${e.what}`);
const firstMechanic = events.find((e) => e.what.startsWith("mechanic"));
const notOwned = currentEra(s).shop.filter((i) => !s.shopOwned.includes(i.id)).map((i) => findShopItem(s, i.id)!.name);
console.log("");
console.log(`First mechanic:       ${firstMechanic ? clock(firstMechanic.t).trim() : "never"}`);
console.log(`At 20 min of play:    coins ${money(coinsAt20Min)}, earned ${money(earnedAt20Min)}`);
console.log(`After 60 min of play: coins ${money(s.coins)}, earned ${money(s.stats.coinsEarnedThisRun)}, income ${money(incomePerSecond(s))}/s`);
console.log(`Levels:               ${currentEra(s).lines.map((l) => `${l.name} ${s.lines[l.id]!.level}`).join(", ")} (${levelBuys} level buys)`);
console.log(`Shop items not owned: ${notOwned.length === 0 ? "none" : notOwned.join(", ")}`);
console.log(`Deposit cap:          ${CONTENT.deposit.capLevels[s.deposit.capLevel]!.hours}h`);
console.log(`Taps accepted:        ${s.stats.totalTaps}`);
console.log("Returns:");
for (const r of returns) console.log(`  ${r}`);
console.log("Analytics events:");
for (const [name, n] of [...counts].sort(([a], [b]) => a.localeCompare(b))) console.log(`  ${name.padEnd(22)}${n}`);
// Timing goes to stderr so stdout stays identical between runs.
console.error(`(simulated ${RUN_SECONDS / 60} minutes of play in ${ms.toFixed(0)} ms)`);
