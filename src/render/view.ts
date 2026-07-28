/**
 * The render viewport: how much world the screen shows, and where the camera
 * sits inside a hole.
 *
 * The buffer used to be a fixed 480x270 landscape rectangle, which is why a
 * phone held portrait got a "rotate me" screen instead of a game. Instead the
 * viewport now takes the *shape* of the window while keeping roughly the same
 * pixel area — so a portrait phone sees a tall, narrow slice of the hole at
 * about the same zoom a landscape one sees a wide slice. Nothing here feeds
 * the simulation; it only decides what's on screen.
 */

import { BALL_RADIUS } from "../engine/bodies";

export const BASE_W = 480;
export const BASE_H = 270;

/** Held constant across aspect ratios so the art stays the same size on screen. */
const TARGET_AREA = BASE_W * BASE_H;

/**
 * Extreme aspect ratios (a split-screen sliver, a desktop ultrawide) would
 * otherwise produce a viewport so narrow on one axis that you can't see the
 * next bounce. Past these bounds we letterbox instead of zooming out further.
 */
export const MIN_DIM = 220;
export const MAX_DIM = 560;

export interface ViewSize {
  w: number;
  h: number;
}

/** Viewport dimensions for a window of this size, in world units. */
export function computeViewSize(winW: number, winH: number): ViewSize {
  if (!(winW > 0) || !(winH > 0)) return { w: BASE_W, h: BASE_H };
  const aspect = winW / winH;
  return {
    w: quantize(Math.sqrt(TARGET_AREA * aspect)),
    h: quantize(Math.sqrt(TARGET_AREA / aspect)),
  };
}

/** Even integers keep the centre of the viewport on a whole pixel. */
function quantize(v: number): number {
  const clamped = v < MIN_DIM ? MIN_DIM : v > MAX_DIM ? MAX_DIM : v;
  return 2 * Math.round(clamped / 2);
}

/** The live viewport. Mutated by `setViewSize` on resize; read by the renderer. */
export const VIEW: ViewSize = { w: BASE_W, h: BASE_H };

export function setViewSize(size: ViewSize): void {
  VIEW.w = size.w;
  VIEW.h = size.h;
}

/**
 * The zoom that puts the entire hole on screen, whatever that costs in size.
 * On a screen where that's legible it is the zoom the game plays at; where it
 * isn't, it's still the zoom you *aim* from — see `session.ts`.
 */
export function wholeHoleZoom(hole: { width: number; height: number }): number {
  return Math.min(1, (VIEW.w / hole.width) * 0.94, (VIEW.h / hole.height) * 0.94);
}

/**
 * How small the ball is allowed to get on screen, as a radius in CSS pixels.
 *
 * "Show the whole room" is only worth anything while the room is still
 * legible, and whether it is depends on the *screen*, not on the hole: a
 * 840x270 hole fits comfortably in a desktop window and squeezes into a
 * portrait phone at 0.29 zoom, where the ball is two device pixels across and
 * the cup is three. Sizing the floor in CSS pixels — which are roughly a fixed
 * physical size on any device — is what lets a laptop keep the whole hole
 * while a phone zooms in and scrolls instead. Six pixels of ball is about
 * where a white dot stops reading as a golf ball.
 */
export const MIN_BALL_PX = 3;

/**
 * World-to-screen scale that fits the entire hole on screen, with a little
 * margin so the outermost wall isn't flush against the bezel. Never zooms *in*
 * past 1: a hole smaller than the viewport is already fully visible. Never out
 * past the point where the ball shrinks below `MIN_BALL_PX` — there the camera
 * follows instead, because half a hole you can read beats a whole one you
 * can't see.
 *
 * `pxPerUnit` is the CSS-pixels-per-view-unit factor `fitCanvas` returns.
 */
export function overviewZoom(hole: { width: number; height: number }, pxPerUnit = 1): number {
  // A little margin so the outermost wall isn't flush against the bezel.
  const fitW = (VIEW.w / hole.width) * 0.94;
  const fitH = (VIEW.h / hole.height) * 0.94;
  const floor = Math.min(1, MIN_BALL_PX / (BALL_RADIUS * pxPerUnit));
  const whole = wholeHoleZoom(hole);
  if (whole >= floor) return whole;
  // Too big to show whole and stay legible. Zooming to the floor and panning
  // both ways would be the timid answer, and on a phone it wastes the screen:
  // a 840x270 hole in a tall viewport already has room to spare vertically, so
  // half the display ends up background. Fill the axis that *can* be filled and
  // pan only the other one.
  return Math.min(1, Math.max(fitW, fitH, floor));
}

/**
 * How far past a hole's edge the camera may push, as a fraction of the
 * viewport. Only reachable on a hole too big to fit on screen even zoomed out;
 * clamping hard at the boundary there shoves the ball into the corner of the
 * screen, which on a phone is exactly where your thumb is.
 */
export const OVERSCAN = 0.18;

/**
 * Camera position on one axis: follow the ball, clamped inside the hole plus
 * an overscan margin — except when the hole is smaller than the viewport on
 * this axis, where it's centred instead. At `overviewZoom` that is the usual
 * case, and pinning a hole to the top-left corner would leave all the dead
 * space under the player's thumb.
 */
export function cameraAxis(focus: number, worldSize: number, viewSize: number): number {
  if (worldSize <= viewSize) return (worldSize - viewSize) / 2;
  const pad = viewSize * OVERSCAN;
  const target = focus - viewSize / 2;
  const lo = -pad;
  const hi = worldSize - viewSize + pad;
  return target < lo ? lo : target > hi ? hi : target;
}

/**
 * How far the frame leans off the ball and toward the cup, and the cap on that
 * lean as a fraction of the visible span.
 *
 * A hole too big to fit is a hole where "what am I aiming at" is the question
 * the screen has to answer, so the camera doesn't sit dead on the ball: it
 * gives the side the cup is on more room. Capped, because on a mega hole the
 * cup is far enough away that following it properly would push the ball off
 * screen — the cap keeps the ball comfortably inside the frame (0.5 − LEAD_MAX
 * of a span in from the edge) and lets the marker in `draw.ts` handle the rest.
 */
export const LEAD = 0.4;
export const LEAD_MAX = 0.22;

/** The point on one axis the camera tries to centre: the ball, biased at the cup. */
export function cameraFocus(ballPos: number, cupPos: number, viewSize: number): number {
  const cap = viewSize * LEAD_MAX;
  const lean = (cupPos - ballPos) * LEAD;
  return ballPos + (lean < -cap ? -cap : lean > cap ? cap : lean);
}

/**
 * Size a canvas to the available content box at the display's real resolution,
 * update `VIEW` to match its shape, and bake the world-to-device scale into
 * the context transform. Returns the CSS-pixels-per-world-unit factor, which
 * is what pointer coordinates have to be divided by.
 *
 * Shared by the play surface and the title backdrop so both agree on what one
 * world unit is on screen.
 */
export function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): number {
  // Measure the padded content box, not the window: `body` is inset by the
  // safe-area env() values, so sizing from innerWidth/innerHeight overflows an
  // `overflow: hidden` body and clips the canvas at both ends.
  const style = getComputedStyle(document.body);
  const pad = (v: string): number => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  const availW = window.innerWidth - pad(style.paddingLeft) - pad(style.paddingRight);
  const availH = window.innerHeight - pad(style.paddingTop) - pad(style.paddingBottom);

  setViewSize(computeViewSize(availW, availH));

  // Fill the available space rather than snapping to whole-number scales: on
  // most phone viewports an integer-only scale leaves a third of the screen as
  // dead black bars.
  const scale = Math.min(availW / VIEW.w, availH / VIEW.h);

  // Everything the renderer draws is vector, so there is no reason to
  // rasterise into a tiny buffer and stretch it — that was the blurriness.
  const dpr = window.devicePixelRatio || 1;
  const cssW = VIEW.w * scale;
  const cssH = VIEW.h * scale;
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  ctx.setTransform(canvas.width / VIEW.w, 0, 0, canvas.height / VIEW.h, 0, 0);
  ctx.imageSmoothingEnabled = true;
  return scale;
}
