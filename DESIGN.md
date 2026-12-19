# Mega Golf design notes

## The round

The player starts on the first tee. The entire coast stays in view through
aiming, striking and settling. In portrait the island turns a quarter turn and
the flag, trees and horizon stay upright. The inverse screen projection keeps
the shot aligned with the pull. Rotating a phone cancels an unfinished drag.

The scorecard doubles as the hole picker. First finishes count toward the
round. Replaying a hole can improve the personal best without rewriting the
card. When every hole has a score, the player can start another round. The
round is in memory and personal bests live in local storage.

## Shot design

Pull back anywhere. The initial six CSS pixels are a dead zone. A slight
curve gives extra travel to short putts. The power gauge represents a
fraction of full carry on the same surface. The dotted guide samples a copy
of the live simulation at intervals along the actual path. It stops after 21
samples so the player still has to read long banks. A gold dot marks a
predicted stop, drop or water entry within that range.

A second tap during a roll applies backspin once. It leaves 52% of the
current velocity, or roughly 27% of the remaining distance on flat grass.
This gives the player a chance to save a hot putt after a bank. A ghost
record stores the simulation step of that tap alongside the launch angle
and speed. Sound, camera layout and animation timing have no effect on the
replay.

## Course

| Hole | Player decision |
| --- | --- |
| Gull Point | Judge distance on an open line between two bunkers. |
| Hook Bay | Use the curved timber or roll just under the headland. |
| Skipping Stones | Pick the shoulder of a spring bumper. |
| Tidal Cut | Cross the rough and split the ponds, or take a wider line. |
| Jet Stream | Use the launch pad to carry a shot across sand. |
| Frost Line | Use ice to slip behind a bowed rail. |
| Twin Tunnels | Find an entry angle that survives the portal exit. |
| Undertow | Chain boosts or take the narrow outer path. |
| Switchback | Use a portal to skip the first turn or weave past the pond. |
| The Last Light | Navigate three lanes, with two checkpoints to protect long shots. |

## Simulation

The ball moves at 120 fixed steps per second. The same step function drives
play, preview, replay and automated tests. Coordinates, velocities and
accelerations use world units and seconds. A full shot on grass carries
about 641 units, from speed squared divided by twice the rolling deceleration.
The fastest shot travels less than one ball radius per tick.

The renderer and solver share a sampled coastline and obstacle polygons.
For each overlapping edge, the closest point gives the contact normal. The
solver moves the ball out of penetration and reflects the incoming normal
velocity, retaining a separate fraction of tangential speed. Spring bumpers
supply a minimum rebound. Each launch pad can fire once per putt, while a
portal rearms after the ball leaves the destination.

The cup checks both approach speed and lateral offset. Centered shots can
drop faster than grazing shots. A small inward acceleration guides slow
balls over the rim. Water charges one stroke and returns the ball to the
last safe position, which a crossed checkpoint can advance mid-shot.

## Art and feedback

The canvas uses integer pixel drawing and nearest-neighbor scaling. Static
sea and island layers are cached for each viewport. Waves, birds, the boat,
the flag, trails and impacts animate separately. The palette moves from
daylight through sunset to twilight. Reduced-motion mode freezes ambient
motion. The sounds are synthesized in the browser after a user gesture.

## Balance checks

Run `npm run playtest` to compare careful and bold approaches with noisy
input. The bot only plans the launch. It never uses backspin, so every
hole has to work without it. Run `npm test` to check the steady bot can
finish each hole within twice par and that the tee, cup and bunkers are
playable. A physics or layout change that invalidates saved shots needs a
new storage prefix in `src/persistence.ts`.
