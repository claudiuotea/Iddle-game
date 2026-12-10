/**
 * The Garage screen (docs/ui/garage-screen.md). Holds the game state, runs `tick` every frame,
 * renders `getGarageView` and sends the player's actions to core. No game rules here.
 */
import * as Phaser from "phaser";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine, type ActionResult } from "../../core/actions";
import { tick } from "../../core/production";
import { createInitialState, type GameState } from "../../core/state";
import { getGarageView, type BuyAmount, type GarageView, type LineView } from "../../core/view";
import { playSfx } from "../sound";
import { LocalStorageSaveStorage, SaveSlot } from "../storage";
import { BottomNav } from "../ui/BottomNav";
import { CARD_H, LineCard } from "../ui/LineCard";
import { GoalStrip, type GoalStripData } from "../ui/GoalStrip";
import { Hud } from "../ui/Hud";
import { SettingsPanel } from "../ui/SettingsPanel";
import { ShopSheet } from "../ui/ShopSheet";
import { Toast } from "../ui/Toast";
import { COLOR, DEPTH, FAST_MODE_SECONDS, MEANING, getRenderScale } from "../ui/theme";

/** Longest frame step; a stalled or hidden tab earns nothing extra (offline time is M2). */
const MAX_FRAME_SECONDS = 0.25;
const AUTOSAVE_MS = 5000;
const CARDS_TOP = 304;
const CARD_GAP = 12;
const BUY_AMOUNTS: BuyAmount[] = [1, 10, "max"];
const TAP_PITCH_RESET_MS = 500;
const MAX_TAP_PITCH = 6;
const HINT_REPAIRS = 3;

export class GarageScene extends Phaser.Scene {
  private state!: GameState;
  private view!: GarageView;
  private prevView: GarageView | null = null;
  private slot = new SaveSlot(new LocalStorageSaveStorage());
  private buyAmount: BuyAmount = 1;
  private cards: LineCard[] = [];
  private hud!: Hud;
  private goal!: GoalStrip;
  private nav!: BottomNav;
  private shop!: ShopSheet;
  private settings!: SettingsPanel;
  private toast!: Toast;
  private fx!: Phaser.GameObjects.Container;
  private sinceSaveMs = 0;
  private tapPitch = 0;
  private lastTapMs = -Infinity;
  private shownHireToast = false;
  private warnedExternalSave = false;

  constructor() {
    super("garage");
  }

  create(): void {
    const k = getRenderScale();
    this.cameras.main.setOrigin(0, 0).setZoom(k).setBackgroundColor(COLOR.bgDeep);

    const loaded = this.slot.load(Date.now());
    this.warnedExternalSave = false;
    this.sinceSaveMs = 0;
    this.state = loaded.state;
    this.view = getGarageView(this.state, this.buyAmount);
    this.prevView = null;
    this.cards = [];
    this.shownHireToast = this.view.lines.some((l) => l.status === "automated");

    this.fx = this.add.container(0, 0).setDepth(DEPTH.feedback);
    this.hud = new Hud(this, () => this.settings.show());
    this.hud.setEraName(this.view.eraName);
    this.goal = new GoalStrip(this, () => this.onGoalTap());
    this.view.lines.forEach((line, i) => {
      const card = new LineCard(this, line.id, 16, CARDS_TOP + i * (CARD_H + CARD_GAP), this.fx, {
        onTapVehicle: (id, x, y) => this.onTapVehicle(id, x, y),
        onLevelUp: (id, repeat) => this.onLevelUp(id, repeat),
        onMechanic: (id) => this.onMechanic(id),
        onUnlock: (id) => this.onUnlock(id),
        onLockedTap: (id) => this.onLockedCardTap(id),
      });
      this.cards.push(card);
    });
    this.nav = new BottomNav(
      this,
      () => this.openShop(),
      () => {
        this.buyAmount = BUY_AMOUNTS[(BUY_AMOUNTS.indexOf(this.buyAmount) + 1) % BUY_AMOUNTS.length]!;
      },
    );
    this.shop = new ShopSheet(this, {
      onBuy: (id) => this.onBuyShopItem(id),
      onLockedTap: (lineName) => {
        playSfx("sfx.nope", this.time.now);
        this.toast.show(`Unlock ${lineName} first`);
      },
      onClose: (bought) => this.onShopClosed(bought),
    });
    this.settings = new SettingsPanel(this, () => this.resetSave());
    this.toast = new Toast(this);

    if (loaded.outcome === "corrupt") {
      console.warn("Save could not be loaded; started a new game. The old save is kept under g2g.save.bad.", loaded.error);
      this.toast.show("Your save couldn't be loaded. New game started.");
    } else if (loaded.outcome !== "new") {
      this.hud.countUpOnLoad(this.time.now);
    }

    // Save when the page is hidden or closed.
    const onHidden = () => {
      if (document.visibilityState === "hidden") this.save();
    };
    const onPageHide = () => this.save();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
    });

    this.render(0, this.time.now);
  }

  override update(time: number, deltaMs: number): void {
    this.state = tick(this.state, Math.min(deltaMs / 1000, MAX_FRAME_SECONDS));
    this.render(deltaMs, time);
    this.sinceSaveMs += deltaMs;
    if (this.sinceSaveMs >= AUTOSAVE_MS) this.save();
  }

  private save(): void {
    this.sinceSaveMs = 0;
    if (!this.slot.save(this.state) && !this.warnedExternalSave) {
      this.warnedExternalSave = true;
      console.warn("The save was changed outside this page (another tab or dev tools); this page stops saving. Reload to use that save.");
    }
  }

  // ---------- Rendering ----------

  private render(dtMs: number, timeMs: number): void {
    const view = getGarageView(this.state, this.buyAmount);
    this.view = view;
    if (this.prevView) this.feedbackFromChanges(this.prevView, view);

    this.hud.update(view.coins, view.incomePerSecond, dtMs, timeMs);
    this.goal.update(this.goalData(view), timeMs);
    view.lines.forEach((line, i) => {
      this.cards[i]!.update(
        line,
        {
          previousLineName: i > 0 ? view.lines[i - 1]!.name : null,
          hintAlways: i === 0 && line.repairsCompleted < HINT_REPAIRS,
          coins: view.coins,
        },
        dtMs,
        timeMs,
      );
    });
    this.nav.update(view.shopAffordableCount, this.buyAmount);
    this.shop.update(view.shop, view.coins, dtMs);
    this.prevView = view;
  }

  private goalData(view: GarageView): GoalStripData {
    const g = view.goal;
    if (g.kind === "none") {
      return { key: "none", label: "max out your lines", have: view.coins, price: null, etaSeconds: null, affordable: false };
    }
    return {
      key: `${g.kind}:${g.id}`,
      label: g.kind === "unlockLine" ? `Unlock ${g.name}` : g.name,
      have: view.coins,
      price: g.cost,
      etaSeconds: g.etaSeconds,
      affordable: g.canBuy,
    };
  }

  /** Feedback for things that changed since the last frame (garage-screen.md §9). */
  private feedbackFromChanges(prev: GarageView, view: GarageView): void {
    const now = this.time.now;
    view.lines.forEach((line, i) => {
      const before = prev.lines[i]!;
      const card = this.cards[i]!;
      const done = line.repairsCompleted - before.repairsCompleted;
      if (done > 0 && line.status !== "locked") {
        const fast = line.status === "automated" && line.repairSeconds < FAST_MODE_SECONDS;
        card.repairDone(done * line.payPerRepair, fast);
        playSfx("sfx.coin", now);
        if (line.status === "manual") {
          playSfx("sfx.repairDone", now);
          this.flyCoins(card, Math.min(3, 1 + Math.floor(Math.log10(Math.max(1, line.payPerRepair)))));
        }
        if (done * line.payPerRepair > 0.25 * Math.max(1, prev.coins)) this.hud.bigGain();
      }
      if (before.nextMilestone !== null && line.level >= before.nextMilestone && before.status !== "locked") {
        card.milestoneFeedback();
        playSfx("sfx.milestone", now);
      }
      if (before.status === "locked" && line.status !== "locked") card.unlockFeedback();
      if (!before.isNextUnlock && line.isNextUnlock && before.status === "locked") card.revealFeedback();
      if (before.status === "manual" && line.status === "automated") {
        card.hireFeedback();
        if (!this.shownHireToast) {
          this.shownHireToast = true;
          this.toast.show("Your mechanic repairs this line for you");
        }
      }
    });
    if (view.incomePerSecond > prev.incomePerSecond + 1e-9) this.hud.incomeUp();
  }

  private flyCoins(card: LineCard, count: number): void {
    const from = card.stageCenter();
    const to = this.hud.coinTarget();
    for (let i = 0; i < count; i++) {
      const coin = this.add.circle(from.x + (i - 1) * 16, from.y, 12, MEANING.coin.fill).setStrokeStyle(3, COLOR.outline);
      this.fx.add(coin);
      this.tweens.add({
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

  // ---------- Actions ----------

  private cardFor(lineId: string): LineCard | undefined {
    return this.cards.find((c) => c.lineId === lineId);
  }

  private lineView(lineId: string): LineView | undefined {
    return this.view.lines.find((l) => l.id === lineId);
  }

  /** Applies a successful action; returns whether it succeeded. Purchases save right away. */
  private apply(result: ActionResult, spent: number): boolean {
    if (!result.ok) return false;
    this.state = result.state;
    this.save();
    if (spent > 0) this.hud.spent(spent);
    return true;
  }

  private onTapVehicle(lineId: string, x: number, y: number): void {
    const result = tapLine(this.state, lineId);
    const card = this.cardFor(lineId);
    if (!result.ok) {
      // Over the tap limit: squash only, no progress shown (§9 #2).
      if (result.reason === "rateLimited") card?.tapFeedback(false, x, y);
      return;
    }
    this.state = result.state;
    const now = this.time.now;
    this.tapPitch = now - this.lastTapMs < TAP_PITCH_RESET_MS ? Math.min(MAX_TAP_PITCH, this.tapPitch + 1) : 0;
    this.lastTapMs = now;
    playSfx("sfx.tap", now, this.tapPitch);
    card?.tapFeedback(true, x, y);
  }

  private onLevelUp(lineId: string, repeat: number): boolean {
    const line = this.lineView(lineId);
    if (!line) return false;
    const count = line.levelCount;
    const cost = line.levelCost;
    if (this.apply(buyLevels(this.state, lineId, count), cost)) {
      this.cardFor(lineId)?.levelUpFeedback(count, repeat);
      playSfx("sfx.buy", this.time.now);
      // Keep the view current between hold repeats (they can run faster than frames).
      this.view = getGarageView(this.state, this.buyAmount);
      return true;
    }
    this.cardFor(lineId)?.levelUpNope();
    playSfx("sfx.nope", this.time.now);
    return false;
  }

  private onMechanic(lineId: string): void {
    const line = this.lineView(lineId);
    if (!line || line.status !== "manual") return;
    if (!line.mechanicAvailable) {
      this.cardFor(lineId)?.mechanicNope();
      playSfx("sfx.nope", this.time.now);
      this.toast.show(`Reach level ${line.mechanicLevel} to hire a mechanic`);
      return;
    }
    if (this.apply(hireMechanic(this.state, lineId), line.mechanicCost)) {
      playSfx("sfx.hire", this.time.now);
    } else {
      this.cardFor(lineId)?.mechanicNope();
      playSfx("sfx.nope", this.time.now);
    }
  }

  private onUnlock(lineId: string): void {
    const line = this.lineView(lineId);
    if (!line) return;
    if (this.apply(unlockLine(this.state, lineId), line.unlockCost)) {
      playSfx("sfx.unlock", this.time.now);
    } else {
      this.cardFor(lineId)?.unlockNope();
      playSfx("sfx.nope", this.time.now);
    }
  }

  private onLockedCardTap(lineId: string): void {
    const i = this.view.lines.findIndex((l) => l.id === lineId);
    const previous = i > 0 ? this.view.lines[i - 1]!.name : "the previous line";
    playSfx("sfx.nope", this.time.now);
    this.toast.show(`Unlock ${previous} first`);
  }

  private openShop(focusId?: string): void {
    if (this.shop.isOpen) return;
    playSfx("sfx.sheetOpen", this.time.now);
    this.shop.show(this.view.shop, this.view.coins, focusId);
  }

  private onBuyShopItem(itemId: string): void {
    const item = this.view.shop.find((i) => i.id === itemId);
    if (!item) return;
    const result = buyShopItem(this.state, itemId);
    if (this.apply(result, item.cost)) {
      playSfx("sfx.buy", this.time.now);
      this.shop.markBought(itemId);
      return;
    }
    playSfx("sfx.nope", this.time.now);
    if (!result.ok && result.reason === "lineLocked" && item.lockedLineName) this.toast.show(`Unlock ${item.lockedLineName} first`);
    else this.shop.nope(itemId);
  }

  /** After closing the Shop, the cards affected by new purchases flash (cause and effect). */
  private onShopClosed(bought: string[]): void {
    playSfx("sfx.sheetClose", this.time.now);
    const targets = new Set<string>();
    for (const id of bought) {
      const item = this.view.shop.find((i) => i.id === id);
      if (!item || item.stat === "tapPower") continue;
      for (const line of this.view.lines) {
        if (line.status !== "locked" && (item.target === "all" || item.target === line.id)) targets.add(line.id);
      }
    }
    for (const id of targets) this.cardFor(id)?.highlight();
  }

  private onGoalTap(): void {
    const g = this.view.goal;
    if (g.kind === "unlockLine") this.cardFor(g.id)?.highlight();
    else if (g.kind === "shopItem") this.openShop(g.id);
  }

  private resetSave(): void {
    this.state = createInitialState(Date.now());
    this.slot.overwrite(this.state);
    this.scene.restart();
  }
}
