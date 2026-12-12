/**
 * The Turbo meter: a ring in the second place of the bottom bar, under the thumb (docs/ui/era-change.md §11.1-11.2).
 * Invisible and not tappable before its era.
 */
import * as Phaser from "phaser";
import type { TurboButtonTexts } from "../turboTexts";
import { navSlot } from "./BottomNav";
import { COLOR, CSS, FONT, MEANING, T, addText, getLook, styleText } from "./theme";

const R = 30;
const RING = 9;
const HOP_MS = 3000;

/** A lightning bolt around (0, 0), about `size` high. */
export function drawBolt(g: Phaser.GameObjects.Graphics, size: number, color: number): void {
  const s = size / 40;
  const points = [4, -20, -12, 3, -1, 3, -4, 20, 12, -4, 1, -4].map((v) => v * s);
  const shape: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < points.length; i += 2) shape.push(new Phaser.Math.Vector2(points[i]!, points[i + 1]!));
  g.fillStyle(color, 1);
  g.fillPoints(shape, true);
  g.lineStyle(3, COLOR.outline, 1);
  g.strokePoints(shape, true, true);
}

export class TurboButton {
  private readonly root: Phaser.GameObjects.Container;
  private readonly icon: Phaser.GameObjects.Container;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly badge: Phaser.GameObjects.Container;
  private key = "";
  private lastHop = 0;

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    const slot = navSlot(scene, 1, onTap);
    this.root = slot.root.setVisible(false);
    this.icon = scene.add.container(0, -4);
    this.ring = scene.add.graphics();
    this.badge = scene.add.container(26, -26);
    const bg = scene.add.graphics();
    bg.fillStyle(MEANING.buy.fill, 1);
    bg.fillCircle(0, 0, 16);
    bg.lineStyle(3, COLOR.outline, 1);
    bg.strokeCircle(0, 0, 16);
    this.badge.add([bg, addText(scene, 0, 0, "!", FONT.tiny, CSS.white, true).setOrigin(0.5)]);
    this.icon.add([this.ring, this.badge]);
    slot.icon.add(this.icon);
    this.label = addText(scene, 0, 40, "", FONT.tiny, CSS.white, true).setOrigin(0.5);
    slot.root.add(this.label);
  }

  /** A counted tap filled it a little. */
  kick(): void {
    this.scene.tweens.add({ targets: this.icon, scale: { from: 1.1, to: 1 }, duration: T.flash, ease: "Quad.out" });
  }

  update(texts: TurboButtonTexts | null, timeMs: number): void {
    this.root.setVisible(texts !== null);
    if (texts === null) return;
    const full = texts.kind === "full";
    if (full && timeMs - this.lastHop > HOP_MS) {
      this.lastHop = timeMs;
      this.scene.tweens.add({ targets: this.icon, y: -16, duration: 140, yoyo: true, ease: "Quad.out" });
    }
    const key = `${texts.kind}|${texts.fill.toFixed(3)}|${texts.label}`;
    if (key === this.key) return;
    this.key = key;
    this.label.setText(texts.label);
    styleText(this.label, full ? CSS.turboLight : CSS.white, FONT.tiny.stroke);
    this.badge.setVisible(full);
    this.draw(texts);
  }

  private draw({ kind, fill }: TurboButtonTexts): void {
    const g = this.ring;
    const color = kind === "resting" ? MEANING.disabled.fill : MEANING.turbo.fill;
    g.clear();
    g.fillStyle(kind === "full" ? color : getLook().panel, 1);
    g.fillCircle(0, 0, R);
    if (kind !== "full") {
      g.lineStyle(RING, COLOR.track, 1);
      g.strokeCircle(0, 0, R);
      if (fill > 0) {
        g.lineStyle(RING, color, 1);
        g.beginPath();
        g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, fill), false);
        g.strokePath();
      }
    }
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeCircle(0, 0, R + RING / 2);
    drawBolt(g, 36, kind === "filling" ? MEANING.turbo.fill : kind === "full" ? COLOR.white : MEANING.disabled.fill);
  }
}
