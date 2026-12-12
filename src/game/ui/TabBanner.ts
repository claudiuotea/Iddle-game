/**
 * Permanent "another tab" banner (docs/ui/deposit-and-return.md §9.1). Takes over the goal strip
 * (x 16–568, y 176–256) once this page has stopped saving because another tab saved. Tap to reload.
 */
import * as Phaser from "phaser";
import { COLOR, CSS, DEPTH, FONT, MEANING, addText, getLook } from "./theme";

const BOX = { x: 16, y: 176, w: 552, h: 80 };
const TEXT_X = 88;
const TEXT_MAX_W = 312;
const RELOAD = { x: 408, y: 188, w: 144, h: 56 };

export class TabBanner {
  private readonly root: Phaser.GameObjects.Container;
  private shown = false;

  constructor(private readonly scene: Phaser.Scene, onReload: () => void) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud).setVisible(false);
    const g = scene.add.graphics();
    g.fillStyle(getLook().panel, 1);
    g.fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    g.lineStyle(4, MEANING.danger.fill, 1);
    g.strokeRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 20);
    // Warning icon 56×56.
    const iconX = BOX.x + 12 + 28;
    const iconY = BOX.y + BOX.h / 2;
    g.fillStyle(MEANING.danger.fill, 1);
    g.fillCircle(iconX, iconY, 28);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeCircle(iconX, iconY, 28);
    const bang = addText(scene, iconX, iconY, "!", FONT.title, CSS.white, true).setOrigin(0.5);
    const line1 = addText(scene, TEXT_X, BOX.y + 10, "Not saving: open in another tab", FONT.body, CSS.white);
    line1.setScale(Math.min(1, TEXT_MAX_W / line1.width));
    const line2 = addText(scene, TEXT_X, BOX.y + 46, "Progress here is lost on close", FONT.small, CSS.lightMuted);
    line2.setScale(Math.min(1, TEXT_MAX_W / line2.width));
    // Reload chip: white on buy green, with stroke.
    g.fillStyle(MEANING.buy.edge, 1);
    g.fillRoundedRect(RELOAD.x, RELOAD.y + 4, RELOAD.w, RELOAD.h, 16);
    g.fillStyle(MEANING.buy.fill, 1);
    g.fillRoundedRect(RELOAD.x, RELOAD.y, RELOAD.w, RELOAD.h, 16);
    g.lineStyle(3, COLOR.outline, 1);
    g.strokeRoundedRect(RELOAD.x, RELOAD.y, RELOAD.w, RELOAD.h + 4, 16);
    const reload = addText(scene, RELOAD.x + RELOAD.w / 2, RELOAD.y + RELOAD.h / 2, "Reload ↻", FONT.small, CSS.white, true).setOrigin(0.5);
    // The whole strip is the hit area.
    const zone = scene.add.zone(BOX.x, BOX.y, BOX.w, BOX.h).setOrigin(0).setInteractive();
    zone.on("pointerup", onReload);
    this.root.add([g, bang, line1, line2, reload, zone]);
  }

  get isShown(): boolean {
    return this.shown;
  }

  /** Slides in from the left (once); stays until the page reloads. */
  show(): void {
    if (this.shown) return;
    this.shown = true;
    this.root.setVisible(true);
    this.scene.tweens.add({ targets: this.root, x: { from: -BOX.w, to: 0 }, alpha: { from: 0, to: 1 }, duration: 300, ease: "Cubic.out" });
  }
}
