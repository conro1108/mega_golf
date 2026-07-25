/**
 * The top-down course: banks and routing.
 *
 * Gravity is off and the floor holds the ball, so there is no arc to read —
 * skill is angles, walls, and how much speed survives a surface. Same ball,
 * same slingshot gesture, same scoring as the side-view course; only what you
 * read changes. Nothing in here ever switches perspective mid-hole.
 *
 * Physics-wise a top-down hole is just `gravity: [0, 0]` plus a `floor`
 * material — see DESIGN.md "Two perspectives" and `engine/game.ts`.
 *
 * ## What every hole here owes the player
 *
 * A **safe route** and a **greedy route**, and a reason to be scared of the
 * second. The course used to be nine rooms with one line through each: the bot
 * played every hole the same way every time and a third of them could simply be
 * thrown at, which is basketball, not golf. So each hole below names its two
 * routes in a comment, and each has a *gate* — a needle gap, a causeway through
 * water, an express lane of ice — that the greedy route goes through and the
 * safe route goes around, with the punishment sitting next to the gate.
 *
 * Straightaway is the one exception, deliberately: the opener has to teach the
 * power ramp, and it can't do that if the answer is "pull back all the way".
 *
 * The holes are roughly in order of measured difficulty, and exactly in the
 * order the materials are introduced — the second is what the ordering is
 * really for, and it wins wherever the two disagree. Par comes from
 * `npm run playtest` — what a careful player actually scores — rather than from
 * intuition.
 *
 * The numbers those routes are built against, all from `MATERIALS`:
 *
 * | surface | carry from a full swing |
 * |---------|-------------------------|
 * | green   |  648 |
 * | rough   |  237 |
 * | sand    |   54 |
 * | ice     | 1555 |
 *
 * So a cup more than ~650 units from the tee cannot be reached in one, a band
 * of rough costs most of a shot to cross, and ice is a road you cannot stop on.
 * These are a third longer than the numbers most of these rooms were first cut
 * to — `GLIDE` in units.ts — which is why several of them now play a stroke
 * shorter than they were drawn to.
 * `npm run playtest` and `npm run probe` are what check that any of this
 * survived contact with the physics.
 */

import type { Hole } from "../engine/world";
import { blob, thickCurve } from "./shape";

/**
 * The four rails every top-down room is boxed in by.
 *
 * `board`, not `rubber`: a rail banks but does not fling. When these were
 * bouncy the wall behind every cup was a backboard, so overshooting cost
 * nothing and most holes could be thrown at rather than played. Bumpers you
 * actually want to bounce off are placed by hand, in rubber, and read as
 * special because the room around them doesn't.
 */
function room(width: number, height: number): Hole["terrain"] {
  return [
    { material: "board", points: [[0, 0], [width, 0], [width, 8], [0, 8]] },
    { material: "board", points: [[0, height - 8], [width, height - 8], [width, height], [0, height]] },
    { material: "board", points: [[0, 0], [8, 0], [8, height], [0, height]] },
    { material: "board", points: [[width - 8, 0], [width, 0], [width, height], [width - 8, height]] },
  ];
}

export const TOP_DOWN_COURSE: Hole[] = [
  {
    name: "Straightaway",
    idea: "Nothing here but distance: the cup is further than one swing, so the first shot is a lag and the second is the putt.",
    par: 2,
    width: 840,
    height: 270,
    gravity: [0, 0],
    floor: "green",
    // The one hole on the course with no greedy route, on purpose: it is where
    // you learn that pulling back twice as far goes twice as far, and it can
    // only teach that if the answer isn't "pull back all the way". 704 units
    // against a 648-unit full swing puts the cup out of reach by design, so
    // there is no ace to chase and nothing to read but the power ramp.
    //
    // The room grew with the carry twice now, 480 wide and then 640: it is a
    // hole whose whole idea
    // — the cup is further than one swing — stopped being true the moment the
    // ball started running further. A hole built on a distance owns that
    // distance and has to be re-cut when it moves.
    start: [56, 135],
    cup: [760, 135],
    terrain: [...room(840, 270)],
  },

  {
    name: "Dogleg",
    idea: "A wall with a needle in it: thread the gap and the cup is one putt away, miss it and you're back where you started.",
    par: 2,
    width: 870,
    height: 435,
    gravity: [0, 0],
    floor: "green",
    // Safe: down and through the wide gap at the bottom, across the shag, then
    // up to the cup — three unhurried shots, and the pond means the middle one
    // still has to stop where you meant. Greedy: the needle sits exactly on the
    // tee-to-cup line, and a ball through it leaves a putt, so the hole is a two
    // if it goes. The bet is honest because the barrier is bowed: a miss
    // rebounds off a face angled away from where you wanted to be.
    //
    // The room and the cup move out every time the carry does, and the whole
    // room scales with them: at 580 wide against a 648-unit swing a threaded
    // needle didn't leave a putt, it *was* the putt — the hole played 83% under
    // par and its bet stopped being a bet. Scaling the room keeps the needle's
    // gap-over-range, and so the thread, exactly where it was drawn; 704 units
    // of tee-to-cup against 648 of carry puts the reward back a putt away.
    start: [90, 225],
    cup: [780, 90],
    terrain: [
      ...room(870, 435),
      // Bowed, not straight: the face you bank off is a different angle
      // depending on where you hit it, which is the whole lesson of the hole.
      // The needle is 30 units of gap for a 6-unit ball, at 248 units of range:
      // about a degree and a half of aim either side of centre. Wider than that
      // and threading it is free, which is how this hole spent a while having a
      // shortcut nobody had to think about.
      { material: "rubber", points: thickCurve([[342, 12], [321, 84], [336, 159]], 12) },
      { material: "rubber", points: thickCurve([[339, 189], [321, 276], [339, 360]], 12) },
    ],
    // Shag across the bottom corridor, so going round is genuinely the slow way
    // rather than merely the longer one.
    zones: [{ points: [[60, 306], [495, 306], [495, 423], [60, 423]], floor: "rough" }],
    // The pond punishes the *safe* route's overrun, so laying up is a shot you
    // still have to control rather than a free move.
    hazards: [{ points: blob([[504, 354], [636, 342], [678, 384], [588, 420], [504, 411]]) }],
  },

  {
    name: "Sand Court",
    idea: "One gap through the divider, and a graded trap past it: shag at the rim, sand at the heart.",
    par: 2,
    width: 480,
    height: 270,
    gravity: [0, 0],
    floor: "green",
    // Safe: down the left of the divider, through the gap, then round the
    // outside of the trap on clean floor. Greedy: straight across the shag rim,
    // which costs most of a shot's speed but cuts the corner entirely — and
    // clips the sand core if the line is a few units off.
    start: [50, 50],
    cup: [430, 220],
    terrain: [
      ...room(480, 270),
      { material: "board", points: [[232, 8], [248, 8], [248, 170], [232, 170]] },
    ],
    // Listed rim-first: zones resolve in authoring order, so the sand core has
    // to come second to win inside its own outline.
    zones: [
      { points: blob([[150, 180], [250, 168], [330, 190], [320, 250], [200, 258], [148, 226]]), floor: "rough" },
      { points: blob([[206, 196], [258, 190], [284, 216], [252, 240], [206, 236]]), floor: "sand" },
    ],
  },

  {
    name: "Frozen Vault",
    idea: "Ice everywhere except right around the cup — bank a fast line in, and the ring of sand is the only thing that stops you.",
    par: 2,
    width: 480,
    height: 300,
    gravity: [0, 0],
    floor: "ice",
    // Safe: play into the band of rough across the middle, which is the only
    // place on this hole a ball will actually stop, then a short one to the
    // vault. Greedy: a full-speed bank off the sweeping wall straight into the
    // sand collar, which needs the angle right first time because nothing
    // slows the ball down on the way.
    start: [50, 250],
    cup: [430, 50],
    terrain: [
      ...room(480, 300),
      // The vault's inner wall sweeps rather than leaning: on ice, where you
      // meet it decides everything, so the angle should change along its face.
      { material: "rubber", points: thickCurve([[204, 40], [232, 120], [262, 190], [288, 260]], 7) },
    ],
    zones: [
      { points: blob([[430, 14], [466, 50], [430, 86], [394, 50]]), floor: "sand" },
      { points: [[60, 150], [190, 150], [190, 196], [60, 196]], floor: "rough" },
    ],
  },

  {
    name: "Backboard",
    idea: "A moat with one causeway through it, and a curved wall behind the cup that turns a hot shot back in — the one hole you are meant to go straight at.",
    par: 2,
    width: 720,
    height: 480,
    gravity: [0, 0],
    floor: "green",
    // Safe: round the left end of the moat and up the outside, three unhurried
    // shots on dry floor. Greedy: straight up the causeway at pace and let the
    // backboard turn the angle back into the cup — the curve forgives where you
    // aimed, never how hard you hit it, and everything either side is water.
    //
    // There is no arc in top-down, so a moat is a *wall you are penalised for*,
    // not something to carry. A hazard laid straight across the greedy line
    // simply deletes it; it has to have a way through.
    start: [267, 450],
    cup: [495, 120],
    terrain: [
      ...room(720, 480),
      // Shallow and short: it returns a ball that came in hot and roughly
      // right, rather than funnelling in anything that arrives.
      { material: "rubber", points: thickCurve([[438, 66], [510, 54], [567, 90], [582, 150]], 10) },
    ],
    hazards: [
      // The causeway is a diagonal *corridor*, not a doorway: the line has to
      // stay inside it the whole depth of the moat, which is what keeps going
      // for it from simply working most of the time. Deeper and narrower than
      // this and the hole tips over from a gamble into a tax — at 80 units deep
      // even a careful player took the water often enough to average worse than
      // bogey, on a hole whose whole pitch is that the brave line is available.
      { points: [[165, 261], [312, 261], [312, 366], [165, 366]] },
      { points: [[411, 261], [600, 261], [600, 366], [411, 366]] },
    ],
  },

  {
    name: "The Rotary",
    idea: "A round island dead in the middle, and a moat down one side of it: the short way round is the wet way round.",
    par: 3,
    width: 520,
    height: 420,
    gravity: [0, 0],
    floor: "green",
    // Safe: the long way, over the top of the island past the wall stub, on
    // clean floor the whole way. Greedy: the inside line down the right, which
    // is a shorter route to the cup and has water along the whole of it.
    start: [60, 360],
    cup: [460, 60],
    terrain: [
      ...room(520, 420),
      {
        material: "rubber",
        points: blob([[260, 130], [330, 160], [360, 210], [330, 260], [260, 290], [190, 260], [160, 210], [190, 160]]),
      },
      // Two stubs off the walls, so the wide way round isn't free either.
      { material: "board", points: [[8, 190], [90, 190], [90, 206], [8, 206]] },
      { material: "board", points: [[430, 214], [512, 214], [512, 230], [430, 230]] },
    ],
    hazards: [
      { points: blob([[392, 252], [432, 292], [416, 344], [356, 340], [340, 292]]) },
    ],
  },

  {
    name: "Crosscut",
    idea: "Ice on one crossing, shag on the other, and a peg splitting the room — the fast line and the controlled line can't both be yours.",
    par: 3,
    width: 750,
    height: 480,
    gravity: [0, 0],
    floor: "green",
    // Safe: the shag crossing, which is slow enough to stop wherever you like
    // and costs a stroke for the privilege. Greedy: the ice express along the
    // top, which reaches the far wall in one but arrives with everything still
    // on it, so the bank off that wall has to be the shot you meant.
    start: [60, 60],
    cup: [690, 420],
    terrain: [
      ...room(750, 480),
      { material: "rubber", points: [[345, 225], [405, 225], [405, 285], [345, 285]] },
    ],
    zones: [
      { points: [[60, 60], [690, 60], [690, 210], [60, 210]], floor: "ice" },
      { points: [[60, 270], [690, 270], [690, 420], [60, 420]], floor: "rough" },
    ],
    // At the far end of the ice, where a shot that kept everything it left with
    // ends up. The express lane has to have somewhere to crash.
    hazards: [{ points: blob([[597, 138], [693, 150], [696, 240], [600, 234]]) }],
  },

  {
    name: "Spin Trap",
    idea: "The cup sits behind a corner with no straight line to it from anywhere in the room — plan two banks, not one.",
    par: 3,
    width: 420,
    height: 420,
    gravity: [0, 0],
    floor: "green",
    // Safe: stage in the open right-hand strip, then drop through the mouth at
    // the top of the pocket. Greedy: one long bank off the right rail that
    // turns down through the mouth in a single shot.
    start: [50, 50],
    cup: [370, 370],
    terrain: [
      ...room(420, 420),
      { material: "board", points: [[260, 200], [276, 200], [276, 412], [260, 412]] },
      { material: "board", points: [[260, 200], [370, 200], [370, 216], [260, 216]] },
    ],
  },

  {
    name: "Bumper Alley",
    idea: "A corridor of round bumpers — there is no clean line, so pick which one you're bouncing off.",
    par: 3,
    width: 560,
    height: 300,
    gravity: [0, 0],
    floor: "green",
    // Safe: creep up the middle between the bumpers in short controlled shots.
    // Greedy: hit the first bumper on its shoulder and let it throw you the
    // length of the alley — the shag along both flanks is what makes an
    // uncontrolled ricochet expensive rather than merely untidy.
    start: [50, 150],
    cup: [500, 150],
    terrain: [
      ...room(560, 300),
      { material: "rubber", points: blob([[210, 60], [246, 78], [246, 118], [210, 136], [174, 118], [174, 78]]) },
      { material: "rubber", points: blob([[210, 168], [246, 186], [246, 226], [210, 244], [174, 226], [174, 186]]) },
      { material: "rubber", points: blob([[350, 114], [386, 132], [386, 172], [350, 190], [314, 172], [314, 132]]) },
    ],
    zones: [
      { points: [[100, 8], [552, 8], [552, 46], [100, 46]], floor: "rough" },
      { points: [[100, 254], [552, 254], [552, 292], [100, 292]], floor: "rough" },
    ],
  },

  {
    name: "The Grand Maze",
    idea: "The finale: a serpentine of three corridors, each opening at the far end from the last, with sub-cups banking the two descents.",
    par: 8,
    /**
     * Sized to how far the ball actually goes. A max top-down shot on green
     * travels ~648 units, so this room's ~2300-unit route is about four good
     * strikes. An earlier draft was 1400x760 — visually mega, but fifteen-plus
     * shots of pure travel, and no search could finish it inside par.
     */
    width: 900,
    height: 560,
    gravity: [0, 0],
    floor: "green",
    // Safe: the full serpentine, right along the top, down the right-hand gap,
    // left along the middle, down the left-hand gap, right along the bottom.
    // Greedy: the breach in the first divider, a gap with water either side of
    // it that drops you straight into the middle corridor and saves the whole
    // right-hand end of the room.
    start: [60, 100],
    cup: [820, 490],
    terrain: [
      ...room(900, 560),
      // The route is right, down, left, down, right. The dividers bow rather
      // than run straight — where along one you make contact changes the
      // angle you leave with. The first is in two pieces, and the gap between
      // them is the shortcut.
      { material: "board", points: thickCurve([[8, 212], [180, 224], [330, 206]], 8) },
      { material: "board", points: thickCurve([[430, 202], [560, 214], [700, 218]], 8) },
      { material: "board", points: thickCurve([[200, 404], [430, 386], [660, 414], [892, 396]], 8) },
      // One stub in the bottom corridor so the last run isn't a free slide.
      { material: "board", points: [[470, 492], [486, 492], [486, 552], [470, 552]] },
    ],
    zones: [
      // A sand collar so a hot approach can actually stop in the cup.
      { points: blob([[852, 490], [820, 456], [788, 490], [820, 524]]), floor: "sand" },
      // Ice across one stretch of the top corridor, not the whole floor: on a
      // hole this size an all-ice floor means shots that roll for ten seconds.
      { points: [[300, 30], [600, 30], [600, 195], [300, 195]], floor: "ice" },
    ],
    hazards: [
      // The two ponds that make the breach a gamble rather than a gift.
      { points: blob([[330, 232], [386, 226], [396, 268], [340, 276]]) },
      { points: blob([[404, 232], [452, 228], [460, 270], [408, 276]]) },
    ],
    checkpoints: [
      // Through the right-hand gap into the middle corridor.
      { x: 800, y: 300, radius: 60 },
      // Through the left-hand gap into the bottom corridor.
      { x: 110, y: 470, radius: 60 },
    ],
  },
];
