/**
 * Tests for the playtest harness, and for the one content property the harness
 * is uniquely able to check: that every hole in the game can actually be
 * finished, and finished in a sane number of strokes.
 *
 * Deliberately *not* pinned here: the score distributions themselves. Those are
 * what `npm run playtest` is for, they move whenever a hole is tuned, and a
 * test that fails every time somebody adjusts a bunker is a test nobody reads.
 * What is pinned is the harness behaving like a harness — a repeatable random
 * stream, hands that shake, and a distance metric that knows walls exist.
 */

import { describe, expect, it } from "vitest";
import { ALL_HOLES } from "../holes";
import { HUMAN, playHole, rng, shake, STEADY } from "./bot";
import { navDistance, navField, UNREACHABLE } from "./nav";
import { MAX_POWER } from "../engine/game";
import type { Hole } from "../engine/world";

describe("shaky hands", () => {
  it("gives the same stream of misses for the same seed", () => {
    const a = Array.from({ length: 8 }, () => rng(42)());
    const b = Array.from({ length: 8 }, () => rng(42)());
    expect(a).toEqual(b);
    expect(rng(43)()).not.toBe(rng(42)());
  });

  it("misses in both directions, and never beyond the power cap", () => {
    const rand = rng(7);
    const intent = { angle: 1, power: MAX_POWER * 0.8 };
    let over = 0;
    let under = 0;
    for (let i = 0; i < 400; i++) {
      const s = shake(intent, HUMAN, rand, MAX_POWER);
      expect(s.power).toBeLessThanOrEqual(MAX_POWER);
      if (s.power > intent.power) over += 1;
      else under += 1;
      expect(Math.abs(s.angle - intent.angle)).toBeLessThan(0.4);
    }
    // Roughly balanced: a bias here would quietly tilt every hole's difficulty.
    expect(over).toBeGreaterThan(150);
    expect(under).toBeGreaterThan(150);
  });

  it("leaves a steady hand alone", () => {
    const intent = { angle: 1, power: 300 };
    expect(shake(intent, STEADY, rng(1), MAX_POWER)).toEqual(intent);
  });
});

describe("distance by road", () => {
  /** A room split by a wall, with the cup shut in the right-hand half. */
  const walled: Hole = {
    name: "walled",
    idea: "test",
    par: 3,
    width: 300,
    height: 200,
    gravity: [0, 0],
    floor: "green",
    start: [40, 100],
    cup: [260, 100],
    terrain: [{ material: "board", points: [[150, 0], [162, 0], [162, 170], [150, 170]] }],
  };

  it("routes around a wall instead of through it", () => {
    // Level with the cup but on the wrong side of the wall: 120 units away in a
    // straight line, and much further by any route a ball could take. Without
    // this the bot parks against the wall and calls it progress, forever.
    const d = navDistance(navField(walled), 140, 100);
    expect(d).toBeGreaterThan(200);
    expect(d).toBeLessThan(UNREACHABLE);
  });

  it("still reads as distance in the open", () => {
    const field = navField(walled);
    expect(navDistance(field, 200, 100)).toBeLessThan(navDistance(field, 180, 100));
  });

  it("gives every hole's tee a route to its cup", () => {
    for (const hole of ALL_HOLES) {
      const d = navDistance(navField(hole), hole.start[0], hole.start[1]);
      expect(d, `${hole.name}: the cup is walled off from the tee`).toBeLessThan(UNREACHABLE);
    }
  });
});

/**
 * The content guarantee. A hole that a perfect player cannot finish inside
 * twice its par is not a hard hole, it is a broken one — and it is the kind of
 * break that only shows up when somebody actually plays the thing, which is
 * exactly what this harness exists to do without a human in the loop.
 *
 * Steady hands rather than human ones: with noise this would be a flaky test
 * about probability, and the property worth pinning is about the hole.
 */
describe("every hole can be finished", () => {
  it.each(ALL_HOLES.map((h) => [h.name, h] as const))("%s", (name, hole) => {
    const attempt = playHole(hole, { hands: STEADY, style: "bold", seed: 5 });
    expect(attempt.holed, `${name} never holed out`).toBe(true);
    expect(attempt.strokes, `${name} took ${attempt.strokes} against par ${hole.par}`)
      .toBeLessThanOrEqual(hole.par * 2);
  });
});
