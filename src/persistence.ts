/**
 * Local persistence: per-hole best runs (what the ghost replays) and which
 * holes have been recorded this session (DESIGN.md: the scorecard should be
 * first-attempt-per-session, so a practice replay can't quietly improve your
 * "official" score). No online layer yet, so this is all `localStorage` —
 * see DESIGN.md's async layer notes for what this is building toward.
 *
 * Takes a `Storage` (the `getItem`/`setItem` shape `window.localStorage`
 * already has) rather than reaching for the global directly, so it's
 * testable without a DOM.
 */

import type { Shot } from "./engine/world";

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface BestRun {
  strokes: number;
  shots: readonly Shot[];
}

/**
 * A recorded run is a list of shots replayed through the physics engine, so it
 * is only meaningful under the physics it was recorded against. Bump the epoch
 * whenever that changes and stale bests are simply ignored rather than
 * replaying into a ghost that wanders off and never holes out.
 *
 * Note that a ghost is now an *approximate* replay: Matter.js is an iterative
 * solver, so a recorded run reproduces closely but not to the pixel, and not
 * necessarily identically on another machine. The epoch still matters — it is
 * what stops a run recorded under different tuning from replaying as nonsense.
 *
 * v2: contact material resolved by region, so bunkers stopped playing as green.
 * v3: holes reshaped onto curved ground — same physics, different terrain,
 *     which invalidates a recorded run just as thoroughly.
 * v4: side-view gravity lightened for skee-ball arcs, and the courses split by
 *     perspective, which rebuilt nearly every hole.
 * v5: feel pass — faster gravity/power at the same carry, deader landings
 *     (bounceGrip), tamed ice — plus the side course reshaped onto real
 *     rolling ground.
 * v6: static friction (`grip`), so ground steeper than 2.5 degrees can hold a
 *     ball, and the two water holes' landings reshaped from domes to dishes.
 * v7: the hand-written solver replaced wholesale by Matter.js — new collision
 *     response, new friction model, new everything.
 * v8: rolling resistance became a constant deceleration instead of exponential
 *     damping, and drag maps onto distance rather than onto speed. Every shot
 *     of a given power now finishes somewhere else.
 * v9: surfaces finally bounce. Matter's `Body.setStatic` had been overwriting
 *     every static body's restitution and friction, so no wall in the game had
 *     ever bounced and every fairway gripped at maximum; and the whole game
 *     stepped up a third in tempo on top of that.
 * v10: GLIDE — every surface's rolling resistance cut by a quarter, so every
 *     shot in the game runs a third further, and two rooms re-cut to match.
 * v11: the surfaces themselves went slick — green from 480 to 300, and the rest
 *     of the table with it — so the ball holds its line like a pool ball across
 *     cloth. Four top-down rooms re-cut around the longer carry.
 * v12: the cup's capture speed now scales with green's own rolling resistance
 *     instead of a bare constant, and the cup mouth grew 8 -> 10 — v11 left the
 *     cup lipping out putts and letting overhit ones sail through, since a
 *     slicker green sheds less speed by the time it reaches the cup.
 * v13: the cup went generous rather than merely fixed — capture's roll-left
 *     budget 50 -> 200, the mouth 10 -> 14, the magnet 1300 -> 2000. A putt
 *     that ran hot should drop, not lip out.
 * v14: the side-view course removed outright. Its holes no longer exist, and
 *     the top-down ones now play a single-perspective camera, so anything
 *     recorded before this is against a game that isn't here any more.
 */
const BEST_PREFIX = "megagolf:best:v14:";

/** Storage key for a hole's best run. Exported so tests can't drift from it. */
export function bestKey(holeName: string): string {
  return BEST_PREFIX + holeName;
}

/** In-memory fallback so the game still runs somewhere storage is unavailable (private browsing, quota). */
export function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

export function loadBest(storage: Storage, holeName: string): BestRun | null {
  const raw = storage.getItem(bestKey(holeName));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<BestRun>;
    if (typeof parsed.strokes !== "number" || !Array.isArray(parsed.shots)) return null;
    for (const s of parsed.shots) {
      if (typeof s.angle !== "number" || typeof s.power !== "number") return null;
    }
    return { strokes: parsed.strokes, shots: parsed.shots as Shot[] };
  } catch {
    // Corrupt or foreign data in that key: treat as no best run rather than throwing.
    return null;
  }
}

/** Saves the run as the new best if it beats (or there's no) existing one. Returns whether it saved. */
export function saveBestIfBetter(storage: Storage, holeName: string, run: BestRun): boolean {
  const existing = loadBest(storage, holeName);
  if (existing && existing.strokes <= run.strokes) return false;
  storage.setItem(bestKey(holeName), JSON.stringify(run));
  return true;
}
