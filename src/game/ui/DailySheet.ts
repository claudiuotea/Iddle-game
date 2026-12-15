/**
 * The Daily sheet (docs/ui/daily.md §5): two tabs. Today: the streak line, the day's gift cards (or the win-back card), the visit gifts and
 * the missions with GO. Streak: the count, the milestone road, the next milestone and the perks owned. The page is drawn again when what it
 * shows changes. Placeholder art until M10.
 */
import * as Phaser from "phaser";
import type { PaidReward } from "../../core/daily";
import type { DailyView, MissionView } from "../../core/dailyView";
import { CONTENT } from "../../content";
import {
  NO_PERKS_YET,
  dayGiftItems,
  missionGo,
  missionProgress,
  newDayIn,
  perkText,
  perkTileTexts,
  rewardItems,
  rewardLine,
  roadLabel,
  streakLine,
  surpriseChip,
  surpriseInfo,
  tomorrowToast,
  visitGiftLine,
  winBackCard,
  type MissionGo,
  type RewardItem,
} from "../dailyTexts";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { drawFlame, drawRewardIcon } from "./dailyArt";
import { COLOR, CSS, FONT, MEANING, W, addText, fitWidth, getLook } from "./theme";

const TOP = 264;
const TAB = { w: 272, h: 80, y: 16, xs: [16, 304] };
const CARD = { w: 216, h: 144, y: 184, xs: [16, 252, 488] };
const ROW = { x: 16, w: 688, h: 128, y: 520, gap: 16 };
const GO = { x: 488, y: 16, w: 184, h: 96 };
const ROAD = { y: 440, x0: 88, x1: 632, node: 72 };
const CREAM = { fill: COLOR.card, edge: COLOR.cardDim };
const GO_COLORS: Record<MissionGo, number> = {
  raid: MEANING.danger.fill,
  cards: MEANING.buy.fill,
  shop: MEANING.coin.fill,
  taps: MEANING.goal.fill,
  deposit: MEANING.coin.edge,
  turbo: MEANING.turbo.fill,
  capsule: MEANING.era.fill,
};

export type DailyTab = "today" | "streak";

export interface DailySheetParts {
  onClaim(from: { x: number; y: number }): void;
  onGo(mission: MissionView): void;
  toast(message: string): void;
  onClose(): void;
}

export class DailySheet {
  private readonly sheet: BottomSheet;
  private readonly page: Phaser.GameObjects.Container;
  private readonly tabs: { root: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; badge: Phaser.GameObjects.Graphics }[];
  private tab: DailyTab = "today";
  private key = "";
  private view: DailyView | null = null;
  private seconds = 0;
  /** The surprise won today, if the game saw it (the header chip shows it). */
  private prize: PaidReward | null = null;
  /** A perk came that the Streak tab hasn't shown yet: its `!`. */
  private newPerk = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly parts: DailySheetParts,
  ) {
    this.sheet = new BottomSheet(scene, TOP, "", () => parts.onClose());
    this.page = scene.add.container(0, 0);
    this.tabs = (["today", "streak"] as const).map((id, i) => {
      const root = scene.add.container(TAB.xs[i]!, TAB.y);
      const bg = scene.add.graphics();
      const label = addText(scene, TAB.w / 2, TAB.h / 2, id === "today" ? "TODAY" : "STREAK", FONT.button, CSS.textDark).setOrigin(0.5);
      const badge = scene.add.graphics().setVisible(false);
      badge.fillStyle(MEANING.buy.fill, 1);
      badge.fillCircle(TAB.w - 16, 8, 16);
      badge.lineStyle(3, COLOR.outline, 1);
      badge.strokeCircle(TAB.w - 16, 8, 16);
      const zone = scene.add.zone(0, 0, TAB.w, TAB.h).setOrigin(0).setInteractive();
      zone.on("pointerup", () => this.showTab(id));
      root.add([bg, label, badge, zone]);
      return { root, bg, label, badge };
    });
    this.sheet.content.add([this.page, ...this.tabs.map((t) => t.root)]);
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  /** Opens on Today, or on Streak once after a new perk. */
  show(view: DailyView, secondsToMidnight: number): void {
    if (this.isOpen) return;
    this.tab = this.newPerk ? "streak" : "today";
    this.key = "";
    this.sheet.show();
    this.update(view, secondsToMidnight);
  }

  close(): void {
    this.sheet.close();
  }

  /** A perk was reached: the Streak tab's `!`, and the sheet opens there next time. */
  perkReached(): void {
    this.newPerk = true;
  }

  /** The surprise of today (null on a new day). */
  setPrize(prize: PaidReward | null): void {
    this.prize = prize;
  }

  update(view: DailyView, secondsToMidnight: number): void {
    this.view = view;
    this.seconds = secondsToMidnight;
    if (!this.isOpen) return;
    const key = JSON.stringify([this.tab, view, Math.floor(secondsToMidnight / 60), this.prize, this.newPerk]);
    if (key === this.key) return;
    this.key = key;
    this.page.removeAll(true);
    this.tabs.forEach((t, i) => {
      const active = (i === 0) === (this.tab === "today");
      t.bg.clear();
      t.bg.fillStyle(active ? COLOR.card : getLook().panel, 1);
      t.bg.fillRoundedRect(0, 0, TAB.w, TAB.h, 20);
      t.bg.lineStyle(active ? 4 : 3, COLOR.outline, 1);
      t.bg.strokeRoundedRect(0, 0, TAB.w, TAB.h, 20);
      t.label.setColor(active ? CSS.textDark : CSS.lightMuted);
      t.badge.setVisible(i === 1 && this.newPerk);
    });
    if (this.tab === "today") this.drawToday(view, secondsToMidnight);
    else this.drawStreak(view);
  }

  private showTab(tab: DailyTab): void {
    if (tab === "streak") this.newPerk = false;
    this.tab = tab;
    if (this.view !== null) this.update(this.view, this.seconds);
  }

  // ---------- Today ----------

  private drawToday(view: DailyView, secondsToMidnight: number): void {
    const s = this.scene;
    const p = this.page;
    const winBack = view.streak.winBack;
    const g = s.add.graphics();
    drawFlame(g, 40, 144, 40, winBack === null);
    p.add(g);
    const line = addText(s, 72, 144, streakLine(view.streak), FONT.body, CSS.textDark).setOrigin(0, 0.5);
    fitWidth(line, 400);
    p.add(line);
    p.add(addText(s, W - 24, 144, newDayIn(secondsToMidnight), FONT.small, CSS.textMuted).setOrigin(1, 0.5));

    if (winBack !== null) {
      this.winBack(view);
      this.todayCard(view, CARD.xs[2]!);
    } else {
      this.todayCard(view, CARD.xs[0]!);
      this.tomorrowCard(view);
      this.milestoneCard(view);
    }
    this.visitGifts(view);
    this.missions(view);
  }

  private card(x: number, y: number, w: number, h: number, edge: number, edgeWidth = 4): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(x, y, w, h, 20);
    g.lineStyle(edgeWidth, edge, 1);
    g.strokeRoundedRect(x, y, w, h, 20);
    this.page.add(g);
    return g;
  }

  private tapArea(x: number, y: number, w: number, h: number, onTap: () => void): void {
    const zone = this.scene.add.zone(x, y, w, h).setOrigin(0).setInteractive();
    zone.on("pointerup", onTap);
    this.page.add(zone);
  }

  private icons(items: RewardItem[], x: number, y: number, size: number): void {
    const g = this.scene.add.graphics();
    items.slice(0, 3).forEach((item, i) => drawRewardIcon(g, item.icon, x + i * (size + 8) + size / 2, y, size));
    this.page.add(g);
  }

  private todayCard(view: DailyView, x: number): void {
    const s = this.scene;
    const { y, w, h } = CARD;
    const ready = view.dayGift.ready;
    this.card(x, y, w, h, ready ? MEANING.buy.fill : COLOR.outline, ready ? 6 : 4).setAlpha(ready ? 1 : 0.8);
    this.page.add(addText(s, x + 16, y + 12, "TODAY", FONT.small, CSS.textMuted));
    this.icons(dayGiftItems(view.dayGift), x + 16, y + 68, 40);
    if (ready) {
      const bar = s.add.graphics();
      bar.fillStyle(MEANING.buy.fill, 1);
      bar.fillRoundedRect(x + 16, y + h - 60, w - 32, 48, 16);
      bar.lineStyle(3, COLOR.outline, 1);
      bar.strokeRoundedRect(x + 16, y + h - 60, w - 32, 48, 16);
      this.page.add([bar, addText(s, x + w / 2, y + h - 36, "CLAIM", FONT.button, CSS.white, true).setOrigin(0.5)]);
      this.tapArea(x, y, w, h, () => this.parts.onClaim({ x: x + w / 2, y: TOP + y + h / 2 }));
    } else {
      this.page.add(addText(s, x + w - 20, y + 12, "✓", FONT.button, CSS.safe).setOrigin(1, 0));
      this.page.add(addText(s, x + 16, y + h - 44, "Claimed", FONT.body, CSS.textDark));
    }
  }

  private tomorrowCard(view: DailyView): void {
    const s = this.scene;
    const x = CARD.xs[1]!;
    const { y, w, h } = CARD;
    const items = rewardItems(view.tomorrow);
    this.card(x, y, w, h, COLOR.outline);
    this.page.add(addText(s, x + 16, y + 12, "TOMORROW", FONT.small, CSS.textMuted));
    this.icons(items, x + 16, y + 68, 40);
    const t = addText(s, x + 16, y + h - 44, items[0]?.text ?? "A gift", FONT.body, CSS.textDark);
    fitWidth(t, w - 32);
    this.page.add(t);
    this.tapArea(x, y, w, h, () => this.parts.toast(tomorrowToast(items)));
  }

  private milestoneCard(view: DailyView): void {
    const s = this.scene;
    const x = CARD.xs[2]!;
    const { y, w, h } = CARD;
    const next = view.nextMilestone;
    this.card(x, y, w, h, MEANING.coin.fill, 6);
    this.page.add(addText(s, x + 16, y + 12, `DAY ${next.day} ★`, FONT.small, CSS.goal, true));
    const g = s.add.graphics();
    drawFlame(g, x + 40, y + 72, 48, true);
    this.page.add(g);
    const t = addText(s, x + 16, y + h - 44, perkText(next.perk), FONT.small, CSS.textDark, false);
    fitWidth(t, w - 32);
    this.page.add(t);
    this.tapArea(x, y, w, h, () => this.showTab("streak"));
  }

  private winBack(view: DailyView): void {
    const s = this.scene;
    const winBack = view.streak.winBack!;
    const texts = winBackCard(winBack);
    const x = CARD.xs[0]!;
    const w = CARD.xs[2]! - 20 - x;
    const { y, h } = CARD;
    this.card(x, y, w, h, MEANING.goal.fill);
    const g = s.add.graphics();
    drawFlame(g, x + 56, y + h / 2, 64, false);
    this.page.add(g);
    const title = addText(s, x + 104, y + 20, texts.title, FONT.body, CSS.textDark);
    fitWidth(title, w - 120);
    this.page.add([title, addText(s, x + 104, y + 60, texts.task, FONT.small, CSS.textMuted, false)]);
    this.bar(x + 104, y + 100, 240, 24, winBack.needed === 0 ? 0 : winBack.done / winBack.needed, MEANING.coin.fill);
    this.page.add(addText(s, x + 356, y + 112, texts.progress, FONT.small, CSS.textDark, false).setOrigin(0, 0.5));
  }

  private bar(x: number, y: number, w: number, h: number, share: number, fill: number): void {
    const g = this.scene.add.graphics();
    g.fillStyle(COLOR.track, 0.25);
    g.fillRoundedRect(x, y, w, h, h / 2);
    if (share > 0) {
      g.fillStyle(fill, 1);
      g.fillRoundedRect(x, y, Math.max(h, w * Math.min(1, share)), h, h / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(x, y, w, h, h / 2);
    this.page.add(g);
  }

  private visitGifts(view: DailyView): void {
    const s = this.scene;
    const y = 352;
    const gifts = view.visitGifts;
    this.card(16, y, 688, 72, COLOR.outline);
    this.page.add(addText(s, 40, y + 36, "Visit gifts", FONT.body, CSS.textDark).setOrigin(0, 0.5));
    const g = s.add.graphics();
    for (let i = 0; i < gifts.perDay; i++) {
      const cx = 208 + i * 44;
      g.fillStyle(i < gifts.given ? MEANING.buy.fill : COLOR.card, 1);
      g.fillCircle(cx, y + 36, 16);
      g.lineStyle(3, COLOR.outline, 1);
      g.strokeCircle(cx, y + 36, 16);
    }
    this.page.add(g);
    const right = visitGiftLine(gifts);
    const t = addText(s, 680, y + 36, right.text, FONT.small, right.done ? CSS.safe : CSS.textMuted, false).setOrigin(1, 0.5);
    fitWidth(t, 680 - (208 + gifts.perDay * 44));
    this.page.add(t);
  }

  private missions(view: DailyView): void {
    const s = this.scene;
    const missions = view.missions;
    this.page.add(addText(s, 24, 468, "Missions", FONT.body, CSS.textDark).setOrigin(0, 0.5));
    if (missions.length === 0) {
      this.page.add(addText(s, W / 2, 600, "No missions today.", FONT.body, CSS.textMuted, false).setOrigin(0.5));
      return;
    }
    // The surprise chip.
    const chip = { x: 400, y: 440, w: 304, h: 56 };
    const chipText = surpriseChip(view.allDone.paid, missions.length, this.prize);
    this.card(chip.x, chip.y, chip.w, chip.h, MEANING.goal.fill, 3);
    const ct = addText(s, chip.x + chip.w / 2, chip.y + chip.h / 2, chipText, FONT.small, view.allDone.paid ? CSS.safe : CSS.textDark, false).setOrigin(0.5);
    fitWidth(ct, chip.w - 24);
    this.page.add(ct);
    this.tapArea(chip.x, chip.y - 8, chip.w, chip.h + 16, () => this.parts.toast(surpriseInfo(view.allDone.prizes, missions.length)));

    missions.forEach((m, i) => this.missionRow(m, ROW.y + i * (ROW.h + ROW.gap), view.streak.winBack !== null));
  }

  private missionRow(m: MissionView, y: number, winBack: boolean): void {
    const s = this.scene;
    const { x, w, h } = ROW;
    this.card(x, y, w, h, m.done ? MEANING.buy.fill : COLOR.outline);
    const g = s.add.graphics();
    g.fillStyle(GO_COLORS[missionGo(m.count)], 1);
    g.fillCircle(x + 56, y + h / 2, 40);
    g.lineStyle(4, COLOR.outline, 1);
    g.strokeCircle(x + 56, y + h / 2, 40);
    if (winBack) drawFlame(g, x + GO.x - 28, y + h / 2, 32, m.done);
    this.page.add(g);
    const text = addText(s, x + 112, y + 28, m.text, FONT.body, CSS.textDark).setOrigin(0, 0.5);
    fitWidth(text, GO.x - 112 - (winBack ? 56 : 16));
    this.page.add(text);
    this.bar(x + 112, y + 50, 240, 24, m.target === 0 ? 1 : m.progress / m.target, MEANING.progress.fill);
    this.page.add(addText(s, x + 364, y + 62, missionProgress(m), FONT.small, CSS.textDark, false).setOrigin(0, 0.5));
    const reward = rewardLine(rewardItems(m.reward));
    const rt = addText(s, x + 112, y + 100, m.done ? `Got ${reward}` : reward, FONT.small, m.done ? CSS.safe : CSS.textMuted, false).setOrigin(0, 0.5);
    fitWidth(rt, GO.x - 112 - 16);
    this.page.add(rt);

    if (m.done) {
      const chip = s.add.graphics();
      chip.fillStyle(COLOR.card, 1);
      chip.fillRoundedRect(x + GO.x, y + 32, GO.w, 64, 20);
      chip.lineStyle(4, MEANING.buy.fill, 1);
      chip.strokeRoundedRect(x + GO.x, y + 32, GO.w, 64, 20);
      this.page.add([chip, addText(s, x + GO.x + GO.w / 2, y + 64, "Done ✓", FONT.button, CSS.safe).setOrigin(0.5)]);
      return;
    }
    const go = new Button(s, x + GO.x, y + GO.y, GO.w, GO.h, { onPress: () => this.parts.onGo(m) });
    go.setLook({ colors: CREAM, progress: null });
    go.face.add(addText(s, GO.w / 2, GO.h / 2, "GO ›", FONT.button, CSS.textDark).setOrigin(0.5));
    this.page.add(go);
  }

  // ---------- Streak ----------

  private drawStreak(view: DailyView): void {
    const s = this.scene;
    const p = this.page;
    const winBack = view.streak.winBack;
    const g = s.add.graphics();
    drawFlame(g, W / 2, 176, 96, winBack === null);
    p.add(g);
    p.add(addText(s, W / 2, 256, String(winBack?.count ?? view.streak.count), FONT.hero, CSS.coin, true).setOrigin(0.5));
    p.add(addText(s, W / 2, 312, "day streak", FONT.body, CSS.textDark).setOrigin(0.5));
    if (winBack !== null) {
      const link = addText(s, W / 2, 352, "Win it back today on the Today tab.", FONT.small, CSS.goal, false).setOrigin(0.5);
      p.add(link);
      this.tapArea(W / 2 - 280, 328, 560, 48, () => this.showTab("today"));
    } else if (view.streak.best > view.streak.count) {
      p.add(addText(s, W / 2, 352, `Best: ${view.streak.best} days`, FONT.small, CSS.textMuted, false).setOrigin(0.5));
    }
    this.road(view);
    this.nextMilestone(view);
    this.perks(view);
  }

  private road(view: DailyView): void {
    const s = this.scene;
    const road = view.road;
    if (road.length === 0) return;
    const step = road.length > 1 ? (ROAD.x1 - ROAD.x0) / (road.length - 1) : 0;
    const xs = road.map((_, i) => ROAD.x0 + i * step);
    const count = view.streak.winBack?.count ?? view.streak.count;
    // The flame marker: between the last passed node and the next, by the days.
    let marker = xs[0]! - step / 2;
    road.forEach((m, i) => {
      if (m.day <= count) marker = xs[i]!;
      const next = road[i + 1];
      if (m.day <= count && next !== undefined && next.day > count) marker = xs[i]! + (step * (count - m.day)) / (next.day - m.day);
    });
    marker = Math.max(ROAD.x0 - 40, Math.min(ROAD.x1, marker));
    const g = s.add.graphics();
    g.lineStyle(10, COLOR.track, 0.25);
    g.lineBetween(ROAD.x0, ROAD.y, ROAD.x1, ROAD.y);
    g.lineStyle(10, MEANING.progress.fill, 1);
    g.lineBetween(ROAD.x0, ROAD.y, Math.max(ROAD.x0, marker), ROAD.y);
    const nextDay = view.nextMilestone.day;
    road.forEach((m, i) => {
      const fill = m.passed ? MEANING.coin.fill : m.day === nextDay ? COLOR.card : getLook().panel;
      g.fillStyle(fill, 1);
      g.fillCircle(xs[i]!, ROAD.y, ROAD.node / 2);
      g.lineStyle(m.day === nextDay ? 6 : 3, m.day === nextDay ? MEANING.goal.fill : COLOR.outline, 1);
      g.strokeCircle(xs[i]!, ROAD.y, ROAD.node / 2);
    });
    drawFlame(g, marker, ROAD.y - 52, 32, view.streak.winBack === null);
    this.page.add(g);
    road.forEach((m, i) => {
      const color = m.passed ? CSS.textDark : m.day === nextDay ? CSS.textDark : CSS.lightMuted;
      this.page.add(addText(s, xs[i]!, ROAD.y, m.passed ? "✓" : String(m.day), FONT.small, color, false).setOrigin(0.5));
      this.page.add(addText(s, xs[i]!, ROAD.y + 52, roadLabel(m.day), FONT.tiny, CSS.textMuted, false).setOrigin(0.5));
    });
  }

  private nextMilestone(view: DailyView): void {
    const s = this.scene;
    const next = view.nextMilestone;
    const y = 520;
    this.card(16, y, 688, 128, MEANING.coin.fill);
    const g = s.add.graphics();
    drawFlame(g, 72, y + 64, 64, true);
    this.page.add(g);
    this.page.add(addText(s, 128, y + 36, `Next: Day ${next.day}`, FONT.small, CSS.textMuted, false).setOrigin(0, 0.5));
    const perk = addText(s, 128, y + 84, next.perk === null ? perkText(null) : `${perkText(next.perk)}, forever`, FONT.body, CSS.textDark).setOrigin(0, 0.5);
    fitWidth(perk, 400);
    this.page.add(perk);
    const left = next.daysLeft <= 1 ? "Tomorrow!" : `${next.daysLeft} days to go`;
    this.page.add(addText(s, 680, y + 84, left, FONT.small, CSS.textMuted, false).setOrigin(1, 0.5));
  }

  private perks(view: DailyView): void {
    const s = this.scene;
    this.page.add(addText(s, 24, 688, "Your perks (they stay forever)", FONT.body, CSS.textDark).setOrigin(0, 0.5));
    if (view.perks.length === 0) {
      const first = CONTENT.daily.streak.milestones.find((m) => m.perk !== null)?.day ?? view.nextMilestone.day;
      this.page.add(addText(s, W / 2, 776, NO_PERKS_YET(first), FONT.body, CSS.textMuted, false).setOrigin(0.5));
      return;
    }
    // Two columns; a third row (all five kinds) makes the tiles lower so they still fit.
    const h = view.perks.length > 4 ? 80 : 96;
    view.perks.forEach((tile, i) => {
      const x = 16 + (i % 2) * 352;
      const y = 720 + Math.floor(i / 2) * (h + 12);
      const texts = perkTileTexts(tile);
      this.card(x, y, 336, h, COLOR.outline);
      const g = s.add.graphics();
      drawFlame(g, x + 44, y + h / 2, 48, true);
      this.page.add(g);
      const title = addText(s, x + 88, y + h * 0.31, texts.title, FONT.body, CSS.textDark).setOrigin(0, 0.5);
      const since = addText(s, x + 88, y + h * 0.71, texts.since, FONT.small, CSS.textMuted, false).setOrigin(0, 0.5);
      fitWidth(title, 232);
      fitWidth(since, 232);
      this.page.add([title, since]);
      this.tapArea(x, y, 336, h, () => this.parts.toast(`${texts.title}, ${texts.since}. Forever, in every era.`));
    });
  }
}
