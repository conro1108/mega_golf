import { describe, it, expect } from "vitest";
import { View } from "./view";
import { HOLES } from "../holes";

describe("responsive course", () => {
  for (const [w, h] of [
    [560, 310],
    [245, 480],
    [340, 340],
    [620, 260],
  ]) {
    it(`fits every coast and keeps shot directions true at ${w}×${h}`, () => {
      for (const hole of HOLES) {
        const v = new View(w, h, hole);
        for (const p of hole.coast!) {
          const [x, y] = v.project(p);
          expect(x > 0 && x < w && y > 0 && y < h).toBe(true);
        }
        const [x, y] = v.project(hole.start);
        const [a, b] = v.project(hole.cup);
        expect(v.angle(a - x, b - y)).toBeCloseTo(
          Math.atan2(hole.cup[1] - hole.start[1], hole.cup[0] - hole.start[0]),
        );
      }
    });
  }
});
