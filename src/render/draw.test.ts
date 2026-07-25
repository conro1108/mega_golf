import { describe, it, expect } from "vitest";
import { draw, holedBallSprite } from "./draw";
import { createGame, placeBall, BALL_RADIUS } from "../engine/game";
import { ALL_HOLES as HOLES } from "../holes";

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
    // Caught on the rim, off-centre and above the surface, as capture leaves it.
    placeBall(game, cx - 6, cy);
    game.state = "holed";
    return game;
  }

  it("leaves a ball that is not holed exactly where physics put it", () => {
    const game = heldOnRim();
    const s = holedBallSprite(game, cx, cy, false, 0);
    expect(s).toEqual({ x: game.ball.position.x, y: game.ball.position.y, r: BALL_RADIUS });
  });

  it("ends centred on the cup and below the lip", () => {
    const s = holedBallSprite(heldOnRim(), cx, cy, false, 1);
    expect(s.x).toBeCloseTo(cx, 6);
    // The mouth sits a ball-radius below the cup coordinate; the ball has to
    // finish under it, or it reads as resting on the green again.
    expect(s.y).toBeGreaterThan(cy + BALL_RADIUS + BALL_RADIUS);
    expect(s.r).toBe(BALL_RADIUS);
  });

  it("centres faster than it falls", () => {
    const game = heldOnRim();
    const mid = holedBallSprite(game, cx, cy, false, 0.4);
    const end = holedBallSprite(game, cx, cy, false, 1);
    const b = game.ball.position;
    const acrossDone = (mid.x - b.x) / (end.x - b.x);
    const downDone = (mid.y - b.y) / (end.y - b.y);
    expect(acrossDone).toBeGreaterThan(downDone);
    expect(downDone).toBeGreaterThan(0);
  });

  it("shrinks away instead of falling when the hole is seen from above", () => {
    const s = holedBallSprite(heldOnRim(), cx, cy, true, 1);
    expect(s.x).toBeCloseTo(cx, 6);
    expect(s.y).toBeCloseTo(cy, 6);
    expect(s.r).toBeLessThan(BALL_RADIUS);
  });
});

/**
 * Water is authored as `hole.hazards` and drawn by whichever world renderer
 * matches the perspective — and for a while only the side-view one drew it, so
 * top-down ponds existed in the physics and on the minimap but not on screen.
 * This paints every hole that has water and checks the pool colour is actually
 * used.
 */
describe("hazards are visible in both perspectives", () => {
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

  it("has water on both courses to check", () => {
    expect(watery.some((h) => h.gravity?.[1] === 0)).toBe(true);
    expect(watery.some((h) => h.gravity === undefined || h.gravity[1] !== 0)).toBe(true);
  });

  for (const hole of watery) {
    it(`paints the ponds on ${hole.name}`, () => {
      const { ctx, fills } = recordingCtx();
      draw(ctx, createGame(hole), 0, 0);
      expect(fills.some((f) => f.includes("48, 98, 172"))).toBe(true);
    });
  }
});
