/**
 * Coins that fly to the HUD: a few after a manual repair, and the burst when money is collected
 * (deposit-and-return.md §3.6).
 */
import * as Phaser from "phaser";
import { playSfx } from "../sound";
import type { Hud } from "./Hud";
import { COLOR, DEPTH, MEANING } from "./theme";

const BURST_COIN_STAGGER_MS = 30;

export class CoinFx {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: Phaser.GameObjects.Container,
    private readonly hud: Hud,
  ) {}

  fly(from: { x: number; y: number }, count: number): void {
    const to = this.hud.coinTarget();
    for (let i = 0; i < count; i++) {
      const coin = this.scene.add.circle(from.x + (i - 1) * 16, from.y, 12, MEANING.coin.fill).setStrokeStyle(3, COLOR.outline);
      this.layer.add(coin);
      this.scene.tweens.add({
        targets: coin,
        x: to.x,
        y: to.y,
        delay: i * 60,
        duration: 450,
        ease: "Cubic.in",
        onComplete: () => coin.destroy(),
      });
    }
  }

  /** Coins spread from `from`, then fly in staggered arcs to the HUD coin icon, each landing bounces it. Drawn above the modal. */
  burst(from: { x: number; y: number }, count: number): void {
    const to = this.hud.coinTarget();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const coin = this.scene.add.circle(from.x, from.y, 14, MEANING.coin.fill).setStrokeStyle(3, COLOR.outline).setDepth(DEPTH.modal + 1);
      const spreadX = from.x + Math.cos(angle) * 60;
      const spreadY = from.y + Math.sin(angle) * 40;
      this.scene.tweens.add({ targets: coin, x: spreadX, y: spreadY, duration: 100, ease: "Quad.out" });
      this.scene.tweens.add({
        targets: coin,
        x: to.x,
        y: to.y,
        delay: 100 + i * BURST_COIN_STAGGER_MS,
        duration: 500,
        ease: "Cubic.in",
        onComplete: () => {
          coin.destroy();
          this.hud.bounceCoin();
          playSfx("sfx.coin", this.scene.time.now);
        },
      });
    }
  }
}
