/** Text and JSON output of the simulator. No clock and no randomness: the same results give the same text. */
import type { AgreementRow } from "./compare";
import type { DailySummary } from "./daily";
import type { EraRow, ProblemCheck, RepeatRow, RunRow } from "./eras";
import type { EraMetrics, PlayerExample, Quantiles, RunMetrics, Summary, TimelineEntry } from "./metrics";
import type { TargetResult, Unit } from "./targets";

const MINUTE = 60;
const HOUR = 3600;
const DAY = 24 * HOUR;

/** "4:05", "3:20:07", "2d 04:10", "never". */
export function clock(seconds: number): string {
  if (!Number.isFinite(seconds)) return "never";
  const s = Math.round(seconds);
  const two = (n: number) => String(n).padStart(2, "0");
  if (s >= DAY) return `${Math.floor(s / DAY)}d ${two(Math.floor((s % DAY) / HOUR))}:${two(Math.floor((s % HOUR) / MINUTE))}`;
  if (s >= HOUR) return `${Math.floor(s / HOUR)}:${two(Math.floor((s % HOUR) / MINUTE))}:${two(s % MINUTE)}`;
  return `${Math.floor(s / MINUTE)}:${two(s % MINUTE)}`;
}

const percent = (share: number): string => (Number.isFinite(share) ? `${(share * 100).toFixed(1)}%` : "never");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
/** From here on the named suffixes end: "$4.40e41". */
const LARGE_MONEY = 1e15;
function money(n: number): string {
  if (!Number.isFinite(n)) return "-";
  return n < LARGE_MONEY ? `$${compact.format(n)}` : `$${n.toExponential(2).replace("+", "")}`;
}
const count = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2));

type Format = (n: number) => string;
const spread = (q: Quantiles, f: Format): string => `${f(q.p10)} / ${f(q.median)} / ${f(q.p90)}`;
const fullSpread = (q: Quantiles, f: Format): string => [q.p1, q.p10, q.median, q.p90, q.p99].map(f).join(" / ");

/** Aligned columns; the first one left, the rest right (or all left with `left`). */
function table(rows: string[][], left = false): string {
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  return rows
    .map((r) => "  " + r.map((cell, i) => (i === 0 || left ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!))).join("  ").trimEnd())
    .join("\n");
}

// ---------- Who loses interest? ----------

export function crowdTable(summaries: Summary[]): string {
  const times = (q: Quantiles) => [q.p1, q.p10, q.median, q.p90, q.p99].map(clock);
  const header = ["Player type", "players", "too fast", "too slow", "unfinished"];
  const rows = summaries.map((s) => [s.name, String(s.players), percent(s.tooFast), percent(s.tooSlow), percent(s.unfinished)]);
  const goalHeader = ["fastest 1%", "10%", "median", "slowest 10%", "1%"];
  return [
    "WHO LOSES INTEREST? (an unfinished player also counts as too slow; the mix judges each player by their own type)",
    table([
      [...header, "stall: median", "p90", "p99"],
      ...rows.map((r, i) => [...r, ...[summaries[i]!.longestStall.median, summaries[i]!.longestStall.p90, summaries[i]!.longestStall.p99].map(clock)]),
    ]),
    "",
    "Time to the goal",
    table([["Active time (game open)", ...goalHeader], ...summaries.map((s) => [s.name, ...times(s.goalActive)])]),
    "",
    table([["Elapsed time (with time away)", ...goalHeader], ...summaries.map((s) => [s.name, ...times(s.goalElapsed)])]),
  ].join("\n");
}

// ---------- Details ----------

function timelineText(timeline: TimelineEntry[]): string {
  return table(
    [["  active", "elapsed", "visit", "waited", "what"], ...timeline.map((e) => [`  ${clock(e.active)}`, clock(e.elapsed), String(e.visit), clock(e.waited), e.what])],
    true,
  );
}

function exampleText(title: string, e: PlayerExample): string {
  return `  ${title}: player ${e.player} (seed ${e.seed}), goal after ${clock(e.goalActive)} active, ${clock(e.goalElapsed)} elapsed\n${timelineText(e.timeline)}`;
}

/** Details of one crowd. Three values are p10 / median / p90, five are p1 / p10 / median / p90 / p99. */
export function detailsText(s: Summary): string {
  const r = s.returns;
  return [
    `DETAILS: ${s.name} (${s.players} players; times are active time; p10 / median / p90, or p1 / p10 / median / p90 / p99)`,
    table(
      [
        ["Goal", fullSpread(s.goalActive, clock)],
        ["Longest stall", fullSpread(s.longestStall, clock)],
        ["Longest time with nothing affordable", spread(s.longestBroke, clock)],
        ["First purchase", spread(s.firstPurchase, clock)],
        ["First mechanic", `${spread(s.firstMechanic, clock)}   in the first visit: ${percent(s.mechanicInFirstVisit)}`],
        ["Visits until the goal", `${spread(s.visits, count)}   without a meaningful purchase: ${percent(s.emptyVisits)}`],
        ["Shop items owned", spread(s.shopItems, count)],
        ["Final levels", Object.entries(s.levels).map(([line, q]) => `${line} ${spread(q, count)}`).join("   ")],
        ["Income from speed-up taps", spread(s.tapShare, percent)],
        ["Income from the deposit", spread(s.depositShare, percent)],
        [
          "Returns",
          `${count(r.perPlayer)} per player, ${money(r.collected)} collected per return, ` +
            `${percent(r.shareLost)} lost time to the cap, ${clock(r.lostSeconds)} of fill time lost per return`,
        ],
        ["Deposit cap at the end", s.capHours.map((c) => `${c.hours} h ${percent(c.share)}`).join(", ")],
        ["Analytics events per player", Object.entries(s.analytics).map(([name, n]) => `${name} ${count(n)}`).join(", ")],
      ],
      true,
    ),
    "",
    "  Where stalls happen: what players waited for longest",
    table(
      [["  what", "players", "waited (p10 / median / p90)"], ...s.stallsBefore.map((x) => [`  ${x.what}`, percent(x.share), spread(x.seconds, clock)])],
      true,
    ),
    "",
    "  Purchases",
    table([["  what", "players", "when (p10 / median / p90)"], ...s.purchases.map((p) => [`  ${p.what}`, percent(p.share), spread(p.active, clock)])], true),
    "",
    "  Estimated income per second",
    table(
      [["  after", "still playing", "p10 / median / p90"], ...s.income.map((i) => [`  ${clock(i.activeSeconds)}`, String(i.players), spread(i.perSecond, money)])],
      true,
    ),
    "",
    exampleText("Fastest", s.fastest),
    "",
    exampleText("Slowest", s.slowest),
  ].join("\n");
}

/** Time, money and levels of one player in one era. */
function playedEraText(era: EraMetrics): string[] {
  return [
    era.finished
      ? `  Goal after ${clock(era.goalActive!)} active, ${clock(era.goalElapsed!)} elapsed, in visit ${era.visits}`
      : `  Goal not reached after ${clock(era.active)} active, ${clock(era.elapsed)} elapsed, ${era.visits} visits`,
    `  Longest stall ${clock(era.longestStall.seconds)} before: ${era.longestStall.before}. Longest time with nothing affordable ${clock(era.longestBroke)}`,
    `  Earned ${money(era.earned)} (taps ${percent(era.tapEarned / era.earned)}, deposit ${percent(era.depositEarned / era.earned)}), spent ${money(era.spent)}, coins ${money(era.coins)}`,
    `  Levels ${Object.entries(era.levels).map(([l, n]) => `${l} ${n}`).join(", ")}; ${era.shopItems} shop items; deposit cap ${era.capHours} h`,
  ];
}

/** One player: the totals of the run, and the timeline of every era (--player). */
export function playerText(name: string, player: number, run: RunMetrics, nameOfEra: (id: string) => string): string {
  const t = run.total;
  const header = `PLAYER ${run.preset}:${player} (${name}, seed ${run.seed})`;
  const whole = `  Whole run: ${clock(t.activeSeconds)} active, ${clock(t.elapsedSeconds)} elapsed, ${t.visits} visits, ${t.purchases} purchases, ${t.taps} taps`;
  if (run.eras.length === 1) return [header, ...playedEraText(run.eras[0]!), whole, "", timelineText(run.eras[0]!.timeline)].join("\n");
  const eras = run.eras.flatMap((era) => [
    "",
    `${nameOfEra(era.era).toUpperCase()} (from ${clock(era.start.elapsed)} elapsed, with ${money(era.start.coins)})`,
    ...playedEraText(era),
    ...(era.finished ? [`  Era change: ${count(era.blueprints)} Blueprints for ${era.earnedPerGoal.toFixed(2)} times the goal, ${money(era.carried)} moved along`] : []),
    "",
    timelineText(era.timeline),
  ]);
  const repeats = run.repeats.map((r, i) => [
    `  run ${i + 2}${r.finished ? "" : " (not finished)"}`, clock(r.elapsed), clock(r.active), String(r.visits), String(r.visits - r.visitsWithPurchase), String(r.blueprints),
  ]);
  return [
    header,
    `${whole}, ${t.blueprints} Blueprints, highest money ${money(t.highestCoins)}`,
    ...eras,
    ...(repeats.length > 0 ? ["", "REPEATED RUNS OF THE LAST ERA", table([["  run", "elapsed", "active", "visits", "without a purchase", "Blueprints"], ...repeats])] : []),
  ].join("\n");
}

// ---------- Several eras ----------

const days = (seconds: number): string => {
  if (!Number.isFinite(seconds)) return "never";
  return seconds < DAY ? `${(seconds / HOUR).toFixed(1)} h` : `${(seconds / DAY).toFixed(1)} d`;
};

/** One table per era: lengths, visits and what the era change gives. Three values are p10 / median / p90. */
export function eraTables(rows: EraRow[], nameOfEra: (id: string) => string): string {
  const header = ["Player type", "players", "finished", "length (elapsed)", "active, median", "visits", "empty visits", "in a row, p99", "no mechanic in visit 1", "money / goal", "Blueprints"];
  const eras = [...new Set(rows.map((r) => r.era))];
  return eras
    .map((era) => {
      const lines = rows
        .filter((r) => r.era === era)
        .map((r) => [
          r.who, String(r.players), percent(r.finished), spread(r.elapsed, days), clock(r.active.median), spread(r.visits, count), percent(r.emptyVisits),
          count(r.emptyInARow.p99), percent(r.noMechanicInFirstVisit), r.earnedPerGoal.median.toFixed(1), count(r.blueprints.median),
        ]);
      return `${nameOfEra(era).toUpperCase()} (p10 / median / p90; empty = without a meaningful purchase)\n${table([header, ...lines])}`;
    })
    .join("\n\n");
}

export function repeatTable(rows: RepeatRow[], eraName: string): string {
  const header = ["Player type", "players", "runs finished", "length of run 2", "all runs", "last run", "visits", "empty visits", "in a row, p99", "Blueprints per run"];
  return `${eraName.toUpperCase()} 2 AND LATER (p10 / median / p90)\n${table([
    header,
    ...rows.map((r) => [
      r.who, String(r.players), spread(r.runsPerPlayer, count), days(r.elapsed.first.median), spread(r.elapsed.all, days), days(r.elapsed.last.median),
      spread(r.visits, count), percent(r.emptyVisits), count(r.emptyInARow.p99), spread(r.blueprintsPerRun, count),
    ]),
  ])}`;
}

export function runTable(rows: RunRow[], lastEraName: string): string {
  return `WHOLE RUN (p10 / median / p90)\n${table([
    ["Player type", "players", `first ${lastEraName} finished`, "Blueprints at the end", "highest money of any player", "rush orders", "share of income", "Turbo cards", "share of income", "raids", "alarms", "share of income", "capsule: share of income"],
    ...rows.map((r) => [r.who, String(r.players), spread(r.allErasDone, days), spread(r.blueprints, count), money(r.highestCoins), spread(r.orders, count), percent(r.ordersShare), spread(r.cards, count), percent(r.cardsShare), spread(r.raids, count), percent(r.alarmShare), percent(r.raidsShare), percent(r.capsuleShare)]),
  ])}`;
}

/** The daily systems per player type (M7 §3.11): what they give, missions, streaks, win-backs and shields. */
export function dailyTable(rows: DailySummary[], missions: { id: string; drawn: number; finished: number }[]): string {
  const milestoneDays = [...new Set(rows.flatMap((r) => r.milestones.map((m) => m.day)))].sort((a, b) => a - b);
  const reached = (r: DailySummary, day: number) => {
    const m = r.milestones.find((x) => x.day === day);
    return m === undefined ? "-" : `${percent(m.share)} d${m.gameDay.median.toFixed(0)}`;
  };
  return [
    "DAILY (p10 / median / p90; per player unless said; milestones: share who reach it, median game day)",
    table([
      ["Player type", "players", "days played", "share of income", "missions / day", "all 3 done", "best streak", "breaks", "win-backs offered", "won", "shields gained", "wasted"],
      ...rows.map((r) => [
        r.name, String(r.players), spread(r.days, count), spread(r.incomeShare, percent), r.missionsPerDay.toFixed(2), percent(r.allDoneDays), spread(r.bestStreak, count),
        r.breaks.toFixed(2), r.winBacksOffered.toFixed(2), r.winBacksWon.toFixed(2), r.shieldsGained.toFixed(1), r.shieldsWasted.toFixed(1),
      ]),
    ]),
    "",
    ...(milestoneDays.length > 0
      ? [table([["Streak milestones", ...milestoneDays.map((d) => `day ${d}`)], ...rows.map((r) => [r.name, ...milestoneDays.map((d) => reached(r, d))])]), ""]
      : []),
    "Missions (all players): drawn, and the share finished",
    table([["mission", "drawn", "finished"], ...missions.map((m) => [m.id, String(m.drawn), percent(m.finished)])]),
  ].join("\n");
}

/** The worst value of each check, and every one that blocks. */
export function problemTable(checks: ProblemCheck[]): string {
  const format = (c: ProblemCheck, n: number) => (c.unit === "percent" ? percent(n) : c.unit === "money" ? money(n) : String(n));
  const row = (c: ProblemCheck) => [c.blocks ? "BLOCKS" : "ok", c.id, c.title, format(c, c.value), `limit ${format(c, c.limit)}`, c.era === "" ? c.who : `${c.who}, ${c.era}`];
  const worst = new Map<string, ProblemCheck>();
  for (const c of checks) {
    const key = `${c.id} ${c.title}`;
    const known = worst.get(key);
    if (!c.blocks && (known === undefined || c.value > known.value)) worst.set(key, c);
  }
  const blocking = checks.filter((c) => c.blocks);
  const shown = [...blocking, ...[...worst.values()].filter((c) => !blocking.some((b) => b.id === c.id && b.title === c.title))].sort((a, b) => a.id.localeCompare(b.id));
  return [
    `SERIOUS PROBLEMS (docs/milestones/M4a.md §7): ${blocking.length === 0 ? "none" : `${blocking.length} found`}`,
    table([["", "", "check", "worst", "", "where"], ...shown.map(row)], true),
  ].join("\n");
}

// ---------- Targets ----------

function unitFormat(unit: Unit): Format {
  if (unit === "time") return clock;
  if (unit === "percent") return percent;
  return (n) => (Number.isFinite(n) ? `${n.toFixed(2)}x` : "never");
}

function allowed(r: TargetResult): string {
  const f = unitFormat(r.unit);
  if (r.min !== undefined && r.max !== undefined) return `${f(r.min)} to ${f(r.max)}`;
  return r.min !== undefined ? `at least ${f(r.min)}` : `at most ${f(r.max!)}`;
}

export function targetTable(results: TargetResult[]): string {
  const section = (kind: TargetResult["kind"]) =>
    results.filter((r) => r.kind === kind).map((r) => [r.status, r.id, r.title, r.who, r.label, unitFormat(r.unit)(r.value), allowed(r)]);
  const header = ["", "", "target", "player", "measured", "value", "allowed"];
  const rules = section("rule");
  const guidelines = section("guideline");
  const missed = rules.filter((r) => r[0] === "MISS").length;
  const outside = guidelines.filter((r) => r[0] === "OUTSIDE").length;
  const lines = table([header, ...rules, ...guidelines], true).split("\n");
  return [
    `RULES (must pass): ${missed} of ${rules.length} missed`,
    ...lines.slice(0, 1 + rules.length),
    "",
    `GUIDELINES (expected ranges): ${outside} of ${guidelines.length} outside`,
    ...lines.slice(1 + rules.length),
  ].join("\n");
}

// ---------- Fast against exact ----------

export function agreementTable(name: string, rows: AgreementRow[]): string {
  const value = (r: AgreementRow, n: number) => (r.unit === "time" ? (Number.isFinite(n) ? `${clock(n)} (${n.toFixed(1)} s)` : "never") : percent(n));
  const difference = (r: AgreementRow, n: number) => (r.differenceUnit === "players" ? String(n) : r.differenceUnit === "points" ? `${(n * 100).toFixed(2)} pt` : `${(n * 100).toFixed(2)}%`);
  return [
    `FAST AGAINST EXACT: ${name}`,
    table(
      [
        ["", "value", "exact", "fast", "difference", "allowed"],
        ...rows.map((r) => [r.ok ? "ok" : "FAIL", r.label, value(r, r.exact), value(r, r.fast), difference(r, r.difference), difference(r, r.limit)]),
      ],
      true,
    ),
  ].join("\n");
}

/** JSON with 2-space indentation; "never" (Infinity) becomes null. */
export function toJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => (typeof v === "number" && !Number.isFinite(v) ? null : v), 2) + "\n";
}
