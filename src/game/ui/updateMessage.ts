import * as Phaser from "phaser";
import { COLOR, CSS, DEPTH, FONT, H, W, addText, getLook } from "./theme";

/** Shown instead of the garage when the save is from a newer game version. */
export function showUpdateMessage(scene: Phaser.Scene): void {
  const panel = scene.add.graphics().setDepth(DEPTH.modal);
  const box = { x: 60, y: H / 2 - 200, w: W - 120, h: 400 };
  panel.fillStyle(getLook().panel, 1);
  panel.fillRoundedRect(box.x, box.y, box.w, box.h, 20);
  panel.lineStyle(4, COLOR.outline, 1);
  panel.strokeRoundedRect(box.x, box.y, box.w, box.h, 20);
  addText(scene, W / 2, box.y + 110, "Please update the game", FONT.title, CSS.white, true).setOrigin(0.5).setDepth(DEPTH.modal);
  addText(
    scene,
    W / 2,
    box.y + 250,
    "Your save is from a newer version of Garage to Galaxy. Update the game to keep playing. Your progress is safe.",
    FONT.body,
    CSS.lightMuted,
  )
    .setOrigin(0.5)
    .setAlign("center")
    .setWordWrapWidth(box.w - 80)
    .setDepth(DEPTH.modal);
}
