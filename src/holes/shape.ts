/**
 * Curve authoring for holes.
 *
 * Terrain is a polygon and Matter builds a body from its points, so a "curve"
 * here is a polyline dense enough to read as one — the engine never learns a
 * new primitive, and collision and materials are untouched.
 *
 * ## Why the sampling is coarse
 *
 * Vertices are spaced around a ball diameter apart rather than every pixel.
 * Denser than that and `Bodies.fromVertices` decomposes the silhouette into
 * far more parts than the shape needs, and the near-collinear ones are exactly
 * where a rolling ball catches. The renderer rounds corners at this scale
 * anyway (`traceShape`), so a ~14-unit chord draws as a genuine curve.
 */

export type Pt = readonly [number, number];

/** Default chord length between sampled vertices, in world units. */
export const SPACING = 14;

/**
 * Catmull-Rom through every control point, sampled into a polyline.
 *
 * The curve passes through the controls themselves, so authoring stays direct:
 * the points you write are points the ground goes through. Ends are clamped
 * (the first and last control are doubled) so an open curve starts and stops
 * exactly where it's told.
 *
 * A sharp direction change between controls can make the spline overshoot
 * slightly past them — spread controls out rather than fighting it.
 */
export function smooth(controls: readonly Pt[], spacing: number = SPACING, closed = false): Pt[] {
  if (controls.length < 3) return controls.map((p) => [p[0], p[1]] as Pt);

  const n = controls.length;
  const at = (i: number): Pt => {
    if (closed) return controls[((i % n) + n) % n];
    return controls[i < 0 ? 0 : i > n - 1 ? n - 1 : i];
  };

  const out: Pt[] = [];
  const last = closed ? n - 1 : n - 2;
  for (let i = 0; i <= last; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);

    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const chord = Math.sqrt(dx * dx + dy * dy);
    let steps = Math.round(chord / spacing);
    if (steps < 1) steps = 1;

    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  if (!closed) out.push([controls[n - 1][0], controls[n - 1][1]]);
  return out;
}

/**
 * One axis of a uniform Catmull-Rom at `t` in [0, 1].
 *
 * Written out as sums and products on purpose: `+ - *` and multiplication by
 * 0.5 are exact in IEEE-754, so two machines agree on the result bit for bit.
 */
function catmull(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
  );
}

/**
 * A curved wall of constant thickness: the spine, offset to both sides. This
 * is the top-down counterpart to `ridge` — a banked barrier you play angles
 * off, rather than one more axis-aligned box.
 *
 * Keep the curvature gentle relative to `halfWidth`; a hairpin makes the inner
 * offset cross itself, and a self-crossing collider behaves like a trap.
 */
export function thickCurve(controls: readonly Pt[], halfWidth: number, spacing: number = SPACING): Pt[] {
  const spine = smooth(controls, spacing);
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < spine.length; i++) {
    const a = spine[i === 0 ? 0 : i - 1];
    const b = spine[i === spine.length - 1 ? i : i + 1];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const len = Math.sqrt(tx * tx + ty * ty);
    if (len === 0) continue;
    const nx = -ty / len;
    const ny = tx / len;
    left.push([spine[i][0] + nx * halfWidth, spine[i][1] + ny * halfWidth]);
    right.push([spine[i][0] - nx * halfWidth, spine[i][1] - ny * halfWidth]);
  }
  return [...left, ...right.reverse()];
}

/** A closed smooth loop: mounds, islands, ponds, sand hollows. */
export function blob(controls: readonly Pt[], spacing: number = SPACING): Pt[] {
  return smooth(controls, spacing, true);
}
