/** The shields under the energy chip (docs/ui/defending.md §4.1): one pip per shield, filled or empty. Nothing is drawn before the era of defending. */
import * as Phaser from "phaser";
import { COLOR, DEPTH, HIT_PAD, MEANING, T, getLook } from "./theme";

const BOX = { x: 560, y: 88, w: 144, h: 48 };
const PIP = { w: 32, h: 36, gap: 4 };

/** A shield of `w` × `h` around (x, y). */
export function drawShield(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, owned: boolean): void {
  const points = [
    new Phaser.Math.Vector2(x - w / 2, y - h / 2 + h * 0.12),
    new Phaser.Math.Vector2(x, y - h / 2),
    new Phaser.Math.Vector2(x + w / 2, y - h / 2 + h * 0.12),
    new Phaser.Math.Vector2(x + w / 2, y + h * 0.05),
    new Phaser.Math.Vector2(x, y + h / 2),
    new Phaser.Math.Vector2(x - w / 2, y + h * 0.05),
  ];
  if (owned) {
    g.fillStyle(MEANING.shield.fill, 1);
    g.fillPoints(points, true);
    g.fillStyle(COLOR.white, 0.7);
    g.fillCircle(x - w * 0.18, y - h * 0.18, Math.max(2, w * 0.1));
  }
  g.lineStyle(3, COLOR.outline, owned ? 1 : 0.5);
  g.strokePoints(points, true, true);
}

export class ShieldChip {
  private readonly root: Phaser.GameObjects.Container;
  private readonly pips: Phaser.GameObjects.Graphics;
  private key = "";

  constructor(private readonly scene: Phaser.Scene, onTap: () => void) {
    this.root = scene.add.container(BOX.x, BOX.y).setDepth(DEPTH.hud).setVisible(false);
    const g = scene.add.graphics();
    g.fillStyle(getLook().panel, 1);
    g.fillRoundedRect(0, 0, BOX.w, BOX.h, BOX.h / 2);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(0, 0, BOX.w, BOX.h, BOX.h / 2);
    this.pips = scene.add.graphics();
    const zone = scene.add.zone(BOX.w / 2, BOX.h / 2, BOX.w + HIT_PAD * 2, BOX.h + HIT_PAD * 2).setInteractive();
    zone.on("pointerup", onTap);
    this.root.add([g, this.pips, zone]);
  }

  update(pips: { owned: number; max: number } | null): void {
    this.root.setVisible(pips !== null);
    if (pips === null) return;
    const key = `${pips.owned}/${pips.max}`;
    if (key === this.key) return;
    const gained = this.key !== "" && pips.owned > Number(this.key.split("/")[0]);
    this.key = key;
    const g = this.pips;
    g.clear();
    // Above 3 the pips get smaller so they still fit (§4.1).
    const scale = Math.min(1, (BOX.w - 24) / (pips.max * (PIP.w + PIP.gap)));
    const w = PIP.w * scale;
    const h = PIP.h * scale;
    const step = w + PIP.gap * scale;
    const first = BOX.w / 2 - (step * (pips.max - 1)) / 2;
    for (let i = 0; i < pips.max; i++) drawShield(g, first + i * step, BOX.h / 2, w, h, i < pips.owned);
    if (gained) this.scene.tweens.add({ targets: this.root, scale: { from: 1.15, to: 1 }, duration: T.pop, ease: "Back.out" });
  }
}
