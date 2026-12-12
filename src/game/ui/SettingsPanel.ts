/**
 * Settings modal: "Reset save", confirmed in-game (no browser dialog), and "Test eras" in test versions (`test`).
 */
import * as Phaser from "phaser";
import { TEST_MENU } from "../testSaves";
import { Button, closeButton } from "./Button";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, T, W, addText } from "./theme";

const PANEL = { x: 60, y: 380, w: 600, h: 440 };

export class SettingsPanel {
  private readonly root: Phaser.GameObjects.Container;
  private readonly main: Phaser.GameObjects.Container;
  private readonly confirm: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, onReset: () => void, test: { playing: boolean; onOpen: () => void } | null = null) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH.modal).setVisible(false);
    const dim = scene.add.rectangle(0, 0, W, H, COLOR.shadow, 0.6).setOrigin(0).setInteractive();
    dim.on("pointerup", () => this.hide());
    const panel = scene.add.graphics();
    panel.fillStyle(COLOR.shadow, 0.35);
    panel.fillRoundedRect(PANEL.x, PANEL.y + 6, PANEL.w, PANEL.h, 20);
    panel.fillStyle(COLOR.card, 1);
    panel.fillRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    panel.lineStyle(4, COLOR.outline, 1);
    panel.strokeRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    // The panel swallows taps so they don't close it.
    const blocker = scene.add.zone(PANEL.x, PANEL.y, PANEL.w, PANEL.h).setOrigin(0).setInteractive();
    this.root.add([dim, panel, blocker]);

    // Main view.
    this.main = scene.add.container(0, 0);
    const title = addText(scene, PANEL.x + 40, PANEL.y + 32, "Settings", FONT.title, CSS.textDark);
    const close = closeButton(scene, PANEL.x + PANEL.w - 96, PANEL.y + 16, 80, () => this.hide());
    const reset = this.textButton(PANEL.x + 100, PANEL.y + 200, 400, 96, "Reset save", MEANING.danger, () => this.showConfirm(true));
    this.main.add([title, close, reset]);
    if (TEST_MENU && test) {
      reset.setY(PANEL.y + 264);
      const open = () => {
        this.hide();
        test.onOpen();
      };
      this.main.add(this.textButton(PANEL.x + 100, PANEL.y + 136, 400, 96, "Test eras", MEANING.era, open));
    }

    // Confirmation view.
    this.confirm = scene.add.container(0, 0).setVisible(false);
    const q = addText(scene, W / 2, PANEL.y + 60, TEST_MENU && test?.playing ? "Restart this test?" : "Reset all progress?", FONT.title, CSS.textDark).setOrigin(0.5, 0);
    const info = addText(scene, W / 2, PANEL.y + 130, TEST_MENU && test?.playing ? "It starts again at its first era.\nYour own game isn't touched." : "Coins, vehicles, eras and Blueprints\nwill be lost for good.", FONT.body, CSS.textMuted)
      .setOrigin(0.5, 0)
      .setAlign("center");
    const cancel = this.textButton(PANEL.x + 40, PANEL.y + 300, 240, 88, "Cancel", MEANING.disabled, () => this.showConfirm(false), CSS.textDark);
    const yes = this.textButton(PANEL.x + 320, PANEL.y + 300, 240, 88, "Reset", MEANING.danger, () => {
      this.hide();
      onReset();
    });
    this.confirm.add([q, info, cancel, yes]);

    this.root.add([this.main, this.confirm]);
  }

  private textButton(x: number, y: number, w: number, h: number, label: string, colors: { fill: number; edge: number }, onPress: () => void, color: string = CSS.white): Button {
    const b = new Button(this.scene, x, y, w, h, { onPress });
    b.setLook({ colors, progress: null });
    b.face.add(addText(this.scene, w / 2, h / 2, label, FONT.button, color, color === CSS.white).setOrigin(0.5));
    return b;
  }

  private showConfirm(on: boolean): void {
    this.main.setVisible(!on);
    this.confirm.setVisible(on);
  }

  get isOpen(): boolean {
    return this.root.visible;
  }

  show(): void {
    this.showConfirm(false);
    this.root.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.root, alpha: 1, duration: T.pop });
  }

  hide(): void {
    this.root.setVisible(false);
  }
}
