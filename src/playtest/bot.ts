/**
 * A headless player with human hands.
 *
 * The point of this module is *not* to solve holes. A search that plays
 * perfectly tells you a hole is theoretically completable and nothing else —
 * and a course balanced against a perfect player is a course with exactly one
 * viable line through it, which is the opposite of fun. So the bot here aims
 * like a person and then misses like one: every shot it commits to is jittered
 * by `Hands` before it reaches the engine, and a hole's rating is a
 * *distribution* of scores rather than one number.
 *
 * Two personalities, because "is there more than one route?" is the question
 * hole design actually needs answered:
 *
 * - **bold** picks the line that would be best if its hands were perfect, then
 *   lives with the jitter. This is the player going for it.
 * - **careful** re-scores its shortlist under simulated noise and takes the
 *   best *average* outcome, so a knife-edge line loses to a forgiving one. This
 *   is the player taking par.
 *
 * A hole where both play the same shots has one route. A hole where bold scores
 * better on average but blows up sometimes is a hole with a real decision in
 * it. `report.ts` prints that gap; `bot.test.ts` guards the parts of it that
 * shouldn't regress.
 */

import {
  createGame,
  destroyGame,
  maxPowerForLie,
  placeBall,
  simulateShot,
  stepGame,
  type Game,
  type ShotResult,
} from "../engine/game";
import type { Hole, Shot } from "../engine/world";
import { navDistance, navField, UNREACHABLE } from "./nav";

/** How badly the player's hands shake. Both are one standard deviation. */
export interface Hands {
  /** Aim error, radians. */
  angle: number;
  /** Power error, as a fraction of the intended power. */
  power: number;
}

/** A perfect input device. Only useful for asking "is this even possible?". */
export const STEADY: Hands = { angle: 0, power: 0 };

/**
 * A person on a phone. A drag is ~70 screen pixels long, so ~2 degrees of aim
 * error and ~5% of power error is what a committed, unhurried swipe lands
 * within — tight enough that a good player is rewarded, loose enough that a
 * hole demanding better than this is a hole that plays as luck.
 */
export const HUMAN: Hands = { angle: 0.035, power: 0.05 };

export type Style = "bold" | "careful";

/** Small enough to register as a shot at all; mirrors `session.ts`'s MIN_POWER. */
const MIN_POWER = 6;

/**
 * Roughly how far a good shot travels, used only to turn "ended up 120 units
 * away" into "about half a stroke of progress" when ranking candidates. It
 * doesn't need to be accurate, only stable.
 */
const REACH = 300;

/** Aim directions tried in the coarse sweep. 4 degrees apart. */
const COARSE_ANGLES = 90;
/** Power fractions tried at each coarse angle. */
const COARSE_POWERS = 7;
/** How many coarse candidates get a local refinement pass. */
const FINALISTS = 5;
/** Noisy rollouts per finalist, for `careful`. */
const ROLLOUTS = 6;

/** Deterministic PRNG, so a surprising report can be re-run and dug into. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller, one half of the pair. */
function gauss(rand: () => number): number {
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** The shot that actually leaves the club when this player aims at `intent`. */
export function shake(intent: Shot, hands: Hands, rand: () => number, cap: number): Shot {
  const power = intent.power * (1 + gauss(rand) * hands.power);
  return {
    angle: intent.angle + gauss(rand) * hands.angle,
    power: Math.min(Math.max(power, MIN_POWER), cap),
  };
}

/**
 * What a shot was worth: strokes spent (penalties included) plus a guess at how
 * many more the position it left needs. Lower is better.
 *
 * The guess is distance to the cup *through open space* (`nav.ts`), not
 * straight-line. With straight-line the bot walls itself into a corner on any
 * hole whose cup sits behind something and never comes out — which is most of
 * the interesting ones.
 */
function cost(hole: Hole, r: ShotResult): number {
  if (r.state === "holed") return r.strokes;
  const d = navDistance(navField(hole), r.x, r.y);
  // Nowhere to go from here at all: worse than any real position, but ranked
  // by how far out it is so the search still has a gradient to follow.
  if (d >= UNREACHABLE) {
    return r.strokes + 20 + Math.hypot(r.x - hole.cup[0], r.y - hole.cup[1]) / REACH;
  }
  return r.strokes + 1 + d / REACH;
}

/**
 * Play one candidate shot from a position, on a scratch engine.
 *
 * The scratch game is reused across the hundreds of candidates a single search
 * looks at — building a fresh one means re-running the convex decomposition of
 * every terrain silhouette, which costs far more than the shot does.
 */
function tryShot(scratch: Game, from: { x: number; y: number }, shot: Shot): ShotResult {
  placeBall(scratch, from.x, from.y);
  scratch.state = "resting";
  scratch.strokes = 0;
  scratch.checkpointsHit.fill(false);
  return simulateShot(scratch, shot);
}

/** Mean cost of a shot the player *intends*, over several shaky attempts. */
function expectedCost(
  hole: Hole,
  scratch: Game,
  from: { x: number; y: number },
  intent: Shot,
  hands: Hands,
  rand: () => number,
  cap: number,
): number {
  let total = 0;
  for (let i = 0; i < ROLLOUTS; i++) {
    total += cost(hole, tryShot(scratch, from, shake(intent, hands, rand, cap)));
  }
  return total / ROLLOUTS;
}

/**
 * The best shot this player can find from here.
 *
 * A coarse sweep of the whole circle, a local refinement around the best few,
 * and — for `careful` — a re-score of the finalists under its own hands. The
 * coarse sweep has to be genuinely global: a top-down hole's answer is often a
 * bank pointing nowhere near the cup.
 */
function chooseShot(
  hole: Hole,
  scratch: Game,
  from: { x: number; y: number },
  cap: number,
  style: Style,
  hands: Hands,
  rand: () => number,
): Shot {
  const ranked: { shot: Shot; cost: number }[] = [];

  for (let a = 0; a < COARSE_ANGLES; a++) {
    const angle = (a / COARSE_ANGLES) * Math.PI * 2;
    for (let p = 1; p <= COARSE_POWERS; p++) {
      const shot = { angle, power: (cap * p) / COARSE_POWERS };
      ranked.push({ shot, cost: cost(hole, tryShot(scratch, from, shot)) });
    }
  }
  ranked.sort((x, y) => x.cost - y.cost);

  // Refine around each finalist: half a coarse step of aim either way, and a
  // power step either way. This is where an ace-able line gets found at all —
  // 4 degrees of coarse resolution is 20 units of miss at cup range.
  const dA = ((Math.PI * 2) / COARSE_ANGLES) / 2;
  const dP = cap / COARSE_POWERS / 2;
  const top = ranked.slice(0, FINALISTS);
  const finalists = [...top];
  for (const f of top) {
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        if (i === 0 && j === 0) continue;
        const power = Math.min(Math.max(f.shot.power + (j * dP) / 2, MIN_POWER), cap);
        const shot = { angle: f.shot.angle + (i * dA) / 2, power };
        finalists.push({ shot, cost: cost(hole, tryShot(scratch, from, shot)) });
      }
    }
  }
  finalists.sort((x, y) => x.cost - y.cost);

  if (style === "bold" || hands.angle === 0) return finalists[0].shot;

  let best = finalists[0].shot;
  let bestCost = Infinity;
  for (const f of finalists.slice(0, FINALISTS)) {
    const c = expectedCost(hole, scratch, from, f.shot, hands, rand, cap);
    if (c < bestCost) {
      bestCost = c;
      best = f.shot;
    }
  }
  return best;
}

export interface Attempt {
  strokes: number;
  holed: boolean;
  shots: Shot[];
  /** True if the stroke cap ran out — the bot never got it in the hole. */
  gaveUp: boolean;
}

export interface PlayOptions {
  seed?: number;
  hands?: Hands;
  style?: Style;
  /** Strokes before the player picks the ball up. Defaults to 2x par + 4. */
  cap?: number;
}

/** Play one hole, start to finish, and report what it cost. */
export function playHole(hole: Hole, opts: PlayOptions = {}): Attempt {
  const hands = opts.hands ?? HUMAN;
  const style = opts.style ?? "careful";
  const rand = rng(opts.seed ?? 1);
  const cap = opts.cap ?? hole.par * 2 + 4;

  const game = createGame(hole);
  const scratch = createGame(hole);
  const shots: Shot[] = [];

  try {
    // Let the tee settle, so the first lie is the one a player would see.
    placeBall(game, hole.start[0], hole.start[1]);
    for (let i = 0; i < 2000 && game.state === "moving"; i++) stepGame(game);
    game.strokes = 0;

    while (game.state !== "holed" && game.strokes < cap) {
      const power = maxPowerForLie(game.groundMaterial);
      const from = { x: game.ball.position.x, y: game.ball.position.y };
      const intent = chooseShot(hole, scratch, from, power, style, hands, rand);
      const shot = shake(intent, hands, rand, power);
      shots.push(shot);
      simulateShot(game, shot);
    }

    return {
      strokes: game.strokes,
      holed: game.state === "holed",
      shots,
      gaveUp: game.state !== "holed",
    };
  } finally {
    destroyGame(game);
    destroyGame(scratch);
  }
}

/**
 * The best shot from the tee if your hands were perfect — which is to say, the
 * line a player is trying to hit when they go for it. `probe.ts` measures how
 * often that line survives real hands.
 */
export function bestLine(hole: Hole): Shot {
  const game = createGame(hole);
  const scratch = createGame(hole);
  try {
    placeBall(game, hole.start[0], hole.start[1]);
    for (let i = 0; i < 2000 && game.state === "moving"; i++) stepGame(game);
    const from = { x: game.ball.position.x, y: game.ball.position.y };
    const cap = maxPowerForLie(game.groundMaterial);
    return chooseShot(hole, scratch, from, cap, "bold", STEADY, rng(1));
  } finally {
    destroyGame(game);
    destroyGame(scratch);
  }
}

export interface Rating {
  hole: Hole;
  style: Style;
  /** Every attempt's stroke count, sorted. */
  scores: number[];
  mean: number;
  median: number;
  /** Best attempt — what this style pays off when it comes off. */
  best: number;
  /** Worst attempt — the size of the disaster this style risks. */
  worst: number;
  /** Fraction of attempts holed in one. */
  aceRate: number;
  /** Fraction of attempts that beat par. */
  underRate: number;
  /** Fraction of attempts that never holed out inside the stroke cap. */
  giveUpRate: number;
}

/** Play a hole `runs` times with one personality and summarise the spread. */
export function rateHole(hole: Hole, style: Style, runs = 12, hands: Hands = HUMAN): Rating {
  const scores: number[] = [];
  let aces = 0;
  let under = 0;
  let gaveUp = 0;
  for (let i = 0; i < runs; i++) {
    const a = playHole(hole, { seed: i * 7919 + 13, hands, style });
    scores.push(a.strokes);
    if (a.holed && a.strokes === 1) aces += 1;
    if (a.holed && a.strokes < hole.par) under += 1;
    if (a.gaveUp) gaveUp += 1;
  }
  scores.sort((a, b) => a - b);
  return {
    hole,
    style,
    scores,
    mean: scores.reduce((s, x) => s + x, 0) / scores.length,
    median: scores[Math.floor(scores.length / 2)],
    best: scores[0],
    worst: scores[scores.length - 1],
    aceRate: aces / runs,
    underRate: under / runs,
    giveUpRate: gaveUp / runs,
  };
}
