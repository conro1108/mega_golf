# CLAUDE.md

mega_golf is a mobile-first pixel-art physics minigolf game (static, deployed
on Vercel). Top-down, drag-to-aim slingshot, handmade holes, no gravity — skill
is banks, angles and routing. The course ends in a **mega hole**, a sprawling
multi-screen finale. `DESIGN.md` is the design source of truth.

The game shipped a second, side-view course for a while — skee-ball arcs, a
gravity vector, its own renderer and minimap. It is gone; don't reintroduce a
per-perspective branch. See "One perspective" in DESIGN.md.

TypeScript + Vite. Physics is **Matter.js**, used natively — no wrapper layer,
no shadow physics API. React owns the shell (title, scorecard, HUD); the play
surface is a canvas driven by plain TypeScript. Tests are Vitest, colocated as
`*.test.ts`.

`npm run dev` / `npm test` / `npm run build`.

`npm run playtest` plays every hole with a search bot that has human-shaped
hands and prints the score distributions; `npm run probe -- <hole>` reports how
often a hole's best one-shot line actually drops. Balance changes are made
against those numbers, not by eye — see "Playtesting" below.

## Layout

- `src/engine/world.ts` — what a hole is made of. `MATERIALS` are Matter body
  options, so a surface's feel is one entry in one table.
- `src/engine/bodies.ts` — the only place a collider is constructed. Terrain
  polygons become static bodies; cup, checkpoints and hazards become sensors.
- `src/engine/units.ts` — world units/seconds <-> Matter's units. Read this
  before touching any number that has a unit.
- `src/engine/game.ts` — a hole in progress: a Matter engine plus the rules of
  minigolf, hung off Matter's own event stream.
- `src/session.ts` — canvas, camera, pointer input, frame loop.
- `src/ui/` — React shell. `src/render/` — canvas drawing.
- `src/playtest/` — the headless player. Not shipped; it is how the course is
  balanced and the only thing that checks a hole is finishable.

## Matter.js — the things that bite

**Velocity is not per tick.** `body.velocity` is normalised to a 1/60s base
delta whatever the tick rate, as is `frictionAir`, while positions and forces
integrate at the real delta. Mixing those up reads every speed in the game as
double. Go through `speedOf`/`lieDrag` in `units.ts` rather than converting by
hand.

**Forces are cleared at the end of every `Engine.update`,** after collision
events fire. Anything that pushes the ball belongs in `beforeUpdate`; a
collision handler can only record that it should happen.

**Don't mutate position mid-solve.** Hazard and out-of-bounds resets are queued
by the collision event and carried out in `afterUpdate`.

**Contacts combine from both bodies** — `min` for friction, `max` for
restitution and static friction. The ball is deliberately built neutral
(friction 1, restitution 0, frictionStatic 0) so the surface decides
everything. Don't give the ball material properties.

**`Body.setStatic` overwrites `restitution` to 0 and `friction` to 1,** and
`Body.create` calls it *after* merging your options — so passing a material to
`Bodies.*` on a static body silently loses both. Every wall in the game was dead
and maximally grabby for months because of it: banks read as glue, `MATERIALS`
restitution had never once reached the solver, and only `frictionStatic`
surviving is what hid it. `applyMaterial` in `bodies.ts` puts them back; any new
static body has to go through it.

**Matter ignores restitution below a closing speed** — `Resolver._restingThresh`,
whose default works out to 120 world units/sec along the contact normal whatever
the tick rate. That is squarely inside the game: a ball crossing a room at 300
and clipping a rail at 20° has 100 units/sec of normal speed, so it slid along
the wall instead of banking off it. `game.ts` lowers the threshold, which is safe
only because the game has one dynamic body and parks it itself.

**A Matter circle has no rolling resistance** and will roll forever on a flat
plane. `Material.rollingDecel` is the only reason the ball ever stops, and it is
a **constant deceleration** applied as a force in `beforeUpdate` — not Matter's
`frictionAir`, which is exponential damping. That distinction is the feel of the
whole game: exponential damping takes the most speed out of the ball when it is
fastest and then lets it creep, which reads as pushing it through mud and makes
the cup catchable from a huge spread of powers. Carry is `v²/2a`, which is why
the drag-to-power curve (`powerForDrag`) is a square root — the two compose so
that pulling back twice as far goes twice as far. `frictionAir` is now air drag
and nothing else.

**There is no CCD.** The 160Hz tick in `units.ts` is what stops a 3-unit ball at
720 units/sec tunnelling through an 8-unit wall — 4.5 units of travel per step.
Lowering it will silently break the top-down course, which is why it is derived
from `TEMPO` rather than written down.

**Speed and shape are separate knobs.** `TEMPO` in `units.ts` scales launch
speed by *k* and every acceleration (`rollingDecel`, the cup's pull) by *k²*, so
every distance in the game — `v²/2a` for a putt — stays exactly where it was and
only the clock changes. "Too slow" is a tempo change and moves no par; "goes too
far" is a materials change and moves all of them. Don't fix one with the other.

**`GLIDE`, next to it, is the other one** — how much of its authored rolling
resistance a surface actually gets, and therefore every distance in the game.
It is not free the way TEMPO is: any hole whose idea *is* a distance ("further
than one swing", "two drives and a putt", a needle that leaves a putt) has to be
re-cut when it moves, and pars move with it. Move it and re-run `npm run
playtest`; the check that matters is that every hole still finishes.

## Playtesting

`src/playtest/bot.ts` is a search-based player that **misses like a person**:
every shot it commits to is jittered by `HUMAN` before it reaches the engine. A
course balanced against perfect inputs is a course with exactly one viable line
through it, so noise is the point, not a garnish. Two personalities — `bold`
takes the line that would be best with perfect hands, `careful` re-scores its
shortlist under noise and takes the best average — and a hole where both play
the same shots every time is a hole with no decision in it.

The bot ranks positions by distance to the cup **through open space**
(`nav.ts`), not straight-line. With straight-line it walls itself into a corner
on any hole whose cup sits behind something and never comes out.

Two design rules that came out of the numbers and are easy to break again:

- **A hole is a target, not a hole, when its cup is inside one carry on a
  straight line with a wall behind it.** Rails are `board`, not `rubber`, for
  exactly this: at 0.9 restitution the wall behind every cup was a backboard, so
  overshooting was free.
- **Never put a greedy line's power at the top of the ramp.** A drag pulled to
  the stop has no overshoot error left in it — the cap clips half the noise
  away — so a full-power ace is a far easier ace than its window suggests.

Par is set from what the careful bot actually scores, rounded, rather than
guessed; the two finales are floored at par 8 per DESIGN.md.

## Ghost putts

A recorded shot is still `(angle, power)` and every shot is still recorded —
that data is the entire ghost-putt feature, so keep recording it even with no
online layer. But Matter is an iterative solver: a replay is *close*, not
pixel-exact, and not guaranteed identical across machines. Don't write a test
that pins exact coordinates; pin behaviour instead (see
`src/engine/game.test.ts`). Bump the epoch in `persistence.ts` when physics
tuning changes, so stale bests are ignored rather than replayed as nonsense.

## Git

This project merges straight to `main` — no feature branches or PRs.

Always commit and push after completing a piece of work, without asking for
confirmation first.
