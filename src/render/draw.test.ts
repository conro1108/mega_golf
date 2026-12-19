import { describe, it, expect } from "vitest";
import { holedBallSprite } from "./draw";
import { createGame, placeBall, BALL_RADIUS } from "../engine/game";
import { drawFeatures, WATER } from "./island";
import { View } from "./view";
import { HOLES } from "../holes";

/**
 * The drop-in is render-only, but it's the bit of the cup a player actually
 * watches: a ball that stops beside the hole is the exact complaint this
 * replaced. These pin the endpoints of that motion.
 */
describe("holedBallSprite", () => {
  const hole = HOLES[0];
  const [cx, cy] = hole.cup;

  function heldOnRim() {
    const game = createGame(hole);
    // Caught on the rim, off-centre, as capture leaves it.
    placeBall(game, cx - 6, cy);
    game.state = "holed";
    return game;
  }

  it("leaves a ball that is not holed exactly where physics put it", () => {
    const game = heldOnRim();
    const s = holedBallSprite(game, cx, cy, 0);
    expect(s).toEqual({ x: game.ball.position.x, y: game.ball.position.y, r: BALL_RADIUS });
  });

  it("ends centred on the cup and shrunk down the bore", () => {
    const s = holedBallSprite(heldOnRim(), cx, cy, 1);
    expect(s.x).toBeCloseTo(cx, 6);
    expect(s.y).toBeCloseTo(cy, 6);
    expect(s.r).toBeLessThan(BALL_RADIUS);
  });

  it("centres before it shrinks", () => {
    const game = heldOnRim();
    const mid = holedBallSprite(game, cx, cy, 0.4);
    const end = holedBallSprite(game, cx, cy, 1);
    const b = game.ball.position;
    const acrossDone = (mid.x - b.x) / (end.x - b.x);
    const shrinkDone = (BALL_RADIUS - mid.r) / (BALL_RADIUS - end.r);
    expect(acrossDone).toBeGreaterThan(shrinkDone);
    expect(shrinkDone).toBeGreaterThan(0);
  });
});

/**
 * Water is authored as `hole.hazards`, and it once existed in the physics
 * without ever being painted on screen — you drowned in an invisible pond.
 * This paints every hole that has water and checks the pool colour is used.
 */
describe("hazards are visible", () => {
  /** A canvas context that records the fill colour of everything painted. */
  function recordingCtx(): { ctx: CanvasRenderingContext2D; fills: string[] } {
    const fills: string[] = [];
    const state: Record<string, unknown> = { fillStyle: "", strokeStyle: "" };
    const ctx = new Proxy(state, {
      get(_t, prop: string) {
        if (prop in state) return state[prop];
        if (prop === "measureText") return () => ({ width: 10 });
        if (prop === "createLinearGradient" || prop === "createRadialGradient") {
          return () => ({ addColorStop: () => {} });
        }
        if (prop === "fill" || prop === "fillRect" || prop === "fillText") {
          return () => fills.push(String(state.fillStyle));
        }
        return () => {};
      },
      set(_t, prop: string, value) {
        state[prop] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    return { ctx, fills };
  }

  const watery = HOLES.filter((h) => (h.hazards?.length ?? 0) > 0);

  it("has water on the course to check", () => {
    expect(watery.length).toBeGreaterThan(0);
  });

  for (const hole of watery) {
    it(`paints the ponds on ${hole.name}`, () => {
      const { ctx, fills } = recordingCtx();
      drawFeatures(ctx,new View(560,320,hole));
      expect(fills.some((f) => f === WATER)).toBe(true);
    });
  }
});
