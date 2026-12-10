/**
 * HUD deposit chip (docs/ui/deposit-and-return.md §4): x 16–176, y 96–160 under the settings gear.
 * Empty: shows the cap and opens the Deposit sheet. With money: shows the amount and collects on tap.
 */
import * as Phaser from "phaser";
import type { DepositView } from "../../core/view";
import { formatHours, formatMoney } from "../format";
import { COLOR, CSS, DEPTH, FONT, HIT_PAD, MEANING, T, addText, drawJar, styleText } from "./theme";

const BOX = { x: 16, y: 96, w: 160, h: 64 };
const EDGE = 4;
const RADIUS = 32;
const JAR = { cx: 44 - BOX.x, cy: 128 - BOX.y, w: 40, h: 48 };
const TEXT_X = 76 - BOX.x;
const BAR = { x: 72 - BOX.x, y: 144 - BOX.y, w: 96, h: 8 };
/** Jar fill catches up with the real fill in about this time (rise on return, "slurp" on collect). */
const FILL_MS = 400;
const GLINT_EVERY_MS = 3000;

type ChipState = "empty" | "money" | "full";

export class DepositChip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly edge: Phaser.GameObjects.Graphics;
  private readonly face: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly jar: Phaser.GameObjects.Graphics;
  private readonly line1: Phaser.GameObjects.Text;
  private readonly line2: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly shine: Phaser.GameObjects.Rectangle;
  private readonly badge: Phaser.GameObjects.Container;
  private readonly fullTab: Phaser.GameObjects.Container;
  private state: ChipState | null = null;
  private pressed = false;
  private fill = 0;
  private drawnKey = "";
  private badgeShown = false;
  private lastGlint = 0;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(BOX.x, BOX.y).setDepth(DEPTH.hud);
    this.edge = scene.add.graphics();
    this.face = scene.add.container(0, 0);
    this.bg = scene.add.graphics();
    this.jar = scene.add.graphics();
    this.line1 = addText(scene, TEXT_X, 10, "", FONT.small, CSS.white);
    this.line2 = addText(scene, TEXT_X, 34, "", FONT.tiny, CSS.lightMuted).setLetterSpacing(2);
    this.bar = scene.add.graphics();
    this.shine = scene.add.rectangle(-40, BOX.h / 2, 24, BOX.h + 20, COLOR.white, 0.45).setAngle(20).setVisible(false);
    this.face.add([this.bg, this.jar, this.line1, this.line2, this.bar, this.shine]);

    // "FULL" tab on the top edge.
    this.fullTab = scene.add.container(BOX.w / 2 + 16, 0).setVisible(false);
    const tabBg = scene.add.graphics();
    tabBg.fillStyle(MEANING.goal.fill, 1);
    tabBg.fillRoundedRect(-30, -14, 60, 24, 10);
    tabBg.lineStyle(3, COLOR.outline, 1);
    tabBg.strokeRoundedRect(-30, -14, 60, 24, 10);
    this.fullTab.add([tabBg, addText(scene, 0, -2, "FULL", FONT.tiny, CSS.white, true).setOrigin(0.5)]);

    // Green "+" badge: the next cap is affordable.
    this.badge = scene.add.container(BOX.w - 6, 6).setVisible(false);
    const badgeBg = scene.add.graphics();
    badgeBg.fillStyle(MEANING.buy.fill, 1);
    badgeBg.fillCircle(0, 0, 14);
    badgeBg.lineStyle(3, COLOR.outline, 1);
    badgeBg.strokeCircle(0, 0, 14);
    badgeBg.lineStyle(4, COLOR.white, 1);
    badgeBg.lineBetween(-6, 0, 6, 0);
    badgeBg.lineBetween(0, -6, 0, 6);
    this.badge.add(badgeBg);

    // Hit area: the chip plus 8 gu left, right and below, only 4 gu up (the gear sits above).
    const zone = scene.add.zone(-HIT_PAD, -4, BOX.w + HIT_PAD * 2, BOX.h + EDGE + 4 + HIT_PAD).setOrigin(0).setInteractive();
    zone.on("pointerdown", () => this.setPressed(true));
    zone.on("pointerout", () => this.setPressed(false));
    zone.on("pointerup", () => {
      if (!this.pressed) return;
      this.setPressed(false);
      onTap();
    });
    this.root.add([this.edge, this.face, this.fullTab, this.badge, zone]);
  }

  update(view: DepositView, dtMs: number, timeMs: number): void {
    const state: ChipState = view.amount <= 0 ? "empty" : view.full ? "full" : "money";
    const target = state === "empty" ? 0 : Math.min(1, view.filledSeconds / view.capSeconds);
    this.fill += (target - this.fill) * Math.min(1, dtMs / (FILL_MS / 3));
    if (Math.abs(target - this.fill) < 0.002) this.fill = target;

    if (state !== this.state) {
      if (this.state === "empty" && state !== "empty") this.shineSweep();
      this.state = state;
      this.fullTab.setVisible(state === "full");
      this.drawnKey = "";
      this.styleLines(state);
    }
    const key = `${state}|${this.fill.toFixed(3)}|${this.pressed ? 1 : 0}`;
    if (key !== this.drawnKey) {
      this.drawnKey = key;
      this.draw(state);
    }
    // Empty: "DEPOSIT" over the cap ("2h"). With money: the amount (rounded down) over "COLLECT".
    this.line1.setText(state === "empty" ? "DEPOSIT" : formatMoney(view.amount, "down"));
    this.line2.setText(state === "empty" ? formatHours(view.capSeconds) : "COLLECT");

    const showBadge = state === "empty" && view.canUpgrade;
    if (showBadge !== this.badgeShown) {
      this.badgeShown = showBadge;
      this.badge.setVisible(showBadge);
      if (showBadge) this.scene.tweens.add({ targets: this.badge, scale: { from: 0, to: 1 }, duration: T.pop, ease: "Back.out" });
    }
    // Full: a slow glint every 3 s (it asks for an action).
    if (state === "full" && timeMs - this.lastGlint >= GLINT_EVERY_MS) {
      this.lastGlint = timeMs;
      this.shineSweep();
    }
  }

  private styleLines(state: ChipState): void {
    const empty = state === "empty";
    const top = empty ? FONT.tiny : FONT.small;
    const bottom = empty ? FONT.small : FONT.tiny;
    this.line1.setFontSize(top.size).setLetterSpacing(empty ? 2 : 0).setY(empty ? 12 : 6);
    this.line2.setFontSize(bottom.size).setLetterSpacing(empty ? 0 : 2).setY(empty ? 32 : 30);
    styleText(this.line1, empty ? CSS.lightMuted : CSS.textDark, 0);
    styleText(this.line2, empty ? CSS.white : CSS.textDark, empty ? FONT.small.stroke : 0);
  }

  private draw(state: ChipState): void {
    const down = this.pressed ? EDGE : 0;
    this.face.y = down;
    const empty = state === "empty";
    const fill = empty ? COLOR.bgSlate : COLOR.card;
    const edgeColor = empty ? 0x1b1f3a : MEANING.coin.edge;
    const g = this.edge;
    g.clear();
    g.fillStyle(COLOR.outline, 1);
    g.fillRoundedRect(-2, -2 + down, BOX.w + 4, BOX.h + EDGE - down + 4, RADIUS + 2);
    g.fillStyle(edgeColor, 1);
    g.fillRoundedRect(0, down, BOX.w, BOX.h + EDGE - down, RADIUS);
    this.bg.clear();
    this.bg.fillStyle(fill, 1);
    this.bg.fillRoundedRect(0, 0, BOX.w, BOX.h, RADIUS);
    if (!empty) {
      this.bg.lineStyle(3, MEANING.coin.fill, 1);
      this.bg.strokeRoundedRect(3, 3, BOX.w - 6, BOX.h - 6, RADIUS - 3);
    }
    this.jar.clear();
    drawJar(this.jar, JAR.cx, JAR.cy, JAR.w, JAR.h, this.fill, state === "full");
    this.bar.clear();
    if (!empty) {
      this.bar.fillStyle(COLOR.track, 0.35);
      this.bar.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
      const w = BAR.w * this.fill;
      if (w >= 2) {
        this.bar.fillStyle(state === "full" ? MEANING.goal.fill : MEANING.progress.edge, 1);
        this.bar.fillRoundedRect(BAR.x, BAR.y, w, BAR.h, Math.min(BAR.h / 2, w / 2));
      }
    }
  }

  private setPressed(on: boolean): void {
    if (this.pressed === on) return;
    this.pressed = on;
    this.drawnKey = "";
  }

  private shineSweep(): void {
    this.shine.setVisible(true).setX(-30);
    this.scene.tweens.add({ targets: this.shine, x: BOX.w + 30, duration: 450, ease: "Quad.inOut", onComplete: () => this.shine.setVisible(false) });
  }

  /** A short absence filled the deposit (§4.4): pop and a "+$X" float rising from the chip. */
  filled(amount: number): void {
    this.scene.tweens.add({ targets: this.root, scale: { from: 1.08, to: 1 }, duration: T.pop, ease: "Back.out" });
    this.float(`+${formatMoney(amount, "down")}`, CSS.coin);
  }

  /** The cap went up: "+1h" float. */
  capUp(extraHours: number): void {
    this.scene.tweens.add({ targets: this.line2, scale: { from: 1.3, to: 1 }, duration: T.pop, ease: "Back.out" });
    this.float(`+${extraHours}h`, CSS.income);
  }

  private float(text: string, color: string): void {
    const x = BOX.x + BOX.w / 2;
    const y = BOX.y + BOX.h + 16;
    const t = addText(this.scene, x, y, text, FONT.small, color, true).setOrigin(0.5).setDepth(DEPTH.feedback + 1);
    this.scene.tweens.add({ targets: t, y: y - 32, duration: T.float, ease: "Cubic.out" });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: T.float - 300, duration: 300, onComplete: () => t.destroy() });
  }

  /** Where coins fly from when collecting from the chip. */
  jarCenter(): { x: number; y: number } {
    return { x: BOX.x + JAR.cx, y: BOX.y + JAR.cy };
  }
}
