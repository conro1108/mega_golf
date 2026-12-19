# Mega Golf

Play ten pixel-art islands from Gull Point to The Last Light. The first hole
opens immediately. The menu doubles as a scorecard and hole picker.

Drag back anywhere to aim and release to putt. Tap once during a roll to add
backspin. On a keyboard, use the arrow keys to aim and set power, Shift for
fine adjustments, Space to putt or apply backspin, and Escape to cancel.

Your first finish on each hole counts toward the round. Personal bests and
optional ghost replays stay in this browser. The island course has its own
records because the old layouts and physics are incompatible.

## Development

- Install dependencies with `npm ci` and run `npm run dev`.
- Use `npm test` for unit and course checks and `npm run build` for the static site.
- Run `npm run playtest` for score distributions and `npm run probe -- Gull` for ace rates.
- See [the design notes](DESIGN.md) for the controls, physics, and course.
