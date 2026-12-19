import type { Pt } from "../holes/shape";
import { box, bush, ink, line, oval, pine, poly, random, rock, round, spans, type Ctx } from "./pixel";
import type { View } from "./view";

export const WATER = "rgb(48, 98, 172)";

// Two passes of a chamfer distance transform give a band of turf following
// every bend of the playable edge, including deep concave bays.
function lawn(w: number, h: number, coast: readonly Pt[]) {
  const field = new Float32Array(w * h);
  spans(coast, (x, y, n) => field.fill(1000, y * w + x, y * w + x + n));
  for (const dir of [1, -1]) {
    for (let i = dir === 1 ? 0 : field.length - 1; i >= 0 && i < field.length; i += dir) {
      if (field[i])
        field[i] = Math.min(
          field[i],
          field[i - dir] + 1,
          field[i - dir * w] + 1,
          field[i - dir * w - 1] + 1.414,
          field[i - dir * w + 1] + 1.414,
        );
    }
  }
  return field;
}

function cliffs(c: Ctx, v: View, coast: Pt[]) {
  const { w, h } = v;
  const rng = random(273);
  const depth = round(Math.min(h * 0.077, w * 0.071));
  const bottom = new Int32Array(w);
  spans(coast, (x, y, n) => bottom.fill(y, x, x + n));
  for (let i = 0; i < w; i++) {
    if (!bottom[i]) continue;
    const y = bottom[i] + depth;
    const size = 11 + Math.sin(i * 0.15) * 4;
    oval(c, "#087aa2", i, y + 5, size, 6);
    oval(c, "#19bdd1", i, y + 3, size - 2, 6);
  }
  for (let i = 0; i < w; i++) {
    if (!bottom[i]) continue;
    const y = bottom[i] + depth;
    oval(c, "#80f5ed", i, y, 4, 5 + rng() * 2);
    if (rng() < 0.3) box(c, "#e2ffff", i, y + 5 + rng() * 5, 2 + rng() * 5);
  }
  poly(c, ink, coast, depth + 1);
  let variation = 0;
  for (let i = 0; i < w; i++) {
    if (!bottom[i]) continue;
    const top = bottom[i] - 2;
    const tilt = (bottom[Math.min(i + 3, w - 1)] - bottom[Math.max(0, i - 3)]) / 6;
    const grain = Math.sin(i * 0.42) + Math.sin(i * 0.15) + Math.cos(i * 0.87) * 0.56;
    if (rng() < 0.2) variation = rng() * 0.92;
    const base = depth + round(variation * 3 + Math.sin(i * 0.33));
    const shades = ["#262c4b", "#453451", "#703e48", "#985344", "#be6c47", "#e19352", "#fbb963"];
    const light = Math.max(1, Math.min(6, round(4 + grain * 0.72 + tilt + variation)));
    box(c, ink, i, top, 1, base + 1);
    box(c, shades[light - 1], i, top, 1, base - 2);
    box(c, shades[light], i, top, 1, base * (0.71 + grain * 0.08));
    box(c, shades[Math.max(0, light - 2)], i, top + base * 0.8, 1, base * 0.11);
    if (rng() > 0.64) box(c, "#faba675e", i, top + base * 0.5, 2, 1);
    box(c, "#673946", i, top, 1, depth * 0.38 + rng() * 3);
    box(c, "#113838", i, top, 1, depth * 0.29 + rng() * 3);
    box(c, "#116041", i, top, 1, depth * 0.21 + rng() * 3);
    box(c, "#259047", i, top, 1, depth * 0.13 + rng() * 2);
    if (rng() < 0.14) box(c, "#8dd037", i, top, 1, depth * 0.22 + rng() * 2);
  }
  for (let i = 0; i < 12; i++) {
    const x = round(w * (0.09 + rng() * 0.82));
    if (!bottom[x]) continue;
    const y = bottom[x] + depth;
    const size = 2 + rng() * depth * 0.24;
    rock(c, x, y + 3, size);
    if (i % 2 === 0) rock(c, x + size + 1, y + 4, size * 0.6);
  }
}

function turf(c: Ctx, v: View, coast: Pt[]) {
  const { w, h, sx, sy } = v;
  const rng = random(4001);
  const field = lawn(w, h, coast);
  const fringe = Math.max(5, round(23 * v.size));
  const colors = ["#95d944", "#8bd33f", "#82cc3b"];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = field[x + y * w];
      if (!d) continue;
      const stripe = (Math.floor(x / (sx * 38)) & 1) + (Math.floor(y / (sy * 38)) & 1);
      const r = rng();
      const col =
        d < 1.4
          ? "#114938"
          : d < 2.6
            ? "#52ad35"
            : d < fringe * 0.67
              ? r < 0.1
                ? "#3eac39"
                : "#259949"
              : d < fringe * 0.84
                ? "#44ad37"
                : d < fringe
                  ? "#65be31"
                  : d < fringe + 1
                    ? "#b4e74a"
                    : colors[stripe];
      box(c, col, x, y);
      if (d > fringe + 3 && r < 0.009) box(c, r < 0.004 ? "#b8ee58" : "#71bc38", x, y, 2);
      if (d > 3 && d < fringe * 0.76 && r < 0.065) {
        box(c, "#176a3d", x - 1, y, 3);
        box(c, "#83d639", x, y - 2, 1, 2);
        box(c, "#61c338", x - 1, y - 1);
      }
    }
}

function plants(c: Ctx, v: View, index: number) {
  const rng = random(875 + index);
  const scale = Math.min(1.2, Math.max(0.56, v.size / 0.6));
  const coast = v.hole.coast!.map(v.project);
  const field = lawn(v.w, v.h, coast);
  const rim = (x: number, y: number) => field[round(x) + round(y) * v.w];
  for (let i = 0; i < coast.length; i++) {
    const [x, y] = coast[i];
    for (let k = 0; k < 9; k++) {
      const px = x + rng() * 18 - 9,
        py = y + rng() * 14 - 7;
      if (rim(px, py) < 2 || rim(px, py) > Math.max(5, 15 * v.size)) continue;
      const col = ["#ffe432", "#fffbd9", "#ff8a52"][i % 3];
      if (rng() < 0.33) {
        box(c, "#1b6240", px, py, 1, 3);
        box(c, col, px - 1, py, 3);
        box(c, col, px, py - 1, 1, 3);
        box(c, "#fca722", px, py);
      } else if (rng() < 0.15) bush(c, px, py, 3 + rng() * 3, i * 15 + k);
    }
  }
  // Groups are placed along the back contour so they never hide a shot.
  const anchors = v.portrait ? [0.17, 0.74] : [0.07, 0.18, 0.63, 0.935];
  for (const f of anchors) {
    const main = round(v.w / 2 + (f - 0.5) * v.sx * (v.portrait ? v.hole.height : v.hole.width));
    const group = main < v.w / 2 ? [-1, 1, 0] : [1, -1, 0];
    for (const dir of group) {
      const x = round(main + dir * 14 * scale);
      let y = 0;
      while (y < v.h && rim(x, y) < 3) y++;
      if (y === v.h) continue;
      const s = (dir ? 22 + rng() * 10 : 39 + rng() * 14) * scale;
      if (f === 0.63 && index === 0) {
        bush(c, x, y, 7 * scale, x);
        continue;
      }
      oval(c, "#16763e", x + 3, y + 1, s * 0.23, s * 0.068);
      pine(c, x, y + 1, s, x);
      bush(c, x - 5 * scale, y + 1, 5 * scale, x);
    }
  }
}

export function drawFeatures(c: Ctx, v: View) {
  const rng = random(485);
  for (const z of [...(v.hole.zones ?? [])].reverse()) {
    const pts = z.points.map(v.project);
    const sand = z.floor === "sand",
      ice = z.floor === "ice";
    const band = lawn(v.w, v.h, pts);
    poly(c, "#c1ec5e", pts, 1);
    spans(pts, (x, y, w) => {
      for (let i = x; i < x + w; i++) {
        const d = band[i + y * v.w];
        const r = rng();
        const shade = band[i + (y - 1) * v.w] < d;
        const sandColor =
          d < 1.6
            ? shade
              ? "#94602e"
              : "#f2c355"
            : d < 3.5 && shade
              ? "#e4a347"
              : r < 0.04
                ? "#f0bd62"
                : r > 0.974
                  ? "#fff0ad"
                  : "#ffdc82";
        const iceColor = d < 2 ? "#3da3cb" : (i + y * 1.3) % 38 < 6 || r < 0.018 ? "#d3faff" : "#8ee4f9";
        box(c, sand ? sandColor : ice ? iceColor : r < 0.07 ? "#287733" : "#53a438", i, y);
      }
    });
  }
  for (const pond of v.hole.hazards ?? []) {
    const pts = pond.points.map(v.project);
    const band = lawn(v.w, v.h, pts);
    poly(c, "#d8ee67", pts, 1);
    spans(pts, (x, y, w) => {
      for (let i = x; i < x + w; i++) {
        const d = band[i + y * v.w];
        box(c, d < 1.3 ? "#1d6c54" : d < 3 ? "#59e5e6" : d < 5 ? "#1ac2e1" : d < 7 ? "#0d9cda" : WATER, i, y);
      }
      if (w > 7 && rng() < 0.52) box(c, "#bafcfc", x + 2 + rng() * (w - 6), y, 3);
    });
  }
  for (const t of v.hole.terrain) {
    const pts = t.points.map(v.project);
    const rubber = t.material === "rubber";
    poly(c, "#3c923b", pts, 3);
    poly(c, ink, pts, 1);
    poly(c, rubber ? "#a42f50" : "#7a4136", pts, -1);
    poly(c, ink, pts, -4);
    poly(c, rubber ? "#ff4944" : "#ee9a4c", pts, -5);
    if (!rubber)
      spans(pts, (x, y, w) => {
        const horizontal = w > 30;
        for (let i = x; i < x + w; i++) {
          const mark = (horizontal ? i : y) % 12;
          if (mark === 0) box(c, "#b66632", i, y - 5);
          else if (mark === 1) box(c, "#ffc674", i, y - 5);
          else if (rng() < 0.04) box(c, "#d9813d", i, y - 5);
        }
      });
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i],
        [xx, yy] = pts[(i + 1) % pts.length];
      line(c, rubber ? "#ffeca0" : "#ffce72", x, y - 5, xx, yy - 5);
      if (!rubber && i % 2 === 0) box(c, "#764335", x, y - 5, 2, 2);
    }
    if (rubber) {
      const [x, y] = pts[0],
        [a, b] = pts[pts.length / 2];
      const radius = Math.hypot(x - a, y - b) * 0.29;
      oval(c, "#bb2e41", (x + a) / 2, (y + b) / 2 - 5, radius);
      oval(c, "#fff9de", (x + a) / 2, (y + b) / 2 - 5, radius * 0.7);
    }
  }
}

export function drawIsland(c: Ctx, v: View, index: number) {
  const coast = v.hole.coast!.map(v.project);
  cliffs(c, v, coast);
  turf(c, v, coast);
  drawFeatures(c, v);
  plants(c, v, index);
}
