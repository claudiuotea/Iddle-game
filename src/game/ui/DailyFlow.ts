/**
 * The daily screens on the main screen (docs/ui/daily.md): the DAILY button, the Daily sheet, the day's gift popup after "Welcome back",
 * and the stamp cards that slide out of DAILY (visit gift, mission done, the surprise, a streak won back, a milestone). Core pays every
 * reward when it happens; this only shows it. The scene passes the session's daily events (takeDailyNews), the view and the taps.
 */
import * as Phaser from "phaser";
import type { PaidReward } from "../../core/daily";
import type { DailyView, MissionView } from "../../core/dailyView";
import type { GameEvent } from "../../core/events";
import type { PerkDef } from "../../content";
import {
  NEW_DAY_TOAST,
  dayGiftItems,
  giftPopupTexts,
  milestoneProgress,
  milestoneStamp,
  missionDoneText,
  rewardItems,
  surpriseWon,
  visitGiftStamp,
  wonBackText,
  type RewardItem,
} from "../dailyTexts";
import { playSfx } from "../sound";
import type { CoinFx } from "./CoinFx";
import { DailyButton } from "./DailyButton";
import { DailySheet } from "./DailySheet";
import { drawRewardIcon } from "./dailyArt";
import { GiftPopup } from "./GiftPopup";
import type { Hud } from "./Hud";
import type { Toast } from "./Toast";
import { COLOR, CSS, DEPTH, FONT, MEANING, T, W, addText, fitWidth } from "./theme";

/** The calm after "Welcome back" closes, and the wait without it (daily.md §4.1). */
const CALM_AFTER_WELCOME_MS = 400;
const WAIT_WITHOUT_WELCOME_MS = 800;
const STAMP = { w: 560, h: 72, y: 1092 };
const STAMP_MS = 1800;
const SURPRISE_SHAKE_MS = 300;
const GIFT_COINS = 12;
const STAMP_COINS = 6;

interface Stamp {
  text: string;
  items: RewardItem[];
  color: number;
  /** The surprise: the card shakes before it shows what it was. */
  surprise?: boolean;
}

export interface DailyFlowParts {
  toast: () => Toast;
  coinFx: CoinFx;
  hud: Hud;
  inputGuarded: () => boolean;
  view: () => DailyView;
  secondsToMidnight: () => number;
  /** Takes today's day gift (claimDayGift); returns what it paid, or null if refused. */
  claim: () => PaidReward | null;
  /** "Welcome back" is open. */
  welcomeOpen: () => boolean;
  /** Something covers the main screen (a sheet, a modal, a raid, the moving screen, an era change): popups and stamps wait. */
  covered: () => boolean;
  /** A mission's GO (the scene closes the sheet and opens the place). */
  go: (mission: MissionView) => void;
}

export class DailyFlow {
  private readonly button: DailyButton;
  private readonly sheet: DailySheet;
  private readonly popup: GiftPopup;
  /** The popup may come: set at a start or a return, until the visit is real (then it shows, or the day was already claimed). */
  private armed = false;
  /** "Welcome back" was open since the arming: the popup comes after the calm. */
  private afterWelcome = false;
  /** this.scene.time.now at which the popup shows; null: not counting. */
  private dueAt: number | null = null;
  /** The local day whose popup was shown (once per day, in memory). */
  private shownDay: number | null = null;
  /** The perk of a milestone reached at today's start, for the popup's perk card. */
  private newPerk: PerkDef | null = null;
  private readonly stamps: Stamp[] = [];
  private stampShowing = false;
  private view: DailyView;

  /** The button's place in the bottom bar (BottomNav.ts arranges the places). */
  get navRoot(): Phaser.GameObjects.Container {
    return this.button.root;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly parts: DailyFlowParts,
  ) {
    this.view = parts.view();
    this.button = new DailyButton(scene, () => this.onTap());
    this.sheet = new DailySheet(scene, {
      onClaim: (from) => this.claim(from),
      onGo: (m) => parts.go(m),
      toast: (message) => parts.toast().show(message),
      onClose: () => playSfx("sfx.sheetClose", scene.time.now),
    });
    this.popup = new GiftPopup(scene, (from) => this.claim(from));
    // A tap while the popup counts down: no popup this time (the DAILY "!" carries it).
    scene.input.on("pointerdown", this.onAnyTap, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.input.off("pointerdown", this.onAnyTap, this));
  }

  get isOpen(): boolean {
    return this.sheet.isOpen || this.popup.isOpen;
  }

  /** The game started or came back: the day's gift may show once the visit is real. */
  arm(): void {
    this.armed = true;
    this.afterWelcome = false;
    this.dueAt = null;
  }

  /** Closes the sheet and the popup (its gift stays unclaimed: the DAILY "!" carries it). */
  close(): void {
    this.sheet.close();
    this.popup.close(true);
  }

  /** The session's daily events (GameSession.takeDailyNews). */
  note(events: GameEvent[]): void {
    const done: { text: string; gift: PaidReward }[] = [];
    for (const e of events) {
      switch (e.type) {
        case "dayStarted":
          this.sheet.setPrize(null);
          this.newPerk = null;
          if (!this.armed) {
            // A new local day while playing: no popup (daily.md §4.1).
            playSfx("sfx.newDay", this.scene.time.now);
            this.button.bounce();
            this.parts.toast().show(NEW_DAY_TOAST);
          }
          break;
        case "streakMilestone":
          if (e.perk !== null) this.sheet.perkReached();
          // Reached with the day's start: the popup shows it. Reached by a win-back: a stamp.
          if (this.armed) this.newPerk = e.perk;
          else this.stamps.push({ text: milestoneStamp(e.day, e.perk), items: rewardItems(e.gift), color: MEANING.coin.fill });
          break;
        case "giftClaimed":
          this.stamps.push({ text: visitGiftStamp(e.number, this.parts.view().visitGifts.perDay), items: rewardItems(e.gift), color: MEANING.buy.fill });
          break;
        case "missionDone": {
          const mission = this.parts.view().missions[e.slot];
          done.push({ text: mission?.text ?? "a mission", gift: e.gift });
          break;
        }
        case "allMissionsDone":
          this.flushDone(done);
          this.sheet.setPrize(e.gift);
          this.stamps.push({ text: surpriseWon(e.gift), items: rewardItems(e.gift), color: MEANING.goal.fill, surprise: true });
          break;
        case "streakWonBack":
          this.flushDone(done);
          playSfx("sfx.streakBack", this.scene.time.now);
          this.stamps.push({ text: wonBackText(e.count), items: [], color: MEANING.goal.fill });
          break;
        default:
          break;
      }
    }
    this.flushDone(done);
  }

  /** Missions done at once make one card (daily.md §7.2). */
  private flushDone(done: { text: string; gift: PaidReward }[]): void {
    if (done.length === 0) return;
    const sum: PaidReward = { coins: 0, energy: 0, turbo: false, shields: 0 };
    for (const { gift } of done) {
      sum.coins += gift.coins;
      sum.energy += gift.energy;
      sum.turbo ||= gift.turbo;
      sum.shields += gift.shields;
    }
    this.stamps.push({ text: missionDoneText(done.map((d) => d.text)), items: rewardItems(sum), color: MEANING.buy.fill });
    playSfx("sfx.missionDone", this.scene.time.now);
    done.length = 0;
  }

  update(view: DailyView, real: boolean, today: number): void {
    this.view = view;
    this.button.update(view.started ? { badge: view.badge, winBack: view.streak.winBack !== null } : null);
    this.sheet.update(view, this.parts.secondsToMidnight());
    this.updatePopup(view, real, today);
    if (!this.stampShowing && this.stamps.length > 0 && !this.popup.isOpen && this.dueAt === null && !this.parts.covered() && !this.sheet.isOpen) {
      this.showStamp(this.stamps.shift()!);
    }
  }

  private updatePopup(view: DailyView, real: boolean, today: number): void {
    if (!this.armed) return;
    if (this.parts.welcomeOpen()) this.afterWelcome = true;
    if (!real) return;
    // The visit is real: today's day has started (or was started before).
    if (!view.dayGift.ready || this.shownDay === today) {
      this.armed = false;
      this.dueAt = null;
      return;
    }
    if (this.parts.welcomeOpen() || this.parts.covered()) {
      this.dueAt = null;
      return;
    }
    const now = this.scene.time.now;
    if (this.dueAt === null) this.dueAt = now + (this.afterWelcome ? CALM_AFTER_WELCOME_MS : WAIT_WITHOUT_WELCOME_MS);
    if (now < this.dueAt) return;
    this.armed = false;
    this.dueAt = null;
    this.shownDay = today;
    playSfx("sfx.giftOpen", now);
    this.popup.show(giftPopupTexts(view, this.newPerk), dayGiftItems(view.dayGift), milestoneProgress(view));
  }

  private onAnyTap(): void {
    if (this.dueAt === null) return;
    this.dueAt = null;
    this.armed = false;
  }

  private onTap(): void {
    if (this.parts.inputGuarded() || !this.view.started) return;
    this.parts.toast().hide();
    playSfx("sfx.sheetOpen", this.scene.time.now);
    this.sheet.show(this.view, this.parts.secondsToMidnight());
  }

  /** CLAIM (popup or the Today card): core pays at the tap; coins fly to the HUD. */
  private claim(from: { x: number; y: number }): void {
    const paid = this.parts.claim();
    if (paid === null) {
      playSfx("sfx.nope", this.scene.time.now);
      return;
    }
    playSfx("sfx.claim", this.scene.time.now);
    if (paid.coins > 0) {
      this.parts.coinFx.burst(from, GIFT_COINS);
      this.parts.hud.gained(paid.coins);
    }
    this.button.bounce();
  }

  /** A stamp card out of DAILY: it stays STAMP_MS, its coins fly to the HUD, then it slides back in. */
  private showStamp(stamp: Stamp): void {
    const s = this.scene;
    this.stampShowing = true;
    playSfx(stamp.surprise ? "sfx.surprise" : "sfx.stamp", s.time.now);
    const from = this.button.center();
    const root = s.add.container(from.x, from.y).setDepth(DEPTH.toast).setScale(0.2).setAlpha(0);
    const g = s.add.graphics();
    g.fillStyle(COLOR.card, 1);
    g.fillRoundedRect(-STAMP.w / 2, -STAMP.h / 2, STAMP.w, STAMP.h, STAMP.h / 2);
    g.lineStyle(4, stamp.color, 1);
    g.strokeRoundedRect(-STAMP.w / 2, -STAMP.h / 2, STAMP.w, STAMP.h, STAMP.h / 2);
    stamp.items.slice(0, 3).forEach((item, i) => drawRewardIcon(g, item.icon, STAMP.w / 2 - 40 - i * 48, 0, 36));
    const iconsWidth = Math.min(3, stamp.items.length) * 48;
    const text = addText(s, -STAMP.w / 2 + 32, 0, stamp.text, FONT.body, CSS.textDark).setOrigin(0, 0.5);
    fitWidth(text, STAMP.w - 64 - iconsWidth);
    root.add([g, text]);
    const shake = stamp.surprise ? SURPRISE_SHAKE_MS : 0;
    s.tweens.add({ targets: root, x: W / 2, y: STAMP.y, scale: 1, alpha: 1, duration: T.pop, ease: "Back.out" });
    if (shake > 0) s.tweens.add({ targets: root, angle: { from: -3, to: 3 }, delay: T.pop, duration: shake / 6, yoyo: true, repeat: 2, onComplete: () => root.setAngle(0) });
    s.time.delayedCall(T.pop + shake + STAMP_MS / 2, () => {
      const coins = stamp.items.some((i) => i.icon === "coin");
      if (coins) this.parts.coinFx.burst({ x: W / 2, y: STAMP.y }, STAMP_COINS);
    });
    s.time.delayedCall(T.pop + shake + STAMP_MS, () => {
      s.tweens.add({
        targets: root,
        x: from.x,
        y: from.y,
        scale: 0.2,
        alpha: 0,
        duration: T.sheetOut,
        ease: "Quad.in",
        onComplete: () => {
          root.destroy(true);
          this.stampShowing = false;
          this.button.bounce();
        },
      });
    });
  }
}
