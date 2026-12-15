/**
 * The raids on screen: the energy, the RAID button and the raid sheet, also in revenge mode (docs/ui/defending.md §5). The scene only
 * passes the views and runs the actions.
 */
import type * as Phaser from "phaser";
import type { ActionResult } from "../../core/actions";
import type { GameEvent } from "../../core/events";
import type { DefenseView } from "../../core/defense";
import { openSafe, raidContents, startRaid, startRevenge, stopRaid, type OpenedSafe, type RaidLevelView, type RaidsView, type RunningRaidView } from "../../core/raid";
import type { GameState, RaidState } from "../../core/state";
import { newestOpenRevenge, openRevenges, revengeBonusText, revengeLevelTexts, revengeLink, revengeNeedsEnergy, revengeRestLine, revengeTitle, revengeTooLate } from "../defenseTexts";
import { runningMoment } from "../raidCast";
import {
  pickBagRefusal,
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
  /** The button's place in the bottom bar (BottomNav.ts arranges the places). */
  get navRoot(): Phaser.GameObjects.Container {
    return this.button.root;
  }
  private readonly sheet: RaidSheet;
  /** The bag size the player picked; nothing is picked each time the sheet opens (user decision C2). */
  private chosen: number | null = null;
  /** The rest seen at the last update, to notice when it ends. */
  private wasResting: boolean;
  /** Revenge mode: the raid log entry being avenged; null for a normal raid. */
  private revengeId: number | null = null;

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
      defense: () => DefenseView;
      /** The revenge sheet's levels for a log entry, or null when revenge on it is over. */
      revenge: (entryId: number) => RaidLevelView[] | null;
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
      onRestLink: () => {
        const entry = newestOpenRevenge(parts.defense());
        if (entry) this.openRevenge(entry.id);
      },
    });
  }

  /** `message`: why the sheet opens, if the player asked for something else. */
  open(message?: string): void {
    if (this.sheet.isOpen) return;
    this.parts.toast().hide();
    if (message !== undefined) this.parts.toast().show(message, MESSAGE_MS, MESSAGE_Y);
    this.chosen = null;
    this.revengeId = null;
    playSfx("sfx.sheetOpen", this.scene.time.now);
    this.sheet.show();
    this.showPage();
  }

  /** Opens the sheet in revenge mode for a raid log entry (from "Welcome back", the log or the rest panel's link). */
  openRevenge(entryId: number): void {
    if (this.sheet.isOpen && this.sheet.busy) return;
    if (!this.sheet.isOpen) this.open();
    // An open raid comes first (the buttons that lead here say so already).
    if (this.view.raid !== null) return;
    this.revengeId = entryId;
    this.chosen = null;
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
    this.button.update(raidButtonTexts(view), openRevenges(this.parts.defense()));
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

  /** The view of the levels page: in revenge mode the revenge's levels (with the bonus), and no rest. Null when that revenge is over. */
  private levelsView(): { view: RaidsView; raiderName: string } | null {
    if (this.revengeId === null) return { view: this.view, raiderName: "" };
    const levels = this.parts.revenge(this.revengeId);
    const entry = this.parts.defense().log.find((e) => e.id === this.revengeId);
    if (levels === null || !entry) return null;
    return { view: { ...this.view, levels, rest: null }, raiderName: entry.raiderName };
  }

  /** The revenge ended before it was started (too late): back to the normal levels, with a message. */
  private revengeOver(): void {
    const entry = this.parts.defense().log.find((e) => e.id === this.revengeId);
    this.revengeId = null;
    this.chosen = null;
    if (entry) this.parts.toast().show(revengeTooLate(entry.raiderName), MESSAGE_MS, MESSAGE_Y);
  }

  private showPage(): void {
    const { raid } = this.view;
    if (raid) {
      const level = this.view.levels.find((l) => l.id === raid.levelId)!;
      this.sheet.setRevenge(raid.kind === "revenge");
      this.sheet.showRunning(runningRaidTexts(raid), raid.safes.map((s) => s && safeText(s, this.view.shieldsFull)));
      this.sheet.showStage(raid.targetId, runningMoment(raid, jackpotUnits(level)), raid.alarmsLeft / raid.closedLeft, pileSize(raid, level));
      return;
    }
    let shown = this.levelsView();
    if (shown === null) {
      this.revengeOver();
      shown = this.levelsView()!;
    }
    const { view } = shown;
    const revenge = this.revengeId !== null;
    this.sheet.setRevenge(revenge);
    const stakes = stakeTexts(view);
    // A bag that can no longer be paid for isn't chosen any more (after a reload or an edit).
    if (this.chosen !== null && !stakes.some((s) => s.stake === this.chosen && s.affordable)) this.chosen = null;
    const openRevenge = view.rest === null ? null : newestOpenRevenge(this.parts.defense());
    this.sheet.showLevels(
      {
        note: revenge ? `${revengeBonusText()} loot. ${raidListNote(view)}` : raidListNote(view),
        levels: view.levels.map((l) =>
          revenge ? revengeLevelTexts(l, this.chosen, view.shieldsFull) : raidLevelTexts(l, this.chosen, view.rest?.secondsLeft ?? null, view.shieldsFull),
        ),
        stakes,
        chosen: this.chosen,
        stakeNote: stakeNote(view, this.chosen),
        rest: restTexts(view),
        restLink: openRevenge === null ? null : revengeLink(openRevenge.raiderName),
        // The raid log screen is dropped (M7 §9): open revenges are reached from the title row, the newest first.
        revenges: revenge ? null : openRevenges(this.parts.defense()),
      },
      revenge ? revengeTitle(shown.raiderName) : undefined,
    );
  }

  private onStake(index: number): void {
    const view = this.levelsView()?.view;
    if (!view) return this.showPage();
    const stake = stakeTexts(view)[index];
    if (!stake || view.rest !== null) return;
    const now = this.scene.time.now;
    if (!stake.affordable) {
      playSfx("sfx.nope", now);
      this.sheet.nopeStake(index);
      this.parts.toast().show(stakeTooBig(view, stake.stake), MESSAGE_MS, MESSAGE_Y);
      return;
    }
    if (stake.stake === this.chosen) return;
    this.chosen = stake.stake;
    playSfx("sfx.toggle", now);
    this.showPage();
  }

  private onStart(index: number): void {
    if (this.revengeId !== null) return this.onStartRevenge(index, this.revengeId);
    const level = this.view.levels[index]!;
    const now = this.scene.time.now;
    const refuse = (message: string) => {
      playSfx("sfx.nope", now);
      this.sheet.nope(index);
      this.parts.toast().show(message, MESSAGE_MS, MESSAGE_Y);
    };
    if (this.view.rest !== null) return refuse(restingMessage(this.view));
    if (this.chosen === null) return refuse(pickBagRefusal(this.view));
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

  /** A level of the revenge sheet: revenge doesn't wait for the rest. */
  private onStartRevenge(index: number, entryId: number): void {
    const shown = this.levelsView();
    if (shown === null) {
      this.revengeOver();
      return this.showPage();
    }
    const level = shown.view.levels[index]!;
    const now = this.scene.time.now;
    const refuse = (message: string) => {
      playSfx("sfx.nope", now);
      this.sheet.nope(index);
      this.parts.toast().show(message, MESSAGE_MS, MESSAGE_Y);
    };
    if (this.chosen === null) return refuse(pickBagRefusal(shown.view));
    const stake = this.chosen;
    const result = this.parts.run((s) => startRevenge(s, { entryId, levelId: level.id, stake }));
    if (result.ok) {
      this.parts.toast().hide();
      this.chosen = null;
      this.revengeId = null;
      playSfx("sfx.raidStart", now);
      return;
    }
    if (result.reason === "revengeOver" || result.reason === "unknownEntry") {
      this.revengeOver();
      this.showPage();
      return;
    }
    if (result.reason !== "notEnoughEnergy") return;
    const bag = level.stakes.find((b) => b.stake === stake);
    if (bag) refuse(revengeNeedsEnergy(bag.energy, shown.view, bag.secondsToEnergy));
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
    // The shields before the raid paid any: a shield found now shows "+1 shield", not "Shields full".
    const shieldsFull = this.view.shieldsFull;
    const result = this.parts.run(action);
    // A second tap on an open safe.
    if (!result.ok || !raid || !before) return;
    const level = this.view.levels.find((l) => l.id === raid.levelId)!;
    const end = result.events.find((e) => e.type === "raidEnded");
    const shields = result.events.find((e) => e.type === "shieldsGained")?.amount ?? 0;
    // With this safe opened: a safe that fills the bag shows only what went in (UI check, finding 4).
    const contents = raidContents(position === null ? raid : { ...raid, opened: [...raid.opened, position] });
    const finish = () => {
      if (end) this.showEnd(end, contents, before, level, position, shieldsFull, shields);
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
    this.sheet.playOpening(position, safeText(contents[position]!, shieldsFull), isJackpot(safe, jackpotUnits(level)), () => {
      if (safe.kind === "alarm") playSfx("sfx.alarm", this.scene.time.now);
      this.parts.hud.rollUpAfterCollect(this.scene.time.now, 0);
      this.view = this.parts.view();
      finish();
    });
  }

  /** `before`: the raid before its last step. `contents`: all its safes, the opened ones with what went into the bag. `shields`: those gained. */
  private showEnd(
    end: RaidEnded,
    contents: OpenedSafe[],
    before: RunningRaidView,
    level: RaidLevelView,
    position: number | null,
    shieldsFull: boolean,
    shields: number,
  ): void {
    const won = { coins: end.coins, energy: end.energy, shields };
    const moment = end.outcome === "alarm" ? "alarm" : won.coins > 0 || won.energy > 0 || won.shields > 0 ? "robbed" : "nothing";
    const last = position === null || end.outcome === "alarm" ? before.safes : before.safes.map((s, i) => (i === position ? contents[i]! : s));
    const pile = pileSize({ ...before, ...(end.outcome === "alarm" ? {} : won), safes: last, picksLeft: before.picksLeft - (last === before.safes ? 0 : 1) }, level);
    const rest = this.parts.view().rest;
    const revenge = end.kind === "revenge";
    const texts = raidEndTexts(end.outcome, won, before, end.stake, revenge ? before.targetName : null);
    const restText = revenge ? revengeRestLine(rest?.secondsLeft ?? null) : rest ? restLine(rest.length) : "";
    this.sheet.showEnd(texts, runningRaidTexts(before).title, contents.map((s) => safeText(s, shieldsFull)), end.opened, restText);
    this.sheet.showStage(before.targetId, moment, null, pile);
    if (end.outcome === "alarm") this.sheet.dropLoot();
    if (end.coins <= 0) return;
    playSfx(revenge ? "sfx.revengeWin" : "sfx.raidLoot", this.scene.time.now);
    this.parts.coinFx.burst(this.sheet.center(position), LOOT_COINS);
    this.parts.hud.gained(end.coins);
  }
}
