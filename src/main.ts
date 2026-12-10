import * as Phaser from "phaser";
import { MainScene } from "./game/scenes/MainScene";

// Portrait phone layout. FIT scales this logical size to any screen.
const GAME_WIDTH = 720;
const GAME_HEIGHT = 1280;

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#1b1f3a",
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [MainScene],
});
