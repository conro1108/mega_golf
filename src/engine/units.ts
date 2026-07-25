/**
 * World units <-> Matter.js units.
 *
 * Holes are authored in world units and seconds (a max launch is `MAX_POWER`
 * units/sec, side-view gravity is `DEFAULT_GRAVITY`), because that is what hole
 * geometry is tuned against. Matter integrates in *pixels per timestep* and folds the
 * timestep into its own numbers, so the two need a conversion — but only three
 * constants' worth, all derived from one identity rather than tuned by feel.
 *
 * Matter's `Body.update` integrates a force as
 *
 *     Δv [units/step] = (force / mass) * delta_ms²
 *
 * and applies gravity as `force += mass * gravity * gravity.scale`. Substituting
 * delta_ms = 1000 / STEP_HZ, both conversions collapse to a factor of 1e6 and
 * neither depends on STEP_HZ — so changing the tick rate re-tunes nothing.
 */

/**
 * How fast the game plays, as a multiple of the tempo the holes were laid out
 * at — the one knob for "everything feels slow" that moves no geometry.
 *
 * Every distance in the game is `v² / a`: a putt's carry is `v²/2a` under
 * rolling resistance, a lob's range is `v²/g`. So scaling launch speed by TEMPO
 * and *every acceleration* by TEMPO² leaves all of them exactly where they
 * were, while the clock on each shot shrinks by 1/TEMPO. Which is why the tuned
 * numbers elsewhere are written as their original value times one of these:
 * MAX_POWER and the rest-and-capture speeds by TEMPO, gravity and every
 * `rollingDecel` by ACCEL_SCALE. Change this alone and no hole needs re-cutting
 * and no par moves; change one side of it and the whole course does.
 */
export const TEMPO = 4 / 3;

/** Gravity, rolling resistance, the cup's pull: see TEMPO. */
export const ACCEL_SCALE = TEMPO * TEMPO;

/**
 * How much of its authored rolling resistance a surface actually gets — the
 * knob for "the ball should run more", and the *opposite* of TEMPO in what it
 * costs. Carry is `v²/2a`, so this multiplies every distance in the game by
 * 1/GLIDE and moves the holes underneath it: at 0.75 a full swing on green
 * travels 648 units rather than 486, a third of a top-down room further. Expect
 * pars to move, and expect any hole whose idea is a *distance* — "further than
 * one swing", "two drives and a putt" — to need re-cutting to match.
 *
 * 0.7 is the floor the current courses stand on: below it the bot can no longer
 * finish The Beach or The Squeeze at all, because both are sized so a ball that
 * runs much further than this can't be stopped anywhere useful.
 *
 * Applies to rolling resistance only. Gravity is not in here: a lighter gravity
 * would change how an arc *flies*, which is a different complaint.
 */
export const GLIDE = 0.75;

/**
 * An authored surface deceleration in world units/sec², as the engine gets it.
 * The number in `MATERIALS` stays the one the courses were laid out against;
 * the two global knobs are applied here rather than smeared through the table.
 */
export function decel(authored: number): number {
  return authored * ACCEL_SCALE * GLIDE;
}

/**
 * Physics ticks per second, scaled with TEMPO so a step is always the same
 * *distance*. The ball is a 3-unit circle travelling up to `MAX_POWER`, and at
 * 60Hz a 540-unit/sec ball moves 9 units per step against 8-unit-thick top-down
 * walls, which tunnels. This keeps it at 4.5 units, comfortably inside every
 * wall in the game. Matter has no CCD, so this margin is the only thing
 * preventing it.
 */
export const STEP_HZ = Math.round(120 * TEMPO);

/** Milliseconds per physics tick — the fixed delta handed to the Runner. */
export const STEP_MS = 1000 / STEP_HZ;

/**
 * `engine.gravity.scale`, chosen so `engine.gravity` can be set to the hole's
 * acceleration vector in world units/sec² verbatim.
 */
export const GRAVITY_SCALE = 1e-6;

/**
 * Force needed, per unit of mass and per world-unit/sec of launch speed, to
 * impart that speed in a single tick. `Body.applyForce(ball, pos, dir * power *
 * ball.mass * STRIKE_FORCE)` therefore launches at exactly `power` units/sec.
 */
export const STRIKE_FORCE = STEP_HZ / 1e6;

/**
 * Matter's base delta, 1/60s. Not a tick rate — a normalisation constant.
 *
 * `Body.updateVelocities` scales the reported velocity by
 * `_baseDelta / body.deltaTime`, and `frictionAir` is divided by the same
 * ratio before it is applied. So both of those are expressed per 1/60s no
 * matter what `STEP_HZ` is, while positions and forces integrate at the real
 * delta. Mixing the two up reads every speed in the game as double.
 */
const BASE_HZ = 60;

/** `body.velocity` is per 1/60s (see BASE_HZ); the game thinks in units/sec. */
export function speedOf(velocity: { x: number; y: number }): number {
  return Math.hypot(velocity.x, velocity.y) * BASE_HZ;
}

/**
 * A per-second damping rate as Matter's `frictionAir`: the fraction of
 * velocity lost per 1/60s. See BASE_HZ for why that isn't STEP_HZ.
 *
 * Air drag only. Rolling resistance is a constant deceleration rather than
 * damping, so it is a force `game.ts` applies itself — see `Material.rollingDecel`.
 */
export function lieDrag(ratePerSecond: number): number {
  return ratePerSecond / BASE_HZ;
}
