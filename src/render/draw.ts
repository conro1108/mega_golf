/**
 * Canvas renderer. Everything here draws in world units — a ~480-wide
 * coordinate space whose scale onto real device pixels is baked into the
 * context transform by the caller, so shapes and text rasterise at the
 * display's native resolution. The viewport is not a fixed size: it takes the
 * window's aspect ratio (see `view.ts`), so screen-anchored UI reads `VIEW`
 * rather than hard-coding 480x270.
 */

import { BALL_RADIUS, CUP_RADIUS } from "../engine/bodies";
import type { Game } from "../engine/game";
import type { MaterialId } from "../engine/world";
import { VIEW } from "./view";

/** Frames the drop-in animation takes once the ball is holed. */
export const SINK_FRAMES = 18;

/** Mid-tone per material — the floor a zone paints over the fairway. */
export const FILL: Record<MaterialId, string> = {
  green: "#3f7d46",
  // Rough reads as the same grass gone shaggy and unwatered, not as a new
  // substance: a player should recognise it as slow ground at a glance.
  rough: "#4a6a3a",
  sand: "#d3bc7c",
  ice: "#8fc9dd",
  // The rails are furniture — neutral and recessive, so the bumpers you were
  // meant to notice are the ones that glow.
  board: "#6a5a72",
  rubber: "#b8477f",
};

/** The dark body of a wall; `TOP` is the lit edge stroked around it. */
const BODY: Record<MaterialId, string> = {
  green: "#2f4f36",
  rough: "#37452b",
  sand: "#b39a62",
  ice: "#4f7d99",
  board: "#3f3646",
  rubber: "#5d2746",
};

const TOP: Record<MaterialId, string> = {
  green: "#63b061",
  rough: "#7d9455",
  sand: "#eeddab",
  ice: "#c2ecf7",
  board: "#9c8ba6",
  rubber: "#e06fa6",
};

function tracePolygon(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

/**
 * Same outline, but with corners rounded to a small radius (clamped so it
 * never overshoots a short edge). Collision still runs on the plain straight
 * polygon in `world.ts` — this only softens the fill, purely cosmetic, so
 * chunky rectangular terrain reads as chunky-but-not-blocky.
 */
function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  radius: number,
): void {
  const n = points.length;
  if (n < 3 || radius <= 0) {
    tracePolygon(ctx, points);
    return;
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];
    const toPrevX = prev[0] - curr[0];
    const toPrevY = prev[1] - curr[1];
    const toNextX = next[0] - curr[0];
    const toNextY = next[1] - curr[1];
    const lenPrev = Math.sqrt(toPrevX * toPrevX + toPrevY * toPrevY);
    const lenNext = Math.sqrt(toNextX * toNextX + toNextY * toNextY);
    const r = Math.min(radius, lenPrev / 2, lenNext / 2);
    const p1x = curr[0] + (toPrevX / lenPrev) * r;
    const p1y = curr[1] + (toPrevY / lenPrev) * r;
    const p2x = curr[0] + (toNextX / lenNext) * r;
    const p2y = curr[1] + (toNextY / lenNext) * r;
    if (i === 0) ctx.moveTo(p1x, p1y);
    else ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
}

/**
 * Rounded where it helps, straight where it would hurt: hole content authors
 * a frame (or a divider) as several abutting thin rectangles — a top wall,
 * a left wall, and so on — that are meant to meet flush at a shared corner.
 * Rounding each one independently pulls every piece back from that shared
 * point and leaves a visible notch of background showing through at the
 * seam. So anything thinner than a couple of ball-widths keeps its sharp
 * corners; only genuinely chunky shapes (hills, floor fills, ponds) round.
 */
function traceShape(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  radius: number,
): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const thin = Math.min(maxX - minX, maxY - minY) < 12;
  if (thin) tracePolygon(ctx, points);
  else traceRoundedPolygon(ctx, points, radius);
}

/**
 * Where to draw the ball, and how big.
 *
 * Normally that's just its simulated position — but once it's holed the
 * renderer takes over and drops it in: seen from above there is no "down" to
 * fall into, so it rolls to the middle of the cup and shrinks away down the
 * bore. The engine can't do this itself: `holed` is terminal and the drop is
 * cosmetic, so keeping it here leaves replay determinism untouched.
 *
 * Exported for testing; `draw` is the only other caller.
 */
export function holedBallSprite(
  game: Game,
  cx: number,
  cy: number,
  sink: number,
): { x: number; y: number; r: number } {
  const b = game.ball.position;
  if (sink <= 0) return { x: b.x, y: b.y, r: BALL_RADIUS };
  const ease = sink * sink * (3 - 2 * sink);
  // Centres first, then shrinks: a ball caught on the rim rolls to the middle
  // before it can go down, same as the real thing.
  const centre = Math.min(1, sink * 1.8);
  return {
    x: b.x + (cx - b.x) * centre,
    y: b.y + (cy - b.y) * centre,
    r: BALL_RADIUS * (1 - 0.8 * ease),
  };
}

/** From above the cup is a ring: dark bore, bright rim. */
function drawCup(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = "#0b0912";
  ctx.beginPath();
  ctx.arc(cx, cy, CUP_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f2d24b";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = "rgba(242, 210, 75, 0.35)";
  ctx.beginPath();
  ctx.arc(cx, cy, CUP_RADIUS - 2.5, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Render-only juice state, module-level because `draw` is called once a frame
 * and the sim deliberately knows nothing about presentation. Everything in
 * here is cosmetic: the trail and the screen shake. Reset when the hole
 * changes so a trail can't smear across a load.
 */
const juice = {
  holeName: "",
  frame: 0,
  trail: [] as { x: number; y: number }[],
  shake: 0,
  prevHoled: false,
};

function updateJuice(game: Game): void {
  if (juice.holeName !== game.hole.name) {
    juice.holeName = game.hole.name;
    juice.trail.length = 0;
    juice.shake = 0;
    juice.prevHoled = false;
  }
  juice.frame += 1;

  const b = game.ball.position;

  if (game.state === "moving") {
    juice.trail.push({ x: b.x, y: b.y });
    if (juice.trail.length > 9) juice.trail.shift();
  } else if (juice.trail.length > 0) {
    juice.trail.shift();
  }

  const holed = game.state === "holed";
  if (holed && !juice.prevHoled) juice.shake = 7;
  juice.prevHoled = holed;
  if (juice.shake > 0) juice.shake -= 0.6;
}

/**
 * Water: a pool with a shoreline all the way round and a slow cosmetic
 * shimmer. Seen from above a pond has no "top", so it gets an outline rather
 * than a surface line.
 */
function drawPond(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  frame: number,
): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  traceShape(ctx, points, 10);
  ctx.fillStyle = "rgba(48, 98, 172, 0.85)";
  ctx.fill();
  ctx.strokeStyle = "rgba(126, 168, 224, 0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  traceShape(ctx, points, 10);
  ctx.clip();
  // Two drifting glints, so a pond reads as liquid at a glance.
  ctx.fillStyle = "rgba(180, 208, 240, 0.35)";
  const t = frame * 0.02;
  for (let k = 0; k < 2; k++) {
    const gx = minX + (Math.sin(t + k * 2.4) * 0.5 + 0.5) * (maxX - minX) * 0.9;
    const gy = minY + (maxY - minY) * (0.35 + k * 0.3);
    ctx.fillRect(gx, gy, 10 - k * 3, 1.2);
  }
  ctx.restore();
}

// Floor variants, a step deeper than FILL: a full-screen sheet of the raw
// material colour (ice especially) glares. Same hues, lower volume.
const FLOOR: Record<MaterialId, string> = {
  green: "#3a6f41",
  rough: "#425f34",
  sand: "#c3aa6c",
  ice: "#6da4bd",
  board: "#5e5266",
  rubber: "#a4487c",
};

function drawWorld(ctx: CanvasRenderingContext2D, game: Game): void {
  const hole = game.hole;
  ctx.fillStyle = FLOOR[hole.floor];
  ctx.fillRect(0, 0, hole.width, hole.height);
  // Mow stripes: alternating faintly-lighter diagonal bands.
  ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
  const band = 44;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, hole.width, hole.height);
  ctx.clip();
  for (let x = -hole.height; x < hole.width; x += band * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + band, 0);
    ctx.lineTo(x + band + hole.height, hole.height);
    ctx.lineTo(x + hole.height, hole.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (hole.zones) {
    for (const z of hole.zones) {
      traceShape(ctx, z.points, 8);
      ctx.fillStyle = FILL[z.floor];
      ctx.fill();
      ctx.save();
      traceShape(ctx, z.points, 8);
      ctx.clip();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [x, y] of z.points) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (z.floor === "sand") {
        // Stippled, so sand reads as texture and not just "beige here".
        ctx.fillStyle = "rgba(120, 96, 48, 0.35)";
        for (let gy = Math.floor(minY / 9) * 9; gy < maxY; gy += 9) {
          for (let gx = Math.floor(minX / 9) * 9; gx < maxX; gx += 9) {
            const jx = ((gx * 7 + gy * 13) % 5) - 2;
            const jy = ((gx * 11 + gy * 3) % 5) - 2;
            ctx.fillRect(gx + jx, gy + jy, 1.4, 1.4);
          }
        }
      } else if (z.floor === "ice") {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          const off = minX + ((maxX - minX) * (k + 1)) / 4;
          ctx.beginPath();
          ctx.moveTo(off, minY);
          ctx.lineTo(off + (maxY - minY) * 0.4, maxY);
          ctx.stroke();
        }
      }
      ctx.restore();
      traceShape(ctx, z.points, 8);
      ctx.strokeStyle = "rgba(11, 9, 18, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  // Ponds.
  if (hole.hazards) {
    for (const h of hole.hazards) drawPond(ctx, h.points, juice.frame);
  }
  // Walls cast a small shadow onto the floor, which is what makes them read
  // as standing up out of it rather than painted on.
  ctx.save();
  ctx.translate(2.5, 3.5);
  ctx.fillStyle = "rgba(11, 9, 18, 0.35)";
  for (const t of hole.terrain) {
    traceShape(ctx, t.points, 6);
    ctx.fill();
  }
  ctx.restore();
  for (const t of hole.terrain) {
    traceShape(ctx, t.points, 6);
    ctx.fillStyle = BODY[t.material];
    ctx.fill();
    ctx.strokeStyle = TOP[t.material];
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  camX: number,
  camY: number,
  ghost?: { x: number; y: number } | null,
  /** 0..1 progress of the holed drop-in animation; render-only, see `ball`. */
  sinkT = 0,
  /** World-to-screen scale. 1 is normal play; below 1 is the zoomed-out overview. */
  zoom = 1,
): void {
  updateJuice(game);

  ctx.fillStyle = "#171326";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  ctx.save();
  // Screen shake: a decaying alternating jolt, applied to the camera only.
  if (juice.shake > 0.5) {
    const j = juice.shake * 0.6;
    ctx.translate(juice.frame % 2 === 0 ? j : -j, juice.frame % 3 === 0 ? -j * 0.6 : j * 0.6);
  }
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  drawWorld(ctx, game);

  // Checkpoints: a faint ring, filled in solid once banked.
  if (game.hole.checkpoints) {
    game.hole.checkpoints.forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = game.checkpointsHit[i] ? "#f2d24b" : "rgba(242, 210, 75, 0.35)";
      ctx.fill();
    });
  }

  // The cup goes down before the ball, so a ball shrinking into it reads as
  // going down the bore rather than sitting on top of a dark disc.
  const [cx, cy] = game.hole.cup;
  const sink = game.state === "holed" ? sinkT : 0;
  const drop = holedBallSprite(game, cx, cy, sink);
  drawCup(ctx, cx, cy);

  // Ghost: a past best run, replaying underneath the live ball.
  if (ghost) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trail, oldest-faintest.
  for (let i = 0; i < juice.trail.length; i++) {
    const t = juice.trail[i];
    const a = ((i + 1) / juice.trail.length) * 0.3;
    const r = BALL_RADIUS * (0.4 + (0.5 * (i + 1)) / juice.trail.length);
    ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ball.
  if (drop.r > 0.2) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(23, 19, 38, 0.25)";
    ctx.beginPath();
    ctx.arc(drop.x + drop.r * 0.3, drop.y + drop.r * 0.35, drop.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(drop.x - drop.r * 0.3, drop.y - drop.r * 0.35, drop.r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Zoomed out, the ball is a pixel or two across and impossible to pick out of
  // the terrain. Ring it at a constant *screen* size — hence dividing by zoom —
  // so the overview still answers "where am I" at a glance.
  if (zoom < 0.9) {
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, 7 / zoom, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // The cup is the one thing on screen you are always asking about, so it gets
  // a marker in *screen* space that survives both failure modes: zoomed out it
  // is a ring you can find, and off the edge of a hole too big to fit it is an
  // arrow at the bezel pointing at it. Outside the camera transform, so it also
  // sits still through the screen shake.
  drawCupMarker(ctx, (cx - camX) * zoom, (cy - camY) * zoom, juice.frame);
}

/** Inset of an edge arrow from the bezel, in view units. */
export const MARKER_INSET = 16;

export interface CupMarker {
  x: number;
  y: number;
  /** Direction from the marker to the cup; only meaningful when `offScreen`. */
  angle: number;
  offScreen: boolean;
}

/**
 * Where the cup marker goes, given the cup's position in screen (view) units:
 * on the cup itself when that is visible, otherwise pinned to the nearest edge
 * pointing at it. Pure, and exported for testing.
 */
export function cupMarker(sx: number, sy: number, viewW: number, viewH: number): CupMarker {
  const clamp = (v: number, hi: number): number =>
    v < MARKER_INSET ? MARKER_INSET : v > hi - MARKER_INSET ? hi - MARKER_INSET : v;
  const x = clamp(sx, viewW);
  const y = clamp(sy, viewH);
  const offScreen = x !== sx || y !== sy;
  return { x, y, angle: offScreen ? Math.atan2(sy - y, sx - x) : 0, offScreen };
}

function drawCupMarker(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  frame: number,
): void {
  const m = cupMarker(sx, sy, VIEW.w, VIEW.h);
  // A slow breath: a static ring reads as part of the terrain art, a pulsing
  // one reads as a target.
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.06);

  if (!m.offScreen) {
    ctx.strokeStyle = `rgba(242, 210, 75, ${(0.45 + 0.35 * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 9 + 3 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.angle);
  ctx.fillStyle = "#f2d24b";
  ctx.globalAlpha = 0.7 + 0.3 * pulse;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-5, -6.5);
  ctx.lineTo(-5, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * Slingshot preview: the first stretch of the line the ball will take, as
 * fading dots. Deliberately cut off well short of where the shot actually
 * stops, so judging the carry stays the skill. Cosmetic: nothing here feeds
 * the game.
 */
export function drawAim(
  ctx: CanvasRenderingContext2D,
  game: Game,
  camX: number,
  camY: number,
  angle: number,
  power: number,
  maxPower: number,
  zoom = 1,
): void {
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  const bx = game.ball.position.x;
  const by = game.ball.position.y;
  const t = power / maxPower;
  const color = t > 0.85 ? "#ff5d5d" : t > 0.5 ? "#f2d24b" : "#7de08a";

  const vx = Math.cos(angle) * power;
  const vy = Math.sin(angle) * power;

  const dots = 9;
  // Preview horizon, in seconds of travel: scaled a little by how hard this
  // shot is drawn so a tap doesn't fling dots the length of the room.
  const horizon = 0.14 + 0.3 * t;
  for (let i = 1; i <= dots; i++) {
    const tt = (i / dots) * horizon;
    const px = bx + vx * tt;
    const py = by + vy * tt;
    const fade = 0.85 * (1 - (i / dots) * 0.75);
    ctx.fillStyle = color;
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(px, py, 1.9 - (i / dots) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Power ring around the ball: how much of the sling is drawn.
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS + 3.5, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}
/**
 * The bottom of the title screen: layered hills, a flag, a ball waiting on the
 * tee. Purely decorative, and drawn from the same palette the holes use so the
 * menu looks like it belongs to the game rather than in front of it.
 */
function drawScenery(ctx: CanvasRenderingContext2D, horizonY: number, time: number): void {
  // Same dusk-hills-then-course palette the holes render with, so the menu
  // reads as the game seen from a distance rather than a screen in front of it.
  const layers = [
    { fill: "#33284f", top: "#3d2f5a", base: horizonY + 6, amp: 9, freq: 0.021, phase: 0.6 },
    { fill: "#3d2c53", top: "#4a355f", base: horizonY + 26, amp: 12, freq: 0.014, phase: 2.1 },
    { fill: "#2f4f36", top: "#63b061", base: horizonY + 52, amp: 8, freq: 0.026, phase: 4.3 },
  ];

  for (const l of layers) {
    ctx.beginPath();
    ctx.moveTo(0, VIEW.h);
    for (let x = 0; x <= VIEW.w; x += 4) {
      ctx.lineTo(x, l.base + Math.sin(x * l.freq + l.phase) * l.amp);
    }
    ctx.lineTo(VIEW.w, VIEW.h);
    ctx.closePath();
    ctx.fillStyle = l.fill;
    ctx.fill();
    ctx.strokeStyle = l.top;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Flag on the middle ridge, pennant breathing on a slow sine — the one
  // moving thing on an otherwise still screen, which is what sells it as alive.
  const mid = layers[1];
  const fx = Math.round(VIEW.w * 0.76);
  const fy = mid.base + Math.sin(fx * mid.freq + mid.phase) * mid.amp;
  ctx.fillStyle = "#e8e4f0";
  ctx.fillRect(fx - 1, fy - 30, 2, 30);
  const wave = Math.sin(time * 2.2) * 2;
  ctx.fillStyle = "#f2d24b";
  ctx.beginPath();
  ctx.moveTo(fx + 1, fy - 30);
  ctx.quadraticCurveTo(fx + 9, fy - 27 + wave, fx + 16, fy - 25);
  ctx.lineTo(fx + 1, fy - 20);
  ctx.closePath();
  ctx.fill();

  // Ball, teed up on the near ridge.
  const near = layers[2];
  const bx = Math.round(VIEW.w * 0.2);
  const by = near.base + Math.sin(bx * near.freq + near.phase) * near.amp;
  ctx.fillStyle = "rgba(11, 9, 18, 0.35)";
  ctx.beginPath();
  ctx.ellipse(bx, by, 4, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(bx, by - 3, 3, 0, Math.PI * 2);
  ctx.fill();
}


/**
 * The title screen's backdrop, drawn on its own canvas behind the React menu.
 *
 * The menu itself is DOM now, but the dusk sky and hills are not chrome — they
 * are the same palette the holes render with, and they are what make the menu
 * read as the game seen from a distance rather than a screen in front of it.
 * So they stay here, on a canvas, with the UI layered over them.
 */
export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, "#221b47");
  sky.addColorStop(0.55, "#33254e");
  sky.addColorStop(1, "#4c2f52");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawScenery(ctx, VIEW.h * 0.62, time);
}
