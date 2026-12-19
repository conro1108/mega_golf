/**
 * The PWA install icon, drawn as pixel art in code.
 *
 * The icon is a 32x32 grid scaled up with nearest-neighbour, so every square on
 * the home screen is an exact multiple of a source pixel and the art stays
 * crisp instead of turning into a resampled smudge. Colours come from the same
 * coastal palette the holes render with (see src/render/draw.ts).
 *
 *   node tools/make-icons.mjs
 */
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const N = 32; // source grid

const C = {
  sky: ["#2171ce", "#3286e1", "#3999f5", "#41adf9", "#50c2ff", "#70d5ff", "#95e2fa", "#bcf3ee"],
  star: "#e8e4f0",
  grassLit: "#bae848",
  grass: "#8bd33f",
  grassDim: "#269948",
  grassDeep: "#106041",
  shadow: "#2b4733",
  white: "#ffffff",
  dimple: "#ece8f6",
  ballShade: "#d7d1e6",
  ballDeep: "#b6accf",
  ink: "#0b203c",
  blush: "#f08ba9",
  flag: "#ff3835",
  flagDim: "#d92537",
  pole: "#e8e4f0",
  poleDim: "#9d94b8",
};

// ---------------------------------------------------------------- pixel grid

const grid = Array.from({ length: N }, () => Array(N).fill(C.sky[0]));

const px = (x, y, c) => {
  if (x >= 0 && x < N && y >= 0 && y < N) grid[y][x] = c;
};
const rect = (x, y, w, h, c) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c);
};
const row = (y, c) => rect(0, y, N, 1, c);
const disc = (cx, cy, r, c) => {
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) px(x, y, c);
    }
  }
};

// Sky. Straight colour bands read as stripes at icon size, so the sky ramp is
// dithered between stops the way the art it is imitating would be.
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const HORIZON = 23;
for (let y = 0; y < HORIZON; y++) {
  const t = (y / (HORIZON - 1)) * (C.sky.length - 1);
  const i = Math.min(C.sky.length - 2, Math.floor(t));
  const f = t - i;
  // Only the rows straddling two stops get dithered; a checkerboard held all
  // the way across a band reads as noise rather than as a gradient.
  for (let x = 0; x < N; x++) {
    const mix = f < 0.34 ? 0 : f > 0.66 ? 1 : (BAYER[y % 4][x % 4] + 0.5) / 16 < 0.5 ? 0 : 1;
    px(x, y, C.sky[i + mix]);
  }
}

// A few highlights, kept clear of the flag and the ball.
for (const [x, y] of [
  [3, 5],
  [9, 2],
  [22, 4],
  [29, 13],
]) {
  px(x, y, C.star);
}

// Ground: a lit top surface, then the earth under it going dark.
row(HORIZON, C.grassLit);
for (let y = 24; y < 27; y++) row(y, C.grass);
for (let y = 27; y < 30; y++) row(y, C.grassDim);
for (let y = 30; y < 32; y++) row(y, C.grassDeep);

// Cast shadow, laid down before the ball so the ball sits on top of it.
rect(7, HORIZON, 13, 1, C.shadow);
px(6, HORIZON, C.grass);
px(20, HORIZON, C.grass);

// The cup, and the pin standing in it.
rect(24, HORIZON, 5, 1, C.grassDim);
rect(25, 24, 3, 1, C.ink);
rect(26, 8, 1, 16, C.pole);
for (let y = 21; y < 24; y++) px(26, y, C.poleDim);

// Pennant, flying right off the top of the pin.
for (const [x, y, w] of [
  [27, 8, 4],
  [27, 9, 4],
  [27, 10, 3],
  [27, 11, 1],
]) {
  rect(x, y, w, 1, C.flag);
}
px(30, 9, C.flagDim);
px(29, 10, C.flagDim);

// ------------------------------------------------------------------ the ball
const BX = 13.0;
const BY = 14.5;
const BR = 8.5;
disc(BX, BY, BR, C.white);

// Dimples first: a lattice across the whole ball, so it reads as a golf ball
// and not a marshmallow. The shading below overwrites the ones in shadow.
for (let y = 6; y <= 23; y++) {
  for (let x = 4; x <= 21; x++) {
    if (grid[y][x] !== C.white) continue;
    if (y % 3 !== 0 || (x + ((y / 3) % 2)) % 3 !== 0) continue;
    if (Math.hypot(x + 0.5 - BX, y + 0.5 - BY) > BR - 1.2) continue;
    if (x >= 8 && x <= 16 && y >= 12 && y <= 19) continue; // leave the face alone
    px(x, y, C.dimple);
  }
}

// Form: a shaded crescent down the lower right, brightest at the top left.
for (let y = 6; y <= 23; y++) {
  for (let x = 4; x <= 21; x++) {
    if (grid[y][x] !== C.white && grid[y][x] !== C.dimple) continue;
    const d = Math.hypot(x + 0.5 - BX, y + 0.5 - BY);
    const rim = (x + 0.5 - BX) * 0.6 + (y + 0.5 - BY) * 0.8;
    if (d > 5.6 && rim > 4.4) px(x, y, C.ballShade);
    if (d > 6.9 && rim > 6.4) px(x, y, C.ballDeep);
  }
}

// Face. Two chunky eyes, a small smile, and blush — the whole personality.
rect(10, 12, 2, 2, C.ink);
rect(15, 12, 2, 2, C.ink);
px(9, 17, C.blush);
px(17, 17, C.blush);
px(11, 16, C.ink);
rect(12, 17, 3, 1, C.ink);
px(15, 16, C.ink);

// ------------------------------------------------------------------- encoder

const rgba = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
  255,
];

const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return (buf) => {
    let c = -1;
    for (const b of buf) c = t[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
})();

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(CRC(body));
  return Buffer.concat([len, body, crc]);
};

/** Encode an RGBA pixel-getter as a PNG. */
const png = (size, at) => {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let p = 0;
  for (let y = 0; y < size; y++) {
    raw[p++] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = at(x, y);
      raw[p++] = r;
      raw[p++] = g;
      raw[p++] = b;
      raw[p++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

const cache = new Map();
const colourAt = (hex) => {
  if (!cache.has(hex)) cache.set(hex, rgba(hex));
  return cache.get(hex);
};

/**
 * Sample the grid at icon scale. `inset` shrinks the art towards the middle for
 * the maskable variant; pixels outside it clamp to the grid edge, which works
 * because the background is horizontal bands.
 */
const sampler = (size, inset = 0) => {
  const art = size * (1 - inset * 2);
  return (x, y) => {
    const gx = Math.min(N - 1, Math.max(0, Math.floor(((x - size * inset) / art) * N)));
    const gy = Math.min(N - 1, Math.max(0, Math.floor(((y - size * inset) / art) * N)));
    return colourAt(grid[gy][gx]);
  };
};

const write = (name, size, inset) => {
  writeFileSync(join(OUT, name), png(size, sampler(size, inset)));
  console.log(`${name}  ${size}x${size}${inset ? `  (inset ${inset * 100}%)` : ""}`);
};

write("icon-192.png", 192, 0);
write("icon-512.png", 512, 0);
write("apple-touch-icon.png", 180, 0);
write("icon-maskable-512.png", 512, 0.125);
