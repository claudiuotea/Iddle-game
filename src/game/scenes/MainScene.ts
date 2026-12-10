import * as Phaser from "phaser";
import { createInitialState, tick, type GameState } from "../../core/state";

/**
 * M0 placeholder screen: shows the title and a game-time counter
 * driven by the core logic, to prove the UI and core are wired together.
 * The scene only reads the state and calls core functions; it holds no game rules.
 */
export class MainScene extends Phaser.Scene {
  private state: GameState = createInitialState(Date.now());
  private timeText!: Phaser.GameObjects.Text;

  constructor() {
    super("main");
  }

  create(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height * 0.38, "Garage to Galaxy", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "56px",
        fontStyle: "bold",
        color: "#ffd84d",
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height * 0.46, "Project setup (M0)", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "28px",
        color: "#c9cff5",
      })
      .setOrigin(0.5);

    this.timeText = this.add
      .text(width / 2, height * 0.54, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "28px",
        color: "#ffffff",
      })
      .setOrigin(0.5);
  }

  override update(_time: number, deltaMs: number): void {
    this.state = tick(this.state, deltaMs / 1000);
    this.timeText.setText(`Game time: ${this.state.elapsedSeconds.toFixed(1)} s`);
  }
}
