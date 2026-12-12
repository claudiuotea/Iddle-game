/**
 * Goal strip (docs/ui/garage-screen.md §6, docs/ui/era-change.md §2): what to buy next, how close it is, roughly how
 * long. Orange for things to buy; purple for the next era, where the strip is the button that opens the moving screen.
 * x 16–568; the buy-amount toggle sits to its right (BuyToggle.ts).
 */
import * as Phaser from "phaser";
import { formatMoney } from "../format";
import type { GoalStripData } from "../screenTexts";
import { playSfx } from "../sound";
import { COLOR, CSS, DEPTH, FONT, MEANING, addText, fitWidth, getLook, styleText } from "./theme";

const BOX = { x: 16, y: 176, w: 552, h: 80 };
const TEXT_X = 88;
const RIGHT = 552;
const LABEL_MAX_W = 360;
const BAR = { x: TEXT_X, y: 224, w: 368, h: 20 };
const ICON = { x: BOX.x + 12 + 28, y: BOX.y + BOX.h / 2 };
/** The ACCEPT button of a rush order. The whole strip is the target. */
const ACCEPT = { x: RIGHT - 144, y: BOX.y + 10, w: 144, h: 54 };
const BEAT_MS = 1500;
/** The purple strip's 3D edge: it looks like a button. */
const ERA_EDGE = 6;

export class GoalStrip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly icon: Phaser.GameObjects.Graphics;
  private readonly content: Phaser.GameObjects.Container;
  private readonly label: Phaser.GameObjects.Text;
  private readonly call: Phaser.GameObjects.Text;
  private readonly price: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly eta: Phaser.GameObjects.Text;
  private readonly chevron: Phaser.GameObjects.Text;
  private readonly accept: Phaser.GameObjects.Container;
  private iconName: GoalStripData["icon"] | null = null;
  private lastHelp: GoalStripData["icon"] | null = null;
  private key = "";
  private boxKey = "";
  private lastBeat = -1;
  /** The era goal could not be paid in an earlier frame: the first time it can deserves a small celebration. */
  private waitedForEra = false;
  private celebratedEra = false;
  /** Glow pulse factor on top of the fit-to-width scale of the label. */
  private readonly pulse = { s: 1 };

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud);
    this.box = scene.add.graphics();
    this.icon = scene.add.graphics();
    this.content = scene.add.container(0, 0);
    this.label = addText(scene, TEXT_X, BOX.y + 10, "", FONT.body, CSS.white, true);
    this.call = addText(scene, TEXT_X, BOX.y + 43, "", FONT.small, CSS.white, true);
    this.price = addText(scene, RIGHT, BOX.y + 14, "", FONT.small, CSS.white, true).setOrigin(1, 0);
    this.bar = scene.add.graphics();
    this.eta = addText(scene, RIGHT, BAR.y + BAR.h / 2, "", FONT.small, CSS.lightMuted, true).setOrigin(1, 0.5);
    // "›" at x 528–552: the strip opens something.
    this.chevron = addText(scene, RIGHT - 12, BOX.y + BOX.h / 2, "›", FONT.title, CSS.white, true).setOrigin(0.5);
    this.accept = this.buildAccept();
    this.content.add([this.label, this.call, this.price, this.bar, this.eta, this.chevron, this.accept]);
    const zone = scene.add.zone(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2, BOX.w, BOX.h).setInteractive();
    zone.on("pointerup", onTap);
    this.root.add([this.box, this.icon, this.content, zone]);
  }

  private buildAccept(): Phaser.GameObjects.Container {
    const g = this.scene.add.graphics();
    g.fillStyle(COLOR.outline, 1);
    g.fillRoundedRect(ACCEPT.x - 2, ACCEPT.y - 2, ACCEPT.w + 4, ACCEPT.h + 10, 16);
    g.fillStyle(MEANING.buy.edge, 1);
    g.fillRoundedRect(ACCEPT.x, ACCEPT.y, ACCEPT.w, ACCEPT.h + 6, 14);
    g.fillStyle(MEANING.buy.fill, 1);
    g.fillRoundedRect(ACCEPT.x, ACCEPT.y, ACCEPT.w, ACCEPT.h, 14);
    const text = addText(this.scene, ACCEPT.x + ACCEPT.w / 2, ACCEPT.y + ACCEPT.h / 2, "ACCEPT", FONT.income, CSS.white, true).setOrigin(0.5);
    return this.scene.add.container(0, 0, [g, text]).setVisible(false);
  }

  /** Where the coins of a finished rush order start. */
  center(): { x: number; y: number } {
    return { x: BOX.x + BOX.w / 2, y: BOX.y + BOX.h / 2 };
  }

  /** Hides the strip (the another-tab banner takes its place); slides out to the right. */
  hide(): void {
    this.scene.tweens.add({ targets: this.root, x: 120, alpha: 0, duration: 300, ease: "Cubic.in", onComplete: () => this.root.setVisible(false) });
  }

  update(data: GoalStripData, timeMs: number): void {
    if (data.key !== this.key) {
      if (this.key !== "") {
        // New goal slides in from the right.
        this.scene.tweens.add({ targets: this.content, x: { from: 60, to: 0 }, alpha: { from: 0, to: 1 }, duration: 300, ease: "Cubic.out" });
      }
      this.key = data.key;
    }
    const { affordable } = data;
    const era = data.look !== "goal";
    this.drawBox(data.look, affordable);
    this.showIcon(data.icon, (era ? MEANING.era : MEANING.goal).fill);
    this.celebrate(era && affordable, timeMs);

    // Glow pulse every 1.5 s while affordable.
    const beat = Math.floor(timeMs / BEAT_MS);
    if (affordable && beat !== this.lastBeat) {
      this.scene.tweens.add({ targets: this.pulse, s: { from: 1.08, to: 1 }, duration: 300, ease: "Quad.out" });
      if (era) this.scene.tweens.add({ targets: this.icon, y: -6, duration: 120, yoyo: true, ease: "Quad.out" });
    }
    this.lastBeat = beat;

    this.label.setText(data.label);
    styleText(this.label, CSS.white, affordable ? FONT.body.stroke + 4 : 0);
    // Scale down to fit the max width (Text.width is the unscaled width).
    const labelW = data.offer === null ? LABEL_MAX_W : ACCEPT.x - TEXT_X - 12;
    this.label.setScale(Math.min(1, labelW / this.label.width) * this.pulse.s);
    const call = data.offer ?? (affordable ? data.call : null);
    this.accept.setVisible(data.offer !== null);
    this.call.setVisible(call !== null).setText(call ?? "");
    this.chevron.setVisible(affordable && data.opensSheet);
    this.price.setVisible(!affordable && data.offer === null).setText(formatMoney(data.price, data.icon === "rush" ? "down" : "up"));
    styleText(this.price, data.onSale ? CSS.turboLight : CSS.white, FONT.small.stroke);
    this.eta.setVisible(data.wait !== null).setText(data.wait ?? "");
    fitWidth(this.eta, RIGHT - BAR.x - BAR.w - 10);
    this.bar.setVisible(call === null);
    if (call === null) this.drawBar(Math.min(1, data.have / data.price), era ? MEANING.era.fill : MEANING.progress.fill);
  }

  private drawBox(look: GoalStripData["look"], affordable: boolean): void {
    const key = `${look}|${affordable}`;
    if (key === this.boxKey) return;
    this.boxKey = key;
    const era = look !== "goal";
    const colors = era ? MEANING.era : MEANING.goal;
    const g = this.box;
    g.clear();
    if (era && affordable) {
      g.fillStyle(COLOR.outline, 1);
      g.fillRoundedRect(BOX.x - 2, BOX.y - 2, BOX.w + 4, BOX.h + ERA_EDGE + 4, 22);
      g.fillStyle(colors.edge, 1);
      g.fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h + ERA_EDGE, 20);
    }
    g.fillStyle(affordable ? colors.fill : getLook().panel, 1);
    g.fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    g.lineStyle(4, affordable ? COLOR.outline : colors.fill, 1);
    g.strokeRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    if (era && affordable) {
      // Stands out on the violet Galaxy too.
      g.lineStyle(2, COLOR.white, 0.6);
      g.strokeRoundedRect(BOX.x + 4, BOX.y + 4, BOX.w - 8, BOX.h - 8, 16);
    }
    // The icon's color depends on the box: draw it again.
    this.iconName = null;
  }

  /** A hint or rush order changes the icon, with one pop and one soft sound. */
  private showIcon(icon: GoalStripData["icon"], color: number): void {
    if (icon === this.iconName) return;
    const isHelp = icon === "piggy" || icon === "rush";
    if (isHelp && this.lastHelp !== icon) {
      this.scene.tweens.add({ targets: this.icon, y: -8, duration: 140, yoyo: true, ease: "Quad.out" });
      playSfx(icon === "piggy" ? "sfx.hint" : "sfx.rushOrder", this.scene.time.now);
    }
    this.lastHelp = isHelp ? icon : null;
    this.iconName = icon;
    this.drawIcon(icon, color);
  }

  private drawIcon(look: GoalStripData["icon"], color: number): void {
    const g = this.icon;
    const { x, y } = ICON;
    g.clear();
    g.fillStyle(COLOR.white, 1);
    g.fillCircle(x, y, 26);
    g.fillStyle(color, 1);
    if (look === "goal") {
      g.fillCircle(x, y, 19);
      g.fillStyle(COLOR.white, 1);
      g.fillCircle(x, y, 12);
      g.fillStyle(color, 1);
      g.fillCircle(x, y, 5);
    } else if (look === "house") {
      // A house with an arrow up.
      g.fillTriangle(x - 19, y - 1, x + 19, y - 1, x, y - 19);
      g.fillRect(x - 13, y - 2, 26, 17);
      g.fillStyle(COLOR.white, 1);
      g.fillTriangle(x - 7, y + 3, x + 7, y + 3, x, y - 6);
      g.fillRect(x - 2.5, y + 2, 5, 9);
    } else if (look === "piggy") {
      g.fillEllipse(x - 1, y + 1, 32, 24);
      g.fillCircle(x + 13, y - 1, 8);
      g.fillRect(x + 17, y - 3, 5, 7);
      g.fillRect(x - 11, y + 8, 6, 10);
      g.fillRect(x + 4, y + 8, 6, 10);
      g.fillTriangle(x + 4, y - 8, x + 13, y - 8, x + 10, y - 17);
      g.fillStyle(COLOR.white, 1);
      g.fillRect(x - 7, y - 9, 12, 3);
      g.fillCircle(x + 14, y - 3, 2);
    } else if (look === "rush") {
      // A stopwatch.
      g.fillCircle(x, y + 2, 17);
      g.fillRect(x - 4, y - 21, 8, 7);
      g.fillStyle(COLOR.white, 1);
      g.fillCircle(x, y + 2, 12);
      g.lineStyle(4, color, 1);
      g.lineBetween(x, y + 2, x, y - 6);
      g.lineBetween(x, y + 2, x + 6, y + 5);
    } else {
      // A rocket.
      g.fillTriangle(x - 8, y - 8, x + 8, y - 8, x, y - 21);
      g.fillRect(x - 8, y - 8, 16, 20);
      g.fillTriangle(x - 8, y + 1, x - 8, y + 12, x - 16, y + 14);
      g.fillTriangle(x + 8, y + 1, x + 8, y + 12, x + 16, y + 14);
      g.fillStyle(MEANING.goal.fill, 1);
      g.fillTriangle(x - 5, y + 13, x + 5, y + 13, x, y + 21);
      g.fillStyle(COLOR.white, 1);
      g.fillCircle(x, y - 3, 4);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeCircle(x, y, 26);
  }

  private drawBar(frac: number, color: number): void {
    const g = this.bar;
    g.clear();
    g.fillStyle(COLOR.track, 0.5);
    g.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    if (frac > 0) {
      g.fillStyle(color, 1);
      g.fillRoundedRect(BAR.x, BAR.y, Math.max(BAR.h, BAR.w * frac), BAR.h, BAR.h / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
  }

  /** The next era just came within reach, once per era: a shine across the strip and 12 purple sparks. */
  private celebrate(eraAffordable: boolean, timeMs: number): void {
    if (!eraAffordable) {
      this.waitedForEra = true;
      return;
    }
    if (!this.waitedForEra || this.celebratedEra) return;
    this.celebratedEra = true;
    playSfx("sfx.goalReady", timeMs);
    const shine = this.scene.add.rectangle(BOX.x + 30, BOX.y + BOX.h / 2, 30, BOX.h - 12, COLOR.white, 0.45);
    this.root.add(shine);
    this.scene.tweens.add({ targets: shine, x: BOX.x + BOX.w - 30, duration: 450, ease: "Quad.inOut", onComplete: () => shine.destroy() });
    for (let i = 0; i < 12; i++) {
      const x = BOX.x + (BOX.w * (i + 0.5)) / 12;
      const up = i % 2 === 0;
      const spark = this.scene.add.star(x, up ? BOX.y : BOX.y + BOX.h, 4, 4, 11, MEANING.era.fill).setStrokeStyle(2, COLOR.white);
      this.root.add(spark);
      this.scene.tweens.add({
        targets: spark,
        x: x + (i - 5.5) * 6,
        y: spark.y + (up ? -50 : 50),
        angle: 180,
        alpha: 0,
        duration: 700,
        ease: "Cubic.out",
        onComplete: () => spark.destroy(),
      });
    }
  }
}
