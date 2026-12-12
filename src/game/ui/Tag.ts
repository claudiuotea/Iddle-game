/** A small colored label on the corner of a button or card: "−10%" on a lowered price, "RUSH" on the vehicle of a rush order. */
import * as Phaser from "phaser";
import { COLOR, CSS, FONT, MEANING, T, addText, type ColorPair } from "./theme";

const H = 28;

export class Tag extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private shown: string | null = null;

  /** (x, y) is its center. */
  constructor(scene: Phaser.Scene, x: number, y: number, private readonly colors: ColorPair = MEANING.turbo) {
    super(scene, x, y);
    this.bg = scene.add.graphics();
    this.label = addText(scene, 0, 0, "", FONT.tiny, CSS.white, true).setOrigin(0.5);
    this.add([this.bg, this.label]);
    this.setVisible(false).setAngle(4);
  }

  setTag(text: string | null): void {
    if (text === this.shown) return;
    const appeared = this.shown === null;
    this.shown = text;
    this.setVisible(text !== null);
    if (text === null) return;
    this.label.setText(text);
    const w = this.label.width + 20;
    this.bg.clear();
    this.bg.fillStyle(this.colors.fill, 1);
    this.bg.fillRoundedRect(-w / 2, -H / 2, w, H, 10);
    this.bg.lineStyle(3, COLOR.outline, 1);
    this.bg.strokeRoundedRect(-w / 2, -H / 2, w, H, 10);
    if (appeared) this.scene.tweens.add({ targets: this, scale: { from: 1.5, to: 1 }, duration: T.pop, ease: "Back.out" });
  }
}
