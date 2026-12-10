/**
 * Feedback on the cards and the HUD for what happened since the last frame (garage-screen.md §9): "+$" popups for finished
 * repairs, banners for bonus levels, unlocks and hired mechanics.
 */
import * as Phaser from "phaser";
import type { GameEvent } from "../../core/events";
import type { GarageView } from "../../core/view";
import { playSfx } from "../sound";
import { incomeGrew, lineChanges } from "../viewChanges";
import type { CoinFx } from "./CoinFx";
import type { Hud } from "./Hud";
import type { LineCard } from "./LineCard";
import type { Toast } from "./Toast";
import { FAST_MODE_SECONDS } from "./theme";

type Repairs = Extract<GameEvent, { type: "repairsCompleted" }>;

export class CardFeedback {
  /** Repairs finished by ticks and taps since the last frame. */
  private pending: Repairs[] = [];
  private prev: GarageView | null = null;
  private shownHireToast: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    view: GarageView,
    private readonly parts: { cards: LineCard[]; hud: Hud; coinFx: CoinFx; toast: Toast },
  ) {
    // Known from the first mechanic ever: no need to say it again in every era.
    this.shownHireToast = view.era.index > 0 || view.lines.some((l) => l.status === "automated");
  }

  /** Keeps tick and tap repairs for the popups of the next frame. */
  note(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === "repairsCompleted" && e.via !== "away") this.pending.push(e);
    }
  }

  /** Once per frame. */
  show(view: GarageView): void {
    if (this.prev) this.changes(this.prev, view);
    this.repairs(view, this.prev);
    this.prev = view;
  }

  private changes(prev: GarageView, view: GarageView): void {
    for (const change of lineChanges(prev, view)) {
      const card = this.parts.cards[change.index]!;
      if (change.bonus !== null) {
        card.milestoneFeedback(change.bonus);
        playSfx("sfx.milestone", this.scene.time.now);
      }
      if (change.unlocked) card.unlockFeedback();
      if (change.revealed) card.revealFeedback();
      if (change.hired) {
        card.hireFeedback();
        if (!this.shownHireToast) {
          this.shownHireToast = true;
          this.parts.toast.show("Your mechanic repairs this line for you");
        }
      }
    }
    if (incomeGrew(prev, view)) this.parts.hud.incomeUp();
  }

  /** "+$" popups with the real pay. */
  private repairs(view: GarageView, prev: GarageView | null): void {
    if (this.pending.length === 0) return;
    const now = this.scene.time.now;
    const perLine = new Map<string, { count: number; earned: number }>();
    for (const e of this.pending) {
      const sum = perLine.get(e.lineId) ?? { count: 0, earned: 0 };
      perLine.set(e.lineId, { count: sum.count + e.count, earned: sum.earned + e.earned });
    }
    this.pending = [];
    view.lines.forEach((line, i) => {
      const done = perLine.get(line.id);
      if (!done || line.status === "locked") return;
      const card = this.parts.cards[i]!;
      const fast = line.status === "automated" && line.repairSeconds < FAST_MODE_SECONDS;
      card.repairDone(done.earned, done.count, fast);
      playSfx("sfx.coin", now);
      if (line.status === "manual") {
        playSfx("sfx.repairDone", now);
        const pay = done.earned / done.count;
        this.parts.coinFx.fly(card.stageCenter(), Math.min(3, 1 + Math.floor(Math.log10(Math.max(1, pay)))));
      }
      if (prev && done.earned > 0.25 * Math.max(1, prev.coins)) this.parts.hud.bigGain();
    });
  }
}
