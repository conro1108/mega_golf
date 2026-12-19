import { BALL_RADIUS, BOOST_RADIUS, CUP_RADIUS, PORTAL_RADIUS, type Game } from "../engine/game";
import type { Vector } from "../engine/units";
import { box, ink, line, oval, poly, round, type Ctx } from "./pixel";
import { drawIsland } from "./island";
import { drawSea, seaMotion } from "./sea";
import type { View } from "./view";

export function holedBallSprite(game: Game, cx: number, cy: number, t: number) {
  const p = game.ball.position;
  return {
    x: cx + (p.x - cx) * (1 - t) ** 4,
    y: cy + (p.y - cy) * (1 - t) ** 4,
    r: BALL_RADIUS * (1 - t * t),
  };
}

function flag(c: Ctx, v: View, time: number) {
  const [x, y] = v.project(v.hole.cup).map(round);
  const r = Math.max(5, round(v.size * CUP_RADIUS));
  const h = Math.max(32, round(83 * v.size));
  const w = round(h * 0.61);
  const wave = Math.round(Math.sin(time * 4) * 1.5);
  // Shadow, lip and cup
  line(c, "#5aab33", x, y, x + h * 0.48, y + h * 0.14, 2);
  oval(c, "#c5f05b", x, y + 1, r + 2, r * 0.51 + 1);
  oval(c, "#377333", x, y, r + 1, r * 0.51 + 1);
  oval(c, "#fffbc9", x, y, r, r * 0.51);
  oval(c, "#102539", x, y, r - 1, r * 0.49 - 1);
  box(c, ink, x - 1, y - h, 4, h);
  for (let i = 0; i < h - 2; i++)
    box(c, Math.floor(i / (h * 0.145)) % 2 ? "#fcf7d8" : "#f84f3d", x, y - h + i, 2);
  const top = y - h + 2;
  for (let i = 0; i < w; i++) {
    const t = i / w;
    const dy = wave * Math.sin(t * 5) + t * wave;
    const a = round(top + t * h * 0.145 + dy),
      b = round(top + h * 0.33 - t * h * 0.185 + dy);
    box(c, "#591f35", x + 2 + i, a - 1, 1, b - a + 3);
    if (b > a) box(c, t < 0.18 ? "#ff6554" : "#ff3835", x + 2 + i, a, 1, b - a);
    if (b > a + 3) box(c, "#d92537", x + 2 + i, b - 2, 1, 2);
    if (b > a + 5) box(c, "#ff9071", x + 2 + i, a);
  }
  oval(c, ink, x, y - h, 2);
  oval(c, "#ffcc3e", x, y - h, 1);
}

function ball(c: Ctx, x: number, y: number, r: number, ready: boolean, time: number) {
  x = round(x);
  y = round(y);
  if (r <= 0) return;
  if (ready) {
    const radius = round(r * 2.58 + Math.sin(time * 3));
    for (let i = 0; i < 64; i++) {
      if (i % 16 < 6) continue;
      const t = (i * Math.PI) / 32 + time * 0.6;
      box(c, "#fffde8", x + Math.cos(t) * radius, y + Math.sin(t) * radius * 0.72, 1.6, 1.6);
    }
  }
  oval(c, "#498f35", x + r * 0.4, y + r * 0.42, r * 1.14, r * 0.61);
  oval(c, "#28603c", x, y + r * 0.34, r, r * 0.43);
  y -= round(r * 0.37);
  oval(c, ink, x, y, r + 1);
  oval(c, "#7c92b6", x, y, r);
  oval(c, "#d4e9f6", x - r * 0.11, y - r * 0.18, r * 0.9);
  oval(c, "#fff", x - r * 0.2, y - r * 0.28, r * 0.71);
  if (r >= 5) {
    box(c, "#acc2dc", x + r * 0.5, y, 1, 2);
    box(c, "#acc2dc", x, y + r * 0.51, 2);
    box(c, "#c4d9ef", x - r * 0.47, y + r * 0.25, 1);
  }
}

function rings(c: Ctx, v: View, g: Game, time: number) {
  for (const pt of g.hole.portals ?? []) {
    const [x, y] = v.project(pt);
    const r = Math.max(6, PORTAL_RADIUS * v.size);
    oval(c, "#412264", x, y, r + 2);
    oval(c, "#f977fd", x, y, r);
    oval(c, "#7543c1", x, y, r * 0.76);
    oval(c, "#241744", x, y, r * 0.49);
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + (Math.PI * i) / 2;
      box(c, "#fff", x + Math.cos(a) * r, y + Math.sin(a) * r, 2, 2);
    }
  }
  for (const { center, angle } of g.hole.boosts ?? []) {
    const [x, y] = v.project(center);
    const r = Math.max(6, BOOST_RADIUS * v.size);
    oval(c, "#974533", x, y, r + 1);
    oval(c, "#ffb423", x, y, r);
    const a = angle - (v.portrait ? Math.PI / 2 : 0);
    for (const step of [-0.35, 0.18]) {
      const px = x + Math.cos(a) * r * step,
        py = y + Math.sin(a) * r * step;
      for (const d of [-1, 1]) {
        line(
          c,
          "#fffbc0",
          px + Math.cos(a) * r * 0.36,
          py + Math.sin(a) * r * 0.36,
          px - d * Math.sin(a) * r * 0.48,
          py + d * Math.cos(a) * r * 0.48,
          2,
        );
      }
    }
  }
  g.hole.checkpoints?.forEach(({ x, y, radius }, i) => {
    const [px, py] = v.project([x, y]);
    const color = g.checkpointsHit[i] ? "#fff" : "#ffcb35";
    for (let j = 0; j < 14; j++)
      box(
        c,
        color,
        px + Math.sin(j * 0.449) * radius * v.size,
        py + Math.cos(j * 0.449) * radius * v.size,
        2,
        2,
      );
    line(c, ink, px - 3, py + 3, px - 3, py - 6);
    poly(c, color, [
      [px - 2, py - 6],
      [px + 4, py - 4],
      [px - 2, py - 2],
    ]);
  });
}

export type Trail = (Vector | null)[];
export interface Frame {
  time: number;
  sink: number;
  ghost?: Vector;
  trail: Trail;
  aim: Trail;
  effect?: { point: Vector; age: number; color: string };
}

function layer(v: View, paint: (c: Ctx) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = v.w;
  canvas.height = v.h;
  paint(canvas.getContext("2d")!);
  return canvas;
}

export function scene(v: View, index: number) {
  const sea = layer(v, (c) => drawSea(c, v, index));
  const island = layer(v, (c) => drawIsland(c, v, index));
  return (c: Ctx, g: Game, f: Frame) => {
    c.drawImage(sea, 0, 0);
    seaMotion(c, v, f.time);
    c.drawImage(island, 0, 0);
    rings(c, v, g, f.time);
    flag(c, v, f.time);
    if (f.ghost) {
      const [x, y] = v.project([f.ghost.x, f.ghost.y]);
      c.globalAlpha = 0.45;
      ball(c, x, y, Math.max(4, BALL_RADIUS * v.size), false, 0);
      c.globalAlpha = 1;
    }
    f.trail.forEach((p, i) => {
      if (!p) return;
      const [x, y] = v.project([p.x, p.y]);
      oval(c, "#ffffff80", x, y, (2 * i) / f.trail.length);
    });
    for (const p of f.aim) {
      if (!p) continue;
      const [x, y] = v.project([p.x, p.y]);
      oval(c, "#397941", x, y + 1, 1.7);
      oval(c, "#fffde3", x, y, 1.5);
    }
    const end = f.aim.at(-1);
    if (end) {
      const [x, y] = v.project([end.x, end.y]);
      oval(c, ink, x, y, 4);
      oval(c, "#ffd43c", x, y, 3);
    }
    const p = holedBallSprite(g, ...g.hole.cup, f.sink);
    const [x, y] = v.project([p.x, p.y]);
    ball(c, x, y, p.r * Math.max(v.size, 0.55), g.state === "resting" && !f.aim.length, f.time);
    if (f.effect) {
      const { point, age, color } = f.effect;
      const [x, y] = v.project([point.x, point.y]);
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const dist = age * (45 + (i % 3) * 25);
        box(
          c,
          i % 3 ? color : "#fff",
          x + Math.cos(a) * dist,
          y + Math.sin(a) * dist - 18 * age + 75 * age * age,
          2,
          2,
        );
      }
    }
  };
}
