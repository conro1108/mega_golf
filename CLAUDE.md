# CLAUDE.md

mega_golf is a mobile-first pixel-art physics minigolf game (static, deployed
on Vercel). Top-down, drag-to-aim slingshot, handmade holes, no gravity — skill
is banks, angles and routing. The course ends in a **mega hole**, a sprawling
multi-screen finale. `DESIGN.md` is the design source of truth.

The game shipped a second, side-view course for a while — skee-ball arcs, a
gravity vector, its own renderer and minimap. It is gone; don't reintroduce a
per-perspective branch. See "One perspective" in DESIGN.md.

TypeScript + Vite. React owns the HUD and dialogs. The game itself uses a
fixed-step ball simulation and a pixel-art canvas. Vitest tests live beside
the code as `*.test.ts`.

`npm run dev` / `npm test` / `npm run build`.

## Layout

- `src/engine/world.ts` defines hole data and materials.
- `src/engine/game.ts` handles collisions, rolling, obstacles and scoring.
- `src/engine/units.ts` defines the clock. Use world units and seconds.
- `src/holes/top-down.ts` contains the ten islands.
- `src/session.ts` handles input, aim preview, ghosts and the frame loop.
- `src/render/` draws the course. `src/ui/` owns the React shell.
- `src/audio.ts` synthesizes sound effects.
- `src/playtest/` is the headless player. It does not ship in the game.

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

Run `npm run playtest` for distributions and `npm run probe -- <hole>`
for the best line's ace rate. Check the completion tests after editing any
hole. The bot plays without backspin.

## Ghost putts

Record each shot as angle, power and optional spinAt (elapsed physics steps).
The ghost, preview and player all use the same step function. Bump the epoch
in `persistence.ts` when physics or layout changes invalidate saved shots.

## Git

This project merges straight to `main` — no feature branches or PRs.

Always commit and push after completing a piece of work, without asking for
confirmation first.
