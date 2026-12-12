/**
 * A bottom sheet: slides up from the bottom, the HUD stays visible above it. Closed by ✕ or a tap outside.
 * Shared by the Deposit sheet and "Your journey"; their content goes into `content` (origin at the sheet's top left).
 */
import * as Phaser from "phaser";
import { closeButton } from "./Button";
import { COLOR, CSS, DEPTH, FONT, H, T, W, addText } from "./theme";

export class BottomSheet {
  readonly content: Phaser.GameObjects.Container;
  readonly title: Phaser.GameObjects.Text;
  readonly subtitle: Phaser.GameObjects.Text;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly closeZone: Phaser.GameObjects.Zone;
  private open = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly top: number,
    title: string,
    private readonly onClose: () => void,
    /** Asked when the player taps outside; the game itself can always close it. */
    mayTapAway: () => boolean = () => true,
  ) {
    this.dim = scene.add.rectangle(0, 168, W, H - 168, COLOR.shadow, 0.5).setOrigin(0).setDepth(DEPTH.sheet - 1).setVisible(false);
    this.closeZone = scene.add.zone(0, 0, W, top).setOrigin(0).setDepth(DEPTH.sheet).setInteractive();
    this.closeZone.on("pointerup", () => {
      if (mayTapAway()) this.close();
    });
    this.closeZone.input!.enabled = false;

    this.content = scene.add.container(0, H).setDepth(DEPTH.sheet).setVisible(false);
    const body = scene.add.graphics();
    body.fillStyle(COLOR.card, 1);
    body.fillRoundedRect(0, 0, W, H - top + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    body.lineStyle(4, COLOR.outline, 1);
    body.strokeRoundedRect(0, 0, W, H - top + 40, { tl: 32, tr: 32, bl: 0, br: 0 });
    // The sheet swallows taps so nothing under it reacts.
    const blocker = scene.add.zone(0, 0, W, H - top).setOrigin(0).setInteractive();
    this.title = addText(scene, 40, 20, title, FONT.title, CSS.textDark);
    this.subtitle = addText(scene, 40, 68, "", FONT.small, CSS.textMuted);
    this.content.add([
      body,
      blocker,
      this.title,
      this.subtitle,
      closeButton(scene, 616, 12, 80, () => this.close()),
    ]);
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(): void {
    this.open = true;
    // A sheet that is reopened while it still slides out.
    this.scene.tweens.killTweensOf([this.dim, this.content]);
    this.dim.setVisible(true).setAlpha(0);
    this.closeZone.input!.enabled = true;
    this.content.setVisible(true).setY(H);
    this.scene.tweens.add({ targets: this.dim, alpha: 1, duration: T.sheetIn });
    this.scene.tweens.add({ targets: this.content, y: this.top, duration: T.sheetIn, ease: "Cubic.out" });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.closeZone.input!.enabled = false;
    this.scene.tweens.killTweensOf([this.dim, this.content]);
    this.scene.tweens.add({ targets: this.dim, alpha: 0, duration: T.sheetOut, onComplete: () => this.dim.setVisible(false) });
    this.scene.tweens.add({ targets: this.content, y: H, duration: T.sheetOut, ease: "Cubic.in", onComplete: () => this.content.setVisible(false) });
    this.onClose();
  }
}
