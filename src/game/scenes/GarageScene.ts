/**
 * The Garage screen (docs/ui/garage-screen.md, docs/ui/deposit-and-return.md). Holds the game state,
 * runs `tickWithEvents` every visible frame, credits time away through `returnFromAway` (on start and
 * when the tab becomes visible again), renders `getGarageView` and sends the player's actions to core.
 * No game rules here. The wall clock is read only here (through ../clock) and passed into core.
 */
import * as Phaser from "phaser";
import { toAnalytics, type Analytics } from "../../core/analytics";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine, type ActionResult } from "../../core/actions";
import { buyDepositCap, collectDeposit } from "../../core/deposit";
import type { GameEvent } from "../../core/events";
import { clockNoteDue, noteWallClock, returnFromAway, returnScreenDue, type AwayReport } from "../../core/offline";
import { tickWithEvents } from "../../core/production";
import { createInitialState, type GameState } from "../../core/state";
import { getGarageView, type BuyAmount, type GarageView, type LineView } from "../../core/view";
import { createAnalytics } from "../analytics";
import { playSfx } from "../sound";
import { LocalStorageSaveStorage, SaveSlot } from "../storage";
import { BottomNav } from "../ui/BottomNav";
import { BuyToggle } from "../ui/BuyToggle";
import { DepositChip } from "../ui/DepositChip";
import { DepositSheet } from "../ui/DepositSheet";
import { CARD_H, LineCard } from "../ui/LineCard";
import { GoalStrip, type GoalStripData } from "../ui/GoalStrip";
import { Hud } from "../ui/Hud";
import { ReturnModal } from "../ui/ReturnModal";
import { SettingsPanel } from "../ui/SettingsPanel";
import { ShopSheet } from "../ui/ShopSheet";
import { TabBanner } from "../ui/TabBanner";
import { Toast } from "../ui/Toast";
import { COLOR, CSS, DEPTH, FAST_MODE_SECONDS, FONT, H, MEANING, T, W, addText, getRenderScale } from "../ui/theme";
import { wallClock } from "../clock";

/** Longest frame step (a stalled frame); time while hidden or closed is credited by returnFromAway. */
const MAX_FRAME_SECONDS = 0.25;
const EXTERNAL_SAVE_TOAST_MS = 5000;
const AUTOSAVE_MS = 5000;
const CARDS_TOP = 304;
const CARD_GAP = 12;
const BUY_AMOUNTS: BuyAmount[] = [1, 10, "max"];
const TAP_PITCH_RESET_MS = 500;
const MAX_TAP_PITCH = 6;
const HINT_REPAIRS = 3;
/** Coins flying to the HUD when collecting (deposit-and-return.md §6 #3). */
const COLLECT_COINS_MODAL = 16;
const COLLECT_COINS_CHIP = 8;
const COLLECT_COIN_STAGGER_MS = 30;
/** HUD roll-up starts when the modal is gone. */
const COLLECT_ROLL_DELAY_MS = 200;
/** Garage input is ignored this long after the return modal closes, so a quick double tap on Collect
 * doesn't hit the card under it. */
const MODAL_INPUT_GUARD_MS = 400;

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
  private toggle!: BuyToggle;
  private shop!: ShopSheet;
  private settings!: SettingsPanel;
  private toast!: Toast;
  /** The last "Unlock X first" message shown from inside the Shop. */
  private shopToast: string | null = null;
  private depositChip!: DepositChip;
  private depositSheet!: DepositSheet;
  private returnModal!: ReturnModal;
  private tabBanner!: TabBanner;
  private fx!: Phaser.GameObjects.Container;
  private analytics: Analytics = createAnalytics();
  /** Repairs finished by ticks and taps since the last render (card "+$" popups). */
  private pendingRepairs: Extract<GameEvent, { type: "repairsCompleted" }>[] = [];
  private shownClockNote = false;
  private shownNoMechanicToast = false;
  private sinceSaveMs = 0;
  private tapPitch = 0;
  private lastTapMs = -Infinity;
  private shownHireToast = false;
  private warnedExternalSave = false;
  /** performance.now() of the previous frame, or null before the first frame. */
  private lastFrameMs: number | null = null;
  /** The save is from a newer game version: nothing runs, only the update message shows. */
  private blocked = false;
  /** this.time.now until which garage input is ignored (after the return modal closes). */
  private inputGuardUntil = -Infinity;

  constructor() {
    super("garage");
  }

  create(): void {
    const k = getRenderScale();
    this.cameras.main.setOrigin(0, 0).setZoom(k).setBackgroundColor(COLOR.bgDeep);

    const loaded = this.slot.load(wallClock.now());
    this.warnedExternalSave = false;
    this.sinceSaveMs = 0;
    this.lastFrameMs = null;
    this.inputGuardUntil = -Infinity;
    this.pendingRepairs = [];
    this.shownClockNote = false;
    this.shownNoMechanicToast = false;
    this.blocked = loaded.outcome === "newerVersion";
    if (this.blocked) {
      // Never start a new game over a save from a newer version (the slot refuses to save it too).
      console.warn("The save is from a newer version of the game; not loading or saving it.", loaded.error);
      this.showUpdateMessage();
      return;
    }
    this.state = loaded.state;
    // Credit the time since the save was last stamped (closed app, killed tab).
    const back = returnFromAway(this.state, wallClock.now());
    this.state = back.state;
    this.view = getGarageView(this.state, this.buyAmount);
    this.prevView = null;
    this.cards = [];
    this.shownHireToast = this.view.lines.some((l) => l.status === "automated");

    this.fx = this.add.container(0, 0).setDepth(DEPTH.feedback);
    this.hud = new Hud(this, () => {
      if (!this.inputGuarded()) this.settings.show();
    });
    this.hud.setEraName(this.view.era.name);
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
    this.toggle = new BuyToggle(this, () => this.onToggleBuyAmount());
    this.nav = new BottomNav(this, () => {
      if (!this.inputGuarded()) this.openShop();
    });
    this.shop = new ShopSheet(this, {
      onBuy: (id) => this.onBuyShopItem(id),
      onLockedTap: (lineName) => {
        playSfx("sfx.nope", this.time.now);
        this.showShopLockedToast(lineName);
      },
      onClose: (bought) => this.onShopClosed(bought),
    });
    this.depositChip = new DepositChip(this, () => this.onDepositChipTap());
    this.depositSheet = new DepositSheet(this, {
      onUpgrade: () => this.onBuyDepositCap(),
      onClose: () => playSfx("sfx.sheetClose", this.time.now),
    });
    this.tabBanner = new TabBanner(this, () => window.location.reload());
    this.settings = new SettingsPanel(this, () => this.resetSave());
    // Every exit of the return modal collects (decision 3), so these two cover every way it closes.
    this.returnModal = new ReturnModal(this, {
      onCollect: (from) => {
        this.guardInput();
        this.collect(from, COLLECT_COINS_MODAL);
      },
      onBiggerDeposit: (from) => {
        this.guardInput();
        this.collect(from, COLLECT_COINS_MODAL);
        this.openDepositSheet();
      },
    });
    this.toast = new Toast(this);

    this.handleEvents(back.events);
    this.pendingRepairs = [];
    this.save();
    let modal = false;
    if (loaded.outcome === "corrupt") {
      console.warn("Save could not be loaded; started a new game. The old save is kept as a backup (g2g.save.bad, .bad.2, .bad.3).", loaded.error);
      this.toast.show("Your save couldn't be loaded. New game started.");
    } else {
      modal = this.returnFeedback(back.report);
    }
    // The return modal's collect roll-up is the big moment; otherwise coins count up on load.
    if (!modal && (loaded.outcome === "loaded" || loaded.outcome === "migrated")) this.hud.countUpOnLoad(this.time.now);

    // Hidden or closed: stamp the wall clock and save. Visible again: credit the time away.
    const onVisibility = () => {
      if (document.visibilityState === "hidden") this.save();
      else this.onVisible();
    };
    const onPageHide = () => this.save();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    });

    this.render(0, this.time.now);
  }

  /** The tab became visible again: credit the time it was hidden (unless another tab took over). */
  private onVisible(): void {
    this.lastFrameMs = null;
    if (this.blocked) return;
    if (this.slot.changedOutside()) {
      // Another tab saved meanwhile: this page credits nothing and stops saving.
      this.onExternalChange();
      return;
    }
    const back = returnFromAway(this.state, wallClock.now());
    this.state = back.state;
    this.handleEvents(back.events);
    this.save();
    this.returnFeedback(back.report);
  }

  /**
   * What the player sees after a return (M2.md §7 decision 1, deposit-and-return.md §2, §4.4, §7).
   * Returns whether the return modal opened.
   */
  private returnFeedback(report: AwayReport): boolean {
    if (clockNoteDue(report)) {
      if (!this.shownClockNote) {
        this.shownClockNote = true;
        this.toast.show("Your device's clock changed. Time away couldn't be counted this time.");
      }
      return false;
    }
    // The return modal is still open (the tab was hidden meanwhile): show the new total, so the
    // amount on screen always equals what Collect pays.
    if (this.returnModal.isOpen && report.mode === "deposit") {
      this.openReturnModal(report);
      return true;
    }
    if (returnScreenDue(report)) {
      if (this.state.deposit.amount > 0) {
        this.openReturnModal(report);
        return true;
      }
      if (!this.shownNoMechanicToast) {
        this.shownNoMechanicToast = true;
        this.toast.show("Hire a mechanic to earn while you're away!");
      }
      return false;
    }
    if (report.mode === "deposit" && report.earned > 0) this.depositChip.filled(report.earned);
    return false;
  }

  /** Opens the return modal, or rebuilds it with the new totals if it is still open (away times add up). */
  private openReturnModal(report: AwayReport): void {
    if (this.shop.isOpen) this.shop.close();
    this.depositSheet.close();
    if (this.settings.isOpen) this.settings.hide();
    const d = getGarageView(this.state, this.buyAmount).deposit;
    const prev = this.returnModal.shown;
    this.returnModal.show({
      amount: d.amount,
      awaySeconds: report.awaySeconds + (prev?.awaySeconds ?? 0),
      notStoredSeconds: report.notStoredSeconds + (prev?.notStoredSeconds ?? 0),
      filledSeconds: d.filledSeconds,
      capSeconds: d.capSeconds,
      full: d.full,
      nextCapHours: d.nextCapHours,
      nextCapCost: d.nextCapCost,
      nextCapOpensIn: d.nextCapOpensIn,
      byMechanics: d.earnsAway,
    });
  }

  private guardInput(): void {
    this.inputGuardUntil = this.time.now + MODAL_INPUT_GUARD_MS;
  }

  /** Whether garage input is ignored right now (just after the return modal closed). */
  private inputGuarded(): boolean {
    return this.time.now < this.inputGuardUntil;
  }

  /** Sends game events to analytics, and keeps tick and tap repairs for the card popups. */
  private handleEvents(events: GameEvent[]): void {
    for (const e of toAnalytics(events, this.state)) this.analytics.track(e);
    for (const e of events) {
      if (e.type === "repairsCompleted" && e.via !== "away") this.pendingRepairs.push(e);
    }
  }

  override update(time: number): void {
    if (this.blocked) return;
    if (document.hidden) {
      // Frames that still run while hidden earn nothing: the hidden time is credited on return.
      this.lastFrameMs = null;
      return;
    }
    // Real time between frames, not Phaser's delta: Phaser smooths and caps its delta (16.67 ms while
    // the window is unfocused), which would make game speed depend on the frame rate.
    const now = performance.now();
    const dtMs = this.lastFrameMs === null ? 0 : Math.min(Math.max(0, now - this.lastFrameMs), MAX_FRAME_SECONDS * 1000);
    this.lastFrameMs = now;
    const ticked = tickWithEvents(this.state, dtMs / 1000);
    this.state = ticked.state;
    this.handleEvents(ticked.events);
    this.render(dtMs, time);
    this.sinceSaveMs += dtMs;
    if (this.sinceSaveMs >= AUTOSAVE_MS) this.save();
  }

  /** Stamps the wall clock and saves. */
  private save(): void {
    this.sinceSaveMs = 0;
    this.state = noteWallClock(this.state, wallClock.now());
    if (this.slot.save(this.state)) return;
    if (this.slot.stoppedByExternalChange) this.onExternalChange();
  }

  /** The save was changed outside this page: toast for 5 s, then the permanent banner (§9.1). */
  private onExternalChange(): void {
    if (this.warnedExternalSave) return;
    this.warnedExternalSave = true;
    console.warn("The save was changed outside this page (another tab or dev tools); this page stops saving. Reload to use that save.");
    this.toast.show("This game is open in another tab. Progress here isn't saved.", EXTERNAL_SAVE_TOAST_MS);
    this.time.delayedCall(EXTERNAL_SAVE_TOAST_MS, () => {
      this.goal.hide();
      this.tabBanner.show();
      playSfx("sfx.warning", this.time.now);
    });
  }

  /** Shown instead of the garage when the save is from a newer game version. */
  private showUpdateMessage(): void {
    const panel = this.add.graphics().setDepth(DEPTH.modal);
    const box = { x: 60, y: H / 2 - 200, w: W - 120, h: 400 };
    panel.fillStyle(COLOR.bgSlate, 1);
    panel.fillRoundedRect(box.x, box.y, box.w, box.h, 20);
    panel.lineStyle(4, COLOR.outline, 1);
    panel.strokeRoundedRect(box.x, box.y, box.w, box.h, 20);
    addText(this, W / 2, box.y + 110, "Please update the game", FONT.title, CSS.white, true).setOrigin(0.5).setDepth(DEPTH.modal);
    addText(
      this,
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

  // ---------- Rendering ----------

  private render(dtMs: number, timeMs: number): void {
    const view = getGarageView(this.state, this.buyAmount);
    this.view = view;
    if (this.prevView) this.feedbackFromChanges(this.prevView, view);

    this.repairFeedback(view, this.prevView);

    this.hud.update(view.coins, view.incomePerSecond, dtMs, timeMs);
    this.depositChip.update(view.deposit, dtMs, timeMs);
    this.depositSheet.update(view.deposit, view.coins);
    if (!this.tabBanner.isShown) this.goal.update(this.goalData(view), timeMs);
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
    this.nav.update(view.shopAffordableCount);
    this.toggle.update(this.buyAmount);
    this.shop.update(view.shop, view.coins, dtMs);
    this.prevView = view;
  }

  private goalData(view: GarageView): GoalStripData {
    const g = view.goal;
    const key = `${g.kind}:${g.id}`;
    if (g.kind === "eraGoal") {
      // Never shown as affordable: the moving screen doesn't exist yet, so the strip must not look like a button.
      return { key, label: g.name, have: view.coins, price: g.cost, etaSeconds: g.canBuy ? null : g.etaSeconds, affordable: false, opensSheet: false };
    }
    return {
      key,
      label: g.kind === "unlockLine" ? `Unlock ${g.name}` : `Buy ${g.name}`,
      have: view.coins,
      price: g.cost,
      etaSeconds: g.etaSeconds,
      affordable: g.canBuy,
      opensSheet: g.kind === "shopItem",
    };
  }

  /** "+$" popups for the repairs that ticks and taps finished since the last render (their real pay). */
  private repairFeedback(view: GarageView, prev: GarageView | null): void {
    if (this.pendingRepairs.length === 0) return;
    const now = this.time.now;
    const perLine = new Map<string, { count: number; earned: number }>();
    for (const e of this.pendingRepairs) {
      const sum = perLine.get(e.lineId) ?? { count: 0, earned: 0 };
      perLine.set(e.lineId, { count: sum.count + e.count, earned: sum.earned + e.earned });
    }
    this.pendingRepairs = [];
    view.lines.forEach((line, i) => {
      const done = perLine.get(line.id);
      if (!done || line.status === "locked") return;
      const card = this.cards[i]!;
      const fast = line.status === "automated" && line.repairSeconds < FAST_MODE_SECONDS;
      card.repairDone(done.earned, done.count, fast);
      playSfx("sfx.coin", now);
      if (line.status === "manual") {
        playSfx("sfx.repairDone", now);
        const pay = done.earned / done.count;
        this.flyCoins(card.stageCenter(), Math.min(3, 1 + Math.floor(Math.log10(Math.max(1, pay)))));
      }
      if (prev && done.earned > 0.25 * Math.max(1, prev.coins)) this.hud.bigGain();
    });
  }

  /** Feedback for things that changed since the last frame (garage-screen.md §9). */
  private feedbackFromChanges(prev: GarageView, view: GarageView): void {
    const now = this.time.now;
    view.lines.forEach((line, i) => {
      const before = prev.lines[i]!;
      const card = this.cards[i]!;
      if (before.nextMilestone !== null && line.level >= before.nextMilestone.level && before.status !== "locked") {
        // Several milestones at once (×10, MAX) multiply: show the real bonus. With both kinds at once, the speed-up.
        const speedUp = Math.round(before.repairSeconds / line.repairSeconds);
        const payUp = Math.round(line.basePayPerRepair / before.basePayPerRepair);
        card.milestoneFeedback(speedUp > 1 ? `SPEED ×${speedUp}` : `PAY ×${payUp}`);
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

  private flyCoins(from: { x: number; y: number }, count: number): void {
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

  /**
   * Deposit collect burst (deposit-and-return.md §3.6): coins spread from `from`, then fly in
   * staggered arcs to the HUD coin icon, each landing bounces it. Drawn above the modal.
   */
  private collectBurst(from: { x: number; y: number }, count: number): void {
    const to = this.hud.coinTarget();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const coin = this.add.circle(from.x, from.y, 14, MEANING.coin.fill).setStrokeStyle(3, COLOR.outline).setDepth(DEPTH.modal + 1);
      const spreadX = from.x + Math.cos(angle) * 60;
      const spreadY = from.y + Math.sin(angle) * 40;
      this.tweens.add({ targets: coin, x: spreadX, y: spreadY, duration: 100, ease: "Quad.out" });
      this.tweens.add({
        targets: coin,
        x: to.x,
        y: to.y,
        delay: 100 + i * COLLECT_COIN_STAGGER_MS,
        duration: 500,
        ease: "Cubic.in",
        onComplete: () => {
          coin.destroy();
          this.hud.bounceCoin();
          playSfx("sfx.coin", this.time.now);
        },
      });
    }
  }

  // ---------- Deposit ----------

  /** Collects the deposit (the money is added now, before the animation) with the collect feedback. */
  private collect(from: { x: number; y: number }, coins: number): void {
    const amount = this.state.deposit.amount;
    const result = collectDeposit(this.state);
    if (!result.ok) return;
    this.state = result.state;
    this.handleEvents(result.events);
    this.save();
    playSfx("sfx.collect", this.time.now);
    this.collectBurst(from, coins);
    this.hud.rollUpAfterCollect(this.time.now, COLLECT_ROLL_DELAY_MS);
    this.time.delayedCall(COLLECT_ROLL_DELAY_MS + T.collect, () => this.hud.gained(amount));
  }

  private onDepositChipTap(): void {
    if (this.inputGuarded()) return;
    if (this.state.deposit.amount > 0) this.collect(this.depositChip.jarCenter(), COLLECT_COINS_CHIP);
    else this.openDepositSheet();
  }

  private openDepositSheet(): void {
    if (this.depositSheet.isOpen) return;
    if (this.shop.isOpen) this.shop.close();
    playSfx("sfx.sheetOpen", this.time.now);
    const view = getGarageView(this.state, this.buyAmount);
    this.depositSheet.show(view.deposit, view.coins);
  }

  private onBuyDepositCap(): void {
    const before = this.view.deposit;
    if (before.nextCapCost === null || before.nextCapHours === null) return;
    const result = buyDepositCap(this.state);
    if (this.apply(result, before.nextCapCost, this.depositSheet.spendAnchor(), DEPTH.sheet + 1)) {
      playSfx("sfx.buy", this.time.now);
      playSfx("sfx.capUp", this.time.now);
      this.view = getGarageView(this.state, this.buyAmount);
      this.depositSheet.upgraded(this.state.deposit.capLevel);
      this.depositChip.capUp(before.nextCapHours - before.capHours[before.capLevel]!);
      return;
    }
    playSfx("sfx.nope", this.time.now);
    this.depositSheet.nope();
  }

  // ---------- Actions ----------

  private cardFor(lineId: string): LineCard | undefined {
    return this.cards.find((c) => c.lineId === lineId);
  }

  private lineView(lineId: string): LineView | undefined {
    return this.view.lines.find((l) => l.id === lineId);
  }

  /**
   * Applies a successful action; returns whether it succeeded. Purchases save right away.
   * `spentAt` is where the "−$X" text starts (the pressed button, above its price).
   */
  private apply(result: ActionResult, spent: number, spentAt: { x: number; y: number } | null, depth?: number): boolean {
    if (!result.ok) return false;
    this.state = result.state;
    this.handleEvents(result.events);
    this.save();
    if (spent > 0 && spentAt) this.hud.spent(spent, spentAt.x, spentAt.y, depth);
    return true;
  }

  private onToggleBuyAmount(): void {
    if (this.inputGuarded()) return;
    this.buyAmount = BUY_AMOUNTS[(BUY_AMOUNTS.indexOf(this.buyAmount) + 1) % BUY_AMOUNTS.length]!;
    playSfx("sfx.toggle", this.time.now);
    // Every level-up button shows the new amount in the same frame.
    this.render(0, this.time.now);
  }

  private onTapVehicle(lineId: string, x: number, y: number): void {
    if (this.inputGuarded()) return;
    const result = tapLine(this.state, lineId);
    const card = this.cardFor(lineId);
    if (!result.ok) {
      // Over the tap limit: squash only, no progress shown (§9 #2).
      if (result.reason === "rateLimited") card?.tapFeedback(false, x, y);
      return;
    }
    this.state = result.state;
    this.handleEvents(result.events);
    const now = this.time.now;
    this.tapPitch = now - this.lastTapMs < TAP_PITCH_RESET_MS ? Math.min(MAX_TAP_PITCH, this.tapPitch + 1) : 0;
    this.lastTapMs = now;
    playSfx("sfx.tap", now, this.tapPitch);
    card?.tapFeedback(true, x, y);
  }

  private onLevelUp(lineId: string, repeat: number): boolean {
    if (this.inputGuarded()) return false;
    const line = this.lineView(lineId);
    if (!line) return false;
    const count = line.levelCount;
    const cost = line.levelCost;
    const card = this.cardFor(lineId);
    if (this.apply(buyLevels(this.state, lineId, count), cost, card?.spendAnchor("level") ?? null)) {
      card?.levelUpFeedback(count, repeat);
      playSfx("sfx.buy", this.time.now);
      // Keep the view current between hold repeats (they can run faster than frames).
      this.view = getGarageView(this.state, this.buyAmount);
      return true;
    }
    card?.levelUpNope();
    playSfx("sfx.nope", this.time.now);
    return false;
  }

  private onMechanic(lineId: string): void {
    if (this.inputGuarded()) return;
    const line = this.lineView(lineId);
    if (line?.status === "automated") {
      this.toast.show("Works even while you're away");
      return;
    }
    if (!line || line.status !== "manual") return;
    if (!line.mechanicAvailable) {
      this.cardFor(lineId)?.mechanicNope();
      playSfx("sfx.nope", this.time.now);
      this.toast.show(`Reach level ${line.mechanicLevel} to hire a mechanic`);
      return;
    }
    if (this.apply(hireMechanic(this.state, lineId), line.mechanicCost, this.cardFor(lineId)?.spendAnchor("mechanic") ?? null)) {
      playSfx("sfx.hire", this.time.now);
    } else {
      this.cardFor(lineId)?.mechanicNope();
      playSfx("sfx.nope", this.time.now);
    }
  }

  private onUnlock(lineId: string): void {
    if (this.inputGuarded()) return;
    const line = this.lineView(lineId);
    if (!line) return;
    if (this.apply(unlockLine(this.state, lineId), line.unlockCost, this.cardFor(lineId)?.spendAnchor("unlock") ?? null)) {
      playSfx("sfx.unlock", this.time.now);
    } else {
      this.cardFor(lineId)?.unlockNope();
      playSfx("sfx.nope", this.time.now);
    }
  }

  private onLockedCardTap(lineId: string): void {
    if (this.inputGuarded()) return;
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
    if (this.apply(result, item.cost, this.shop.spendAnchor(itemId), DEPTH.sheet + 1)) {
      playSfx("sfx.buy", this.time.now);
      this.shop.markBought(itemId);
      return;
    }
    playSfx("sfx.nope", this.time.now);
    if (!result.ok && result.reason === "lineLocked" && item.lockedLineName) this.showShopLockedToast(item.lockedLineName);
    else this.shop.nope(itemId);
  }

  private showShopLockedToast(lineName: string): void {
    this.shopToast = `Unlock ${lineName} first`;
    this.toast.show(this.shopToast);
  }

  /** After closing the Shop, the cards affected by new purchases flash (cause and effect). */
  private onShopClosed(bought: string[]): void {
    // The message would cover the Unlock button it talks about.
    if (this.shopToast !== null) this.toast.hide(this.shopToast);
    this.shopToast = null;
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
    if (this.inputGuarded()) return;
    const g = this.view.goal;
    if (g.kind === "unlockLine") this.cardFor(g.id)?.highlight();
    else if (g.kind === "shopItem") this.openShop(g.id);
  }

  private resetSave(): void {
    this.state = createInitialState(wallClock.now()); // random seed only
    this.slot.overwrite(this.state);
    this.scene.restart();
  }
}
