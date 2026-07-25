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
