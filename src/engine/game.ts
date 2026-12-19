import { MATERIALS, pointInPolygon, zoneAt, type Hole, type MaterialId, type Shot } from "./world";
import { STEP_HZ, speedOf, type Vector } from "./units";
import type { Pt } from "../holes/shape";

export const BALL_RADIUS = 8;
export const CUP_RADIUS = 14;
export const PORTAL_RADIUS = 21;
export const BOOST_RADIUS = 23;
export const MAX_POWER = 620;
export const SAND_POWER_SCALE = 0.85;
const DT = 1 / STEP_HZ;

export function maxPowerForLie(lie?: MaterialId): number {
  return lie === "sand" ? MAX_POWER * SAND_POWER_SCALE : MAX_POWER;
}

/** v² / 2a gives the distance. A half pull should travel half the green. */
export function powerForDrag(frac: number, maxPower: number): number {
  return Math.sqrt(Math.min(Math.max(frac, 0), 1)) * maxPower;
}

type Edge = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  invLength2: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  material: MaterialId;
};

function edges(points: readonly Pt[], material: MaterialId): Edge[] {
  return points.map(([x, y], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    const dx = x2 - x,
      dy = y2 - y;
    return {
      x,
      y,
      dx,
      dy,
      invLength2: 1 / (dx * dx + dy * dy || 1),
      material,
      minX: Math.min(x, x2) - BALL_RADIUS,
      maxX: Math.max(x, x2) + BALL_RADIUS,
      minY: Math.min(y, y2) - BALL_RADIUS,
      maxY: Math.max(y, y2) + BALL_RADIUS,
    };
  });
}

export type BallState = "moving" | "resting" | "holed";
export type Impact = "spin" | "bank" | "spring" | "warp" | "boost" | "splash" | "checkpoint" | "rim";
export interface Game {
  hole: Hole;
  ball: { position: Vector; velocity: Vector };
  edges: Edge[];
  state: BallState;
  steps: number;
  strokes: number;
  safe: Vector;
  checkpointsHit: boolean[];
  groundMaterial: MaterialId;
  usedBoosts: Set<number>;
  inPortal: boolean;
  spinAt?: number;
  impact: Impact | null;
  splash: Vector | null;
}

function lie(hole: Hole, p: Vector): MaterialId {
  return zoneAt(hole, p.x, p.y)?.floor ?? hole.floor;
}

export function createGame(hole: Hole): Game {
  const position = { x: hole.start[0], y: hole.start[1] };
  return {
    hole,
    ball: { position, velocity: { x: 0, y: 0 } },
    edges: [...edges(hole.coast ?? [], "green"), ...hole.terrain.flatMap((t) => edges(t.points, t.material))],
    state: "resting",
    steps: 0,
    strokes: 0,
    safe: { ...position },
    checkpointsHit: Array(hole.checkpoints?.length ?? 0).fill(false),
    groundMaterial: lie(hole, position),
    usedBoosts: new Set(),
    inPortal: false,
    impact: null,
    splash: null,
  };
}

export function placeBall(game: Game, x: number, y: number): void {
  game.ball.position = { x, y };
  game.ball.velocity = { x: 0, y: 0 };
  game.safe = { x, y };
  game.groundMaterial = lie(game.hole, game.safe);
  game.state = "moving";
  game.steps = 0;
  game.inPortal = false;
  game.spinAt = undefined;
  game.usedBoosts.clear();
  game.impact = game.splash = null;
}

export function strike(game: Game, shot: Shot): void {
  if (game.state !== "resting") return;
  const power = Math.min(shot.power, maxPowerForLie(game.groundMaterial));
  game.ball.velocity = { x: Math.cos(shot.angle) * power, y: Math.sin(shot.angle) * power };
  game.state = "moving";
  game.steps = 0;
  game.strokes++;
  game.spinAt = shot.spinAt;
  game.usedBoosts.clear();
  game.impact = game.splash = null;
}

function settle(game: Game, state: BallState = "resting"): void {
  game.ball.velocity = { x: 0, y: 0 };
  game.state = state;
  game.safe = { ...game.ball.position };
  game.groundMaterial = lie(game.hole, game.safe);
}

// Closest point on each finite segment handles both the flat face and the
// rounded contact at its tip. A tick travels less than one ball radius.
function collide(game: Game): void {
  const { position: p, velocity: v } = game.ball;
  for (const e of game.edges) {
    if (p.x < e.minX || p.x > e.maxX || p.y < e.minY || p.y > e.maxY) continue;
    const x = p.x - e.x,
      y = p.y - e.y;
    const t = Math.min(1, Math.max(0, (x * e.dx + y * e.dy) * e.invLength2));
    let nx = x - t * e.dx,
      ny = y - t * e.dy;
    const d = Math.hypot(nx, ny);
    if (d >= BALL_RADIUS || !d) continue;
    nx /= d;
    ny /= d;
    p.x += nx * (BALL_RADIUS - d);
    p.y += ny * (BALL_RADIUS - d);
    const normal = v.x * nx + v.y * ny;
    if (normal >= 0) continue;
    const m = MATERIALS[e.material];
    // The spring pads kick a soft hit back into play.
    const rebound = e.material === "rubber" ? Math.max(-normal, 205) : -normal * m.restitution;
    v.x = (v.x - nx * normal) * m.glide + nx * rebound;
    v.y = (v.y - ny * normal) * m.glide + ny * rebound;
    const cap = Math.max(1, speedOf(v) / MAX_POWER);
    v.x /= cap;
    v.y /= cap;
    if (rebound > 40) game.impact = e.material === "rubber" ? "spring" : "bank";
  }
}

function features(g: Game): void {
  const { hole } = g;
  const { position: p, velocity: v } = g.ball;
  if (hole.portals) {
    const entry = hole.portals.findIndex(([x, y]) => Math.hypot(p.x - x, p.y - y) < PORTAL_RADIUS);
    if (entry !== -1 && !g.inPortal) {
      [p.x, p.y] = hole.portals[1 - entry];
      g.impact = "warp";
    }
    g.inPortal = entry !== -1;
  }
  hole.boosts?.forEach(({ center: [x, y], angle }, i) => {
    if (g.usedBoosts.has(i) || Math.hypot(p.x - x, p.y - y) > BOOST_RADIUS) return;
    g.usedBoosts.add(i);
    v.x = v.x * 0.32 + 415 * Math.cos(angle);
    v.y = v.y * 0.32 + 415 * Math.sin(angle);
    g.impact = "boost";
  });
  hole.checkpoints?.forEach(({ x, y, radius }, i) => {
    if (g.checkpointsHit[i] || Math.hypot(p.x - x, p.y - y) > radius) return;
    g.safe = { x, y };
    g.checkpointsHit[i] = true;
    g.impact = "checkpoint";
  });
  const water = hole.hazards?.find((h) => pointInPolygon(p.x, p.y, h.points));
  if (water || p.x < 0 || p.x > hole.width || p.y < 0 || p.y > hole.height) {
    g.strokes += water?.penalty ?? 1;
    g.impact = "splash";
    g.splash = { ...p };
    g.ball.position = { ...g.safe };
    g.inPortal = false;
    settle(g);
  }
}

export function stepGame(game: Game): void {
  if (game.state !== "moving") return;
  game.impact = null;
  const { position: p, velocity: v } = game.ball;
  // Applying backspin cuts the remaining carry to roughly a quarter.
  // Replays apply the impulse on the same fixed step, independent of fps.
  if (game.spinAt === game.steps) {
    v.x *= 0.52;
    v.y *= 0.52;
    game.impact = "spin";
  }
  const speed = speedOf(v);
  game.steps += 1;
  if (game.steps > 1 && speed > 0) {
    const factor = Math.max(0, 1 - (MATERIALS[game.groundMaterial].rollingDecel * DT) / speed);
    v.x *= factor;
    v.y *= factor;
  }
  p.x += v.x * DT;
  p.y += v.y * DT;
  collide(game);
  features(game);
  if (game.state !== "moving") return;
  game.groundMaterial = lie(game.hole, p);
  const dx = game.hole.cup[0] - p.x,
    dy = game.hole.cup[1] - p.y;
  const distance = Math.hypot(dx, dy);
  // A centre strike can drop at pace. A glancing one catches only at
  // putting speed. The lip bends slower shots into the bore.
  if (distance < CUP_RADIUS + 6) {
    const pace = speedOf(v);
    const offset = Math.abs(dx * v.y - dy * v.x) / (pace || 1);
    if (distance < CUP_RADIUS && pace < 350 - 11 * offset) {
      settle(game, "holed");
      return;
    }
    if (pace < 350 && distance > 0) {
      const pull = (2050 * DT) / distance;
      v.x += dx * pull;
      v.y += dy * pull;
    } else if (distance < CUP_RADIUS && dx * v.x + dy * v.y >= 0 && dx * v.x + dy * v.y < pace * pace * DT) {
      game.impact = "rim";
    }
  }
  if (speedOf(v) < 4 || game.steps >= STEP_HZ * 10) settle(game);
}

export interface ShotResult extends Vector {
  steps: number;
  state: BallState;
  strokes: number;
}

export function simulateShot(game: Game, shot: Shot): ShotResult {
  strike(game, shot);
  while (game.state === "moving") stepGame(game);
  return { ...game.ball.position, steps: game.steps, state: game.state, strokes: game.strokes };
}
