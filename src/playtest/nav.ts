/**
 * How far the cup is *by road*.
 *
 * The bot ranks candidate shots by how much closer to the cup they leave the
 * ball, and straight-line distance is a bad answer to that question: on Spin
 * Trap it parks the ball hard against the wall the cup sits behind — twenty
 * units away, no shot from there — and calls it progress, forever. Every maze
 * in the game is a local minimum for a Euclidean heuristic.
 *
 * So: rasterise the hole once, flood-fill outward from the cup through open
 * space, and read the distance field back. It is not a plan — the bot still
 * finds its actual shots by simulating them — it is only an honest answer to
 * "is this position closer to the hole than that one?".
 *
 * Side-view holes get the same treatment. Open space there is *air*, so the
 * field is nearly Euclidean over open country, which is right, and correctly
 * refuses to route through the wall on Needle's Eye, which is the point.
 */

import { pointInPolygon, type Hole } from "../engine/world";

/** Grid resolution, in world units. One ball diameter. */
const CELL = 6;

/** Returned for a position with no route to the cup at all. */
export const UNREACHABLE = 1e6;

export interface NavField {
  cols: number;
  rows: number;
  /** Distance to the cup in world units, per cell; UNREACHABLE if walled off. */
  dist: Float32Array;
}

const cache = new WeakMap<Hole, NavField>();

/** The field for this hole, built once and remembered. */
export function navField(hole: Hole): NavField {
  let field = cache.get(hole);
  if (!field) {
    field = build(hole);
    cache.set(hole, field);
  }
  return field;
}

function build(hole: Hole): NavField {
  const cols = Math.ceil(hole.width / CELL);
  const rows = Math.ceil(hole.height / CELL);
  const dist = new Float32Array(cols * rows).fill(UNREACHABLE);
  const blocked = new Uint8Array(cols * rows);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * CELL;
      const y = (r + 0.5) * CELL;
      let solid = false;
      for (const t of hole.terrain) {
        if (pointInPolygon(x, y, t.points)) {
          solid = true;
          break;
        }
      }
      // Water is not a wall, but a route through it costs a stroke, so the
      // bot should never be told it is the short way round.
      if (!solid && hole.hazards) {
        for (const h of hole.hazards) {
          if (pointInPolygon(x, y, h.points)) {
            solid = true;
            break;
          }
        }
      }
      blocked[r * cols + c] = solid ? 1 : 0;
    }
  }

  const start = nearestOpen(blocked, cols, rows, hole.cup[0], hole.cup[1]);
  if (start < 0) return { cols, rows, dist };

  // Dijkstra rather than plain BFS: eight-way movement with a diagonal costing
  // its real length, so the field reads as distance instead of as step count.
  // A simple bucket queue is enough — edge weights only take two values.
  dist[start] = 0;
  let frontier = [start];
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const i of frontier) {
      const c = i % cols;
      const r = (i - c) / cols;
      const base = dist[i];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const j = nr * cols + nc;
          if (blocked[j]) continue;
          const step = dr !== 0 && dc !== 0 ? CELL * Math.SQRT2 : CELL;
          if (base + step < dist[j] - 1e-6) {
            dist[j] = base + step;
            next.push(j);
          }
        }
      }
    }
    frontier = next;
  }

  return { cols, rows, dist };
}

/** Index of the open cell nearest this point, searching outward. -1 if none. */
function nearestOpen(
  blocked: Uint8Array,
  cols: number,
  rows: number,
  x: number,
  y: number,
): number {
  const c0 = Math.floor(x / CELL);
  const r0 = Math.floor(y / CELL);
  for (let ring = 0; ring < 8; ring++) {
    for (let dr = -ring; dr <= ring; dr++) {
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
        const c = c0 + dc;
        const r = r0 + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (!blocked[r * cols + c]) return r * cols + c;
      }
    }
  }
  return -1;
}

/**
 * Distance from a world position to the cup along open space.
 *
 * A ball at rest sits three units above the ground it is on, which at this grid
 * resolution can land its centre in a cell the terrain also occupies — so a
 * blocked or off-grid sample walks outward to the nearest cell that has an
 * answer rather than reporting the position unreachable.
 */
export function navDistance(field: NavField, x: number, y: number): number {
  const { cols, rows, dist } = field;
  const c0 = Math.floor(x / CELL);
  const r0 = Math.floor(y / CELL);
  let best = UNREACHABLE;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const c = c0 + dc;
      const r = r0 + dr;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const d = dist[r * cols + c] + Math.hypot(dc, dr) * CELL;
      if (d < best) best = d;
    }
  }
  return best;
}
