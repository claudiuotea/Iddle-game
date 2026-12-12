/**
 * Chunky 3D buy button (docs/ui/style-guide.md §6.1): colored face on a darker bottom edge,
 * press animation, a hit area 8 gu larger than the button, fires on pointerup only if the finger
 * didn't move (so scroll drags don't buy), optional hold-to-repeat.
 *
 * Children added to `face` move with the face when pressed.
 */
import * as Phaser from "phaser";
import { COLOR, DRAG_SLOP, HIT_PAD, MEANING, darken, getRenderScale, lighten, type ColorPair } from "./theme";

const EDGE = 6;
const RADIUS = 16;
const HOLD_DELAY_MS = 400;
const REPEAT_START_MS = 150;
const REPEAT_MIN_MS = 60;

export interface ButtonLook {
  colors: ColorPair;
  /** 0..1 coins/price fill on a disabled button, or null for none. */
  progress: number | null;
  /** Draw a flat chip instead of a 3D button (e.g. "AUTO"). Flat chips still report taps, without a press look. */
  flat?: boolean;
  /** Fill color for flat chips. */
  chipFill?: number;
}

export interface ButtonOptions {
  /** Called on tap (and on each hold repeat). Returns false if the action failed (stops repeating). */
  onPress: (repeat: number) => boolean | void;
  repeat?: boolean;
}

export class Button extends Phaser.GameObjects.Container {
  readonly face: Phaser.GameObjects.Container;
  readonly bw: number;
  readonly bh: number;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly faceBg: Phaser.GameObjects.Graphics;
  private readonly zone: Phaser.GameObjects.Zone;
  private look: ButtonLook = { colors: { fill: 0, edge: 0 }, progress: null };
  private lookKey = "";
  private pressed = false;
  private downX = 0;
  private downY = 0;
  private moved = false;
  private repeats = 0;
  private repeatTimer: Phaser.Time.TimerEvent | null = null;
  private shakeTween: Phaser.Tweens.Tween | null = null;
  enabledInput = true;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, private readonly opts: ButtonOptions) {
    super(scene, x, y);
    this.bw = w;
    this.bh = h;
    this.bg = scene.add.graphics();
    this.face = scene.add.container(0, 0);
    this.faceBg = scene.add.graphics();
    this.face.add(this.faceBg);
    this.zone = scene.add.zone(w / 2, h / 2 + EDGE / 2, w + HIT_PAD * 2, h + EDGE + HIT_PAD * 2).setInteractive();
    this.add([this.bg, this.face, this.zone]);
    scene.add.existing(this);

    this.zone.on("pointerdown", (p: Phaser.Input.Pointer) => this.onDown(p));
    this.zone.on("pointerup", () => this.onUp(true));
    scene.input.on("pointerup", this.onGlobalUp, this);
    scene.input.on("pointermove", this.onMove, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.input.off("pointerup", this.onGlobalUp, this);
      scene.input.off("pointermove", this.onMove, this);
      this.stopRepeat();
    });
  }

  setLook(look: ButtonLook): this {
    const key = `${look.colors.fill}|${look.colors.edge}|${look.progress === null ? "n" : look.progress.toFixed(3)}|${look.flat ? 1 : 0}|${look.chipFill ?? ""}`;
    if (key === this.lookKey) return this;
    this.lookKey = key;
    this.look = look;
    this.redraw();
    return this;
  }

  private redraw(): void {
    const { bw: w, bh: h } = this;
    const { colors, progress, flat, chipFill } = this.look;
    this.bg.clear();
    this.faceBg.clear();
    if (flat) {
      this.faceBg.fillStyle(chipFill ?? COLOR.card, 1);
      this.faceBg.fillRoundedRect(0, 0, w, h, RADIUS);
      this.faceBg.lineStyle(4, colors.fill, 1);
      this.faceBg.strokeRoundedRect(0, 0, w, h, RADIUS);
      return;
    }
    const down = this.pressed ? 4 : 0;
    this.face.y = down;
    // Bottom edge and outline.
    this.bg.fillStyle(COLOR.outline, 1);
    this.bg.fillRoundedRect(-2, -2 + down, w + 4, h + EDGE - down + 4, RADIUS + 2);
    this.bg.fillStyle(colors.edge, 1);
    this.bg.fillRoundedRect(0, down, w, h + EDGE - down, RADIUS);
    // Face.
    this.faceBg.fillStyle(this.pressed ? darken(colors.fill, 0.08) : colors.fill, 1);
    this.faceBg.fillRoundedRect(0, 0, w, h, RADIUS);
    const pw = progress === null ? 0 : w * Math.min(1, progress);
    if (pw >= 2) {
      // Proportional fill; small fills get a smaller corner radius instead of a minimum width.
      this.faceBg.fillStyle(lighten(colors.fill, 0.35), 1);
      this.faceBg.fillRoundedRect(0, 0, pw, h, Math.min(RADIUS, pw / 2));
    }
  }

  private toGu(p: Phaser.Input.Pointer): { x: number; y: number } {
    const k = getRenderScale();
    return { x: p.x / k, y: p.y / k };
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.enabledInput) return;
    const { x, y } = this.toGu(p);
    this.pressed = true;
    this.moved = false;
    this.downX = x;
    this.downY = y;
    this.repeats = 0;
    this.redraw();
    if (this.opts.repeat && !this.look.flat) {
      this.repeatTimer = this.scene.time.delayedCall(HOLD_DELAY_MS, () => this.repeatStep(REPEAT_START_MS));
    }
  }

  private repeatStep(interval: number): void {
    if (!this.pressed || this.moved) return;
    this.repeats++;
    const result = this.opts.onPress(this.repeats);
    if (result === false) {
      this.stopRepeat();
      return;
    }
    const next = Math.max(REPEAT_MIN_MS, interval * 0.85);
    this.repeatTimer = this.scene.time.delayedCall(interval, () => this.repeatStep(next));
  }

  private stopRepeat(): void {
    this.repeatTimer?.remove(false);
    this.repeatTimer = null;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.pressed || !p.isDown) return;
    const { x, y } = this.toGu(p);
    if (Math.hypot(x - this.downX, y - this.downY) >= DRAG_SLOP) {
      this.moved = true;
      this.release();
    }
  }

  private onUp(inside: boolean): void {
    if (!this.pressed) return;
    const fire = inside && !this.moved && this.repeats === 0;
    this.release();
    if (fire) this.opts.onPress(0);
  }

  private onGlobalUp(): void {
    // Runs after the zone's own pointerup; releases presses that ended outside the button.
    if (this.pressed) this.scene.time.delayedCall(0, () => this.release());
  }

  private release(): void {
    this.stopRepeat();
    if (!this.pressed) return;
    this.pressed = false;
    this.redraw();
  }

  /** Forgets a press that has begun, so letting go does nothing. */
  cancelPress(): void {
    this.release();
  }

  /** "Nope" shake: ±6 gu horizontally, 3 times, 200 ms. */
  nope(): void {
    if (this.shakeTween?.isPlaying()) return;
    const x0 = this.face.x;
    this.shakeTween = this.scene.tweens.add({
      targets: this.face,
      x: { from: x0 - 6, to: x0 + 6 },
      duration: 200 / 6,
      yoyo: true,
      repeat: 2,
      ease: "Sine.inOut",
      onComplete: () => (this.face.x = x0),
    });
  }

  /** One scale pulse 1.0 → 1.06 → 1.0 around the button's center. */
  pulse(scale = 1.06, duration = 200): void {
    const cx = this.bw / 2;
    const cy = this.bh / 2;
    const target = { s: 1 };
    this.scene.tweens.add({
      targets: target,
      s: scale,
      duration: duration / 2,
      yoyo: true,
      ease: "Quad.out",
      onUpdate: () => {
        this.face.setScale(target.s);
        this.face.setPosition(cx - cx * target.s, (this.pressed ? 4 : 0) + cy - cy * target.s);
      },
      onComplete: () => {
        this.face.setScale(1);
        this.face.setPosition(0, this.pressed ? 4 : 0);
      },
    });
  }

  /** World point (game units) on the button's top edge, above face-local x (e.g. its price). */
  topEdgeAt(faceX: number): { x: number; y: number } {
    const p = this.getWorldPoint();
    return { x: p.x + faceX, y: p.y };
  }

  static readonly EDGE = EDGE;
}

/** The round-cornered ✕ of sheets and modals. */
export function closeButton(scene: Phaser.Scene, x: number, y: number, size: number, onPress: () => void): Button {
  const close = new Button(scene, x, y, size, size, { onPress: () => onPress() });
  close.setLook({ colors: MEANING.disabled, progress: null });
  const cross = scene.add.graphics();
  const a = size * 0.3;
  const b = size * 0.7;
  cross.lineStyle(7, COLOR.outline, 1);
  cross.lineBetween(a, a, b, b);
  cross.lineBetween(b, a, a, b);
  close.face.add(cross);
  return close;
}
