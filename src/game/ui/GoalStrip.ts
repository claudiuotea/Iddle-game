/**
 * Goal strip (docs/ui/garage-screen.md §6): what to buy next, how close it is, roughly how long.
 * x 16–568; the buy-amount toggle sits to its right (BuyToggle.ts).
 * A reusable component: it only takes a label, have, price, ETA and state, so M4's era goal can use it.
 */
import * as Phaser from "phaser";
import { formatMoney, formatTime } from "../format";
import { COLOR, CSS, DEPTH, FONT, MEANING, addText, styleText } from "./theme";

const BOX = { x: 16, y: 176, w: 552, h: 80 };
const TEXT_X = 88;
const RIGHT = 552;
const LABEL_MAX_W = 360;
const BAR = { x: TEXT_X, y: 224, w: 368, h: 20 };

export interface GoalStripData {
  /** "Unlock Motorbike", "Buy Tap Gloves", shown as "Next: …" or "…!". Without a price: a message, shown as it is. */
  label: string;
  /** Unique id of the goal, to animate when it changes. */
  key: string;
  /** Coins the player has: only fills the bar (not shown as a number; the HUD shows coins). */
  have: number;
  /** null: no price and no bar. */
  price: number | null;
  /** null: no ETA shown (e.g. income is 0). */
  etaSeconds: number | null;
  affordable: boolean;
  /** Tapping the strip opens something (the Shop): a "›" chevron shows it while affordable. */
  opensSheet: boolean;
}

export class GoalStrip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly content: Phaser.GameObjects.Container;
  private readonly label: Phaser.GameObjects.Text;
  private readonly price: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly eta: Phaser.GameObjects.Text;
  private readonly chevron: Phaser.GameObjects.Text;
  private key = "";
  private boxKey = "";
  private lastBeat = -1;
  /** Glow pulse factor on top of the fit-to-width scale of the label. */
  private readonly pulse = { s: 1 };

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
    this.label = addText(scene, TEXT_X, BOX.y + 10, "", FONT.body, CSS.white, true);
    this.price = addText(scene, RIGHT, BOX.y + 14, "", FONT.small, CSS.white, true).setOrigin(1, 0);
    this.bar = scene.add.graphics();
    this.eta = addText(scene, RIGHT, BAR.y + BAR.h / 2, "", FONT.small, CSS.lightMuted, true).setOrigin(1, 0.5);
    // "›" at x 528–552: the strip opens the Shop.
    this.chevron = addText(scene, RIGHT - 12, BOX.y + BOX.h / 2, "›", FONT.title, CSS.white, true).setOrigin(0.5);
    this.content.add([this.label, this.price, this.bar, this.eta, this.chevron]);
    const zone = scene.add.zone(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2, BOX.w, BOX.h).setInteractive();
    zone.on("pointerup", onTap);
    this.root.add([this.box, icon, this.content, zone]);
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
      this.scene.tweens.add({ targets: this.pulse, s: { from: 1.08, to: 1 }, duration: 300, ease: "Quad.out" });
    }
    this.lastBeat = beat;

    this.label.setText(data.price === null ? data.label : affordable ? `${data.label}!` : `Next: ${data.label}`);
    styleText(this.label, CSS.white, affordable ? FONT.body.stroke + 4 : 0);
    // Scale down to fit the max width (Text.width is the unscaled width).
    this.label.setScale(Math.min(1, LABEL_MAX_W / this.label.width) * this.pulse.s);
    const priced = data.price !== null;
    this.chevron.setVisible(affordable && data.opensSheet);
    this.price.setVisible(priced && !affordable);
    this.bar.setVisible(priced);
    this.eta.setVisible(priced && !affordable && data.etaSeconds !== null);
    if (data.price === null) {
      this.label.setY(BOX.y + BOX.h / 2 - this.label.displayHeight / 2);
      return;
    }
    this.label.setY(BOX.y + 10);
    this.price.setText(formatMoney(data.price, "up"));
    if (data.etaSeconds !== null) this.eta.setText(`~${formatTime(data.etaSeconds)}`);
    const frac = Math.min(1, data.have / data.price);
    const g = this.bar;
    g.clear();
    g.fillStyle(COLOR.track, 0.5);
    g.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    if (frac > 0) {
      g.fillStyle(MEANING.progress.fill, 1);
      g.fillRoundedRect(BAR.x, BAR.y, Math.max(BAR.h, BAR.w * frac), BAR.h, BAR.h / 2);
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
  }
}
