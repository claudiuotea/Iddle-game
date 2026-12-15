/** The Turbo on screen: the meter, its cards, and the row of running effects. The scene only passes it the view and taps. */
import * as Phaser from "phaser";
import type { GameEvent } from "../../core/events";
import { TURBO_CARDS, type TurboCard, type TurboView } from "../../core/turbo";
import { playSfx } from "../sound";
import { effectChips, turboButtonTexts, turboCardTexts } from "../turboTexts";
import type { CoinFx } from "./CoinFx";
import { EffectRow } from "./EffectRow";
import type { Toast } from "./Toast";
import { TurboButton } from "./TurboButton";
import { TurboSheet } from "./TurboSheet";

const BAG_COINS = 12;
const READY_TOAST_MS = 3000;

export class TurboFlow {
  private readonly button: TurboButton;
  /** The button's place in the bottom bar (BottomNav.ts arranges the places). */
  get navRoot(): Phaser.GameObjects.Container {
    return this.button.root;
  }
  private readonly sheet: TurboSheet;
  private readonly row: EffectRow;
  private saidReady = false;
  /** The first "Turbo is ready" waits while "Welcome back" is open (QA M6 §2.7). */
  private readyDue = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private view: TurboView,
    private readonly parts: {
      toast: () => Toast;
      coinFx: CoinFx;
      inputGuarded: () => boolean;
      pick: (card: TurboCard) => boolean;
      /** "Welcome back" is open: the ready message waits for it to close. */
      welcomeOpen: () => boolean;
    },
  ) {
    this.row = new EffectRow(scene);
    this.button = new TurboButton(scene, () => this.onTap());
    this.sheet = new TurboSheet(scene, [...TURBO_CARDS], {
      onPick: (card, x, y) => this.onPick(card, x, y),
      onClose: () => playSfx("sfx.sheetClose", scene.time.now),
    });
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  close(): void {
    this.sheet.close();
  }

  /** As a tap on the Turbo button: the cards if the meter is full, else why not (a mission's GO). */
  open(): void {
    this.onTap();
  }

  /** Events of ticks and taps. */
  note(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === "tapped" && this.view.open && !this.view.full && this.view.restSeconds === 0) this.button.kick();
      if (e.type !== "turboFull") continue;
      playSfx("sfx.turboReady", this.scene.time.now);
      if (!this.saidReady) this.readyDue = true;
      this.saidReady = true;
    }
  }

  update(view: TurboView, timeMs: number): void {
    this.view = view;
    if (this.readyDue && !this.parts.welcomeOpen()) {
      this.readyDue = false;
      // Only while there is still a card to pick.
      if (view.full) this.parts.toast().show("Turbo is ready. Pick a card!", READY_TOAST_MS);
    }
    this.button.update(turboButtonTexts(view), timeMs);
    this.row.update(effectChips(view));
    this.sheet.update(turboCardTexts(view));
  }

  private onTap(): void {
    const texts = turboButtonTexts(this.view);
    if (texts === null || this.parts.inputGuarded()) return;
    if (texts.message !== null) {
      this.parts.toast().show(texts.message);
      return;
    }
    this.parts.toast().hide();
    playSfx("sfx.sheetOpen", this.scene.time.now);
    this.sheet.show(turboCardTexts(this.view));
  }

  private onPick(card: TurboCard, x: number, y: number): boolean {
    if (!this.parts.pick(card)) {
      playSfx("sfx.nope", this.scene.time.now);
      return false;
    }
    playSfx("sfx.turboCard", this.scene.time.now);
    if (card === "bag") this.parts.coinFx.burst({ x, y }, BAG_COINS);
    return true;
  }
}
