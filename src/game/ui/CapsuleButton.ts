/** CAPSULE in the fourth place of the bottom bar. Invisible and not tappable before its era. Simple drawing until M10. */
import * as Phaser from "phaser";
import type { CapsuleButtonTexts } from "../capsuleTexts";
import { navSlot } from "./BottomNav";
import { COLOR, CSS, FONT, MEANING, T, addText, fitWidth } from "./theme";

const LABEL_W = 120;
const AWAY_ALPHA = 0.45;

/** The capsule around (0, 0), about 60 high at scale 1. */
export function drawCapsule(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(MEANING.goal.fill, 1);
  g.fillRect(-20, 20, 40, 8);
  g.fillStyle(COLOR.white, 1);
  const shape = [-12, -28, 12, -28, 28, 20, -28, 20];
  const points: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < shape.length; i += 2) points.push(new Phaser.Math.Vector2(shape[i]!, shape[i + 1]!));
  g.fillPoints(points, true);
  g.lineStyle(3, COLOR.outline, 1);
  g.strokePoints(points, true, true);
  g.strokeRect(-20, 20, 40, 8);
  g.fillStyle(MEANING.auto.fill, 1);
  g.fillCircle(0, -2, 9);
  g.strokeCircle(0, -2, 9);
}

export class CapsuleButton {
  private readonly root: Phaser.GameObjects.Container;
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly badge: Phaser.GameObjects.Container;
  private key = "";

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    const slot = navSlot(scene, 3, onTap);
    this.root = slot.root.setVisible(false);
    this.art = scene.add.graphics();
    drawCapsule(this.art);
    this.badge = scene.add.container(28, -30).setVisible(false);
    const bg = scene.add.graphics();
    bg.fillStyle(MEANING.buy.fill, 1);
    bg.fillCircle(0, 0, 16);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 16);
    this.badge.add([bg, addText(scene, 0, 0, "!", FONT.tiny, CSS.white, true).setOrigin(0.5)]);
    slot.icon.add([this.art, this.badge]);
    this.label = addText(scene, 0, 40, "", FONT.tiny, CSS.white, true).setOrigin(0.5);
    slot.root.add(this.label);
  }

  update(texts: CapsuleButtonTexts | null): void {
    this.root.setVisible(texts !== null);
    if (texts === null) return;
    const key = `${texts.kind}|${texts.label}`;
    if (key === this.key) return;
    this.key = key;
    this.label.setText(texts.label);
    fitWidth(this.label, LABEL_W);
    const flying = texts.kind === "flying";
    this.art.setAlpha(flying ? AWAY_ALPHA : 1);
    if (this.badge.visible !== flying) return;
    this.badge.setVisible(!flying);
    if (!flying) this.scene.tweens.add({ targets: this.badge, scale: { from: 1.4, to: 1 }, duration: T.pop, ease: "Back.out" });
  }
}
