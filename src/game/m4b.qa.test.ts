/** M4b checks of the running session (reload and absence in the middle of an effect) and of the amounts in the texts. */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { buyShopItem, shopItemCost } from "../core/actions";
import { RecordingAnalytics } from "../core/analytics";
import { acceptRushOrder, getHelp } from "../core/help";
import { createRng } from "../core/rng";
import { parseSave, serializeSave } from "../core/save";
import { createInitialState, freshLines, type GameState } from "../core/state";
import { ok } from "../core/testing";
import { getTurbo, pickTurboCard } from "../core/turbo";
import { getGarageView } from "../core/view";
import { GameSession } from "./GameSession";
import { formatMoney } from "./format";
import { goalStripData } from "./screenTexts";
import { MemorySaveStorage, SaveSlot } from "./storage";
import { turboCardTexts } from "./turboTexts";

const T0 = 1_700_000_000_000;
const EMPTY = createInitialState(1);

/** The Factory with one automated line, last seen at T0. */
function factory(fields: Partial<GameState>): GameState {
  const lines = freshLines(2);
  const first = CONTENT.eras[2]!.lines[0]!.id;
  lines[first] = { ...lines[first]!, level: 12, hasMechanic: true, repairing: true };
  return { ...createInitialState(3), eraIndex: 2, lines, wallClock: { lastSeenMs: T0, firstSeenMs: T0 }, ...fields };
}

function open(storage: MemorySaveStorage, now: { ms: number }): GameSession {
  const session = new GameSession(new SaveSlot(storage), { now: () => now.ms }, new RecordingAnalytics());
  session.start();
  return session;
}

function stored(state: GameState): MemorySaveStorage {
  return new MemorySaveStorage(serializeSave(state));
}

describe("closing the game in the middle", () => {
  it("a rush order accepted, then killed without another save, still pays exactly once", () => {
    const now = { ms: T0 };
    const storage = stored(factory({ help: { ...EMPTY.help, stuckSeconds: 500 } }));
    let session = open(storage, now);
    const offer = getHelp(session.state);
    if (offer.kind !== "offer") throw new Error("no offer");
    expect(session.run(acceptRushOrder).ok).toBe(true);
    let paid = 0;
    for (let i = 0; i < 12; i++) {
      for (let k = 0; k < 6; k++) for (const e of session.tick(0.9)) if (e.type === "rushOrderDone") paid += e.pays;
      // Closed: what was saved last is what counts.
      session.save();
      now.ms += 30_000;
      session = open(storage, now);
      expect(getHelp(session.state).kind).not.toBe("offer");
    }
    expect(paid).toBe(offer.pays);
  });

  it("a picked card is saved at once: a reload can't bring the full meter back", () => {
    for (const card of ["boost", "bag", "sale"] as const) {
      const now = { ms: T0 };
      const storage = stored(factory({ turbo: { ...EMPTY.turbo, charge: 50, cards: ["boost", "bag", "sale"] } }));
      const session = open(storage, now);
      const { amount } = getTurbo(session.state).bag;
      expect(session.run((s) => pickTurboCard(s, card)).ok).toBe(true);
      const again = open(storage, now).state;
      expect(again).toEqual(session.state);
      expect(again.turbo).toMatchObject({ charge: 0, restSeconds: 1200, boostSeconds: card === "boost" ? 180 : 0 });
      expect(again.coins).toBe(card === "bag" ? amount : 0);
      expect(session.run((s) => pickTurboCard(s, card)).ok).toBe(false);
    }
  });

  it("the boost and a running sale wait while the game is hidden", () => {
    const now = { ms: T0 };
    const sale = { savingLeft: 1e12, secondsLeft: 20, started: true };
    const session = open(stored(factory({ turbo: { charge: 0, cards: [], restSeconds: 900, boostSeconds: 100, sale } })), now);
    now.ms += 45_000;
    session.comeBack();
    now.ms += 600_000;
    session.comeBack();
    expect(session.state.turbo).toEqual({ charge: 0, cards: [], restSeconds: 255, boostSeconds: 100, sale });
  });
});

describe("amounts in the texts", () => {
  it("the price on the button during a sale is the price paid, also near the limit", () => {
    const rng = createRng(8);
    const shop = CONTENT.eras[2]!.shop;
    const lines = Object.fromEntries(CONTENT.eras[2]!.lines.map((l) => [l.id, { level: 10, hasMechanic: true, repairing: true, progress: 0, repairsCompleted: 0 }]));
    for (let n = 0; n < 500; n++) {
      const item = shop[n % shop.length]!;
      const savingLeft = item.cost * 0.2 * rng.next();
      const s = factory({ lines, coins: 1e20, turbo: { ...EMPTY.turbo, sale: { savingLeft, secondsLeft: 30, started: false } } });
      const shown = getGarageView(s, 1).shop.find((i) => i.id === item.id)!;
      const cost = shopItemCost(s, item.id);
      expect(shown.cost).toBe(cost);
      expect(formatMoney(cost, "up")).toBe(formatMoney(cost, "down"));
      expect(ok(buyShopItem({ ...s, coins: cost }, item.id)).coins).toBe(0);
    }
  });

  it("rush order and coin bag pay at least what the screen promises", () => {
    const s = factory({ help: { ...EMPTY.help, stuckSeconds: 500 }, turbo: { ...EMPTY.turbo, charge: 50, cards: ["boost", "bag", "sale"] } });
    const offer = getHelp(s);
    if (offer.kind !== "offer") throw new Error("no offer");
    expect(goalStripData(getGarageView(s, 1), offer).offer).toBe(`Pays ${formatMoney(offer.pays, "down")}`);
    const running = getHelp(ok(acceptRushOrder(s)));
    expect(running).toMatchObject({ kind: "running", pays: offer.pays });
    const bag = turboCardTexts(getTurbo(s)).find((c) => c.card === "bag")!;
    expect(bag.value).toBe(`+${formatMoney(ok(pickTurboCard(s, "bag")).coins, "down")}`);
    const loaded = parseSave(serializeSave(s));
    expect(loaded.ok && getHelp(loaded.state)).toEqual(offer);
  });
});
