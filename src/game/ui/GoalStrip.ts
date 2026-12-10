/**
 * Goal strip (docs/ui/garage-screen.md §6): what to buy next, how close it is, roughly how long.
 * A reusable component: it only takes a label, have, price, ETA and state, so M4's era goal can use it.
 */
import * as Phaser from "phaser";
import { formatMoney, formatTime } from "../format";
import { COLOR, CSS, DEPTH, FONT, MEANING, addText, styleText } from "./theme";

const BOX = { x: 16, y: 176, w: 688, h: 80 };
const BAR = { x: 88, y: 224, w: 480, h: 20 };

export interface GoalStripData {
  /** "Unlock Motorbike", "Garage Lights", or a message when there is no goal. */
  label: string;
  /** Unique id of the goal, to animate when it changes. */
  key: string;
  have: number;
  /** null: no price and no bar. */
  price: number | null;
  etaSeconds: number | null;
  affordable: boolean;
}

export class GoalStrip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly content: Phaser.GameObjects.Container;
  private readonly label: Phaser.GameObjects.Text;
  private readonly amounts: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly eta: Phaser.GameObjects.Text;
  private key = "";
  private boxKey = "";
  private lastBeat = -1;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud);
    this.box = scene.add.graphics();
    const icon = scene.add.graphics();
    const cx = BOX.x + 12 + 28;
    const cy = BOX.y + BOX.h / 2;
    icon.fillStyle(COLOR.white, 1);
    icon.fillCircle(cx, cy, 26);
    icon.fillStyle(MEANING.goal.fill, 1);
    icon.fillCircle(cx, cy, 19);
    icon.fillStyle(COLOR.white, 1);
    icon.fillCircle(cx, cy, 12);
    icon.fillStyle(MEANING.goal.fill, 1);
    icon.fillCircle(cx, cy, 5);
    icon.lineStyle(3, COLOR.outline, 1);
    icon.strokeCircle(cx, cy, 26);
    this.content = scene.add.container(0, 0);
    this.label = addText(scene, BAR.x, BOX.y + 10, "", FONT.body, CSS.white, true);
    this.amounts = addText(scene, BOX.x + BOX.w - 16, BOX.y + 14, "", FONT.small, CSS.white, true).setOrigin(1, 0);
    this.bar = scene.add.graphics();
    this.eta = addText(scene, BOX.x + BOX.w - 16, BAR.y + BAR.h / 2, "", FONT.small, CSS.lightMuted, true).setOrigin(1, 0.5);
    this.content.add([this.label, this.amounts, this.bar, this.eta]);
    const zone = scene.add.zone(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2, BOX.w, BOX.h).setInteractive();
    zone.on("pointerup", onTap);
    this.root.add([this.box, icon, this.content, zone]);
  }

  update(data: GoalStripData, timeMs: number): void {
    if (data.key !== this.key) {
      if (this.key !== "") {
        // New goal slides in from the right.
        this.scene.tweens.add({ targets: this.content, x: { from: 60, to: 0 }, alpha: { from: 0, to: 1 }, duration: 300, ease: "Cubic.out" });
      }
      this.key = data.key;
    }
    const affordable = data.affordable;
    const boxKey = affordable ? "goal" : "slate";
    if (boxKey !== this.boxKey) {
      this.boxKey = boxKey;
      this.box.clear();
      this.box.fillStyle(affordable ? MEANING.goal.fill : COLOR.bgSlate, 1);
      this.box.fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
      this.box.lineStyle(4, affordable ? COLOR.outline : MEANING.goal.fill, 1);
      this.box.strokeRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    }
    // Glow pulse every 1.5 s while affordable.
    const beat = Math.floor(timeMs / 1500);
    if (affordable && beat !== this.lastBeat) {
      this.scene.tweens.add({ targets: this.label, scale: { from: 1.08, to: 1 }, duration: 300, ease: "Quad.out" });
    }
    this.lastBeat = beat;

    this.label.setText(affordable ? `${data.label}!` : `Next: ${data.label}`);
    styleText(this.label, CSS.white, affordable ? FONT.body.stroke + 4 : 0);
    const priced = data.price !== null;
    this.amounts.setVisible(priced && !affordable);
    this.bar.setVisible(priced);
    this.eta.setVisible(priced && !affordable);
    if (data.price === null) {
      this.label.setY(BOX.y + BOX.h / 2 - this.label.height / 2);
      return;
    }
    this.label.setY(BOX.y + 10);
    this.amounts.setText(`${formatMoney(data.have, "down")} / ${formatMoney(data.price, "up")}`);
    this.eta.setText(data.etaSeconds === null ? "—" : `~${formatTime(data.etaSeconds)}`);
    const frac = Math.min(1, data.have / data.price);
    const g = this.bar;
    const w = affordable ? BOX.x + BOX.w - 16 - BAR.x : BAR.w;
    g.clear();
    g.fillStyle(COLOR.track, 0.5);
    g.fillRoundedRect(BAR.x, BAR.y, w, BAR.h, BAR.h / 2);
    if (frac > 0) {
      g.fillStyle(MEANING.progress.fill, 1);
      g.fillRoundedRect(BAR.x, BAR.y, Math.max(BAR.h, w * frac), BAR.h, BAR.h / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(BAR.x, BAR.y, w, BAR.h, BAR.h / 2);
  }
}
