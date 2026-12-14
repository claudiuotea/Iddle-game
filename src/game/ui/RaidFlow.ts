/** The raids on screen: the energy, the RAID button and the raid sheet. The scene only passes the view and runs the actions. */
import type * as Phaser from "phaser";
import type { ActionResult } from "../../core/actions";
import type { GameEvent } from "../../core/events";
import { openSafe, raidContents, startRaid, stopRaid, type RaidLevelView, type RaidsView, type RunningRaidView } from "../../core/raid";
import type { GameState, RaidState } from "../../core/state";
import { runningMoment } from "../raidCast";
import {
  PICK_A_BAG,
  REST_OVER,
  energyMessage,
  energyText,
  isJackpot,
  jackpotUnits,
  notEnoughEnergy,
  pileSize,
  raidButtonTexts,
  raidEndTexts,
  raidLevelTexts,
  raidListNote,
  restLine,
  restTexts,
  restingMessage,
  runningRaidTexts,
  safeText,
  stakeNote,
  stakeTexts,
  stakeTooBig,
} from "../raidTexts";
import { playSfx } from "../sound";
import type { CoinFx } from "./CoinFx";
import { EnergyChip } from "./EnergyChip";
import type { Hud } from "./Hud";
import { RaidButton } from "./RaidButton";
import { OPENING_MS, RaidSheet } from "./RaidSheet";
import type { Toast } from "./Toast";

const LOOT_COINS = 12;
/** Messages over the sheet appear above its top edge, so they cover none of it. */
const MESSAGE_Y = 216;
const MESSAGE_MS = 1800;

type RaidEnded = Extract<GameEvent, { type: "raidEnded" }>;

export class RaidFlow {
  private readonly chip: EnergyChip;
  private readonly button: RaidButton;
  private readonly sheet: RaidSheet;
  /** The bag size the player picked; nothing is picked each time the sheet opens (user decision C2). */
  private chosen: number | null = null;
  /** The rest seen at the last update, to notice when it ends. */
  private wasResting: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private view: RaidsView,
    private readonly parts: {
      toast: () => Toast;
      coinFx: CoinFx;
      hud: Hud;
      inputGuarded: () => boolean;
      raid: () => RaidState | null;
      view: () => RaidsView;
      run: (action: (state: GameState) => ActionResult) => ActionResult | { ok: false; reason: "otherTab" };
    },
  ) {
    this.chip = new EnergyChip(scene, () => {
      if (this.view.open && !parts.inputGuarded()) parts.toast().show(energyMessage(this.view));
    });
    this.button = new RaidButton(scene, () => {
      if (this.view.open && !parts.inputGuarded()) this.open();
    });
    const safes = Math.max(...view.levels.map((l) => l.safes.reduce((sum, s) => sum + s.count, 0)));
    this.wasResting = view.rest !== null;
    this.sheet = new RaidSheet(scene, { levels: view.levels.length, safes, stakes: view.levels[0]?.stakes.length ?? 0 }, {
      onStart: (level) => this.onStart(level),
      onStake: (index) => this.onStake(index),
      onSafe: (position) => this.onSafe(position),
      onStop: () => this.act(stopRaid, null),
      onDone: () => this.showPage(),
      onClose: () => playSfx("sfx.sheetClose", scene.time.now),
    });
  }

  /** `message`: why the sheet opens, if the player asked for something else. */
  open(message?: string): void {
    if (this.sheet.isOpen) return;
    this.parts.toast().hide();
    if (message !== undefined) this.parts.toast().show(message, MESSAGE_MS, MESSAGE_Y);
    this.chosen = null;
    playSfx("sfx.sheetOpen", this.scene.time.now);
    this.sheet.show();
    this.showPage();
  }

  close(): void {
    this.sheet.close();
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  /** A safe is opening: nothing on screen may show yet that the loot was paid. */
  get opens(): boolean {
    return this.sheet.opens;
  }

  update(view: RaidsView, timeMs: number): void {
    this.view = view;
    this.sheet.tick(timeMs);
    if (!this.sheet.opens) this.chip.update(energyText(view));
    this.button.update(raidButtonTexts(view));
    const resting = view.rest !== null;
    if (this.wasResting && !resting) this.restOver(view);
    this.wasResting = resting;
    if (this.sheet.isOpen && !this.sheet.busy) this.showPage();
  }

  /** The rest is over (raid-stake-and-rest.md §3.3). */
  private restOver(view: RaidsView): void {
    const now = this.scene.time.now;
    if (this.sheet.isOpen) {
      this.sheet.flashRest();
      playSfx("sfx.restOver", now);
    } else if (view.raid === null && view.energy.amount >= view.minEnergy && !this.parts.inputGuarded()) {
      playSfx("sfx.restOver", now);
      this.parts.toast().show(REST_OVER);
    }
  }

  private showPage(): void {
    const { raid, levels } = this.view;
    if (raid) {
      const level = levels.find((l) => l.id === raid.levelId)!;
      this.sheet.showRunning(runningRaidTexts(raid), raid.safes.map((s) => s && safeText(s)));
      this.sheet.showStage(raid.targetId, runningMoment(raid, jackpotUnits(level)), raid.alarmsLeft / raid.closedLeft, pileSize(raid, level));
    } else {
      const { view } = this;
      const rest = restTexts(view);
      const stakes = stakeTexts(view);
      // A bag that can no longer be paid for isn't chosen any more (after a reload or an edit).
      if (this.chosen !== null && !stakes.some((s) => s.stake === this.chosen && s.affordable)) this.chosen = null;
      this.sheet.showLevels({
        note: raidListNote(view),
        levels: levels.map((l) => raidLevelTexts(l, this.chosen, view.rest?.secondsLeft ?? null)),
        stakes,
        chosen: this.chosen,
        stakeNote: stakeNote(view, this.chosen),
        rest,
      });
    }
  }

  private onStake(index: number): void {
    const stake = stakeTexts(this.view)[index];
    if (!stake || this.view.rest !== null) return;
    const now = this.scene.time.now;
    if (!stake.affordable) {
      playSfx("sfx.nope", now);
      this.sheet.nopeStake(index);
      this.parts.toast().show(stakeTooBig(this.view, stake.stake), MESSAGE_MS, MESSAGE_Y);
      return;
    }
    if (stake.stake === this.chosen) return;
    this.chosen = stake.stake;
    playSfx("sfx.toggle", now);
    this.showPage();
  }

  private onStart(index: number): void {
    const level = this.view.levels[index]!;
    const now = this.scene.time.now;
    const refuse = (message: string) => {
      playSfx("sfx.nope", now);
      this.sheet.nope(index);
      this.parts.toast().show(message, MESSAGE_MS, MESSAGE_Y);
    };
    if (this.view.rest !== null) return refuse(restingMessage(this.view));
    if (this.chosen === null) return refuse(PICK_A_BAG);
    const stake = this.chosen;
    const result = this.parts.run((s) => startRaid(s, level.id, stake));
    if (result.ok) {
      this.parts.toast().hide();
      // The next raid comes after a rest: the bag is picked again then.
      this.chosen = null;
      playSfx("sfx.raidStart", now);
      return;
    }
    // Anything else is a tap that came too late: a raid runs already, or the sheet is closing.
    if (result.reason === "raidResting") refuse(restingMessage(this.parts.view()));
    if (result.reason !== "notEnoughEnergy") return;
    const bag = level.stakes.find((b) => b.stake === stake);
    if (bag) refuse(notEnoughEnergy(bag.energy, this.view));
  }

  private onSafe(position: number): void {
    this.act((s) => openSafe(s, position), position);
  }

  /**
   * Opens a safe or stops. The result is decided, paid and saved here, at the tap; the opening is only shown afterwards. Until
   * it is over, nothing else on screen may tell how it ends: the money counts up later and the energy waits.
   */
  private act(action: (state: GameState) => ActionResult, position: number | null): void {
    const raid = this.parts.raid();
    const before = this.view.raid;
    const result = this.parts.run(action);
    // A second tap on an open safe.
    if (!result.ok || !raid || !before) return;
    const level = this.view.levels.find((l) => l.id === raid.levelId)!;
    const end = result.events.find((e) => e.type === "raidEnded");
    const contents = raidContents(raid, before.maxCoins);
    const finish = () => {
      if (end) this.showEnd(end, raid, before, level, position);
      else this.showPage();
    };
    if (position === null) {
      finish();
      return;
    }
    const now = this.scene.time.now;
    playSfx("sfx.safeOpen", now);
    // For every content: a counter that stands still only when coins are coming would give the safe away.
    this.parts.hud.rollUpAfterCollect(now, OPENING_MS);
    const { safe } = contents[position]!;
    this.sheet.playOpening(position, safeText(contents[position]!), isJackpot(safe, jackpotUnits(level)), () => {
      if (safe.kind === "alarm") playSfx("sfx.alarm", this.scene.time.now);
      this.parts.hud.rollUpAfterCollect(this.scene.time.now, 0);
      this.view = this.parts.view();
      finish();
    });
  }

  /** `before`: the raid before its last step. */
  private showEnd(end: RaidEnded, raid: RaidState, before: RunningRaidView, level: RaidLevelView, position: number | null): void {
    const won = { coins: end.coins, energy: end.energy };
    const moment = end.outcome === "alarm" ? "alarm" : won.coins > 0 || won.energy > 0 ? "robbed" : "nothing";
    const last = position === null || end.outcome === "alarm" ? before.safes : before.safes.map((s, i) => (i === position ? raidContents(raid, before.maxCoins)[i]! : s));
    const pile = pileSize({ ...before, ...(end.outcome === "alarm" ? {} : won), safes: last, picksLeft: before.picksLeft - (last === before.safes ? 0 : 1) }, level);
    const rest = this.parts.view().rest;
    this.sheet.showEnd(raidEndTexts(end.outcome, won, before, end.stake), runningRaidTexts(before).title, raidContents(raid, before.maxCoins).map(safeText), end.opened, rest ? restLine(rest.length) : "");
    this.sheet.showStage(before.targetId, moment, null, pile);
    if (end.outcome === "alarm") this.sheet.dropLoot();
    if (end.coins <= 0) return;
    playSfx("sfx.raidLoot", this.scene.time.now);
    this.parts.coinFx.burst(this.sheet.center(position), LOOT_COINS);
    this.parts.hud.gained(end.coins);
  }
}
