/** The raids on screen: the energy, the RAID button and the raid sheet. The scene only passes the view and runs the actions. */
import type * as Phaser from "phaser";
import type { ActionResult } from "../../core/actions";
import { openSafe, raidContents, startRaid, stopRaid, type RaidsView } from "../../core/raid";
import type { GameState, RaidState } from "../../core/state";
import { energyMessage, energyText, notEnoughEnergy, raidBadge, raidEndTexts, raidLevelTexts, raidListNote, runningRaidTexts, safeText } from "../raidTexts";
import { playSfx } from "../sound";
import type { CoinFx } from "./CoinFx";
import { EnergyChip } from "./EnergyChip";
import type { Hud } from "./Hud";
import { RaidButton } from "./RaidButton";
import { RaidSheet } from "./RaidSheet";
import type { Toast } from "./Toast";

const LOOT_COINS = 12;
/** Messages over the sheet appear above its top edge, so they cover none of it. */
const MESSAGE_Y = 350;
const MESSAGE_MS = 1800;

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

  update(view: RaidsView): void {
    this.view = view;
    this.chip.update(energyText(view));
    this.button.update(view.open, raidBadge(view));
    if (this.sheet.isOpen && !this.sheet.showsEnd) this.showPage();
  }

  private showPage(): void {
    const { raid, levels } = this.view;
    if (raid) this.sheet.showRunning(runningRaidTexts(raid), raid.safes.map((s) => s && safeText(s)));
    else this.sheet.showLevels(levels.map(raidLevelTexts), raidListNote(this.view));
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

  /** Opens a safe or stops. If that ends the raid, the sheet shows everything that was in it. */
  private act(action: (state: GameState) => ActionResult, position: number | null): void {
    const raid = this.parts.raid();
    const before = this.view.raid;
    const result = this.parts.run(action);
    // A second tap on an open safe.
    if (!result.ok || !raid || !before) return;
    const now = this.scene.time.now;
    const end = result.events.find((e) => e.type === "raidEnded");
    if (position !== null) {
      playSfx(end?.outcome === "alarm" ? "sfx.alarm" : "sfx.safeOpen", now);
      if (end?.outcome === "alarm") this.sheet.shake(position);
      else this.sheet.pulse(position);
    }
    if (!end) return;
    this.sheet.showEnd(raidEndTexts(end.outcome, end, before), runningRaidTexts(before).title, raidContents(raid).map(safeText), end.opened);
    if (end.coins <= 0) return;
    playSfx("sfx.raidLoot", now);
    this.parts.coinFx.burst(this.sheet.center(position), LOOT_COINS);
    this.parts.hud.gained(end.coins);
  }
}
