/**
 * Content tests: properties every authored hole has to hold, as opposed to
 * properties of the simulation.
 */

import { describe, expect, it } from "vitest";
import {
  createGame,
  placeBall,
  simulateShot,
  stepGame,
  maxPowerForLie,
  BALL_RADIUS,
} from "../engine/game";
import { pointInPolygon, type Hole } from "../engine/world";
import { HOLES } from "../holes";

/** Every sand zone in the course, as (hole, polygon) pairs. */
function bunkers(): { hole: Hole; points: readonly (readonly [number, number])[] }[] {
  const out: { hole: Hole; points: readonly (readonly [number, number])[] }[] = [];
  for (const hole of HOLES) {
    for (const z of hole.zones ?? []) {
      if (z.floor === "sand") out.push({ hole, points: z.points });
    }
  }
  return out;
}

function bounds(points: readonly (readonly [number, number])[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

describe("every hole", () => {
  const cases = HOLES.map((h) => [h.name, h] as const);

  /** Put a ball somewhere and let physics finish with it. */
  function release(hole: Hole, x: number, y: number, steps = 6000) {
    const game = createGame(hole);
    placeBall(game, x, y);
    let guard = 0;
    while (game.state === "moving" && guard++ < steps) stepGame(game);
    return game;
  }

  it.each(cases)("%s: the cup is where a ball at rest in it would be", (_name, hole) => {
    // A ball placed exactly on the cup coordinate is a ball in the cup — that
    // is what the coordinate means.
    const game = release(hole, hole.cup[0], hole.cup[1], 600);
    expect(game.state).toBe("holed");
  });

  it.each(cases)("%s: the tee is a lie you can play from", (_name, hole) => {
    // No penalty before the player has even swung, it has to settle, and it
    // must not simply fall in — the cup has been authored right under a tee
    // more than once.
    const game = release(hole, hole.start[0], hole.start[1]);
    expect(game.strokes).toBe(0);
    expect(game.state).toBe("resting");
  });

  it.each(cases)("%s: the tee is not inside a wall", (_name, hole) => {
    for (const t of hole.terrain) {
      expect(
        pointInPolygon(hole.start[0], hole.start[1], t.points),
        `${hole.name}: the tee is buried in ${t.material}`,
      ).toBe(false);
    }
  });
});

/**
 * The one property a bunker must have: it is a penalty, not a dead end.
 *
 * Sand grips hard enough that a pit with the wrong shape around it is a ball
 * you can never play out of — a fine grid of thousands of legal shots from
 * inside The Beach's old sheer-walled pit escaped zero times. This is what
 * stops the next bunker regressing the same way.
 */
describe("bunkers", () => {
  const sand = bunkers();

  it("the course actually has bunkers to test", () => {
    expect(sand.length).toBeGreaterThan(0);
  });

  it.each(sand.map((b, i) => [`${b.hole.name} #${i}`, b] as const))(
    "%s can be played out of, from anywhere in it",
    (_label, bunker) => {
      const { minX, maxX, minY, maxY } = bounds(bunker.points);
      // Sample the middle and hard against each end of the patch.
      const spots: [number, number][] = [
        [(minX + maxX) / 2, (minY + maxY) / 2],
        [minX + BALL_RADIUS + 2, (minY + maxY) / 2],
        [maxX - BALL_RADIUS - 2, (minY + maxY) / 2],
      ];

      for (const [x, y] of spots) {
        if (!pointInPolygon(x, y, bunker.points)) continue; // outside a concave patch

        const power = maxPowerForLie("sand");
        let freed = false;
        for (let a = 0; a < 120 && !freed; a++) {
          for (let k = 1; k <= 8 && !freed; k++) {
            const trial = createGame(bunker.hole);
            placeBall(trial, x, y);
            trial.state = "resting";
            const r = simulateShot(trial, {
              angle: -Math.PI + (a / 120) * Math.PI * 2,
              power: (power * k) / 8,
            });
            // Out of the sand, or in the cup — either counts as playing on.
            if (r.state === "holed" || !pointInPolygon(r.x, r.y, bunker.points)) freed = true;
          }
        }
        expect(freed, `no legal shot escapes ${bunker.hole.name} at (${x}, ${y})`).toBe(true);
      }
    },
  );
});
