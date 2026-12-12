import * as Phaser from "phaser";
import "@fontsource/fredoka/latin-600.css";
import "@fontsource/fredoka/latin-700.css";
import { GameSession } from "./game/GameSession";
import { createAnalytics } from "./game/analytics";
import { wallClock } from "./game/clock";
import { GarageScene } from "./game/scenes/GarageScene";
import { LocalStorageSaveStorage, SaveSlot } from "./game/storage";
import { TEST_MENU, activeTestEra, openSlot } from "./game/testSaves";
import { H, W, getLook, setRenderScale } from "./game/ui/theme";

/** Longest wait for the bundled font before starting with the fallback font. */
const FONT_TIMEOUT_MS = 3000;
const MAX_RENDER_SCALE = 3;

/**
 * Device pixels per game unit for this screen, rounded up to a quarter: the canvas is drawn at
 * the size it is shown at, so text and edges stay sharp on high-DPI phones (layout stays 720×1280).
 */
function renderScale(): number {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min(window.innerWidth / W, window.innerHeight / H);
  return Math.min(MAX_RENDER_SCALE, Math.max(1, Math.ceil(fit * dpr * 4) / 4));
}

async function loadFonts(): Promise<void> {
  const fonts = Promise.all([document.fonts.load("600 20px Fredoka"), document.fonts.load("700 20px Fredoka")]);
  const timeout = new Promise((resolve) => setTimeout(resolve, FONT_TIMEOUT_MS));
  await Promise.race([fonts, timeout]).catch(() => undefined);
}

async function start(): Promise<void> {
  await loadFonts();
  const scale = renderScale();
  setRenderScale(scale);
  const testEra = TEST_MENU ? activeTestEra() : null;
  const slot = TEST_MENU ? openSlot(testEra) : new SaveSlot(new LocalStorageSaveStorage());
  const session = new GameSession(slot, wallClock, createAnalytics());
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: getLook().mood,
    width: W * scale,
    height: H * scale,
    scale: {
      // Portrait phone layout. FIT scales the canvas to any screen.
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // With browser antialiasing on, Phaser 4.2 drops whole layers for single frames on some graphics
    // drivers (seen on NVIDIA with OpenGL, M3 UI review). Check again when Phaser is updated.
    render: { antialiasGL: false },
    scene: [new GarageScene(session, testEra)],
  });
}

void start();
