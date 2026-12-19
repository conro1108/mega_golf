import type { Pt } from "../holes/shape";

export type MaterialId = "green" | "rough" | "sand" | "ice" | "board" | "rubber";

// Rolling deceleration in world units/s². Normal and tangential velocity
// retention are separate so a shallow graze preserves most of the roll.
export const MATERIALS = {
  green: { rollingDecel: 300, restitution: 0.6, glide: 0.96 },
  rough: { rollingDecel: 850, restitution: 0.4, glide: 0.85 },
  sand: { rollingDecel: 2450, restitution: 0.2, glide: 0.65 },
  ice: { rollingDecel: 115, restitution: 0.82, glide: 0.99 },
  board: { rollingDecel: 300, restitution: 0.82, glide: 0.98 },
  rubber: { rollingDecel: 300, restitution: 1, glide: 1 },
};

export interface Terrain {
  points: readonly Pt[];
  material: MaterialId;
}

export interface Zone {
  points: readonly Pt[];
  floor: MaterialId;
}

export interface Checkpoint {
  x: number;
  y: number;
  radius: number;
}

export interface Hole {
  name: string;
  idea: string;
  par: number;
  width: number;
  height: number;
  start: Pt;
  cup: Pt;
  /** The outer bank. Interior obstacles are listed separately in terrain. */
  coast?: readonly Pt[];
  terrain: readonly Terrain[];
  floor: MaterialId;
  zones?: readonly Zone[];
  checkpoints?: readonly Checkpoint[];
  hazards?: readonly { points: readonly Pt[]; penalty?: number }[];
  portals?: readonly [Pt, Pt];
  boosts?: readonly { center: Pt; angle: number }[];
}
/** Ray-casting point-in-polygon test, for the zone and material lookups. */
export function pointInPolygon(
  px: number,
  py: number,
  points: readonly (readonly [number, number])[],
): boolean {
  let inside = false;
  const n = points.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = points[i][0];
    const yi = points[i][1];
    const xj = points[j][0];
    const yj = points[j][1];
    const crosses = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** The zone (if any) whose interior contains this point, in authoring order. */
export function zoneAt(hole: Hole, x: number, y: number): Zone | undefined {
  if (!hole.zones) return undefined;
  for (let i = 0; i < hole.zones.length; i++) {
    if (pointInPolygon(x, y, hole.zones[i].points)) return hole.zones[i];
  }
  return undefined;
}

/** A recorded shot. This is the entire payload a ghost putt needs. */
export interface Shot {
  /** Radians, screen space (y down). */
  angle: number;
  /** Launch speed in world units/sec. */
  power: number;
  /** Number of completed simulation steps when the player tapped backspin. */
  spinAt?: number;
}
