import { describe, it, expect } from "vitest";
import { smooth, blob, thickCurve, SPACING, type Pt } from "./shape";

const PROFILE: Pt[] = [
  [0, 210],
  [120, 180],
  [240, 220],
  [360, 170],
  [480, 200],
];

function seg(points: readonly Pt[], i: number): number {
  const dx = points[i + 1][0] - points[i][0];
  const dy = points[i + 1][1] - points[i][1];
  return Math.sqrt(dx * dx + dy * dy);
}

describe("smooth", () => {
  it("passes through every control point", () => {
    const out = smooth(PROFILE);
    for (const c of PROFILE) {
      expect(out.some((p) => p[0] === c[0] && p[1] === c[1])).toBe(true);
    }
  });

  it("starts and ends exactly on the profile's ends", () => {
    const out = smooth(PROFILE);
    expect(out[0]).toEqual(PROFILE[0]);
    expect(out[out.length - 1]).toEqual(PROFILE[PROFILE.length - 1]);
  });

  /**
   * A ground polygon that doubles back on itself in x has interior edges the
   * ball can catch on from underneath. Overshoot in a spline is exactly how
   * that happens, so it's worth asserting rather than eyeballing.
   */
  it("keeps x strictly increasing along a left-to-right profile", () => {
    const out = smooth(PROFILE);
    for (let i = 0; i < out.length - 1; i++) {
      expect(out[i + 1][0]).toBeGreaterThan(out[i][0]);
    }
  });

  it("samples near the requested chord length, never much finer", () => {
    const out = smooth(PROFILE, SPACING);
    for (let i = 0; i < out.length - 1; i++) {
      // Too fine and the ball touches two edges at once, which plays sticky;
      // too coarse and the "curve" is visibly a chain of straights.
      expect(seg(out, i)).toBeGreaterThan(SPACING * 0.4);
      expect(seg(out, i)).toBeLessThan(SPACING * 1.8);
    }
  });

  it("is bit-for-bit reproducible", () => {
    // The whole reason this is Catmull-Rom arithmetic and not a sine wave.
    expect(JSON.stringify(smooth(PROFILE))).toBe(JSON.stringify(smooth(PROFILE)));
  });

  it("returns the controls unchanged when there are too few to curve", () => {
    expect(smooth([[0, 0], [10, 10]])).toEqual([[0, 0], [10, 10]]);
  });

  it("wraps around when closed", () => {
    const loop = blob([[0, 0], [100, 0], [100, 100], [0, 100]]);
    expect(loop.length).toBeGreaterThan(8);
    // A closed loop has no duplicated end point; it comes back on its own.
    expect(loop[loop.length - 1]).not.toEqual(loop[0]);
    const xs = loop.map((p) => p[0]);
    const ys = loop.map((p) => p[1]);
    expect(Math.min(...xs)).toBeLessThan(6);
    expect(Math.max(...xs)).toBeGreaterThan(94);
    expect(Math.min(...ys)).toBeLessThan(6);
    expect(Math.max(...ys)).toBeGreaterThan(94);
  });
});

/**
 * The banked barrier every top-down room is routed around. Its one property is
 * the thickness: a wall that pinches somewhere along its length is a wall a
 * fast ball tunnels through, and the offset is where that would go wrong.
 */
describe("thickCurve", () => {
  const HALF = 9;
  const wall = thickCurve([[0, 100], [80, 60], [160, 90], [240, 40]], HALF);

  it("returns the two offsets as one closed loop, near enough to constant width", () => {
    expect(wall.length % 2).toBe(0);
    const half = wall.length / 2;
    for (let i = 0; i < half; i++) {
      // The right side is stored reversed, so it pairs from the far end back.
      const a = wall[i];
      const b = wall[wall.length - 1 - i];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(HALF * 2, 6);
    }
  });
});
