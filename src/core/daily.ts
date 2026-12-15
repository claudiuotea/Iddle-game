/**
 * The day, the streak and its win-back, milestones, day gifts and visit gifts (GDD §11, docs/milestones/M7.md §3). Core never reads a
 * clock: the game passes the local day in (localDay, with the time-zone offset from src/game/clock.ts).
 */
import { CONTENT, type Content } from "../content";
import type { DailyMission, DailyState, GameState } from "./state";

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const count = (v: number, max = Number.MAX_SAFE_INTEGER): number => clamp(Math.floor(v), 0, max);

/**
 * The daily state of a loaded save, fitted to the rules and the content (M7 §3.5). Counters are whole and within their limits, game-time
 * stamps never ahead of game time. Perks are only milestone days with a perk, at most the best streak, without repeats; the count is at most
 * the best. A win-back only for the stored day. Missions with unknown or repeated ids are dropped, at most missionsPerDay, their progress
 * within [0, target] (an edited progress = target counts as done and pays nothing: the bonus for all of them counts as paid). A state the
 * game can reach comes out unchanged.
 */
export function normalizeDaily(state: GameState, content: Content = CONTENT): DailyState {
  const daily = state.daily;
  const { streak: rules, missionsPerDay, missions: pool, gifts } = content.daily;
  const stamp = (t: number | null) => (t === null ? null : Math.min(state.elapsedSeconds, t));
  const day = daily.day === null ? null : count(daily.day);

  const best = count(daily.streak.best);
  const perkDays = new Set(rules.milestones.filter((m) => m.perk !== null && m.day <= best).map((m) => m.day));
  const perks = [...new Set(daily.streak.perks)].filter((d) => perkDays.has(d)).sort((a, b) => a - b);
  const { winBack } = daily.streak;
  const winBackCount = winBack === null ? 0 : Math.min(count(winBack.count), best);

  const ids = new Set<string>();
  const missions: DailyMission[] = [];
  for (const m of daily.missions) {
    const def = pool.find((d) => d.id === m.id);
    if (day === null || def === undefined || ids.has(m.id) || missions.length >= missionsPerDay) continue;
    ids.add(m.id);
    missions.push({ id: m.id, progress: count(m.progress, def.target) });
  }
  const allDone = missions.length === missionsPerDay && missions.every((m) => m.progress >= pool.find((d) => d.id === m.id)!.target);

  return {
    day,
    daysPlayed: count(daily.daysPlayed),
    lastStreakSeconds: stamp(daily.lastStreakSeconds),
    giftClaimed: day !== null && daily.giftClaimed,
    missions,
    allDonePaid: allDone || (missions.length > 0 && daily.allDonePaid),
    visitGifts: count(daily.visitGifts, gifts.perDay),
    lastGiftSeconds: stamp(daily.lastGiftSeconds),
    visitSeconds: daily.visitSeconds === null || !(daily.visitSeconds < content.defense.visitSeconds) ? null : Math.max(0, daily.visitSeconds),
    streak: {
      count: Math.min(count(daily.streak.count), best),
      best,
      perks,
      winBack: winBack === null || day === null || winBack.day !== day || winBackCount < 1 ? null : { count: winBackCount, day },
    },
  };
}
