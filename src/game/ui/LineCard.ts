/**
 * One vehicle line card (docs/ui/garage-screen.md §5): art stage, stats, milestone row, repair bar,
 * level-up button and the mechanic slot. Reads a LineView each frame; all rules come from core.
 */
import * as Phaser from "phaser";
import type { LineView } from "../../core/view";
import { formatMoney, formatRate, formatTime } from "../format";
import { damagedPayNote, damagedRibbon, fixButtonTexts } from "../defenseTexts";
import { levelGainText } from "../screenTexts";
import { saleMark } from "../turboTexts";
import { Button } from "./Button";
import { Tag } from "./Tag";
import { drawVehicle, linePaint } from "./lineArt";
import {
  COLOR,
  CSS,
  DEPTH,
  FAST_MODE_SECONDS,
  FONT,
  MEANING,
  T,
  addText,
  drawCoin,
  drawPadlock,
  fitWidth,
  getLook,
  getRenderScale,
  lighten,
  styleText,
} from "./theme";

export const CARD_W = 688;
export const CARD_H = 272;
const STAGE = { x: 12, y: 12, w: 216, h: 128 };
const TEXT_X = 244;
const RIGHT = 676;
const BAR = { x: 12, y: 148, w: 664, h: 28 };
/** Everything above the buttons taps the vehicle, so a thumb that misses the art on a small phone still counts. */
const TAP_AREA_H = BAR.y + BAR.h + 4;
const MILESTONE_BAR = { x: 244, y: 120, w: 432, h: 16 };
const TAP_HINT_IDLE_MS = 3000;
/** Fast mode: one pop for the number of repairs that take about this long. */
const FAST_POP_SECONDS = 0.5;
const MAX_POPS = 6;
const LOCKED_LATER_ALPHA = 0.6;
/** Where leaving cards go: the van's loading height. */
const CARD_LEAVE_Y = 1000;

export interface LineCardCallbacks {
  onTapVehicle(lineId: string, x: number, y: number): void;
  onLevelUp(lineId: string, repeat: number): boolean;
  onMechanic(lineId: string): void;
  onUnlock(lineId: string): void;
  onLockedTap(lineId: string): void;
  /** Fix the damage a raider did (in the mechanic's place while damaged). */
  onFix(lineId: string): void;
}

/** Extra facts the card needs that are about other cards. */
export interface CardContext {
  /** Name of the line before this one (for "Unlock Scooter first"). */
  previousLineName: string | null;
  /** Show the "TAP!" hint right away (the first line, before 3 repairs). */
  hintAlways: boolean;
  /** Current coins, for the coins/price fill on disabled buttons. */
  coins: number;
  /** A rush order for this vehicle is running. */
  rush: boolean;
  /** What fixing this line costs, if it is the damaged one (docs/ui/defending.md §3). */
  fix: { cost: number } | null;
}

export class LineCard {
  readonly root: Phaser.GameObjects.Container;
  private readonly restY: number;
  private readonly body: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly stage: Phaser.GameObjects.Graphics;
  private readonly vehicle: Phaser.GameObjects.Container;
  private readonly vehicleGfx: Phaser.GameObjects.Graphics;
  private readonly mechanic: Phaser.GameObjects.Container;
  private readonly lockIcon: Phaser.GameObjects.Graphics;
  private readonly lockQuestion: Phaser.GameObjects.Text;
  private readonly tapHint: Phaser.GameObjects.Container;
  private readonly rushTag: Tag;
  private readonly mechSale: Tag;
  private readonly unlockSale: Tag;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly lvChip: Phaser.GameObjects.Container;
  private readonly lvChipBg: Phaser.GameObjects.Graphics;
  private readonly lvText: Phaser.GameObjects.Text;
  private readonly statsText: Phaser.GameObjects.Text;
  private readonly milestoneLabel: Phaser.GameObjects.Text;
  private readonly milestoneCount: Phaser.GameObjects.Text;
  private readonly milestoneBar: Phaser.GameObjects.Graphics;
  private readonly repairBar: Phaser.GameObjects.Graphics;
  private readonly repairLabel: Phaser.GameObjects.Text;
  private readonly levelBtn: Button;
  private readonly levelTitle: Phaser.GameObjects.Text;
  private readonly levelSub: Phaser.GameObjects.Text;
  private readonly levelBonus: Phaser.GameObjects.Text;
  private readonly levelPrice: Phaser.GameObjects.Text;
  private readonly levelCoin: Phaser.GameObjects.Graphics;
  private readonly mechBtn: Button;
  private readonly mechLine1: Phaser.GameObjects.Text;
  private readonly mechLine2: Phaser.GameObjects.Text;
  private readonly mechIcon: Phaser.GameObjects.Graphics;
  private readonly autoText: Phaser.GameObjects.Text;
  private readonly unlockBtn: Button;
  private readonly unlockTitle: Phaser.GameObjects.Text;
  private readonly unlockPrice: Phaser.GameObjects.Text;
  private readonly unlockCoin: Phaser.GameObjects.Graphics;
  private readonly ribbon: Phaser.GameObjects.Container;
  private readonly tapZone: Phaser.GameObjects.Zone;
  private readonly lockedZone: Phaser.GameObjects.Zone;

  private view: LineView | null = null;
  private visualKey = "";
  private idleMs = 0;
  private barFlashMs = 0;
  private stripeOffset = 0;
  private fastPopAmount = 0;
  private fastPopCount = 0;
  private livePops = 0;
  private prev = { levelBonus: false, canBuyLevel: false, canHire: false, canUnlock: false, canFix: false };
  private lastMechPulse = 0;
  private lastUnlockPulse = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly lineId: string,
    x: number,
    y: number,
    private readonly fx: Phaser.GameObjects.Container,
    cb: LineCardCallbacks,
  ) {
    this.restY = y + CARD_H / 2;
    this.root = scene.add.container(x + CARD_W / 2, y + CARD_H / 2).setDepth(DEPTH.cards);
    this.body = scene.add.container(-CARD_W / 2, -CARD_H / 2);
    this.root.add(this.body);

    this.bg = scene.add.graphics();
    this.stage = scene.add.graphics();
    this.vehicle = scene.add.container(STAGE.x + STAGE.w / 2 - 8, STAGE.y + STAGE.h / 2 + 4);
    this.vehicleGfx = scene.add.graphics();
    this.vehicle.add(this.vehicleGfx);
    this.lockIcon = scene.add.graphics();
    this.lockQuestion = addText(scene, STAGE.x + STAGE.w / 2, STAGE.y + STAGE.h / 2, "?", FONT.hero, CSS.white, true).setOrigin(0.5);

    this.mechanic = scene.add.container(STAGE.x + STAGE.w - 30, STAGE.y + STAGE.h - 40);
    const mg = scene.add.graphics();
    mg.fillStyle(MEANING.auto.edge, 1);
    mg.fillRoundedRect(-18, 0, 36, 34, 10);
    mg.fillStyle(MEANING.auto.fill, 1);
    mg.fillCircle(0, -14, 18);
    mg.lineStyle(3, COLOR.outline, 1);
    mg.strokeCircle(0, -14, 18);
    mg.strokeRoundedRect(-18, 0, 36, 34, 10);
    const mText = addText(scene, 0, -14, "M", FONT.small, CSS.white, true).setOrigin(0.5);
    this.mechanic.add([mg, mText]);

    this.tapHint = this.buildTapHint();

    this.nameText = addText(scene, TEXT_X, 14, "", FONT.cardTitle, CSS.textDark);
    this.lvChip = scene.add.container(RIGHT - 52, 32);
    this.lvChipBg = scene.add.graphics();
    this.lvChipBg.fillStyle(COLOR.cardDim, 1);
    this.lvChipBg.fillRoundedRect(-52, -20, 104, 40, 20);
    this.lvChipBg.lineStyle(3, COLOR.outline, 1);
    this.lvChipBg.strokeRoundedRect(-52, -20, 104, 40, 20);
    this.lvText = addText(scene, 0, 0, "", FONT.small, CSS.textDark).setOrigin(0.5);
    this.lvChip.add([this.lvChipBg, this.lvText]);

    this.statsText = addText(scene, TEXT_X, 58, "", FONT.body, CSS.textMuted);
    this.milestoneLabel = addText(scene, TEXT_X, 94, "", FONT.tiny, CSS.textMuted);
    this.milestoneCount = addText(scene, RIGHT, 94, "", FONT.tiny, CSS.textMuted).setOrigin(1, 0);
    this.milestoneBar = scene.add.graphics();
    this.repairBar = scene.add.graphics();
    this.repairLabel = addText(scene, BAR.x + BAR.w - 16, BAR.y + BAR.h / 2, "", FONT.small, CSS.white, true).setOrigin(1, 0.5);

    // Level-up button (x 12–436).
    this.levelBtn = new Button(scene, 12, 184, 424, 80, { repeat: true, onPress: (r) => cb.onLevelUp(lineId, r) });
    this.levelTitle = addText(scene, 16, 6, "Level up", FONT.button, CSS.white, true);
    this.levelSub = addText(scene, 16, 44, "", FONT.small, CSS.white, true);
    this.levelBonus = addText(scene, 0, 42, "", FONT.small, CSS.coin, true);
    this.levelPrice = addText(scene, 408, 40, "", FONT.button, CSS.white, true).setOrigin(1, 0.5);
    this.levelCoin = scene.add.graphics();
    this.levelBtn.face.add([this.levelTitle, this.levelSub, this.levelBonus, this.levelCoin, this.levelPrice]);

    // Mechanic slot (x 452–676).
    this.mechBtn = new Button(scene, 452, 184, 224, 80, { onPress: () => (this.view?.damaged ? cb.onFix(lineId) : cb.onMechanic(lineId)) });
    this.mechIcon = scene.add.graphics();
    this.mechLine1 = addText(scene, 112, 22, "", FONT.small, CSS.white, true).setOrigin(0.5);
    this.mechLine2 = addText(scene, 112, 56, "", FONT.small, CSS.white, true).setOrigin(0.5);
    this.autoText = addText(scene, 132, 40, "AUTO", FONT.button, "#1F6FB2").setOrigin(0.5);
    this.mechSale = new Tag(scene, 192, -8);
    this.mechBtn.face.add([this.mechIcon, this.mechLine1, this.mechLine2, this.autoText, this.mechSale]);

    // Unlock button (locked, next): spans the row.
    this.unlockBtn = new Button(scene, 12, 184, 664, 80, { onPress: () => cb.onUnlock(lineId) });
    this.unlockTitle = addText(scene, 332, 40, "", FONT.button, CSS.white, true).setOrigin(1, 0.5);
    this.unlockPrice = addText(scene, 0, 40, "", FONT.button, CSS.white, true).setOrigin(0, 0.5);
    this.unlockCoin = scene.add.graphics();
    this.unlockSale = new Tag(scene, 618, 2);
    this.unlockBtn.face.add([this.unlockTitle, this.unlockCoin, this.unlockPrice, this.unlockSale]);
    this.rushTag = new Tag(scene, STAGE.x + 44, STAGE.y + STAGE.h - 16, MEANING.goal);

    // The damage ribbon at the bottom of the stage (defending.md §3).
    this.ribbon = scene.add.container(STAGE.x, STAGE.y + STAGE.h - 32).setVisible(false);
    const rg = scene.add.graphics();
    rg.fillStyle(MEANING.danger.fill, 1);
    rg.fillRoundedRect(0, 0, STAGE.w, 32, { tl: 0, tr: 0, bl: 16, br: 16 });
    rg.lineStyle(3, COLOR.outline, 1);
    rg.strokeRoundedRect(0, 0, STAGE.w, 32, { tl: 0, tr: 0, bl: 16, br: 16 });
    this.ribbon.add([rg, addText(scene, STAGE.w / 2, 16, damagedRibbon(), FONT.tiny, CSS.white, true).setOrigin(0.5)]);

    // Tap area: the card above its buttons (reacts on pointerdown).
    const toGu = (p: Phaser.Input.Pointer) => ({ x: p.x / getRenderScale(), y: p.y / getRenderScale() });
    this.tapZone = scene.add.zone(CARD_W / 2, TAP_AREA_H / 2, CARD_W, TAP_AREA_H).setInteractive();
    this.tapZone.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const w = toGu(p);
      cb.onTapVehicle(lineId, w.x, w.y);
    });
    // Locked-later cards: the whole card explains why it can't be used yet.
    this.lockedZone = scene.add.zone(CARD_W / 2, CARD_H / 2, CARD_W, CARD_H).setInteractive();
    this.lockedZone.on("pointerdown", () => cb.onLockedTap(lineId));

    this.body.add([
      this.bg,
      this.stage,
      this.vehicle,
      this.lockIcon,
      this.lockQuestion,
      this.mechanic,
      this.nameText,
      this.lvChip,
      this.statsText,
      this.milestoneLabel,
      this.milestoneCount,
      this.milestoneBar,
      this.repairBar,
      this.repairLabel,
      this.levelBtn,
      this.mechBtn,
      this.unlockBtn,
      this.rushTag,
      this.ribbon,
      this.tapZone,
      this.lockedZone,
      this.tapHint,
    ]);
  }

  private buildTapHint(): Phaser.GameObjects.Container {
    const c = this.scene.add.container(STAGE.x + STAGE.w / 2, STAGE.y + 22);
    const g = this.scene.add.graphics();
    g.fillStyle(COLOR.white, 1);
    g.lineStyle(3, COLOR.outline, 1);
    g.fillRoundedRect(-44, -20, 88, 40, 20);
    g.strokeRoundedRect(-44, -20, 88, 40, 20);
    g.fillTriangle(-10, 18, 10, 18, 0, 32);
    g.lineBetween(-10, 19, 0, 32);
    g.lineBetween(10, 19, 0, 32);
    const t = addText(this.scene, 0, 0, "TAP!", FONT.small, CSS.textDark).setOrigin(0.5);
    c.add([g, t]);
    return c;
  }

  /** Center of the art stage in game units (for flying coins and pops). */
  stageCenter(): { x: number; y: number } {
    return { x: this.root.x - CARD_W / 2 + STAGE.x + STAGE.w / 2, y: this.root.y - CARD_H / 2 + STAGE.y + STAGE.h / 2 };
  }

  /**
   * Where the "−$X" spend text starts for a purchase on this card: the pressed button's top edge,
   * above its price (garage-screen.md §9 #5).
   */
  spendAnchor(kind: "level" | "mechanic" | "unlock" | "fix"): { x: number; y: number } {
    if (kind === "level") return this.levelBtn.topEdgeAt(this.levelPrice.x - this.levelPrice.displayWidth / 2);
    if (kind === "mechanic" || kind === "fix") return this.mechBtn.topEdgeAt(this.mechLine2.x);
    return this.unlockBtn.topEdgeAt(this.unlockPrice.x + this.unlockPrice.displayWidth / 2);
  }

  private toWorld(x: number, y: number): { x: number; y: number } {
    return { x: this.root.x - CARD_W / 2 + x, y: this.root.y - CARD_H / 2 + y };
  }

  // ---------- Per-frame update ----------

  update(view: LineView, ctx: CardContext, dtMs: number, timeMs: number): void {
    this.view = view;
    const locked = view.status === "locked";
    const lockedLater = locked && !view.isNextUnlock;
    const fast = view.status === "automated" && view.repairSeconds < FAST_MODE_SECONDS;

    const key = `${view.status}|${view.isNextUnlock}|${view.damaged}`;
    if (key !== this.visualKey) {
      this.visualKey = key;
      this.drawStatic(view);
    }

    // Visibility per state (garage-screen.md §5.2).
    this.lvChip.setVisible(!locked);
    this.milestoneLabel.setVisible(!locked);
    this.milestoneCount.setVisible(!locked && view.nextMilestone !== null);
    this.milestoneBar.setVisible(!locked && view.nextMilestone !== null);
    this.repairBar.setVisible(!locked);
    this.repairLabel.setVisible(!locked);
    this.levelBtn.setVisible(!locked);
    this.mechBtn.setVisible(!locked);
    this.unlockBtn.setVisible(locked && view.isNextUnlock);
    this.mechanic.setVisible(view.status === "automated");
    this.ribbon.setVisible(!locked && view.damaged);
    this.lockIcon.setVisible(locked && view.isNextUnlock);
    this.lockQuestion.setVisible(lockedLater);
    this.tapZone.input!.enabled = !locked;
    this.lockedZone.input!.enabled = lockedLater;

    this.nameText.setText(view.name);
    this.rushTag.setTag(ctx.rush ? "RUSH" : null);
    this.mechSale.setTag(view.status === "manual" && view.mechanicAvailable ? saleMark(view.mechanicSaleOff) : null);
    this.unlockSale.setTag(view.isNextUnlock ? saleMark(view.unlockSaleOff) : null);
    if (locked) {
      this.statsText.setText(lockedLater ? `Unlock ${ctx.previousLineName ?? "the previous line"} first` : `+${formatMoney(view.basePayPerRepair, "down", true)} per repair with every level`);
      this.updateUnlockButton(view, ctx, timeMs);
      this.tapHint.setVisible(false);
      this.vehicle.setPosition(STAGE.x + STAGE.w / 2 - 8, STAGE.y + STAGE.h / 2 + 4);
      this.prev.canUnlock = view.canUnlock;
      return;
    }

    this.lvText.setText(`Lv ${view.level}`);
    const timePart = view.repairSeconds >= FAST_MODE_SECONDS ? formatTime(view.repairSeconds) : "super fast";
    const half = view.damaged ? ` ${damagedPayNote()}` : "";
    this.statsText.setText(`${formatMoney(view.payPerRepair, "down", true)} / repair${half} · ${timePart}`);
    this.updateMilestone(view);
    this.updateRepairBar(view, fast, dtMs);
    this.updateLevelButton(view, ctx);
    this.updateMechanicSlot(view, ctx, timeMs);
    this.animateStage(view, fast, timeMs);

    // TAP! hint (§5.3): never on automated lines.
    const idle = view.status === "manual" && !view.repairing;
    this.idleMs = idle ? this.idleMs + dtMs : 0;
    const showHint = view.status === "manual" && (ctx.hintAlways || this.idleMs >= TAP_HINT_IDLE_MS);
    this.tapHint.setVisible(showHint);
    if (showHint) this.tapHint.y = STAGE.y + 22 + Math.sin(timeMs / 180) * 5;
  }

  private drawStatic(view: LineView): void {
    const locked = view.status === "locked";
    const lockedLater = locked && !view.isNextUnlock;

    this.bg.clear();
    this.bg.fillStyle(COLOR.shadow, 0.35);
    this.bg.fillRoundedRect(0, 6, CARD_W, CARD_H, 20);
    this.bg.fillStyle(lockedLater ? COLOR.cardDim : COLOR.card, 1);
    this.bg.fillRoundedRect(0, 0, CARD_W, CARD_H, 20);
    this.bg.lineStyle(4, !locked && view.damaged ? MEANING.danger.fill : COLOR.outline, 1);
    this.bg.strokeRoundedRect(0, 0, CARD_W, CARD_H, 20);

    this.stage.clear();
    this.stage.fillStyle(locked ? COLOR.outline : getLook().box, locked ? 0.7 : 1);
    this.stage.fillRoundedRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h, 16);
    if (!locked) {
      // Work-bay floor.
      this.stage.fillStyle(getLook().floor, 1);
      this.stage.fillRoundedRect(STAGE.x, STAGE.y + STAGE.h - 30, STAGE.w, 30, { tl: 0, tr: 0, bl: 16, br: 16 });
    }
    this.stage.lineStyle(4, COLOR.outline, 1);
    this.stage.strokeRoundedRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h, 16);

    this.vehicleGfx.clear();
    drawVehicle(this.vehicleGfx, view.id, locked);

    this.lockIcon.clear();
    drawPadlock(this.lockIcon, STAGE.x + STAGE.w / 2, STAGE.y + STAGE.h / 2, 56);

    // Locked, later: only the card body and the art are faded; the name and the
    // "Unlock <previous> first" text stay at full opacity in text.dark so they stay readable.
    const faded = lockedLater ? LOCKED_LATER_ALPHA : 1;
    for (const part of [this.bg, this.stage, this.vehicle, this.lockQuestion]) part.setAlpha(faded);
    this.statsText.setColor(lockedLater ? CSS.textDark : !locked && view.damaged ? CSS.danger : CSS.textMuted);
  }

  private updateMilestone(view: LineView): void {
    if (view.nextMilestone === null) {
      this.milestoneLabel.setText("All bonuses reached");
      return;
    }
    const { level, stat, multiplier } = view.nextMilestone;
    this.milestoneLabel.setText(`${stat === "speed" ? "Speed" : "Pay"} ×${multiplier} at Lv ${level}`);
    this.milestoneCount.setText(`${view.level}/${level}`);
    const span = level - view.previousMilestone;
    const frac = (view.level - view.previousMilestone) / span;
    const g = this.milestoneBar;
    const b = MILESTONE_BAR;
    g.clear();
    g.fillStyle(COLOR.track, 0.25);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
    if (frac > 0) {
      g.fillStyle(MEANING.progress.fill, 1);
      g.fillRoundedRect(b.x, b.y, Math.max(b.h, b.w * frac), b.h, b.h / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
  }

  private updateRepairBar(view: LineView, fast: boolean, dtMs: number): void {
    const g = this.repairBar;
    const b = BAR;
    const r = b.h / 2;
    g.clear();
    g.fillStyle(COLOR.track, 0.25);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, r);
    let label: string;
    let labelOnFill = true;
    if (fast) {
      g.fillStyle(MEANING.progress.fill, 1);
      g.fillRoundedRect(b.x, b.y, b.w, b.h, r);
      // Moving diagonal stripes instead of a flickering bar (§5.4).
      this.stripeOffset = (this.stripeOffset + dtMs * 0.06) % 40;
      g.fillStyle(lighten(MEANING.progress.fill, 0.45), 1);
      const x0 = b.x + r;
      const x1 = b.x + b.w - r;
      for (let sx = x0 - 40 + this.stripeOffset; sx < x1; sx += 40) {
        const clamp = (x: number) => Math.min(x1, Math.max(x0, x));
        g.fillPoints(
          [
            new Phaser.Math.Vector2(clamp(sx), b.y + b.h),
            new Phaser.Math.Vector2(clamp(sx + 14), b.y + b.h),
            new Phaser.Math.Vector2(clamp(sx + 28), b.y),
            new Phaser.Math.Vector2(clamp(sx + 14), b.y),
          ],
          true,
        );
      }
      label = formatRate(view.incomePerSecond);
    } else if (view.repairing) {
      const p = Math.min(1, view.progress);
      if (p > 0) {
        g.fillStyle(MEANING.progress.fill, 1);
        g.fillRoundedRect(b.x, b.y, Math.max(b.h, b.w * p), b.h, r);
        if (this.barFlashMs > 0) {
          // White flash on the leading edge after a tap.
          g.fillStyle(COLOR.white, this.barFlashMs / T.flash);
          g.fillRoundedRect(b.x + Math.max(0, b.w * p - 24), b.y, Math.min(24, b.w * p), b.h, 8);
        }
      }
      label = view.status === "automated" ? formatTime(view.repairSeconds) : formatTime((1 - p) * view.repairSeconds);
    } else {
      label = "Tap to repair";
      labelOnFill = false;
    }
    this.barFlashMs = Math.max(0, this.barFlashMs - dtMs);
    g.lineStyle(4, COLOR.outline, 1);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, r);

    this.repairLabel.setText(label);
    if (labelOnFill) {
      this.repairLabel.setOrigin(1, 0.5).setPosition(b.x + b.w - 16, b.y + r);
      styleText(this.repairLabel, CSS.white, FONT.small.stroke);
    } else {
      this.repairLabel.setOrigin(0.5).setPosition(b.x + b.w / 2, b.y + r);
      styleText(this.repairLabel, CSS.textDark, 0);
    }
  }

  private updateLevelButton(view: LineView, ctx: CardContext): void {
    const affordable = view.canBuyLevel;
    const progress = affordable ? null : Math.min(1, ctx.coins / view.levelCost);
    this.levelBtn.setLook({ colors: affordable ? MEANING.buy : MEANING.disabled, progress });
    const color = affordable ? CSS.white : CSS.textDark;
    const stroke = affordable ? FONT.button.stroke : 0;
    this.levelTitle.setText(view.levelCount > 1 ? `Level up ×${view.levelCount}` : "Level up");
    styleText(this.levelTitle, color, stroke);
    const gain = levelGainText(view);
    this.levelSub.setText(gain.text);
    // Gold while the purchase reaches a bonus level, with the bonus beside it.
    if (gain.bonus === null) styleText(this.levelSub, color, affordable ? FONT.small.stroke : 0);
    else styleText(this.levelSub, CSS.coin, FONT.small.stroke + 1);
    this.levelBonus.setVisible(gain.bonus !== null);
    if (gain.bonus !== null) {
      this.levelBonus.setText(`×${gain.bonus}`).setX(16 + this.levelSub.width + 10);
      if (!this.prev.levelBonus) this.levelBtn.pulse();
    }
    this.prev.levelBonus = gain.bonus !== null;
    this.levelPrice.setText(formatMoney(view.levelCost, "up"));
    styleText(this.levelPrice, color, stroke);
    fitWidth(this.levelTitle, 400 - this.levelPrice.width - 48);
    this.levelCoin.clear();
    drawCoin(this.levelCoin, 408 - this.levelPrice.displayWidth - 22, 40, 28);
    if (affordable && !this.prev.canBuyLevel) this.levelBtn.pulse();
    this.prev.canBuyLevel = affordable;
  }

  private updateMechanicSlot(view: LineView, ctx: CardContext, timeMs: number): void {
    const g = this.mechIcon;
    g.clear();
    if (view.damaged && ctx.fix !== null) {
      this.updateFixButton(ctx.fix.cost, ctx.coins, timeMs);
      return;
    }
    this.prev.canFix = false;
    if (view.status === "automated") {
      this.mechBtn.setLook({ colors: MEANING.auto, progress: null, flat: true, chipFill: COLOR.card });
      this.autoText.setVisible(true);
      this.mechLine1.setVisible(false);
      this.mechLine2.setVisible(false);
      g.fillStyle(MEANING.auto.fill, 1);
      g.fillCircle(58, 40, 18);
      g.lineStyle(3, COLOR.outline, 1);
      g.strokeCircle(58, 40, 18);
      this.prev.canHire = false;
      return;
    }
    this.autoText.setVisible(false);
    this.mechLine1.setVisible(true);
    this.mechLine2.setVisible(true);
    useFont(this.mechLine1, FONT.small);
    if (!view.mechanicAvailable) {
      this.mechBtn.setLook({ colors: MEANING.disabled, progress: null });
      this.mechLine1.setText("Mechanic").setPosition(128, 22);
      this.mechLine2.setText(`at Lv ${view.mechanicLevel}`).setPosition(128, 56);
      styleText(this.mechLine1, CSS.textDark, 0);
      styleText(this.mechLine2, CSS.textDark, 0);
      drawPadlock(g, 34, 40, 36, COLOR.textDark);
      this.prev.canHire = false;
      return;
    }
    const affordable = view.canHireMechanic;
    const coins = ctx.coins;
    this.mechBtn.setLook({ colors: affordable ? MEANING.auto : MEANING.disabled, progress: affordable ? null : Math.min(1, coins / view.mechanicCost) });
    const color = affordable ? CSS.white : CSS.textDark;
    this.mechLine1.setText("Hire mechanic").setPosition(112, 22);
    this.mechLine2.setText(formatMoney(view.mechanicCost, "up")).setPosition(124, 56);
    styleText(this.mechLine1, color, affordable ? FONT.small.stroke : 0);
    styleText(this.mechLine2, color, affordable ? FONT.small.stroke : 0);
    fitWidth(this.mechLine1, 200);
    drawCoin(g, 124 - this.mechLine2.width / 2 - 20, 56, 26);
    // The mechanic is the most important early purchase: it pulses while affordable (§5.5).
    if (affordable && (!this.prev.canHire || timeMs - this.lastMechPulse > 1200)) {
      this.mechBtn.pulse(1.08, 300);
      this.lastMechPulse = timeMs;
    }
    this.prev.canHire = affordable;
  }

  /** Fix in the mechanic's place while the line is damaged: green when affordable, and it pulses (defending.md §3). */
  private updateFixButton(cost: number, coins: number, timeMs: number): void {
    const t = fixButtonTexts(cost, coins);
    this.mechBtn.setLook({ colors: t.canPay ? MEANING.buy : MEANING.disabled, progress: t.canPay ? null : t.progress });
    this.autoText.setVisible(false);
    this.mechLine1.setVisible(true);
    this.mechLine2.setVisible(true);
    const color = t.canPay ? CSS.white : CSS.textDark;
    // "Fix" in the button font (UI check, finding 5).
    useFont(this.mechLine1, FONT.button);
    this.mechLine1.setText(t.line1).setPosition(112, 22);
    this.mechLine2.setText(t.price).setPosition(124, 56);
    styleText(this.mechLine1, color, t.canPay ? FONT.button.stroke : 0);
    styleText(this.mechLine2, color, t.canPay ? FONT.small.stroke : 0);
    fitWidth(this.mechLine2, 160);
    drawCoin(this.mechIcon, 124 - this.mechLine2.displayWidth / 2 - 20, 56, 26);
    if (t.canPay && (!this.prev.canFix || timeMs - this.lastMechPulse > 1200)) {
      this.mechBtn.pulse(1.08, 300);
      this.lastMechPulse = timeMs;
    }
    this.prev.canFix = t.canPay;
  }

  /** Fixed: the card is whole again (the sparks and the slot's pop come in M10). */
  fixedFeedback(): void {
    this.spawnPop("FIXED!");
    this.scene.tweens.add({ targets: this.mechBtn, scale: { from: 1.15, to: 1 }, duration: T.pop, ease: "Back.out" });
  }

  fixNope(): void {
    this.mechBtn.nope();
  }

  private updateUnlockButton(view: LineView, ctx: CardContext, timeMs: number): void {
    if (!view.isNextUnlock) return;
    const affordable = view.canUnlock;
    const coins = ctx.coins;
    this.unlockBtn.setLook({ colors: affordable ? MEANING.goal : MEANING.disabled, progress: affordable ? null : Math.min(1, coins / view.unlockCost) });
    const color = affordable ? CSS.white : CSS.textDark;
    const stroke = affordable ? FONT.button.stroke : 0;
    this.unlockTitle.setText(`Unlock ${view.name}`);
    this.unlockPrice.setText(formatMoney(view.unlockCost, "up"));
    styleText(this.unlockTitle, color, stroke);
    styleText(this.unlockPrice, color, stroke);
    // Center "Unlock X  (o) $1.5K" as one group.
    const gap = 16;
    const coinSize = 32;
    const total = this.unlockTitle.width + gap + coinSize + 8 + this.unlockPrice.width;
    const left = 332 - total / 2;
    this.unlockTitle.setOrigin(0, 0.5).setPosition(left, 40);
    const coinX = left + this.unlockTitle.width + gap + coinSize / 2;
    this.unlockCoin.clear();
    drawCoin(this.unlockCoin, coinX, 40, coinSize);
    this.unlockPrice.setPosition(coinX + coinSize / 2 + 8, 40);
    // Pulses in sync with the goal strip while affordable (§9 #13).
    const beat = Math.floor(timeMs / 1500);
    if (affordable && (!this.prev.canUnlock || beat !== this.lastUnlockPulse)) this.unlockBtn.pulse();
    this.lastUnlockPulse = beat;
  }

  private animateStage(view: LineView, fast: boolean, timeMs: number): void {
    const baseX = STAGE.x + STAGE.w / 2 - 8;
    const baseY = STAGE.y + STAGE.h / 2 + 4;
    if (view.status === "manual" && !view.repairing) {
      this.vehicle.setPosition(baseX, baseY + Math.sin(timeMs / 400) * 2);
    } else if (view.status === "manual") {
      this.vehicle.setPosition(baseX + Math.sin(timeMs / 30) * 1.5, baseY);
    } else {
      this.vehicle.setPosition(baseX + Math.sin(timeMs / 45) * 1, baseY);
      const speed = fast ? 90 : 180;
      this.mechanic.y = STAGE.y + STAGE.h - 40 + Math.abs(Math.sin(timeMs / speed)) * -6;
    }
  }

  // ---------- Feedback (garage-screen.md §9) ----------

  /** Vehicle tap: squash always; sparks and a bar flash only if the tap counted. */
  tapFeedback(counted: boolean, x: number, y: number): void {
    this.scene.tweens.killTweensOf(this.vehicle);
    this.vehicle.setScale(1);
    this.scene.tweens.add({
      targets: this.vehicle,
      scaleX: 1.08,
      scaleY: 0.9,
      duration: T.press,
      ease: "Quad.out",
      yoyo: true,
      hold: 0,
      completeDelay: 0,
    });
    if (!counted) return;
    this.barFlashMs = T.flash;
    const count = 5;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
      const spark = this.scene.add.circle(x, y, 5, MEANING.coin.fill).setStrokeStyle(2, COLOR.outline);
      this.fx.add(spark);
      this.scene.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * 40,
        y: y + Math.sin(angle) * 40,
        alpha: 0,
        scale: 0.4,
        duration: 300,
        ease: "Cubic.out",
        onComplete: () => spark.destroy(),
      });
    }
  }

  /**
   * `count` repairs finished and paid `amount` together: coin pop. Fast mode combines a fixed number of repairs
   * (not a fixed time, which caught 2 repairs in one pop and 3 in the next: the same bike seemed to pay
   * different amounts).
   */
  repairDone(amount: number, count: number, fast: boolean): void {
    if (!fast || !this.view) {
      this.spawnPop(`+${formatMoney(amount, "down", true)}`);
      return;
    }
    this.fastPopAmount += amount;
    this.fastPopCount += count;
    const perPop = Math.ceil(FAST_POP_SECONDS / this.view.repairSeconds);
    if (this.fastPopCount < perPop) return;
    const rest = this.fastPopCount % perPop;
    // Rounded to cents, so a division can't turn $468 into $467.
    const restAmount = Math.round((this.fastPopAmount * rest * 100) / this.fastPopCount) / 100;
    this.spawnPop(`+${formatMoney(this.fastPopAmount - restAmount, "down", true)}`);
    this.fastPopAmount = restAmount;
    this.fastPopCount = rest;
  }

  private spawnPop(label: string): void {
    if (this.livePops >= MAX_POPS) return;
    const c = this.stageCenter();
    const t = addText(this.scene, c.x, c.y - 30, label, FONT.pop, CSS.coin, true).setOrigin(0.5);
    this.fx.add(t);
    this.livePops++;
    this.scene.tweens.add({ targets: t, y: c.y - 94, duration: T.float, ease: "Cubic.out" });
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      delay: T.float - 300,
      duration: 300,
      onComplete: () => {
        t.destroy();
        this.livePops--;
      },
    });
  }

  /** Level bought: Lv chip pops, "+N Lv" floats up (skipped on later hold repeats), pay line flashes. */
  levelUpFeedback(levels: number, repeat: number): void {
    this.scene.tweens.add({ targets: this.lvChip, scale: { from: 1.25, to: 1 }, duration: T.pop, ease: "Back.out" });
    if (repeat < 3) {
      const p = this.toWorld(RIGHT - 52, 12);
      const t = addText(this.scene, p.x, p.y, `+${levels} Lv`, FONT.small, CSS.income, true).setOrigin(0.5);
      this.fx.add(t);
      this.scene.tweens.add({ targets: t, y: p.y - 48, alpha: { from: 1, to: 0 }, duration: T.float, ease: "Cubic.out", onComplete: () => t.destroy() });
    }
    this.statsText.setColor("#2E8B3A");
    this.scene.time.delayedCall(300, () => this.statsText.setColor(CSS.textMuted));
  }

  levelUpNope(): void {
    this.levelBtn.nope();
    this.flashPrice(this.levelPrice);
  }

  mechanicNope(): void {
    this.mechBtn.nope();
  }

  unlockNope(): void {
    this.unlockBtn.nope();
    this.flashPrice(this.unlockPrice);
  }

  private flashPrice(t: Phaser.GameObjects.Text): void {
    t.setColor(CSS.goal);
    this.scene.time.delayedCall(200, () => t.setColor(CSS.textDark));
  }

  /** Speed milestone reached: "SPEED ×2!" banner (×4, ×8 when one purchase passes several) stamps over the card, star burst, bar flash. */
  milestoneFeedback(bonus: string): void {
    const c = this.toWorld(CARD_W / 2, CARD_H / 2 - 20);
    const banner = addText(this.scene, c.x, c.y, `${bonus}!`, FONT.hero, CSS.coin, true).setOrigin(0.5).setAngle(-4);
    this.fx.add(banner);
    this.scene.tweens.add({ targets: banner, scale: { from: 1.4, to: 1 }, duration: 300, ease: "Back.out" });
    this.scene.tweens.add({ targets: banner, alpha: 0, delay: T.celebrate - 250, duration: 250, onComplete: () => banner.destroy() });
    this.burst(this.toWorld(RIGHT - 52, 32), MEANING.coin.fill, 10);
    this.barFlashMs = T.flash * 2;
  }

  /** Mechanic hired: the mechanic slides in, blue burst, AUTO chip pops. */
  hireFeedback(): void {
    const x = this.mechanic.x;
    this.scene.tweens.add({ targets: this.mechanic, x: { from: x + 90, to: x }, duration: 350, ease: "Back.out" });
    this.mechBtn.pulse(1.12, T.pop);
    this.burst(this.toWorld(452 + 112, 224), MEANING.auto.fill, 12);
  }

  /** Line unlocked: white flash, card bounce, confetti in the line's color. */
  unlockFeedback(): void {
    const flash = this.scene.add.graphics();
    flash.fillStyle(COLOR.white, 0.9);
    flash.fillRoundedRect(0, 0, CARD_W, CARD_H, 20);
    this.body.add(flash);
    this.scene.tweens.add({ targets: flash, alpha: 0, duration: 400, onComplete: () => flash.destroy() });
    this.scene.tweens.add({ targets: this.root, scale: { from: 1.04, to: 1 }, duration: 400, ease: "Back.out" });
    const color = linePaint(this.lineId);
    const top = this.toWorld(0, 0);
    for (let i = 0; i < 18; i++) {
      const piece = this.scene.add.rectangle(top.x + 40 + Math.random() * (CARD_W - 80), top.y + 20, 10, 16, i % 3 === 0 ? MEANING.coin.fill : color);
      this.fx.add(piece);
      this.scene.tweens.add({
        targets: piece,
        y: piece.y + 120 + Math.random() * 120,
        x: piece.x + (Math.random() - 0.5) * 80,
        angle: Math.random() * 360,
        alpha: 0,
        duration: T.celebrate,
        ease: "Cubic.out",
        onComplete: () => piece.destroy(),
      });
    }
  }

  /** Card reveal after the previous line was unlocked (locked-later becomes locked-next). */
  revealFeedback(): void {
    this.scene.tweens.add({ targets: this.vehicle, x: { from: this.vehicle.x - 60, to: this.vehicle.x }, alpha: { from: 0, to: 1 }, duration: 400, ease: "Cubic.out" });
  }

  /** Old era: the card hops and drops out of the screen, into the van. */
  leave(delayMs: number): void {
    this.scene.tweens.killTweensOf(this.root);
    const y = this.root.y;
    this.scene.tweens.add({ targets: this.root, y: y - 36, delay: delayMs, duration: 140, ease: "Quad.out" });
    this.scene.tweens.add({ targets: this.root, y: CARD_LEAVE_Y, scale: 0.15, angle: 12, delay: delayMs + 140, duration: 320, ease: "Quad.in" });
  }

  /** New era: hidden until arrive() or show(). */
  hide(): void {
    this.root.setAlpha(0);
  }

  /** New era: the card drops into its place. */
  arrive(delayMs: number): void {
    const y = this.restY;
    this.scene.tweens.add({ targets: this.root, y: { from: y - 70, to: y }, alpha: { from: 0, to: 1 }, delay: delayMs, duration: 320, ease: "Back.out" });
  }

  /** New era, skipped animation: in place at once. */
  show(): void {
    this.scene.tweens.killTweensOf(this.root);
    this.root.setAlpha(1).setY(this.restY);
  }

  /** Where the pay is written, and a flash of it: Blueprints raised it. */
  payAnchor(): { x: number; y: number } {
    return this.toWorld(TEXT_X + 60, 72);
  }

  flashPay(): void {
    this.statsText.setColor(CSS.eraDark);
    this.scene.time.delayedCall(600, () => this.statsText.setColor(CSS.textMuted));
  }

  /** Flash the card outline in the goal color (goal strip tap, Shop item effect). */
  highlight(): void {
    const g = this.scene.add.graphics();
    g.lineStyle(8, MEANING.goal.fill, 1);
    g.strokeRoundedRect(-2, -2, CARD_W + 4, CARD_H + 4, 22);
    this.body.add(g);
    this.scene.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 300, yoyo: true, repeat: 1, onComplete: () => g.destroy() });
    this.scene.tweens.add({ targets: this.root, scale: { from: 1.03, to: 1 }, duration: 300, ease: "Back.out" });
  }

  private burst(at: { x: number; y: number }, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const star = this.scene.add.star(at.x, at.y, 5, 5, 11, color).setStrokeStyle(2, COLOR.outline);
      this.fx.add(star);
      this.scene.tweens.add({
        targets: star,
        x: at.x + Math.cos(angle) * 70,
        y: at.y + Math.sin(angle) * 70,
        alpha: 0,
        angle: 180,
        duration: 600,
        ease: "Cubic.out",
        onComplete: () => star.destroy(),
      });
    }
  }

  get currentView(): LineView | null {
    return this.view;
  }
}

/** Gives a shared text the size and weight of a font token (only when they change: each change redraws the text). */
function useFont(t: Phaser.GameObjects.Text, font: { size: number; weight: number }): void {
  const size = `${font.size}px`;
  if (t.style.fontSize !== size) t.setFontSize(size);
  if (t.style.fontStyle !== String(font.weight)) t.setFontStyle(String(font.weight));
}
