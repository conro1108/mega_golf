import type { Pt } from "../holes/shape";

export type Ctx = CanvasRenderingContext2D;
export const ink = "#112942";
export const round = Math.round;

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export function box(c: Ctx, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(round(x), round(y), round(w), round(h));
}

export function oval(c: Ctx, col: string, x: number, y: number, rx: number, ry = rx) {
  rx = Math.max(0.5, rx);
  ry = Math.max(0.5, ry);
  for (let j = -Math.floor(ry); j <= ry; j++) {
    const d = round(rx * Math.sqrt(1 - (j / (ry + 0.2)) ** 2));
    box(c, col, x - d, y + j, d * 2 + 1);
  }
}

export function line(c: Ctx, col: string, x: number, y: number, x2: number, y2: number, width = 1) {
  const n = Math.ceil(Math.max(Math.abs(x - x2), Math.abs(y - y2))) || 1;
  for (let i = 0; i <= n; i++) box(c, col, x + ((x2 - x) * i) / n, y + ((y2 - y) * i) / n, width, width);
}

/** Scan convert at pixel centres. No anti-aliased seams between cliff layers. */
export function spans(points: readonly Pt[], fill: (x: number, y: number, width: number) => void) {
  const rows = points.map((p) => p[1]);
  for (let y = Math.ceil(Math.min(...rows)); y < Math.max(...rows); y++) {
    const xs: number[] = [];
    let a = points[points.length - 1];
    for (const b of points) {
      if (a[1] > y !== b[1] > y) xs.push(round(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])));
      a = b;
    }
    xs.sort((l, r) => l - r);
    for (let i = 0; i + 1 < xs.length; i += 2) fill(xs[i], y, xs[i + 1] - xs[i] + 1);
  }
}

export function poly(c: Ctx, color: string, pts: readonly Pt[], dy = 0) {
  spans(pts, (x, y, w) => box(c, color, x, y + dy, w));
}

export function rock(c: Ctx, x: number, y: number, s: number) {
  oval(c, "#1083a8", x, y + 1, s * 1.6, s * 0.36);
  oval(c, "#aaf8ed", x, y, s * 1.43, s * 0.27);
  oval(c, "#235778", x, y - 1, s, s * 0.35);
  poly(c, "#384361", [
    [x - s, y],
    [x - s * 0.58, y - s * 0.72],
    [x + s * 0.23, y - s],
    [x + s * 0.91, y - s * 0.6],
    [x + s, y],
  ]);
  poly(c, "#686580", [
    [x - s, y - 1],
    [x - s * 0.5, y - s * 0.74],
    [x + s * 0.23, y - s],
    [x + s * 0.1, y - 1],
  ]);
  line(c, "#c0a5a0", x - s * 0.5, y - s * 0.74, x + s * 0.21, y - s);
  box(c, "#eefdeb", x - s - 2, y + 1, s * 0.8);
}

export function pine(c: Ctx, x: number, y: number, s: number, seed: number) {
  const rng = random(seed);
  const trunk = Math.ceil(s * 0.043);
  box(c, "#352b3e", x - trunk, y - s * 0.36, trunk * 2 + 1, s * 0.37);
  box(c, "#a65b3f", x - trunk + 1, y - s * 0.28, trunk, s * 0.27);
  for (let tier = 3; tier >= 0; tier--) {
    const base = y - s * (0.16 + (3 - tier) * 0.185);
    const h = s * (0.315 + tier * 0.031),
      w = s * (0.097 + tier * 0.047);
    const colors = ["#0d3642", "#115442", "#147047", "#24964a", "#54b944", "#97d23e"];
    for (let j = 0; j <= h; j++) {
      const f = j / h,
        r = round(f * w * (0.75 + f * 0.25) + rng() * 1.3);
      const yy = round(base - h) + j;
      box(c, colors[0], x - r - 1, yy, 2 * r + 3, 2);
      if (j > 1 && f < 0.96) {
        box(c, colors[1], x - r, yy, 2 * r + 1);
        box(c, colors[2], x - r, yy, Math.ceil(r * 1.35 + rng() * 2));
        if (f < 0.8) box(c, colors[3], x - r, yy, round(r * 0.91 + rng() * 2));
        if (f < 0.71) box(c, colors[4], x - r, yy, round(r * 0.53 + rng() * 1.5));
        if (f < 0.62 && rng() > 0.43) box(c, colors[5], x - r, yy, 2);
      }
      if (f > 0.56 && rng() < 0.48) {
        const xx = x + round((rng() * 2 - 1) * r);
        box(c, colors[xx < x ? 3 : 2], xx, yy, 2, 2);
      }
    }
  }
}

export function bush(c: Ctx, x: number, y: number, s: number, seed: number) {
  const rng = random(seed);
  oval(c, "#145445", x, y, s, s * 0.4);
  for (let i = 0; i < 7; i++) {
    const dx = s * (rng() * 1.6 - 0.8),
      dy = -rng() * s * 0.5;
    const r = s * (rng() * 0.2 + 0.26);
    oval(c, "#105844", x + dx, y + dy, r + 1, r + 1);
    oval(c, "#208646", x + dx, y + dy, r);
    oval(c, "#60b82e", x + dx - 1, y + dy - r * 0.34, r * 0.7, r * 0.55);
    box(c, "#b0db36", x + dx - r * 0.5, y + dy - r * 0.77, 2);
  }
}
