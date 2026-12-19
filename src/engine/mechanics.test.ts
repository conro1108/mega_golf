import { describe, expect, it } from "vitest";
import { HOLES } from "../holes";
import { preview } from "../session";
import { createGame, simulateShot, stepGame, strike } from "./game";
import type { Hole } from "./world";

const strip: Hole = {
  name: "Strip",
  idea: "test",
  floor: "green",
  width: 1200,
  height: 200,
  start: [50, 100],
  cup: [1150, 100],
  terrain: [],
  par: 2,
};

describe("island mechanics", () => {
  it("replays the exact backspin timing and shortens carry", () => {
    const shot = { angle: 0, power: 510 };
    const live = createGame(strip);
    strike(live, shot);
    for (let i = 0; i < 47; i++) stepGame(live);
    live.spinAt = live.steps;
    while (live.state === "moving") stepGame(live);
    const replay = simulateShot(createGame(strip), { ...shot, spinAt: 47 });
    expect(replay.x).toBe(live.ball.position.x);
    expect(replay.x).toBeLessThan(simulateShot(createGame(strip), shot).x);
    expect(replay.strokes).toBe(1);
  });

  it("exits the paired portal with the incoming heading and no immediate return", () => {
    const game = createGame({
      ...strip,
      portals: [
        [125, 100],
        [675, 100],
      ],
    });
    const r = simulateShot(game, { angle: 0, power: 300 });
    expect(r.x).toBeGreaterThan(750);
    expect(r.x).toBeLessThan(800);
    expect(r.y).toBe(100);
  });

  it("bends the line of a shot once at a boost pad", () => {
    const game = createGame({ ...strip, height: 600, boosts: [{ center: [120, 100], angle: Math.PI / 2 }] });
    const r = simulateShot(game, { angle: 0, power: 270 });
    expect(r.y).toBeGreaterThan(365);
    expect(r.x).toBeLessThan(220);
    expect(game.usedBoosts.size).toBe(1);
  });

  it("kicks a low-speed hit back off a spring", () => {
    const game = createGame({
      ...strip,
      terrain: [
        {
          material: "rubber",
          points: [
            [110, 20],
            [130, 20],
            [130, 180],
            [110, 180],
          ],
        },
      ],
    });
    const r = simulateShot(game, { angle: 0, power: 185 });
    expect(r.x).toBeLessThan(45);
  });

  it("previews a bank without mutating the live ball", () => {
    const game = createGame(HOLES[0]);
    const shot = { angle: Math.PI / 2, power: 322 };
    const path = preview(game, shot);
    expect(game.strokes).toBe(0);
    expect(game.state).toBe("resting");
    const r = simulateShot(game, shot);
    expect(path.at(-1)).toEqual({ x: r.x, y: r.y });
    expect(path.some((p) => p && p.y > r.y)).toBe(true);
  });
});
