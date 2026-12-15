/**
 * Style tokens from docs/ui/style-guide.md: colors, fonts, depths, motion, and the
 * 720×1280 logical layout. Presentation only; no game rules or balance numbers.
 */
import * as Phaser from "phaser";
import { ERA_LOOK, type EraLook } from "./eraLook";

/** Logical canvas size in game units (gu). */
export const W = 720;
export const H = 1280;

/**
 * Device pixels per game unit. The canvas is created at W×H × renderScale and the camera zooms by
 * the same factor, so the layout stays in game units while text and edges are drawn at the
 * screen's real resolution (sharp on high-DPI phones).
 */
let renderScale = 1;
export function setRenderScale(scale: number): void {
  renderScale = scale;
}
export function getRenderScale(): number {
  return renderScale;
}

/** The current era's colors. Set before the screen is built; components read it when they are built. */
let look: EraLook = ERA_LOOK.garage!;
export function setLook(next: EraLook): void {
  look = next;
}
export function getLook(): EraLook {
  return look;
}

export const COLOR = {
  card: 0xfff6e5,
  cardDim: 0xd9cfbe,
  outline: 0x2a1e2e,
  textDark: 0x3a2e39,
  white: 0xffffff,
  shadow: 0x000000,
  track: 0x3a2e39,
} as const;

export interface ColorPair {
  fill: number;
  edge: number;
}

export const MEANING = {
  coin: { fill: 0xffc83d, edge: 0xb7791f },
  buy: { fill: 0x4cc25a, edge: 0x2e8b3a },
  auto: { fill: 0x3fa7f5, edge: 0x1f6fb2 },
  goal: { fill: 0xff8a3d, edge: 0xc45a14 },
  disabled: { fill: 0xb8b3a8, edge: 0x8c877d },
  progress: { fill: 0x7cf08a, edge: 0x2e8b3a },
  danger: { fill: 0xe5484d, edge: 0xa3262b },
  era: { fill: 0x8e5cf7, edge: 0x5b32b8 },
  turbo: { fill: 0xff4fa3, edge: 0xb8246b },
  energy: { fill: 0x2fd6e0, edge: 0x16919a },
  safe: { fill: 0x7486b8, edge: 0x47557f },
  shield: { fill: 0x6c8ef5, edge: 0x3a57b8 },
  /** Revenge: a softer red than danger, so it doesn't read as the alarm (user decision D7, 2026-12-15). */
  revenge: { fill: 0xf07c6e, edge: 0xb5473c },
} as const satisfies Record<string, ColorPair>;

/** CSS color strings for text. */
export const CSS = {
  white: "#FFFFFF",
  textDark: "#3A2E39",
  textMuted: "#7A6E73",
  lightMuted: "#C9CFF5",
  income: "#7CF08A",
  coin: "#FFC83D",
  outline: "#2A1E2E",
  goal: "#FF8A3D",
  /** Purple text: light on dark panels, dark on cream (the fill color itself is too weak as text). */
  eraLight: "#B79CFF",
  eraDark: "#5B32B8",
  /** Pink text on dark panels. */
  turboLight: "#FF8CC4",
  /** Red and green text on cream. */
  danger: "#A3262B",
  safe: "#2E7D38",
  /** Revenge titles: the soft red of MEANING.revenge with a heavy outline (decision D7). */
  revenge: "#F07C6E",
} as const;

export const FONT_FAMILY = "Fredoka, system-ui, sans-serif";

export interface FontToken {
  size: number;
  weight: number;
  stroke: number;
}

export const FONT = {
  hero: { size: 72, weight: 700, stroke: 6 },
  coins: { size: 56, weight: 700, stroke: 6 },
  title: { size: 40, weight: 700, stroke: 5 },
  cardTitle: { size: 32, weight: 700, stroke: 0 },
  button: { size: 30, weight: 700, stroke: 4 },
  income: { size: 28, weight: 700, stroke: 4 },
  body: { size: 26, weight: 600, stroke: 0 },
  small: { size: 22, weight: 600, stroke: 3 },
  tiny: { size: 20, weight: 600, stroke: 3 },
  pop: { size: 34, weight: 700, stroke: 5 },
} as const satisfies Record<string, FontToken>;

export const DEPTH = {
  backdrop: 0,
  cards: 10,
  feedback: 20,
  hud: 30,
  sheet: 40,
  modal: 50,
  toast: 60,
  /** The era change covers everything. */
  curtain: 70,
} as const;

/** Motion tokens (ms). */
export const T = {
  press: 80,
  pop: 250,
  sheetIn: 250,
  sheetOut: 200,
  float: 700,
  count: 300,
  flash: 120,
  celebrate: 900,
  /** Return modal amount count-up (Cubic.out). */
  depositCount: 800,
  /** HUD coin roll-up after collecting the deposit (Cubic.out). */
  collect: 800,
} as const;

/** Touch rules (style guide §5). */
export const HIT_PAD = 8;
export const DRAG_SLOP = 12;

/** Repair times below this are shown as a striped full bar with $/s ("fast mode"). */
export const FAST_MODE_SECONDS = 0.25;

/**
 * Adds a text in a font token. `stroked` adds the token's outline stroke (for text on colors
 * or on the backdrop). Text is rendered at the screen's resolution.
 */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  font: FontToken,
  color: string,
  stroked = false,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: FONT_FAMILY,
    fontSize: `${font.size}px`,
    fontStyle: String(font.weight),
    color,
    stroke: CSS.outline,
    strokeThickness: stroked ? font.stroke : 0,
    resolution: renderScale,
  });
}

/** Sets a text's color and stroke only when they change (setColor re-renders the text). */
export function styleText(t: Phaser.GameObjects.Text, color: string, strokeThickness: number): void {
  if (t.style.color !== color) t.setColor(color);
  if (t.style.strokeThickness !== strokeThickness) t.setStroke(CSS.outline, strokeThickness);
}

/** Scales a text down to fit a width (Text.width is the unscaled width). */
export function fitWidth(t: Phaser.GameObjects.Text, maxWidth: number): void {
  t.setScale(Math.min(1, maxWidth / Math.max(1, t.width)));
}

/** Lighter version of a color, for progress fills on disabled buttons. */
export function lighten(color: number, amount: number): number {
  const c = Phaser.Display.Color.IntegerToColor(color);
  const mix = (v: number) => Math.round(v + (255 - v) * amount);
  return Phaser.Display.Color.GetColor(mix(c.red), mix(c.green), mix(c.blue));
}

export function darken(color: number, amount: number): number {
  const c = Phaser.Display.Color.IntegerToColor(color);
  const mix = (v: number) => Math.round(v * (1 - amount));
  return Phaser.Display.Color.GetColor(mix(c.red), mix(c.green), mix(c.blue));
}

/** Draws the coin icon (placeholder: a gold circle with "$" drawn as two strokes). */
export function drawCoin(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number): void {
  const r = size / 2;
  g.fillStyle(MEANING.coin.edge, 1);
  g.fillCircle(cx, cy + size * 0.06, r);
  g.fillStyle(MEANING.coin.fill, 1);
  g.fillCircle(cx, cy, r);
  g.lineStyle(size < 48 ? 3 : 4, COLOR.outline, 1);
  g.strokeCircle(cx, cy, r);
  g.lineStyle(Math.max(2, size * 0.1), MEANING.coin.edge, 1);
  g.strokeCircle(cx, cy, r * 0.62);
}

/** Draws a padlock centered at (cx, cy). */
export function drawPadlock(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number, color: number = COLOR.white): void {
  const bodyW = size * 0.8;
  const bodyH = size * 0.55;
  g.lineStyle(size * 0.12, color, 1);
  g.beginPath();
  g.arc(cx, cy - bodyH * 0.25, size * 0.25, Math.PI, 0, false);
  g.strokePath();
  g.fillStyle(color, 1);
  g.fillRoundedRect(cx - bodyW / 2, cy - bodyH * 0.25, bodyW, bodyH, size * 0.1);
  g.fillStyle(COLOR.outline, 1);
  g.fillCircle(cx, cy + bodyH * 0.05, size * 0.07);
}

/** Smallest jar fill drawn for a deposit > 0, so a short absence doesn't look like an empty jar (deposit-and-return.md §11 #6). */
export const JAR_MIN_FILL = 0.15;

const JAR_GLASS = 0x1b1f3a;

/**
 * Draws the coin jar (deposit icon), centered at (cx, cy), filled with coin color from the bottom
 * (`fill` 0..1, measured from the inner edge of the outline). `overflow` draws coins heaped over the
 * rim (full deposit). `glassAlpha`: darkness of the empty part; light backgrounds need more (§11.1 #3).
 */
export function drawJar(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h: number, fill: number, overflow = false, glassAlpha = 0.6): void {
  const lidH = h * 0.16;
  const bodyTop = cy - h / 2 + lidH;
  const bodyH = h - lidH;
  const r = Math.min(w * 0.22, 24);
  const stroke = w < 60 ? 3 : 5;
  // Glass: the empty part is a dark tint (deposit-and-return.md §11 #6).
  g.fillStyle(JAR_GLASS, glassAlpha);
  g.fillRoundedRect(cx - w / 2, bodyTop, w, bodyH, r);
  // Coins inside, from the bottom.
  const f = Math.max(0, Math.min(1, fill));
  if (f > 0) {
    const fh = Math.max(r * 0.6, stroke / 2 + (bodyH - stroke) * f);
    const rr = Math.min(r, fh / 2);
    const top = f > 0.95 ? rr : Math.min(4, rr);
    g.fillStyle(MEANING.coin.fill, 1);
    g.fillRoundedRect(cx - w / 2, bodyTop + bodyH - fh, w, fh, { tl: top, tr: top, bl: rr, br: rr });
    g.lineStyle(Math.max(2, stroke - 1), MEANING.coin.edge, 1);
    g.lineBetween(cx - w / 2 + r * 0.5, bodyTop + bodyH - fh + stroke, cx + w / 2 - r * 0.5, bodyTop + bodyH - fh + stroke);
  }
  if (overflow) {
    g.fillStyle(MEANING.coin.fill, 1);
    g.lineStyle(Math.max(2, stroke - 1), COLOR.outline, 1);
    for (const dx of [-0.25, 0, 0.25]) {
      g.fillCircle(cx + dx * w, bodyTop - lidH * 0.2 - (dx === 0 ? lidH * 0.5 : 0), w * 0.14);
      g.strokeCircle(cx + dx * w, bodyTop - lidH * 0.2 - (dx === 0 ? lidH * 0.5 : 0), w * 0.14);
    }
  }
  g.lineStyle(stroke, COLOR.outline, 1);
  g.strokeRoundedRect(cx - w / 2, bodyTop, w, bodyH, r);
  // Lid / rim.
  g.fillStyle(MEANING.coin.edge, 1);
  g.fillRoundedRect(cx - w * 0.38, cy - h / 2, w * 0.76, lidH, lidH / 3);
  g.strokeRoundedRect(cx - w * 0.38, cy - h / 2, w * 0.76, lidH, lidH / 3);
}

/** Draws the Blueprint icon: a blue sheet with white lines and a rolled edge, on a purple round (when `round`). */
export function drawBlueprint(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number, round = true): void {
  const stroke = size < 48 ? 2 : 4;
  if (round) {
    g.fillStyle(MEANING.era.fill, 1);
    g.fillCircle(cx, cy, size / 2);
    g.lineStyle(stroke, COLOR.outline, 1);
    g.strokeCircle(cx, cy, size / 2);
  }
  const w = size * (round ? 0.6 : 0.9);
  const h = size * (round ? 0.48 : 0.76);
  const left = cx - w / 2;
  const top = cy - h / 2;
  g.fillStyle(0x3f7fe0, 1);
  g.fillRect(left, top, w, h);
  g.lineStyle(stroke, COLOR.outline, 1);
  g.strokeRect(left, top, w, h);
  g.lineStyle(Math.max(1.5, size * 0.035), COLOR.white, 1);
  g.strokeRect(left + w * 0.34, top + h * 0.28, w * 0.5, h * 0.44);
  g.lineBetween(left + w * 0.34, top + h * 0.5, left + w * 0.84, top + h * 0.5);
  // The rolled edge.
  g.fillStyle(0xbcd6ff, 1);
  g.fillRoundedRect(left - w * 0.08, top - h * 0.1, w * 0.2, h * 1.2, w * 0.08);
  g.lineStyle(stroke, COLOR.outline, 1);
  g.strokeRoundedRect(left - w * 0.08, top - h * 0.1, w * 0.2, h * 1.2, w * 0.08);
}
