/** The raids on screen: the energy, the RAID button and the raid sheet. The scene only passes the view and runs the actions. */
import type * as Phaser from "phaser";
import type { ActionResult } from "../../core/actions";
import type { GameEvent } from "../../core/events";
import { openSafe, raidContents, startRaid, stopRaid, type RaidLevelView, type RaidsView, type RunningRaidView } from "../../core/raid";
import type { GameState, RaidState } from "../../core/state";
import { runningMoment } from "../raidCast";
import {
  energyMessage,
  energyText,
  isJackpot,
  jackpotUnits,
  notEnoughEnergy,
  pileSize,
  raidBadge,
  raidEndTexts,
  raidLevelTexts,
  raidListNote,
  runningRaidTexts,
  safeText,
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
    this.sheet = new RaidSheet(scene, { levels: view.levels.length, safes }, {
      onStart: (level) => this.onStart(level),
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
    this.button.update(view.open, raidBadge(view));
    if (this.sheet.isOpen && !this.sheet.busy) this.showPage();
  }

  private showPage(): void {
    const { raid, levels } = this.view;
    if (raid) {
      const level = levels.find((l) => l.id === raid.levelId)!;
      this.sheet.showRunning(runningRaidTexts(raid), raid.safes.map((s) => s && safeText(s)));
      this.sheet.showStage(raid.targetId, runningMoment(raid, jackpotUnits(level)), raid.alarmsLeft / raid.closedLeft, pileSize(raid, level));
    } else this.sheet.showLevels(levels.map(raidLevelTexts), raidListNote(this.view));
  }

  private onStart(index: number): void {
    const level = this.view.levels[index]!;
    const result = this.parts.run((s) => startRaid(s, level.id));
    if (result.ok) {
      this.parts.toast().hide();
      playSfx("sfx.raidStart", this.scene.time.now);
      return;
    }
    // Anything else is a tap that came too late: a raid runs already, or the sheet is closing.
    if (result.reason !== "notEnoughEnergy") return;
    playSfx("sfx.nope", this.scene.time.now);
    this.sheet.nope(index);
    this.parts.toast().show(notEnoughEnergy(level, this.view), MESSAGE_MS, MESSAGE_Y);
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
    this.sheet.showEnd(raidEndTexts(end.outcome, won, before), runningRaidTexts(before).title, raidContents(raid, before.maxCoins).map(safeText), end.opened);
    this.sheet.showStage(before.targetId, moment, null, pile);
    if (end.outcome === "alarm") this.sheet.dropLoot();
    if (end.coins <= 0) return;
    playSfx("sfx.raidLoot", this.scene.time.now);
    this.parts.coinFx.burst(this.sheet.center(position), LOOT_COINS);
    this.parts.hud.gained(end.coins);
  }
}
