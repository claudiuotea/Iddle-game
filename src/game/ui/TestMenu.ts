/** Modal with one button per test game (testSaves.ts). Opened from Settings, never in the release build. */
import * as Phaser from "phaser";
import { testGames } from "../testSaves";
import { Button, closeButton } from "./Button";
import { COLOR, CSS, DEPTH, FONT, H, MEANING, W, addText } from "./theme";

const PANEL = { x: 60, y: 200, w: 600, h: 880 };
const ROW = { y: 184, h: 80, gap: 16 };

export class TestMenu {
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, active: string | null, onChoose: (era: string | null) => void) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH.modal).setVisible(false);
    const dim = scene.add.rectangle(0, 0, W, H, COLOR.shadow, 0.6).setOrigin(0).setInteractive();
    dim.on("pointerup", () => this.hide());
    const panel = scene.add.graphics();
    panel.fillStyle(COLOR.card, 1).fillRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    panel.lineStyle(4, COLOR.outline, 1).strokeRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 20);
    const blocker = scene.add.zone(PANEL.x, PANEL.y, PANEL.w, PANEL.h).setOrigin(0).setInteractive();
    const title = addText(scene, PANEL.x + 40, PANEL.y + 32, "Test eras", FONT.title, CSS.textDark);
    const info = addText(scene, PANEL.x + 40, PANEL.y + 100, "Every game here has its own save.\nReset save starts only the current one over.", FONT.body, CSS.textMuted);
    const close = closeButton(scene, PANEL.x + PANEL.w - 96, PANEL.y + 16, 80, () => this.hide());
    this.root.add([dim, panel, blocker, title, info, close]);

    testGames().forEach(({ era, label }, i) => {
      const playing = era === active;
      const button = new Button(scene, PANEL.x + 40, PANEL.y + ROW.y + i * (ROW.h + ROW.gap), PANEL.w - 80, ROW.h, {
        onPress: () => (playing ? this.hide() : onChoose(era)),
      });
      button.setLook({ colors: playing ? MEANING.disabled : era === null ? MEANING.buy : MEANING.era, progress: null });
      const color = playing ? CSS.textDark : CSS.white;
      button.face.add(addText(scene, (PANEL.w - 80) / 2, ROW.h / 2, playing ? `${label} (playing)` : label, FONT.button, color, !playing).setOrigin(0.5));
      this.root.add(button);
    });
  }

  show(): void {
    this.root.setVisible(true);
  }

  hide(): void {
    this.root.setVisible(false);
  }
}
