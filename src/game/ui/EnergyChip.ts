/** The energy on the right of the HUD: "7/10". A tap says when the next one comes. Nothing is drawn before the raids' era. */
import * as Phaser from "phaser";
import { drawBattery } from "./raidArt";
import { COLOR, CSS, DEPTH, FONT, HIT_PAD, T, addText, fitWidth, getLook } from "./theme";

const BOX = { x: 560, y: 24, w: 144, h: 48 };
const TEXT_X = 60;

export class EnergyChip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly text: Phaser.GameObjects.Text;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(BOX.x, BOX.y).setDepth(DEPTH.hud).setVisible(false);
    const g = scene.add.graphics();
    g.fillStyle(getLook().panel, 1);
    g.fillRoundedRect(0, 0, BOX.w, BOX.h, BOX.h / 2);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(0, 0, BOX.w, BOX.h, BOX.h / 2);
    drawBattery(g, 34, BOX.h / 2);
    this.text = addText(scene, TEXT_X, BOX.h / 2, "", FONT.small, CSS.white, true).setOrigin(0, 0.5);
    const zone = scene.add.zone(BOX.w / 2, BOX.h / 2, BOX.w + HIT_PAD * 2, BOX.h + HIT_PAD * 2).setInteractive();
    zone.on("pointerup", onTap);
    this.root.add([g, this.text, zone]);
  }

  update(text: string | null): void {
    this.root.setVisible(text !== null);
    if (text === null || text === this.text.text) return;
    if (this.text.text !== "") this.scene.tweens.add({ targets: this.root, scaleY: { from: 1.12, to: 1 }, duration: T.flash });
    this.text.setText(text);
    fitWidth(this.text, BOX.w - TEXT_X - 12);
  }
}
