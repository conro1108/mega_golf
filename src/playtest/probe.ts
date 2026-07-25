/**
 * `npm run probe -- <name fragment>` — how big a target the cup is from the tee.
 *
 * Asks the bot for the best one-shot line it can find with perfect hands, then
 * plays that same line a few hundred times with human ones and counts the
 * drops. That number answers "is this a hole or is it basketball": a hole whose
 * best ace line comes off four times in five isn't asking for a route, it's
 * asking for a throw, and no amount of scoring statistics will say why.
 *
 * Rough reading:
 *
 * -   0%  the ace is off the table; the hole is pure routing.
 * - <30%  a greedy line worth trying and usually worth missing. The good range.
 * - >50%  the safe route is pointless, because the reckless one mostly works.
 *
 * Searching from the tee only. A greedy line that needs two shots to set up is
 * a route, which is what `report.ts` measures.
 */

import {
  createGame,
  destroyGame,
  maxPowerForLie,
  placeBall,
  simulateShot,
  stepGame,
  MAX_POWER,
} from "../engine/game";
import { ALL_HOLES } from "../holes";
import { bestLine, HUMAN, rng, shake } from "./bot";

/** Noisy attempts used to score the line. */
const TRIALS = 300;

const want = process.argv[2]?.toLowerCase();
const holes = want ? ALL_HOLES.filter((h) => h.name.toLowerCase().includes(want)) : ALL_HOLES;

for (const hole of holes) {
  const line = bestLine(hole);
  const game = createGame(hole);
  const rand = rng(20260724);

  // The lie the first shot is actually played from, which on rolling ground is
  // not quite the authored tee coordinate.
  placeBall(game, hole.start[0], hole.start[1]);
  for (let i = 0; i < 2000 && game.state === "moving"; i++) stepGame(game);
  const tee = { x: game.ball.position.x, y: game.ball.position.y };
  const cap = maxPowerForLie(game.groundMaterial);

  let holed = 0;
  for (let i = 0; i < TRIALS; i++) {
    placeBall(game, tee.x, tee.y);
    game.state = "resting";
    game.strokes = 0;
    if (simulateShot(game, shake(line, HUMAN, rand, cap)).state === "holed") holed += 1;
  }
  destroyGame(game);

  console.log(
    `${hole.name.padEnd(18)} best line aces ${((holed / TRIALS) * 100).toFixed(0).padStart(3)}%` +
      ` of the time, at power ${((line.power / MAX_POWER) * 100).toFixed(0)}%`,
  );
}
