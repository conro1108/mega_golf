/**
 * Engine tests, against synthetic holes rather than authored content.
 *
 * These replaced a golden fixture that pinned exact coordinates. Matter is an
 * iterative solver, so exact numbers aren't reproducible across machines and
 * pinning them would only produce a test that fails for no reason. What is
 * worth pinning is everything a fixture was really protecting: that the world
 * <-> Matter unit bridge is right (a shot launches at the speed it was asked
 * for, and a surface stops it where its rolling resistance says), that
 * materials stay ordered against each other, and that each rule fires when it
 * should.
 */

import { describe, expect, it } from "vitest";
import {
  createGame,
  placeBall,
  simulateShot,
  stepGame,
  strike,
  maxPowerForLie,
  powerForDrag,
  MAX_POWER,
  SAND_POWER_SCALE,
} from "./game";
import { STEP_HZ, speedOf } from "./units";
import { MATERIALS, type Hole, type MaterialId } from "./world";

/** A bare hole with nothing in it but a floor, for measuring. */
function room(over: Partial<Hole> = {}): Hole {
  return {
    name: "test",
    idea: "test",
    par: 3,
    width: 4000,
    height: 4000,
    floor: "green",
    start: [50, 50],
    // Parked far away so the cup's capture never interferes with a measurement.
    cup: [3900, 3900],
    terrain: [],
    ...over,
  };
}

/** A room whose whole floor is one material, with room to run across it. */
function floorRoom(floor: MaterialId): Hole {
  return room({ floor, start: [50, 2000], cup: [3900, 100] });
}

describe("world units", () => {
  it("launches at exactly the speed the shot asked for", () => {
    // The entire STRIKE_FORCE derivation in units.ts rides on this: `power` is
    // world units per second, whatever tick rate the engine runs at.
    const game = createGame(floorRoom("ice"));
    strike(game, { angle: 0, power: 400 });
    stepGame(game);
    expect(speedOf(game.ball.velocity)).toBeCloseTo(400, 0);
  });

  it("slows at exactly the surface's authored deceleration", () => {
    // Green sheds `rollingDecel` units/sec of speed every second, and nothing
    // else touches a ball crossing open floor. In steps rather than ticks,
    // because a surface authors its decel in units/sec² and STEP_HZ moves with
    // TEMPO.
    const game = createGame(floorRoom("green"));
    strike(game, { angle: 0, power: 400 });
    for (let i = 0; i < STEP_HZ / 4; i++) stepGame(game);
    const expected = 400 - MATERIALS.green.rollingDecel / 4;
    expect(speedOf(game.ball.velocity)).toBeGreaterThan(expected - 6);
    expect(speedOf(game.ball.velocity)).toBeLessThan(expected + 6);
  });

  it("has no down to fall in: the ball stays where it is put", () => {
    const game = createGame(floorRoom("green"));
    placeBall(game, 2000, 2000);
    for (let i = 0; i < 60; i++) stepGame(game);
    expect(game.ball.position.y).toBeCloseTo(2000, 4);
    expect(game.ball.position.x).toBeCloseTo(2000, 4);
  });
});

describe("materials", () => {
  /** How far a full-power shot rolls across a floor of this material. */
  function carry(floor: MaterialId): number {
    const hole = floorRoom(floor);
    const game = createGame(hole);
    const r = simulateShot(game, { angle: 0, power: MAX_POWER });
    return r.x - hole.start[0];
  }

  it("orders the surfaces the way the course is designed around", () => {
    const sand = carry("sand");
    const green = carry("green");
    const ice = carry("ice");
    expect(sand).toBeLessThan(green);
    expect(green).toBeLessThan(ice);
    // Ice is meant to read as *fast and dangerous*, not marginally slicker.
    expect(ice).toBeGreaterThan(green * 1.5);
    // And sand is meant to be a penalty you play out of, not a wall.
    expect(sand).toBeGreaterThan(10);
  });

  it("gives green roughly the carry its rolling resistance predicts", () => {
    // A constant deceleration a stops a launch of speed v after v²/2a — ~648
    // units for green at the current GLIDE. Every hole is sized against that
    // number, so drift here silently re-tunes all of them.
    expect(carry("green")).toBeGreaterThan(560);
    expect(carry("green")).toBeLessThan(740);
  });

  /**
   * The character of the roll, not just its length.
   *
   * Rolling resistance used to be exponential damping, which takes the most
   * speed out of the ball when it is fastest and then lets it creep — the ball
   * spent the last third of its travel crawling, which read as pushing it
   * through mud and made the cup catchable from a huge spread of powers. These
   * two properties are what "constant deceleration" means in play, and they are
   * what a return to `frictionAir` would break.
   */
  describe("the shape of a roll", () => {
    /** Where a shot has got to, and how fast, partway through its travel. */
    function trace(power: number, until: number) {
      const game = createGame(floorRoom("green"));
      strike(game, { angle: 0, power });
      const from = game.ball.position.x;
      const speeds: number[] = [];
      while (game.state === "moving") {
        stepGame(game);
        if (game.ball.position.x - from >= until) break;
        speeds.push(speedOf(game.ball.velocity));
      }
      return { travelled: game.ball.position.x - from, speeds };
    }

    it("keeps its speed most of the way, instead of creeping to a halt", () => {
      // Halfway to where it stops, a ball under constant deceleration is still
      // doing 1/√2 of its launch speed. Under exponential damping it would be
      // down to a third, which is where the mud was.
      const { speeds } = trace(MAX_POWER, 217);
      expect(speeds[speeds.length - 1]).toBeGreaterThan(MAX_POWER * 0.6);
    });

    it("travels four times as far for twice the power", () => {
      // Distance is v²/2a. This is the identity the square-root drag curve is
      // the inverse of, and the reason pulling back twice as far goes twice as
      // far on screen.
      const half = trace(MAX_POWER / 2, Infinity).travelled;
      const full = trace(MAX_POWER, Infinity).travelled;
      expect(full / half).toBeGreaterThan(3.6);
      expect(full / half).toBeLessThan(4.4);
    });

    it("maps drag length onto distance, near enough to a straight line", () => {
      const far = trace(powerForDrag(1, MAX_POWER), Infinity).travelled;
      for (const frac of [0.25, 0.5, 0.75]) {
        const d = trace(powerForDrag(frac, MAX_POWER), Infinity).travelled;
        expect(d / far).toBeGreaterThan(frac - 0.08);
        expect(d / far).toBeLessThan(frac + 0.08);
      }
    });
  });

  it("caps the swing available from a sand lie", () => {
    expect(maxPowerForLie("sand")).toBeCloseTo(MAX_POWER * SAND_POWER_SCALE, 6);
    expect(maxPowerForLie("green")).toBe(MAX_POWER);
    expect(maxPowerForLie(undefined)).toBe(MAX_POWER);
  });
});

describe("coming to rest", () => {
  it("settles, and stays settled", () => {
    const game = createGame(floorRoom("green"));
    const r = simulateShot(game, { angle: 0, power: 200 });
    expect(r.state).toBe("resting");
    const stopped = { ...game.ball.position };
    for (let i = 0; i < 300; i++) stepGame(game);
    expect(game.ball.position.x).toBeCloseTo(stopped.x, 6);
    expect(game.ball.position.y).toBeCloseTo(stopped.y, 6);
  });

  it("ignores a second strike while the ball is still moving", () => {
    const game = createGame(floorRoom("ice"));
    strike(game, { angle: 0, power: 400 });
    stepGame(game);
    strike(game, { angle: Math.PI, power: 400 });
    expect(game.strokes).toBe(1);
    expect(game.ball.velocity.x).toBeGreaterThan(0);
  });
});

describe("the cup", () => {
  it("takes a ball that arrives slowly", () => {
    const hole = floorRoom("green");
    // 63% of a full swing is worth ~260 units of carry against a cup 250 away,
    // so the ball arrives with the last of its speed — which is what should
    // drop. As a fraction, so the test measures carry rather than the globals.
    const game = createGame({ ...hole, cup: [300, 2000] });
    const r = simulateShot(game, { angle: 0, power: MAX_POWER * 0.63 });
    expect(r.state).toBe("holed");
  });

  it("lips out a ball travelling too fast to drop", () => {
    const hole = floorRoom("ice");
    // Ice barely slows the ball, so it crosses the cup at full speed.
    const game = createGame({ ...hole, cup: [300, 2000] });
    const r = simulateShot(game, { angle: 0, power: MAX_POWER });
    expect(r.state).toBe("resting");
    expect(r.x).toBeGreaterThan(400);
  });
});

describe("hazards and bounds", () => {
  const hazardRoom = (): Hole => ({
    ...floorRoom("green"),
    start: [50, 2000],
    hazards: [{ points: [[200, 1900], [400, 1900], [400, 2100], [200, 2100]] }],
  });

  it("charges a stroke and puts the ball back where it was safe", () => {
    const game = createGame(hazardRoom());
    const r = simulateShot(game, { angle: 0, power: MAX_POWER * 0.83 });
    // One for the shot, one for getting wet.
    expect(r.strokes).toBe(2);
    expect(r.state).toBe("resting");
    expect(game.ball.position.x).toBeCloseTo(50, 4);
    expect(game.ball.position.y).toBeCloseTo(2000, 4);
  });

  it("charges the hazard's own penalty when it names one", () => {
    const base = hazardRoom();
    const game = createGame({
      ...base,
      hazards: [{ points: base.hazards![0].points, penalty: 3 }],
    });
    expect(simulateShot(game, { angle: 0, power: MAX_POWER * 0.83 }).strokes).toBe(4);
  });

  it("treats leaving the world the same way", () => {
    // No rails on this room, so a shot at the edge simply runs off it.
    const hole = room({ floor: "ice", width: 400, height: 400, start: [200, 100] });
    const game = createGame(hole);
    const r = simulateShot(game, { angle: Math.PI / 2, power: MAX_POWER });
    expect(r.strokes).toBe(2);
    expect(game.ball.position.y).toBeCloseTo(100, 4);
  });

  it("banks a checkpoint, so a later hazard resets there instead", () => {
    const base = hazardRoom();
    const game = createGame({
      ...base,
      // Sits before the water; passing through it moves the reset point.
      checkpoints: [{ x: 130, y: 2000, radius: 20 }],
    });
    const r = simulateShot(game, { angle: 0, power: MAX_POWER * 0.83 });
    expect(game.checkpointsHit[0]).toBe(true);
    expect(r.strokes).toBe(2);
    expect(game.ball.position.x).toBeCloseTo(130, 4);
  });
});

describe("zones", () => {
  it("overrides the floor material inside their bounds", () => {
    // Same shot, same floor, but the second half of the run is sand: it has to
    // stop earlier than it would on green all the way.
    const base = floorRoom("green");
    const plain = simulateShot(createGame(base), { angle: 0, power: MAX_POWER });
    const zoned = simulateShot(
      createGame({
        ...base,
        zones: [{ points: [[150, 1900], [3000, 1900], [3000, 2100], [150, 2100]], floor: "sand" }],
      }),
      { angle: 0, power: MAX_POWER },
    );
    expect(zoned.x).toBeLessThan(plain.x);
  });

  it("takes the first matching zone, so authoring order is z-order", () => {
    const base = floorRoom("green");
    const span = (floor: MaterialId) => ({
      points: [[150, 1900], [3000, 1900], [3000, 2100], [150, 2100]] as const,
      floor,
    });
    const iceFirst = simulateShot(
      createGame({ ...base, zones: [span("ice"), span("sand")] }),
      { angle: 0, power: MAX_POWER },
    );
    const sandFirst = simulateShot(
      createGame({ ...base, zones: [span("sand"), span("ice")] }),
      { angle: 0, power: MAX_POWER },
    );
    expect(iceFirst.x).toBeGreaterThan(sandFirst.x);
  });
});

describe("terrain", () => {
  it("bounces off a wall instead of passing through it", () => {
    const game = createGame({
      ...floorRoom("green"),
      // Inside green's 648-unit carry, so the ball genuinely arrives at it.
      terrain: [{ material: "rubber", points: [[250, 1800], [290, 1800], [290, 2200], [250, 2200]] }],
    });
    const r = simulateShot(game, { angle: 0, power: MAX_POWER });
    expect(r.x).toBeLessThan(250);
  });

  it("does not let a fast ball tunnel through a thin wall", () => {
    // 8 units is the thinnest wall in the game (every top-down room is boxed
    // in by them) and MAX_POWER is the fastest anything moves.
    const game = createGame({
      ...floorRoom("ice"),
      terrain: [{ material: "rubber", points: [[600, 1800], [608, 1800], [608, 2200], [600, 2200]] }],
    });
    const r = simulateShot(game, { angle: 0, power: MAX_POWER });
    expect(r.x).toBeLessThan(600);
  });
});
