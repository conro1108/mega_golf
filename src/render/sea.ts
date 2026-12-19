import { box, ink, line, oval, pine, poly, random, rock, round, type Ctx } from "./pixel";
import type { View } from "./view";

const times = [
  ["#3999f5", "#70d5ff", "#fff7c3", "#4ccedc", "#119fd5", "#0863ad", "#fffef0", "#d1eeff", "#9bd3f6"],
  ["#576ad6", "#f99b95", "#ffde89", "#f59b85", "#766dc1", "#264a91", "#fff0ad", "#ffb6a3", "#df88a1"],
  ["#2b255c", "#725ab4", "#f3a1b2", "#926db9", "#465eae", "#152e68", "#ffd2b0", "#d396bc", "#a079be"],
];

function cloud(c: Ctx, x: number, y: number, s: number, palette: string[], seed: number) {
  const rng = random(seed);
  const puffs = Array.from({ length: 14 }, (_, i) => {
    const f = (i - 6) / 7;
    const r = (0.12 + rng() * 0.3) * (1 - Math.abs(f) * 0.7);
    return { x: x + f * s, y: y - s * r * 0.5, r: r * s };
  });
  for (let j = 2; j >= 0; j--) {
    for (const p of puffs) {
      const r = p.r * (0.85 + j * 0.06);
      const cx = p.x - j,
        cy = p.y - (2 - j) * s * 0.035;
      for (let i = 0; i <= r; i++) {
        const w = r * Math.sqrt(1 - (i / r) ** 2);
        box(c, palette[6 + j], cx - w, cy - i, w * 2, Math.max(1, round(y - cy - (2 - j) * s * 0.066) + 1));
      }
    }
    box(c, palette[6 + j], x - s * 0.8, y - (2 - j) * s * 0.066, s * 1.7, 2);
  }
  for (let i = 0; i < 9; i++)
    box(
      c,
      palette[6 + Math.floor(rng() * 3)],
      x + s * (rng() * 2 - 1),
      y + 2 + rng() * 4,
      s * rng() * 0.33 + 2,
    );
}

function beacon(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(round(x), round(y));
  const rect = (col: string, x: number, y: number, w: number, h: number) =>
    box(c, col, x * s, y * s, w * s, Math.max(1, h * s));
  const red = "#ee4941",
    shade = "#9f3541",
    lit = "#fffada",
    cool = "#a0c5d4";
  for (let j = 0; j < 30 * s; j++) {
    const width = round(6 * s - j * 0.105);
    const stripe = (j / s > 7 && j / s < 13) || (j / s > 21 && j / s < 27);
    box(c, ink, -width - 1, -j, 2 * width + 3);
    box(c, stripe ? shade : cool, -width, -j, width * 2 + 1);
    box(c, stripe ? red : lit, -width, -j, round(width * 1.35) + 1);
  }
  rect(ink, -6, -31, 13, 2);
  rect(ink, -4, -38, 9, 7);
  rect("#ffd44a", -3, -37, 7, 5);
  rect("#fffde6", -2, -37, 3, 5);
  rect(ink, 2, -37, 1, 5);
  rect(ink, -6, -38, 13, 1);
  for (let j = 0; j < 5 * s; j++) {
    const d = round(5 * s - j);
    box(c, ink, -d - 1, -round(38 * s) - j, d * 2 + 3);
    box(c, red, -d, -round(38 * s) - j, d * 2 + 1);
  }
  rect(ink, 0, -46, 1, 4);
  rect(ink, -2, -6, 4, 7);
  rect(ink, -1, -19, 2, 4);
  rect(lit, 6, -7, 11, 8);
  rect(cool, 14, -7, 4, 8);
  rect(ink, 9, -4, 2, 4);
  rect(red, 5, -10, 12, 3);
  rect(shade, 4, -8, 15, 2);
  c.restore();
}

function headland(c: Ctx, v: View, left: boolean) {
  const y = v.horizon + (left ? 11 : 5);
  const w = v.w * (v.portrait ? 0.31 : left ? 0.206 : 0.156);
  const s = Math.min(w / 94, v.h / 336);
  const rng = random(left ? 123 : 321);
  c.save();
  if (!left) {
    c.translate(v.w, 0);
    c.scale(-1, 1);
  }
  box(c, "#a4eeeb", 0, y, w + 6, 2);
  box(c, "#3da4bb", 0, y + 2, w * 0.88, 2);
  for (let i = 0; i < w; i++) {
    const t = i / w;
    const h = round(s * (8 + 7 * Math.sin(t * 4) + 4 * Math.cos(t * 10)) * (1 - t ** 4) + rng() * 2);
    const rock = ["#46697a", "#575f72", "#89797a", "#a78676", "#635c69"][
      Math.floor(3 + Math.sin(i * 0.51) + Math.cos(i * 0.27))
    ];
    box(c, rock ?? "#726773", i, y - h, 1, h);
    box(c, "#3b546f", i, y - 3, 1, 3);
    box(c, "#237154", i, y - h - 2, 1, 4);
    box(c, "#7abd42", i, y - h - 3, 1, 2);
    if (i % 3 === 0 && t < 0.84 && (!left || t < 0.27 || t > 0.53)) {
      const a = (rng() * 0.5 + 0.53) * (left ? (t < 0.27 ? 26 : 14) : 25) * (1 - 0.5 * t) * s;
      poly(c, "#20635b", [
        [i - a * 0.28, y - h - 2],
        [i, y - h - a],
        [i + a * 0.28, y - h - 2],
      ]);
      line(c, "#38875b", i - a * 0.26, y - h - 2, i, y - h - a);
    }
  }
  if (left) beacon(c, w * 0.39, y - 13 * s, s);
  for (let i = 0; i < 7; i++) box(c, "#b4f3e9", rng() * w, y + rng() * 7, 3 + rng() * 10);
  c.restore();
}

export function drawSea(c: Ctx, v: View, index: number) {
  const { w, h, horizon: y } = v;
  const rng = random(87 + index);
  const tone = index < 4 ? 0 : index < 8 ? 1 : 2;
  const colors = times[tone];
  const gradient = (a: number, b: number, offset: number) => {
    const g = c.createLinearGradient(0, a, 0, b);
    for (let i = 0; i < 3; i++) g.addColorStop([0, 0.59, 1][i], colors[offset + i]);
    c.fillStyle = g;
    c.fillRect(0, a, w, b - a);
  };
  gradient(0, y, 0);
  gradient(y, h, 3);
  if (tone === 2) for (let i = 0; i < 85; i++) box(c, "#ffe5ca", rng() * w, rng() * y * 0.79);
  const sunX = round(w * (tone ? 0.32 : 0.69));
  const sunY = round(y * (v.portrait ? 0.77 : tone ? 0.77 : 0.68));
  const sunR = round(y * 0.115);
  for (let i = 3; i >= 0; i--) {
    oval(c, i ? "#fff9b422" : "#fffbd5", sunX, sunY, sunR + i * 4);
  }
  cloud(c, w * 0.05, y * 0.77, w * 0.145, colors, 25);
  cloud(c, w * 0.313, y * 0.66, w * 0.105, colors, 181);
  cloud(c, w * 0.53, y * 0.88, w * 0.087, colors, 266);
  cloud(c, w * 0.906, y * 0.759, w * 0.172, colors, 23);
  for (let i = 0; i < 19; i++) box(c, colors[7], rng() * w, y * (0.6 + rng() * 0.34), 3 + rng() * 16);
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < w; x++) {
      const f = x / w;
      const height = Math.max(
        0,
        round(
          (Math.sin(f * 16 + layer * 3 + index) +
            Math.sin(f * 44 + layer * 2) * 0.45 +
            1.13 +
            Math.cos(f * 86) * 0.2) *
            y *
            0.078 -
            layer * 7 +
            rng() * 1.5,
        ),
      );
      box(c, layer ? "#488bab" : "#77b9d2", x, y - height, 1, height);
    }
  }
  for (let i = 0; i < w * (h - y) * 0.005; i++) {
    const f = rng(),
      x = rng() * w;
    const yy = y + f * (h - y);
    const wide = round(2 + rng() * (5 + f * 14));
    const col = rng() < 0.5 ? "#0c5caa35" : "#82ffff53";
    box(c, col, x, yy, wide, f > 0.45 ? 2 : 1);
    if (i % 3 === 0) box(c, col, x + wide * 0.5, yy + 2, wide * 0.6);
  }
  for (let i = 0; i < 125; i++) {
    const f = rng() ** 2;
    box(c, "#fff9b479", sunX + (rng() - 0.5) * (16 + f * 70), y + f * y, 1 + rng() * 7);
  }
  headland(c, v, true);
  headland(c, v, false);
  // Foreground outcrops frame the open water.
  const b = Math.min(w / 530, h / 336);
  for (const side of [0, 1]) {
    c.save();
    if (side) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    const base = h * (side ? 0.87 : 0.78);
    for (let i = 0; i < 4; i++) rock(c, b * (12 + i * 8), base + b * (4 * i), b * (12 - i * 2));
    if (!v.portrait) {
      rock(c, 0, base, 25 * b);
      pine(c, 4 * b, base - 17 * b, b * (side ? 58 : 47), 4);
      pine(c, 17 * b, base - 10 * b, 32 * b, 8);
    }
    c.restore();
  }
  rock(c, w * 0.91, h * 0.64, b * 8);
  rock(c, w * 0.935, h * 0.652, b * 4);
  rock(c, w * 0.085, h * 0.53, b * 6);
}

export function seaMotion(c: Ctx, v: View, time: number) {
  const { w, h, horizon } = v;
  const rng = random(319);
  for (let i = 0; i < 280; i++) {
    const wave = Math.sin(time * 2 + i * 26);
    const x = rng() * w + wave * 2;
    const y = horizon + 12 + rng() * (h - horizon);
    if (wave < 0.3) continue;
    const len = rng() * 7 + 1;
    box(c, "#aff9f8", x, y, len * wave);
    if (wave > 0.94 && i % 3 === 0) {
      box(c, "#fffef3", x, y - 2, 1, 5);
      box(c, "#fffef3", x - 2, y, 5);
    }
  }
  // A tiny sloop on the far side of the green.
  const x = round(w * (v.portrait ? 0.81 : 0.355) + Math.sin(time * 0.05) * w * 0.035);
  const y = round(horizon + 17 + Math.sin(time * 2));
  box(c, "#dcfffe", x - 11, y + 1, 23);
  box(c, "#474363", x - 7, y - 2, 15, 3);
  box(c, "#9b443b", x - 9, y - 3, 19, 2);
  box(c, ink, x, y - 20, 1, 17);
  poly(c, "#fffde7", [
    [x - 8, y - 5],
    [x - 1, y - 18],
    [x - 1, y - 5],
  ]);
  poly(c, "#fffce4", [
    [x + 2, y - 18],
    [x + 8, y - 5],
    [x + 2, y - 6],
  ]);
  box(c, "#ef4145", x + 1, y - 20, 4, 2);
  for (let i = 0; i < 4; i++) {
    const bx = round(w * (0.425 + 0.026 * i) + Math.sin(time * 0.16) * 15);
    const by = round(
      horizon * ((v.portrait ? 0.72 : 0.56) + [0.02, 0.08, -0.026, 0.12][i]) + Math.cos(time * 0.65 + i) * 3,
    );
    const dy = -2 + round(Math.sin(time * 3 + i) * 0.85);
    for (const dir of [-1, 1]) {
      line(c, "#244666", bx, by, bx + dir * 2, by + dy);
      box(c, "#244666", bx + dir * 3, by + dy, 2);
    }
  }
}
