/** The capsule on screen: its button and its sheet. The scene only passes the view and runs the actions. */
import type * as Phaser from "phaser";
import type { ActionResult } from "../../core/actions";
import { collectCapsule, sendCapsule, type CapsuleView } from "../../core/capsule";
import type { GameState } from "../../core/state";
import { capsuleButtonTexts, capsuleSheetTexts } from "../capsuleTexts";
import { playSfx } from "../sound";
import { CapsuleButton } from "./CapsuleButton";
import { CapsuleSheet } from "./CapsuleSheet";
import type { CoinFx } from "./CoinFx";
import type { Hud } from "./Hud";
import type { Toast } from "./Toast";

const REWARD_COINS = 12;

export class CapsuleFlow {
  private readonly button: CapsuleButton;
  /** The button's place in the bottom bar (BottomNav.ts arranges the places). */
  get navRoot(): Phaser.GameObjects.Container {
    return this.button.root;
  }
  private readonly sheet: CapsuleSheet;

  constructor(
    private readonly scene: Phaser.Scene,
    private view: CapsuleView,
    private readonly parts: {
      toast: () => Toast;
      coinFx: CoinFx;
      hud: Hud;
      inputGuarded: () => boolean;
      view: () => CapsuleView;
      run: (action: (state: GameState) => ActionResult) => ActionResult | { ok: false; reason: "otherTab" };
    },
  ) {
    this.button = new CapsuleButton(scene, () => this.open());
    this.sheet = new CapsuleSheet(scene, view.flights.length, {
      onSend: (flight) => this.act((s) => sendCapsule(s, this.view.flights[flight]!.hours), "sfx.buy"),
      onCollect: (x, y) => this.onCollect(x, y),
      onClose: () => playSfx("sfx.sheetClose", scene.time.now),
    });
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  close(): void {
    this.sheet.close();
  }

  /** The capsule sheet (the button, or a mission's GO). */
  open(): void {
    if (!this.view.open || this.parts.inputGuarded() || this.sheet.isOpen) return;
    this.parts.toast().hide();
    playSfx("sfx.sheetOpen", this.scene.time.now);
    this.sheet.show(capsuleSheetTexts(this.view));
  }

  update(view: CapsuleView): void {
    this.view = view;
    this.button.update(capsuleButtonTexts(view));
    this.sheet.update(capsuleSheetTexts(view));
  }

  private onCollect(x: number, y: number): void {
    const pays = this.view.flight?.pays ?? 0;
    if (!this.act(collectCapsule, "sfx.collect")) return;
    this.parts.coinFx.burst({ x, y }, REWARD_COINS);
    this.parts.hud.gained(pays);
  }

  private act(action: (state: GameState) => ActionResult, sound: Parameters<typeof playSfx>[0]): boolean {
    if (!this.parts.run(action).ok) return false;
    playSfx(sound, this.scene.time.now);
    this.update(this.parts.view());
    return true;
  }
}
