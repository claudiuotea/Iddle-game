/**
 * The main screen of every era (docs/ui/garage-screen.md, deposit-and-return.md, era-change.md): wiring, input and
 * rendering. The session (GameSession.ts) holds the state, runs it, saves it and credits time away; the scene renders
 * `getGarageView` and sends the player's actions to core. No game rules here. An era change rebuilds the whole scene
 * behind the moving animation's curtain, so every component is built for one era and never swaps its lines or colors.
 */
import * as Phaser from "phaser";
import { CONTENT } from "../../content";
import { buyLevels, buyShopItem, hireMechanic, tapLine, unlockLine, type ActionResult } from "../../core/actions";
import { getCapsule } from "../../core/capsule";
import { getDefense, raidNewsDue, repairLine } from "../../core/defense";
import { claimDayGift } from "../../core/daily";
import { getDaily, type MissionView } from "../../core/dailyView";
import { buyDepositCap, collectDeposit } from "../../core/deposit";
import { previewEraChange } from "../../core/eraChange";
import type { GameEvent } from "../../core/events";
import { acceptRushOrder, getHelp, type HelpView } from "../../core/help";
import { currentEra, eraRun, type GameState } from "../../core/state";
import { getRaids, getRevenge } from "../../core/raid";
import { getTurbo, pickTurboCard, type TurboCard } from "../../core/turbo";
import { eraGoalName, getDepositView, getGarageView, type BuyAmount, type GarageView, type LineView } from "../../core/view";
import type { EraChanged, GameSession } from "../GameSession";
import {
  defenseArrivalMessage,
  fixButtonTexts,
  fixTooExpensive,
  raidNewsTexts,
  revengeTooLateOn,
  revengeButtonTexts,
  revengeRefusal,
  shieldMessage,
  shieldPips,
} from "../defenseTexts";
import { oneTimeMessages } from "../messages";
import { missionGo } from "../dailyTexts";
import { goalStripData } from "../screenTexts";
import { playSfx } from "../sound";
import { BottomNav, arrangeNav } from "../ui/BottomNav";
import { BuyToggle } from "../ui/BuyToggle";
import { CardFeedback } from "../ui/CardFeedback";
import { CapsuleFlow } from "../ui/CapsuleFlow";
import { CoinFx } from "../ui/CoinFx";
import { DailyFlow } from "../ui/DailyFlow";
import { DepositChip } from "../ui/DepositChip";
import { DepositSheet } from "../ui/DepositSheet";
import { CARD_H, LineCard } from "../ui/LineCard";
import { EraArrival, playDeparture } from "../ui/EraMove";
import { GoalStrip } from "../ui/GoalStrip";
import { Hud } from "../ui/Hud";
import { JourneySheet } from "../ui/JourneySheet";
import { MoveScreen } from "../ui/MoveScreen";
import { RaidFlow } from "../ui/RaidFlow";
import { ReturnFlow } from "../ui/ReturnFlow";
import { ReturnModal, type ReturnNews } from "../ui/ReturnModal";
import { SettingsPanel } from "../ui/SettingsPanel";
import { ShieldChip } from "../ui/ShieldChip";
import { TestMenu } from "../ui/TestMenu";
import { TEST_MENU, chooseTestEra } from "../testSaves";
import { ShopSheet } from "../ui/ShopSheet";
import { TabBanner } from "../ui/TabBanner";
import { Toast } from "../ui/Toast";
import { TurboFlow } from "../ui/TurboFlow";
import { drawBackdrop } from "../ui/backdrop";
import { cssColor, eraLook } from "../ui/eraLook";
import { CSS, DEPTH, FONT, T, addText, getLook, getRenderScale, setLook } from "../ui/theme";
import { showUpdateMessage } from "../ui/updateMessage";

/** Longest frame step (a stalled frame); time while hidden or closed is credited by returnFromAway. */
const MAX_FRAME_SECONDS = 0.25;
const EXTERNAL_SAVE_TOAST_MS = 5000;
const CARDS_TOP = 304;
const CARD_GAP = 12;
const BUY_AMOUNTS: BuyAmount[] = [1, 10, "max"];
const TAP_PITCH_RESET_MS = 500;
const MAX_TAP_PITCH = 6;
const HINT_REPAIRS = 3;
/** Coins flying to the HUD when collecting (deposit-and-return.md §6 #3). */
const COLLECT_COINS_MODAL = 16;
const COLLECT_COINS_CHIP = 8;
const RUSH_ORDER_COINS = 8;
/** HUD roll-up starts when the modal is gone. */
const COLLECT_ROLL_DELAY_MS = 200;
/** Input is ignored this long after a full-screen layer closes (return modal, moving screen, era change), so a quick
 * double tap doesn't hit the card under it. */
const MODAL_INPUT_GUARD_MS = 400;
/** The one-time messages are longer than the usual toasts. */
const MESSAGE_TOAST_MS = 5000;

/** What scene.restart() passes to create(): null = load the save, otherwise the session goes on in a new era. */
interface SceneData {
  arrival: { change: EraChanged; bonusBefore: number } | null;
}

export class GarageScene extends Phaser.Scene {
  private view!: GarageView;
  /** The help on the goal strip. */
  private help!: HelpView;
  private turbo!: TurboFlow;
  private raids!: RaidFlow;
  private capsule!: CapsuleFlow;
  private shieldChip!: ShieldChip;
  private daily!: DailyFlow;
  private buyAmount: BuyAmount = 1;
  private cards: LineCard[] = [];
  private hud!: Hud;
  private goal!: GoalStrip;
  private nav!: BottomNav;
  private toggle!: BuyToggle;
  private shop!: ShopSheet;
  private settings!: SettingsPanel;
  /** Only in test versions of the game. */
  private testMenu: TestMenu | null = null;
  private toast!: Toast;
  /** The last "Unlock X first" message shown from inside the Shop. */
  private shopToast: string | null = null;
  private depositChip!: DepositChip;
  private depositSheet!: DepositSheet;
  private returnModal!: ReturnModal;
  private moveScreen!: MoveScreen;
  private journey!: JourneySheet;
  private tabBanner!: TabBanner;
  private fx!: Phaser.GameObjects.Container;
  private coinFx!: CoinFx;
  private feedback!: CardFeedback;
  private returnFlow!: ReturnFlow;
  private tapPitch = 0;
  private lastTapMs = -Infinity;
  private warnedExternalSave = false;
  /** performance.now() of the previous frame, or null before the first frame. */
  private lastFrameMs: number | null = null;
  /** this.time.now until which input is ignored (after a full-screen layer closed). */
  private inputGuardUntil = -Infinity;
  /** "leaving": the state is already in the next era, this screen still shows the old one. "arriving": the new era's title is on. */
  private moving: "leaving" | "arriving" | null = null;
  /** The state at the last one-time message check. */
  private messagesUpTo!: GameState;

  /** `testEra`: the test game being played (testSaves.ts), null for the player's own game. */
  constructor(
    private readonly session: GameSession,
    private readonly testEra: string | null = null,
  ) {
    super("garage");
  }

  private get state(): GameState {
    return this.session.state;
  }

  create(data: Partial<SceneData>): void {
    const arrival = data.arrival ?? null;
    const started = arrival ? null : this.session.start();
    this.resetFields();
    this.applyLook();
    if (started && started.report === null) {
      console.warn("The save is from a newer version of the game; not loading or saving it.", started.error);
      showUpdateMessage(this);
      return;
    }
    this.view = getGarageView(this.state, this.buyAmount);
    this.help = getHelp(this.state);
    this.messagesUpTo = this.state;
    this.build();

    if (arrival) {
      this.arrive(arrival);
    } else if (started) {
      // The day's gift comes after "Welcome back" (or a moment after the game is on screen), once the visit is real.
      this.daily.arm();
      let modal = false;
      if (started.outcome === "corrupt") {
        console.warn("Save could not be loaded; started a new game. The old save is kept as a backup (g2g.save.bad, .bad.2, .bad.3).", started.error);
        this.toast.show("Your save couldn't be loaded. New game started.");
      } else {
        modal = this.returnFlow.show(started.report!);
      }
      // The return modal's collect roll-up is the big moment; otherwise coins count up on load.
      if (!modal && (started.outcome === "loaded" || started.outcome === "migrated")) this.hud.countUpOnLoad(this.time.now);
    }
    this.listenToPage();
    this.render(0, this.time.now);
  }

  /** The same scene object is used again after every restart. */
  private resetFields(): void {
    this.cards = [];
    this.buyAmount = 1;
    this.lastFrameMs = null;
    this.inputGuardUntil = -Infinity;
    this.moving = null;
    this.shopToast = null;
    this.warnedExternalSave = false;
  }

  /** The era's colors: for all components built from now on, the camera and the page around the game. */
  private applyLook(): void {
    setLook(eraLook(currentEra(this.state).id, eraRun(this.state)));
    const { mood, edge } = getLook();
    const k = getRenderScale();
    this.cameras.main.setOrigin(0, 0).setZoom(k).setBackgroundColor(mood);
    document.body.style.background = cssColor(edge);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", cssColor(edge));
  }

  private build(): void {
    drawBackdrop(this, currentEra(this.state).id);
    this.fx = this.add.container(0, 0).setDepth(DEPTH.feedback);
    this.hud = new Hud(
      this,
      () => {
        if (!this.inputGuarded()) this.settings.show();
      },
      () => {
        if (!this.inputGuarded()) this.openJourney();
      },
    );
    this.coinFx = new CoinFx(this, this.fx, this.hud);
    this.goal = new GoalStrip(this, () => this.onGoalTap());
    this.view.lines.forEach((line, i) => {
      const card = new LineCard(this, line.id, 16, CARDS_TOP + i * (CARD_H + CARD_GAP), this.fx, {
        onTapVehicle: (id, x, y) => this.onTapVehicle(id, x, y),
        onLevelUp: (id, repeat) => this.onLevelUp(id, repeat),
        onMechanic: (id) => this.onMechanic(id),
        onUnlock: (id) => this.onUnlock(id),
        onLockedTap: (id) => this.onLockedCardTap(id),
        onFix: (id) => this.onFix(id),
      });
      this.cards.push(card);
    });
    this.toggle = new BuyToggle(this, () => this.onToggleBuyAmount());
    this.nav = new BottomNav(this, () => {
      if (!this.inputGuarded()) this.openShop();
    });
    this.turbo = new TurboFlow(this, getTurbo(this.state), {
      toast: () => this.toast,
      coinFx: this.coinFx,
      inputGuarded: () => this.inputGuarded(),
      pick: (card) => this.onPickCard(card),
      welcomeOpen: () => this.returnModal.isOpen,
    });
    this.raids = new RaidFlow(this, getRaids(this.state), {
      toast: () => this.toast,
      coinFx: this.coinFx,
      hud: this.hud,
      inputGuarded: () => this.inputGuarded(),
      raid: () => this.state.raid,
      view: () => getRaids(this.state),
      defense: () => getDefense(this.state),
      revenge: (entryId) => getRevenge(this.state, entryId),
      run: (action) => this.runIfSaving(action),
    });
    this.shieldChip = new ShieldChip(this, () => {
      if (this.inputGuarded()) return;
      playSfx("sfx.tap", this.time.now);
      this.toast.show(shieldMessage(getDefense(this.state)));
    });
    this.capsule = new CapsuleFlow(this, getCapsule(this.state), {
      toast: () => this.toast,
      coinFx: this.coinFx,
      hud: this.hud,
      inputGuarded: () => this.inputGuarded(),
      view: () => getCapsule(this.state),
      run: (action) => this.runIfSaving(action),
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
    this.depositSheet = new DepositSheet(this, this.state.eraIndex, {
      onUpgrade: () => this.onBuyDepositCap(),
      onLockedTap: (message) => {
        playSfx("sfx.nope", this.time.now);
        this.depositSheet.nope();
        this.toast.show(message);
      },
      onClose: () => playSfx("sfx.sheetClose", this.time.now),
    });
    this.journey = new JourneySheet(this, {
      onNextStop: () => {
        this.journey.close();
        this.openMoveScreen();
      },
      onClose: () => playSfx("sfx.sheetClose", this.time.now),
    });
    this.tabBanner = new TabBanner(this, () => window.location.reload());
    if (TEST_MENU) {
      this.testMenu = new TestMenu(this, this.testEra, (era) => this.switchTestGame(era));
      if (this.testEra !== null) addText(this, 128, 56, "TEST", FONT.small, CSS.goal, true).setOrigin(0.5).setDepth(DEPTH.hud);
    }
    const test = TEST_MENU ? { playing: this.testEra !== null, onOpen: () => this.testMenu?.show() } : null;
    this.settings = new SettingsPanel(this, () => this.resetSave(), test);
    // Every exit of the return modal collects (decision 3) and marks its raid news as seen.
    this.returnModal = new ReturnModal(this, {
      onCollect: (from) => this.leaveReturn(from),
      onBiggerDeposit: (from) => {
        this.leaveReturn(from);
        this.openDepositSheet();
      },
      onFix: (from) => {
        this.leaveReturn(from);
        const lineId = this.state.defense.damagedLineId;
        if (lineId !== null) this.fix(lineId);
      },
      onFixRefused: () => {
        const damage = getDefense(this.state).damage;
        if (damage) this.toast.show(fixTooExpensive(damage.repairCost, this.state.coins + this.state.deposit.amount, this.view.incomePerSecond));
      },
      onRevenge: (from, entryId) => {
        this.leaveReturn(from);
        this.raids.openRevenge(entryId);
      },
      onRevengeRefused: (entryId) => {
        const entry = getDefense(this.state).log.find((e) => e.id === entryId);
        if (entry) this.toast.show(revengeRefusal(entry, getRaids(this.state)));
      },
      onRested: (from) => {
        this.leaveReturn(from);
        this.raids.open();
      },
    });
    this.moveScreen = new MoveScreen(this, {
      onConfirm: () => this.changeEra(),
      onClose: () => {
        this.guardInput();
        playSfx("sfx.sheetClose", this.time.now);
      },
    });
    this.toast = new Toast(this);
    this.feedback = new CardFeedback(this, this.view, { cards: this.cards, hud: this.hud, coinFx: this.coinFx, toast: this.toast });
    this.returnFlow = new ReturnFlow({
      modal: this.returnModal,
      chip: this.depositChip,
      toast: this.toast,
      deposit: () => getDepositView(this.state),
      closeEverythingElse: () => this.closeEverything(),
      newsDue: () => raidNewsDue(this.state),
      news: (rested) => this.returnNews(rested),
    });
    this.daily = new DailyFlow(this, {
      toast: () => this.toast,
      coinFx: this.coinFx,
      hud: this.hud,
      inputGuarded: () => this.inputGuarded(),
      view: () => getDaily(this.state),
      secondsToMidnight: () => this.session.secondsToMidnight,
      claim: () => {
        const result = this.session.run(claimDayGift);
        if (!result.ok) return null;
        const claimed = result.events.find((e) => e.type === "dayGiftClaimed");
        return claimed?.type === "dayGiftClaimed" ? claimed.gift : null;
      },
      welcomeOpen: () => this.returnModal.isOpen,
      covered: () => this.covered(),
      go: (mission) => this.onMissionGo(mission),
    });
  }

  /** Something covers the main screen: the day's gift and the stamp cards wait (daily.md §4.1). */
  private covered(): boolean {
    return (
      this.moving !== null ||
      this.returnModal.isOpen ||
      this.moveScreen.isOpen ||
      this.shop.isOpen ||
      this.settings.isOpen ||
      this.depositSheet.isOpen ||
      this.turbo.isOpen ||
      this.raids.isOpen ||
      this.capsule.isOpen ||
      this.journey.isOpen ||
      this.state.raid !== null ||
      this.tabBanner.isShown
    );
  }

  /** A mission's GO (daily.md §7.4): the Daily sheet closes and the place opens. */
  private onMissionGo(mission: MissionView): void {
    this.daily.close();
    switch (missionGo(mission.count)) {
      case "raid":
        this.raids.open();
        return;
      case "shop":
        this.openShop();
        return;
      case "turbo":
        this.turbo.open();
        return;
      case "capsule":
        this.capsule.open();
        return;
      case "deposit":
        if (this.state.deposit.amount > 0) this.toast.show("Tap the deposit jar to collect it.");
        else this.toast.show("Your deposit fills while you're away.");
        return;
      case "taps":
        this.cards[0]?.highlight();
        return;
      case "cards": {
        // The first card that can do something with the coins on hand, else the first one open.
        const line = this.view.lines.find((l) => l.status !== "locked" && l.levelCost <= this.view.coins) ?? this.view.lines.find((l) => l.status !== "locked");
        if (line) this.cardFor(line.id)?.highlight();
        return;
      }
    }
  }

  /** The raid news of "Welcome back" (defending.md §2): the theft card with Fix and Revenge, the blocked row, the rest line. */
  private returnNews(rested: boolean): ReturnNews | null {
    const defense = getDefense(this.state);
    const raids = getRaids(this.state);
    const texts = raidNewsTexts(defense);
    // The rest line only when a raid can start right now.
    const restLine = rested && raids.raid === null && raids.rest === null && raids.energy.amount >= raids.minEnergy;
    if (texts === null && !restLine) return null;
    const theft = texts?.theft ? defense.log.find((e) => e.id === texts.theft!.entryId) : undefined;
    return {
      texts: texts ?? { theft: null, blocked: null, leftAfterRaid: null },
      // Collected first, so the deposit counts toward the price.
      fix: theft && defense.damage ? fixButtonTexts(defense.damage.repairCost, this.state.coins + this.state.deposit.amount) : null,
      revenge: theft ? revengeButtonTexts(theft, raids) : null,
      revengeLate: theft ? revengeTooLateOn(theft) : false,
      rested: restLine,
    };
  }

  /** Every way out of "Welcome back": collect, and its raid news has been seen. */
  private leaveReturn(from: { x: number; y: number }): void {
    this.guardInput();
    this.collect(from, COLLECT_COINS_MODAL);
    this.session.seeRaidNews();
  }

  /** Hidden or closed: stamp the wall clock and save. Visible again: credit the time away. */
  private listenToPage(): void {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") this.session.save();
      else this.onVisible();
    };
    const onPageHide = () => this.session.save();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    });
  }

  /** The tab became visible again: credit the time it was hidden (unless another tab took over). */
  private onVisible(): void {
    this.lastFrameMs = null;
    const report = this.session.comeBack();
    // While the old era is leaving there is nothing to show: a new era starts with an empty deposit.
    if (report && this.moving !== "leaving") {
      this.daily.arm();
      this.returnFlow.show(report);
    }
  }

  private closeEverything(): void {
    if (this.shop.isOpen) this.shop.close();
    if (this.settings.isOpen) this.settings.hide();
    this.testMenu?.hide();
    this.depositSheet.close();
    this.turbo.close();
    this.raids.close();
    this.capsule.close();
    this.daily.close();
    this.journey.close();
    this.moveScreen.close();
  }

  private guardInput(): void {
    this.inputGuardUntil = this.time.now + MODAL_INPUT_GUARD_MS;
  }

  /** Whether input is ignored right now: during an era change, and just after a full-screen layer closed. */
  private inputGuarded(): boolean {
    return this.moving !== null || this.time.now < this.inputGuardUntil;
  }

  override update(time: number): void {
    if (this.session.blocked) return;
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
    const events = this.session.tick(dtMs / 1000);
    // The old screen can't show the new era's lines; it keeps its last frame until the scene is rebuilt.
    if (this.moving === "leaving") return;
    this.note(events);
    this.render(dtMs, time);
    if (this.session.stoppedByOtherTab) this.onExternalChange();
  }

  /** The save was changed outside this page: toast for 5 s, then the permanent banner (§9.1). */
  private onExternalChange(): void {
    if (this.warnedExternalSave) return;
    this.warnedExternalSave = true;
    this.moveScreen.close();
    this.raids.close();
    this.capsule.close();
    console.warn("The save was changed outside this page (another tab or dev tools); this page stops saving. Reload to use that save.");
    this.toast.show("This game is open in another tab. Progress here isn't saved.", EXTERNAL_SAVE_TOAST_MS);
    this.time.delayedCall(EXTERNAL_SAVE_TOAST_MS, () => {
      this.goal.hide();
      this.tabBanner.show();
      playSfx("sfx.warning", this.time.now);
    });
  }

  /** For raids and the capsule: refused, with a message, when another tab has taken over. */
  private runIfSaving(action: (state: GameState) => ActionResult): ReturnType<GameSession["runIfSaving"]> {
    const result = this.session.runIfSaving(action);
    if (!result.ok && result.reason === "otherTab") this.remindOfOtherTab();
    return result;
  }

  /** Another tab took over and an action was refused: the next frame shows the message, again if it was already shown. */
  private remindOfOtherTab(): void {
    this.raids.close();
    this.capsule.close();
    this.warnedExternalSave = this.tabBanner.isShown;
  }

  /** Feedback for what ticks and taps did. */
  private note(events: GameEvent[]): void {
    this.feedback.note(events);
    this.turbo.note(events);
    for (const e of events) {
      if (e.type !== "rushOrderDone") continue;
      playSfx("sfx.collect", this.time.now);
      this.coinFx.burst(this.goal.center(), RUSH_ORDER_COINS);
      this.hud.gained(e.pays);
    }
  }

  // ---------- Rendering ----------

  private render(dtMs: number, timeMs: number): void {
    const view = getGarageView(this.state, this.buyAmount);
    this.view = view;
    this.help = getHelp(this.state);
    const turbo = getTurbo(this.state);
    this.feedback.show(view);
    this.hud.setBoosted(turbo.boostSecondsLeft > 0);
    this.hud.update(view, dtMs, timeMs);
    const { opens } = this.raids;
    if (!opens) this.depositChip.update(view.deposit, dtMs, timeMs);
    this.depositSheet.update(view.deposit, view.coins);
    if (!this.tabBanner.isShown && !opens) this.goal.update(goalStripData(view, this.help), timeMs);
    this.turbo.update(turbo, timeMs);
    const raids = getRaids(this.state);
    const defense = getDefense(this.state);
    this.raids.update(raids, timeMs);
    this.capsule.update(getCapsule(this.state));
    this.shieldChip.update(shieldPips(defense));
    this.daily.note(this.session.takeDailyNews());
    this.daily.update(getDaily(this.state), this.state.daily.visitSeconds === null, this.session.today);
    arrangeNav([this.raids.navRoot, this.turbo.navRoot, this.capsule.navRoot, this.daily.navRoot]);
    view.lines.forEach((line, i) => {
      this.cards[i]!.update(
        line,
        {
          previousLineName: i > 0 ? view.lines[i - 1]!.name : null,
          hintAlways: i === 0 && line.repairsCompleted < HINT_REPAIRS,
          coins: view.coins,
          rush: this.state.help.order?.lineId === line.id,
          fix: defense.damage?.lineId === line.id ? { cost: defense.damage.repairCost } : null,
        },
        dtMs,
        timeMs,
      );
    });
    this.nav.update(view.shopAffordableCount);
    this.toggle.update(this.buyAmount);
    this.shop.update(view.shop, view.coins, dtMs);
    if (this.moveScreen.isOpen) this.moveScreen.update(previewEraChange(this.state));
    if (this.journey.isOpen) this.journey.update(this.journeyGoal());
    // Messages wait until the moving screen and the raid are closed: they would cover what is at risk, or tell how a safe ends.
    if (this.moveScreen.isOpen || this.raids.isOpen) return;
    for (const message of oneTimeMessages(this.messagesUpTo, this.state, this.capsule.isOpen)) this.toast.show(message, MESSAGE_TOAST_MS);
    this.messagesUpTo = this.state;
  }

  // ---------- Deposit ----------

  /** Collects the deposit (the money is added now, before the animation) with the collect feedback. */
  private collect(from: { x: number; y: number }, coins: number): void {
    const amount = this.state.deposit.amount;
    if (!this.session.run(collectDeposit).ok) return;
    playSfx("sfx.collect", this.time.now);
    this.coinFx.burst(from, coins);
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
    if (this.buy(buyDepositCap, before.nextCapCost, this.depositSheet.spendAnchor(), DEPTH.sheet + 1)) {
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

  /** Does a purchase; returns whether it succeeded. `spentAt` is where the "−$X" text starts (the pressed button, above its price). */
  private buy(action: (state: GameState) => ActionResult, cost: number, spentAt: { x: number; y: number } | null, depth?: number): boolean {
    if (!this.session.run(action).ok) return false;
    if (cost > 0 && spentAt) this.hud.spent(cost, spentAt.x, spentAt.y, depth);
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
    const result = this.session.run((s) => tapLine(s, lineId), { save: false });
    const card = this.cardFor(lineId);
    if (!result.ok) {
      // Over the tap limit: squash only, no progress shown (§9 #2).
      if (result.reason === "rateLimited") card?.tapFeedback(false, x, y);
      return;
    }
    this.note(result.events);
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
    if (this.buy((s) => buyLevels(s, lineId, count), cost, card?.spendAnchor("level") ?? null)) {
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
    if (this.buy((s) => hireMechanic(s, lineId), line.mechanicCost, this.cardFor(lineId)?.spendAnchor("mechanic") ?? null)) {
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
    if (this.buy((s) => unlockLine(s, lineId), line.unlockCost, this.cardFor(lineId)?.spendAnchor("unlock") ?? null)) {
      playSfx("sfx.unlock", this.time.now);
    } else {
      this.cardFor(lineId)?.unlockNope();
      playSfx("sfx.nope", this.time.now);
    }
  }

  /** Fix on the damaged card (defending.md §3). */
  private onFix(lineId: string): void {
    if (this.inputGuarded()) return;
    if (this.fix(lineId)) return;
    const damage = getDefense(this.state).damage;
    this.cardFor(lineId)?.fixNope();
    playSfx("sfx.nope", this.time.now);
    if (damage) this.toast.show(fixTooExpensive(damage.repairCost, this.state.coins, this.view.incomePerSecond));
  }

  /** Pays the fix; returns whether it succeeded. */
  private fix(lineId: string): boolean {
    const damage = getDefense(this.state).damage;
    if (!damage || damage.lineId !== lineId) return false;
    const card = this.cardFor(lineId);
    if (!this.buy(repairLine, damage.repairCost, card?.spendAnchor("fix") ?? null)) return false;
    playSfx("sfx.buy", this.time.now);
    playSfx("sfx.fixed", this.time.now);
    card?.fixedFeedback();
    return true;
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
    if (this.buy((s) => buyShopItem(s, itemId), item.cost, this.shop.spendAnchor(itemId), DEPTH.sheet + 1)) {
      playSfx("sfx.buy", this.time.now);
      this.shop.markBought(itemId);
      return;
    }
    playSfx("sfx.nope", this.time.now);
    if (item.lockedLineName !== null) this.showShopLockedToast(item.lockedLineName);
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

  private onPickCard(card: TurboCard): boolean {
    const result = this.session.run((s) => pickTurboCard(s, card));
    if (!result.ok) return false;
    for (const e of result.events) if (e.type === "turboCardPicked" && e.card === "bag") this.hud.gained(e.amount);
    return true;
  }

  private onGoalTap(): void {
    if (this.inputGuarded()) return;
    if (this.help.kind === "offer") {
      if (this.session.run(acceptRushOrder).ok) playSfx("sfx.buy", this.time.now);
      return;
    }
    if (this.help.kind === "running") {
      this.cardFor(this.help.lineId)?.highlight();
      return;
    }
    const g = this.view.goal;
    if (g.kind === "unlockLine") this.cardFor(g.id)?.highlight();
    else if (g.kind === "shopItem") this.openShop(g.id);
    else this.openMoveScreen();
  }

  // ---------- Era change ----------

  private openMoveScreen(): void {
    // Core refuses to change era during a raid, so the way there leads through the raid.
    if (this.state.raid !== null) {
      this.raids.open("Finish your raid first");
      return;
    }
    const { capHours, capLevel } = this.view.deposit;
    // A message would cover the buttons (and is often the one that sent the player here).
    this.toast.hide();
    this.moveScreen.show(previewEraChange(this.state), eraGoalName(this.state), capHours[capLevel]!);
  }

  private journeyGoal() {
    const { cost } = previewEraChange(this.state);
    return { name: eraGoalName(this.state), cost, canPay: this.state.coins >= cost, progress: Math.min(1, this.state.coins / cost) };
  }

  private openJourney(): void {
    if (this.journey.isOpen) return;
    this.toast.hide();
    playSfx("sfx.sheetOpen", this.time.now);
    this.journey.show(this.view, this.journeyGoal());
  }

  /**
   * The era changes and is saved here, at the tap. Everything after this is only the animation: it takes the action's
   * result into the rebuilt scene.
   */
  private changeEra(): void {
    if (this.moving) return;
    const bonusBefore = this.view.incomeBonus;
    const result = this.session.changeEra();
    this.moveScreen.close();
    if (!result.ok) {
      if (result.reason === "otherTab") this.remindOfOtherTab();
      return;
    }
    this.moving = "leaving";
    playSfx("sfx.buy", this.time.now);
    const data: SceneData = { arrival: { change: result.change, bonusBefore } };
    playDeparture(this, result.change, this.cards, () => this.scene.restart(data));
  }

  /** The scene was rebuilt for the new era: its title, the Blueprints, then play goes on. */
  private arrive({ change, bonusBefore }: NonNullable<SceneData["arrival"]>): void {
    this.moving = "arriving";
    const parts = { hud: this.hud, cards: this.cards, coinFx: this.coinFx };
    new EraArrival(this, change, { before: bonusBefore, after: this.view.incomeBonus }, parts, () => {
      this.moving = null;
      this.guardInput();
      // The first arrival in the era of defending: raiders may come from now on (defending.md §7.2).
      if (currentEra(this.state).id === CONTENT.defense.era && eraRun(this.state) === 1) {
        this.toast.show(defenseArrivalMessage(this.state.defense.shields), MESSAGE_TOAST_MS);
      }
    });
  }

  /** Saves this game and loads the other one; the page reload makes sure nothing of this game is left. */
  private switchTestGame(era: string | null): void {
    if (!TEST_MENU) return;
    this.session.save();
    if (chooseTestEra(era)) window.location.reload();
    else this.toast.show("This device couldn't switch games.");
  }

  private resetSave(): void {
    this.session.reset();
    // The data of the last restart would stay: say that this is not an arrival.
    const data: SceneData = { arrival: null };
    this.scene.restart(data);
  }
}
