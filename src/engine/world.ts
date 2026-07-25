/**
 * World data: what a hole is made of.
 *
 * Terrain is authored as closed polygons so the renderer can fill a silhouette
 * and the physics can build a body from the same points — one source of truth,
 * no separate collision layer to keep in sync. `bodies.ts` turns these into
 * Matter.js bodies.
 */

import { ACCEL_SCALE, decel } from "./units";

export type MaterialId = "green" | "rough" | "sand" | "ice" | "board" | "rubber" | "fence";

/**
 * A surface, in Matter.js's own terms — these are body options, passed
 * straight through to `Bodies.*`, not a private physics vocabulary.
 *
 * Two Matter details drive how these are tuned:
 *
 * - Contact friction is `min(ballFriction, surfaceFriction)` and restitution is
 *   `max(...)`. So the ball is built with `friction: 1, restitution: 0` and
 *   every contact takes its character entirely from the surface it hits.
 * - A Matter circle rolling on a plane has no rolling resistance — with pure
 *   Coulomb friction it rolls forever. `rollingFriction` below is what actually
 *   stops the ball; see `lieDrag` and its use in `game.ts`.
 */
export interface Material {
  /** Matter `restitution`. 0 = dead, 1 = perfectly elastic. */
  restitution: number;
  /** Matter `friction`: the Coulomb coefficient at a sliding contact. */
  friction: number;
  /** Matter `frictionStatic`, as a multiple of `friction`. Holds a ball on a slope. */
  frictionStatic: number;
  /**
   * Rolling resistance, as a **constant deceleration in world units/sec²**
   * applied to the ball while this material is under it.
   *
   * This is the whole reason the ball ever stops. In side-view it applies only
   * while in contact — an airborne ball gets `AIR_DRAG` instead, so an arc
   * stays near-ballistic and holes keep their carry. In top-down it is the
   * floor, applied every step because the ball is always on one. One mechanism,
   * both perspectives.
   *
   * **Constant, not proportional to speed**, and that is the whole feel of the
   * game. Exponential damping (Matter's `frictionAir`, which this used to be)
   * takes the most speed out of the ball exactly when it is fastest and then
   * lets it creep for the last third of the shot — which reads as pushing the
   * ball through mud, and makes the cup a target you can hit from a huge range
   * of powers because the ball is crawling for eighty units before it stops.
   * A constant deceleration holds the ball's speed and then stops it, so a
   * putt has a *distance* rather than a long tail.
   *
   * Two consequences worth knowing before touching a number here:
   *
   * - Carry is `v² / 2a`, so a launch of MAX_POWER on green travels ~648 units
   *   (the authored 300 through `decel`, which is where GLIDE is applied).
   *   Every hole is sized against that number, so changing it moves the course.
   * - Distance is quadratic in launch speed, which is why the drag-to-power
   *   curve in `session.ts` is a square root: the two compose to "pull back
   *   twice as far, go twice as far".
   */
  rollingDecel: number;
}

export const MATERIALS: Record<MaterialId, Material> = {
  // Green is the reference surface: enough bite to hold a settled ball on a
  // real slope (`frictionStatic`), a modest bounce so a landing feels alive
  // without skittering, and the deceleration that sizes every hole's carry —
  // 300 puts a full launch 648 units away, at the current GLIDE.
  //
  // 300, not 480: green at 480 read as felt with the nap up. A ball should hold
  // its line like a pool ball across cloth — keep its speed, then stop — and at
  // 480 it spent the back half of every shot visibly dying. The cost is real and
  // is paid in geometry, not here: 648 units of carry is longer than most
  // top-down rooms were cut for, so Straightaway, Dogleg, Backboard and Crosscut
  // were re-cut around it (`top-down.ts`) and four pars moved. `friction` came
  // down with it — 0.08 scrubbed more off a shallow graze than cloth should.
  //
  // `restitution` is a *side-view* number and only that: it is what a landing
  // does, and a top-down hole never touches its floor as a collider. 0.15 turf,
  // not 0.3: once restitution reached the solver at all (`applyMaterial` in
  // bodies.ts) a full launch on flat ground finished 592 units out instead of
  // 479, which is the sort of reach that quietly turns a two-arc side hole into
  // a one-arc one. 0.15 lands at 527 — a landing that hops, on a course still
  // sized to the arcs it was drawn for.
  green: { restitution: 0.15, friction: 0.05, frictionStatic: 0.6, rollingDecel: decel(300) },
  // Rough is the middle of the range green and sand leave empty, and it is a
  // hole-design tool rather than a hazard: ~237 units of carry against green's
  // 648, so crossing a band of it costs you most of a shot without ending it. Sand became
  // near-impassable when rolling resistance stopped being proportional to
  // speed, which left nothing between "fine" and "dead".
  rough: { restitution: 0.12, friction: 0.3, frictionStatic: 0.9, rollingDecel: decel(820) },
  // Sand takes the ball's energy rather than returning any of it: a shot that
  // arrives in a bunker should stop where it pitches, not skip or trickle on.
  // It grips hardest of anything — a plugged lie stays put on a real slope.
  sand: { restitution: 0.02, friction: 0.6, frictionStatic: 1.4, rollingDecel: decel(3600) },
  // Ice keeps ~2.4x a green carry — it came down with green to hold that ratio,
  // because ice is only ice against the green beside it — and has almost no
  // static grip either: an ice shelf sheds anything but a flat lie.
  ice: { restitution: 0.3, friction: 0.002, frictionStatic: 0.05, rollingDecel: decel(125) },
  // The rail a top-down room is boxed in by. It banks — that is the whole
  // top-down game — but it is not a trampoline. Distance left after a bounce
  // goes as the square of what the rail returns, so 0.7 costs a bank about half
  // its remaining travel: enough that driving into the wall behind the cup is a
  // mistake rather than a free second attempt, and not so much that playing
  // angles off the rails stops being worth doing. Rooms boxed in bouncy rubber
  // made every overshoot free and turned every hole into a backboard.
  //
  // Low `friction` because a rail is a cushion, not a brake: what it takes out
  // of a ball should be the bounce, not the line. Worth knowing that this is a
  // small effect — a graze at 20° keeps 87% of its speed here against 84% at
  // 0.15 — and that it only became measurable at all once restitution reached
  // the solver (see `applyMaterial` in bodies.ts).
  board: { restitution: 0.7, friction: 0.06, frictionStatic: 0.25, rollingDecel: decel(375) },
  // Bumpers, placed deliberately: these return the ball's line instead of
  // grabbing it, and are meant to read as special against the rails.
  rubber: { restitution: 0.9, friction: 0.03, frictionStatic: 0.3, rollingDecel: decel(340) },
  // The edge of the world in a side-view hole (`sides` in shape.ts). Not a rail:
  // its whole job is to stop the ball leaving, and it should read as the end of
  // the room rather than as something to play off. Deliberately dead, because a
  // live wall at the far end of a side-view hole is a backboard behind the cup —
  // the trap DESIGN.md names — and it turned the opener into a 47% ace off a
  // full-power shot the moment `board` restitution started reaching the solver.
  fence: { restitution: 0.05, friction: 0.3, frictionStatic: 0.5, rollingDecel: decel(375) },
};

export interface Terrain {
  /** Closed polygon, wound clockwise in screen space (y down). */
  points: readonly (readonly [number, number])[];
  material: MaterialId;
}

/**
 * A region that overrides gravity and/or floor material while the ball's
 * centre is inside it. Checked in array order, first match wins, so authoring
 * order doubles as z-order for overlapping zones.
 */
export interface Zone {
  /** Closed polygon; interior test only, never a collider. */
  points: readonly (readonly [number, number])[];
  gravity?: readonly [number, number];
  floor?: MaterialId;
}

/** A sub-cup: banks the ball's rest/reset position without ending the hole. */
export interface Checkpoint {
  x: number;
  y: number;
  radius: number;
}

/**
 * An interior water/void region. Built as a Matter sensor, so the ball passes
 * through unobstructed and entering it only raises a collision event: a stroke
 * penalty and a reset to the last safe position.
 */
export interface Hazard {
  points: readonly (readonly [number, number])[];
  /** Strokes charged on entry. Defaults to 1. */
  penalty?: number;
}

export interface Hole {
  name: string;
  /** The one idea this hole teaches. If you can't name it, cut the hole. */
  idea: string;
  par: number;
  width: number;
  height: number;
  start: readonly [number, number];
  cup: readonly [number, number];
  terrain: readonly Terrain[];
  /**
   * Perspective, expressed as physics rather than as a mode flag.
   *
   * Side-view holes fall (the default). Top-down holes set gravity to zero and
   * name a `floor` material instead — the ball is then always in contact with
   * the ground, so that material's `rollingFriction` is what slows it down.
   * One engine serves both; see DESIGN.md "Two perspectives".
   */
  gravity?: readonly [number, number];
  /** Set for top-down holes: the surface the ball rolls across everywhere. */
  floor?: MaterialId;
  /** Regions that override gravity/floor locally. See `Zone`. */
  zones?: readonly Zone[];
  checkpoints?: readonly Checkpoint[];
  hazards?: readonly Hazard[];
}

/**
 * Side-view gravity, in world units per second squared. The game is skee-ball,
 * not golf, so a launch should arc across most of a hole rather than pitch and
 * roll — a max shot lobs ~104 units high and carries ~416, about one screen,
 * and holes are sized to one or two of those. Top-down holes set `[0, 0]`.
 */
export const DEFAULT_GRAVITY: readonly [number, number] = [0, 700 * ACCEL_SCALE];

/** Ray-casting point-in-polygon test, for the zone and material lookups. */
export function pointInPolygon(px: number, py: number, points: readonly (readonly [number, number])[]): boolean {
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

/**
 * The material of the terrain body under a point.
 *
 * Content authors a patch — a bunker, an ice sheet — as a polygon laid *on top
 * of* the fairway slab, sharing its top edge exactly. Later polygons win,
 * matching the renderer's painter's order: the patch you can see on top is the
 * one you feel. This is a lookup for rendering and for the *lie* a shot is
 * played from; collision itself reads the material off the body that was hit.
 */
export function terrainMaterialAt(
  hole: Hole,
  x: number,
  y: number,
  fallback: MaterialId,
): MaterialId {
  let found = fallback;
  for (let i = 0; i < hole.terrain.length; i++) {
    if (pointInPolygon(x, y, hole.terrain[i].points)) found = hole.terrain[i].material;
  }
  return found;
}

/** A hole is top-down if the cup sits under a floor, whether hole-wide or a local zone. */
export function isTopDown(hole: Hole): boolean {
  if (hole.floor !== undefined) return true;
  const z = zoneAt(hole, hole.cup[0], hole.cup[1]);
  return z?.floor !== undefined;
}

/** A recorded shot. This is the entire payload a ghost putt needs. */
export interface Shot {
  /** Radians, screen space (y down). */
  angle: number;
  /** Launch speed in world units/sec. */
  power: number;
}
