# mega_golf — design notes

## What the genre is

Physics minigolf is a one-input game: aim a shot, set its power, release,
then watch physics resolve it. All skill lives in that single committed
input — reading angles, banks, slopes, and hazards before you shoot. The
loop is "one more try" shaped: a hole takes 15–60 seconds, failure is
instantly retryable, and the difference between a 5-stroke slog and an ace
is visible and learnable.

Reference points: Desert Golfing (side-view, radical minimalism, infinite
procedural course), Kirby's Dream Course / Zany Golf (top-down-ish, gimmick
holes), Golf It / What the Golf (physics comedy). The genre usually splits on
perspective — **side-view** (terrain silhouette, gravity is the star) vs
**top-down** (bank shots and layout are the star).

**We are top-down.** See "One perspective" below — this is the central
structural decision and most things downstream (physics, art, hole authoring,
progression) follow from it.

## Core loop

- A **course** = ~9 handmade holes with a shared visual identity, plus its
  mega finale. Play it in one sitting (~5–10 min) or drop in per-hole.
- Per hole: drag-to-aim slingshot input (angle + power in one gesture),
  release to putt. Ball rolls, bounces, settles. Repeat until it's in the
  cup. Strokes counted against **par**.
- No lives, no failure state — just your stroke count. The scorecard *is*
  the game: beating par, beating your best, beating your friends.
- Unlimited retries per hole feel right for casual play, but the *recorded*
  scorecard should be first-attempt-per-session so scores mean something.

## One perspective

The game is **top-down — "bank it."** There is no gravity; the floor holds the
ball. Skill is banks, angles, and routing around hazards. A hole is a layout
you read like a map: deliberate, closer to "puzzle" than to "throw".

> This is the third and final answer to a question the project kept
> re-asking. It first shipped **both** perspectives, alternating side-view and
> top-down holes within one course, with a finale that switched lens mid-hole.
> Play-testing read that as confusing rather than varied — you spend the first
> beat of every hole working out which game you're in — so perspective was
> demoted to a property of a **course**, two of them, picked from a tab on the
> title screen.
>
> That bought clarity and cost more than it was worth. The side-view course
> was a *different game* sharing an engine: skee-ball arcs, drop-in pockets, a
> gravity vector, a silhouette renderer, its own minimap, its own camera rules
> and its own balance pass, all to serve a lens that was never the more
> interesting of the two. Every physics change had to be re-tuned twice, and
> the top-down course — the one worth playing — got half the attention. So the
> side view is gone entirely: one perspective, one course, one thing to make
> good.

### What that leaves

Drag back from the ball, release. One slingshot gesture, one power ramp,
stroke-and-par scoring, a scorecard, and a recorded shot shape of
`(hole_id, angle, power)` that ghost putts replay. If a hole seems to want a
different gesture, that is a signal the hole is wrong, not that the input
needs a mode.

### Progression

The course is **nine holes plus a mega finale**, and difficulty climbs across
it — harder geometry, meaner materials, tighter windows.

The **mega hole** is a serpentine floor of banks and blind corners, with
sub-cups partway that bank your progress.

### Engine implication

**One simulation.** Gravity is zero and the floor material's rolling
resistance is applied to the ball every step, since the ball is always in
contact with the floor. Collision, materials, resting, scoring and ghost putts
all run through that one path — there is no per-perspective branch left to
fork, and adding one back would mean two sets of physics to tune and two sets
of bugs.

## Physics

- **Matter.js**, used natively, at a fixed 160Hz tick. 2D rigid ball vs. static
  terrain: restitution and rolling resistance, no gravity. Hole polygons *are*
  the collision geometry — there is no separate collision layer to keep in
  sync.
- **How fast the game plays is one number** (`TEMPO` in `units.ts`), because
  every distance in it is `v²/a`: scale launch speed by *k* and every
  acceleration by *k²* and no hole changes, no par moves, and every shot simply
  takes 1/*k* as long. Playtesting said the ball felt slow before it said
  anything was mis-shaped, and those are separate complaints with separate
  knobs.
- **Rolling resistance is a constant deceleration, not damping.** This is a feel
  decision, not an implementation detail. Exponential damping — the obvious
  thing, and what this was at first — sheds the most speed while the ball is
  fastest and then lets it crawl the last third of its travel. Playtesting
  called that "pushing the ball through mud", and it had a second effect nobody
  had connected to it: a ball creeping for eighty units before it stopped could
  be dropped in the cup from an enormous range of powers, so holes played like
  free throws. A constant deceleration holds the ball's speed and then stops it.
  A putt now has a *distance* rather than a long tail.
- Carry goes as `v²/2a`, so **drag length maps onto distance**: the power curve
  is a square root, and pulling back twice as far goes twice as far. That is
  the one thing the input has to communicate, because choosing a power is half
  the game.
- Surfaces as materials: green (normal), rough (shag — about a third of green's
  carry, the middle ground that makes a *cost* rather than a *wall* authorable),
  sand (kills momentum), ice (no friction), board (the rails: banks but does not
  fling), rubber (bumpers, placed deliberately), water/void (stroke penalty +
  reset to last rest position).
- A few dynamic elements for late holes: moving platforms, fans, one-way
  gates. Drive each from `game.steps` (position = f(hole_time)) rather than
  wall-clock, so they behave the same in a headless test as on screen.

## Hole design principles

- Each hole teaches or twists **one idea**. Name the idea before building
  the hole; if you can't, cut it. "It banks" is not an idea — every hole
  banks.
- Every hole has a safe route (par via boring shots) and a greedy route
  (birdie/ace line with real miss punishment). The tension between them is
  the whole design. In practice this needs a **gate** — a needle gap, a
  causeway through water, an express lane of ice — that the greedy route goes
  through and the safe route goes around, plus a punishment sitting next to the
  gate. Without a gate a hole has one line through it and every player plays it
  identically, which is what the first pass at the course turned out to be. One
  hole is allowed to break this: the opener has no greedy route on purpose, so
  it can teach the power ramp.
- Par 2–5 per hole. If testing says par 6+, the hole is two holes.
- **An ace should be a reward, not a default.** A hole whose best one-shot line
  drops more than about a third of the time isn't asking for a route, it's
  asking for a throw. Two traps make this happen by accident: a bouncy wall
  behind the cup (which returns every overshoot), and a greedy line that wants
  maximum power (a drag pulled to the stop has no overshoot error in it at all,
  so the shot is far more reliable than its window suggests).

## Balancing

Holes are balanced against a **headless player with human hands** (`npm run
playtest`), not by eye and not against perfect inputs. Perfect inputs are the
trap: tune a course against them and you get one narrow clean path through every
hole, which is precisely the thing that isn't fun. So the bot's shots are
jittered before they reach the engine, and every hole is read as a distribution
— median, spread, ace rate, and how much worse the reckless player does than the
careful one.

Par comes out of that distribution rather than out of intuition. It is set from
what a careful player actually scores, which also means par gets *re-derived*
whenever the physics move; the first pass after the rolling-resistance change
had par-4 holes playing as 1.4.

## The "mega" hook

The course ends in a **mega hole**: a sprawling, multi-screen finale —
5–10x the size of a normal hole, par 8+, checkpointed cups partway through
(sub-cups bank your progress). It's the boss level: the course's gimmicks
composed into one long ride. Normal holes are snacks; the mega hole is the
screenshot, the thing you tell a friend about, and the natural place for
scorecard rivalry to concentrate.

## Pixel art notes

- The buffer takes the window's aspect ratio at a constant pixel budget
  (480×270 landscape, ~260×500 on a portrait phone), so the game plays either
  way up rather than demanding a rotate. A hole smaller than the viewport on an
  axis is centred on it.
- **Read the room, watch the ball.** A hole is a layout you read like a map, so
  the default is the whole hole on screen — but only while that stays legible.
  Legibility is a property of the *screen*, not the hole: a wide hole fits a
  laptop window fine and fits a phone at a zoom that leaves the ball two pixels
  across, which was the game unplayable on the thing it's built for. So the
  zoom floor is a minimum on-screen ball size in CSS pixels, and a hole that
  can't clear it fills the axis it can and pans the other, camera following the
  ball with soft leading, biased toward the cup.
- That leaves "what am I aiming at", which two things answer: **pulling back to
  aim pulls the camera out to the whole hole** and releasing eases it back in,
  and the **cup always wears a marker** — a pulsing ring where it's visible, an
  arrow at the bezel pointing at it where it isn't.
- Terrain as floor-plan tiles with walls reading as short vertical faces; the
  ball gets the juice budget — trail, squash on impact, hitstop on hard
  bounces, screen shake on the ace, big chunky stroke counter.
- Course = palette. Same mechanics reskin cheaply: desert course, roof-top
  course, fridge-interior course. Palette swap + one new material per
  course keeps content cost linear.

## Async layer (later, but design for it now)

- **Scorecards**: leaderboards among friends; a daily featured course everyone
  plays on the same holes.
- **Ghost putts**: a shot is just (hole_id, aim vector, power, timestamp
  offset). Replay friends' shots as translucent ghost balls on your screen —
  near-zero storage, high social value. Record inputs from day one even before
  any online exists.

  The replay is *approximate*. An earlier build ran a hand-written solver
  restricted to IEEE-exact arithmetic so a recorded shot landed on the same
  pixel on every machine; moving to Matter.js traded that for a far better
  simulation. A ghost now reproduces a run closely rather than exactly, which
  is fine for the thing ghosts are actually for — watching a friend's line —
  but it does mean a ghost is not evidence of a score. Scores are the
  scorecard's job, and the scorecard records numbers, not replays.

## Open questions

- **Does the drag want to be longer and finer than it is?** Small angle errors
  compound over a long bank, which is an argument for more drag length per
  degree than a side-view launch ever needed. Tension between "one verb" and
  "it feels good"; feel probably wins.
- Stroke cap per hole? (e.g., pick up at 2x par to keep sessions moving.)
- Aiming feel: pull-back slingshot (Desert Golfing) vs. aim-then-power-meter.
  Slingshot is one gesture and touch-friendly; started there.

## Not in scope for v1

Online anything (just record inputs locally), level editor, moving-camera
cutscenes, a second course, and — settled above — a second perspective. Ship 9
holes + 1 mega hole that feel great.
