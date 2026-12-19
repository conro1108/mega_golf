export const STEP_HZ = 120;
export const STEP_MS = 1000 / STEP_HZ;
export type Vector = { x: number; y: number };

/** All velocities are in world units per second. */
export function speedOf(v: Vector): number {
  return Math.hypot(v.x, v.y);
}
