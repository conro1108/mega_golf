/**
 * `npm run playtest` — what the course actually plays like.
 *
 * Prints, per hole, what a careful player and a bold player score with shaky
 * hands (`bot.ts`). Read it as three questions:
 *
 * - **Is par honest?** `careful`'s median should sit on par, or one under it
 *   for a player this good. A hole two under par is a hole whose par is a lie.
 * - **Is it a hole or a target?** A high `ace` rate means the answer was one
 *   throw at a basket, not a route. Aces should be the reward for the greedy
 *   line coming off, not the default outcome.
 * - **Is there a decision in it?** `upside` is how many strokes the bold line
 *   saves when it works (careful's median minus bold's best); `risk` is how big
 *   the disaster is when it doesn't (bold's worst minus bold's median). A hole
 *   wants both. `upside 0` means going for it buys nothing and every player
 *   plays the same shot; `risk 0` means there is nothing to be brave about.
 *
 * Careful never scores *worse* than bold on average by construction — it picks
 * from the same shortlist, scored under noise. That is not the interesting
 * comparison, and it isn't the one printed.
 */

import { COURSES } from "../holes";
import { rateHole, type Rating } from "./bot";

const RUNS = Number(process.env.RUNS ?? 12);

function pct(x: number): string {
  return `${Math.round(x * 100)}%`.padStart(4);
}

function row(name: string, par: number, careful: Rating, bold: Rating): string {
  const upside = careful.median - bold.best;
  const risk = bold.worst - bold.median;
  return [
    name.padEnd(18),
    `par ${par}`,
    `careful ${careful.mean.toFixed(2).padStart(5)} (med ${careful.median}, worst ${careful.worst})`,
    `upside ${String(upside).padStart(2)}`,
    `risk ${String(risk).padStart(2)}`,
    `ace ${pct(Math.max(careful.aceRate, bold.aceRate))}`,
    `under ${pct(careful.underRate)}`,
    careful.giveUpRate > 0 || bold.giveUpRate > 0
      ? `STUCK ${pct(Math.max(careful.giveUpRate, bold.giveUpRate))}`
      : "",
  ].join("  ");
}

for (const course of COURSES) {
  console.log(`\n== ${course.name} ==`);
  for (const hole of course.holes) {
    const careful = rateHole(hole, "careful", RUNS);
    const bold = rateHole(hole, "bold", RUNS);
    console.log(row(hole.name, hole.par, careful, bold));
    console.log(
      `${"".padEnd(18)}  careful ${careful.scores.join(",")}   bold ${bold.scores.join(",")}`,
    );
  }
}
