# Life Study: fictional spatial neighborhood

From `experiments/spatial`, run `npm run build`, then open `dist/index.html` directly in a WebGL-capable desktop or mobile browser. This is an actual navigable procedural 3D environment, with perspective projection, depth-tested cube geometry, directional lighting, streets, sidewalks, four buildings, building collision bounds, a first-person agent position/orientation, proximity and target-bearing guidance. It is **not** created by World Labs or Atlas, not a learned spatial model, not a representation of actual geography, and not a simulation of real people.

## Explore

- W/A/S/D walk or strafe; left/right arrow turns, up/down arrow looks; drag on the canvas to look around. Touch and hold the onscreen movement/turn buttons on mobile. Release the control to stop.
- Walk outside the home, library, job center, or community hall. Building volumes and world boundaries block walking; entrances are external interaction zones, not interior rooms.
- Choose one of the two previously generated society paths. A target label and compass-like direction guide you to the next recorded decision's location. The Replay button becomes available within 2.5 fictional spatial units of the appropriate entrance. Each accepted move advances one recorded day and shows the next day’s observed start state after dawn events (or final end-of-day state on day 30), exactly from the kernel fixture. Walking does not advance the simulation clock.
- Spatial pose/collision and simulation replay are deliberately separate. The browser does not run a new policy, recompute society state, or allow unrecorded actions. The generated sample is obtained by running the existing sibling society kernel CLI during the local build (current-gates setting, two paths); no generative AI is invoked. Decorative trees are visual-only.

## Build and test

Node 22+, no dependencies. `npm run build` runs the sibling society CLI and embeds local geometry and its exact sample in one HTML file. Generated sample and dist are ignored; a source checkout includes no generated data or binaries. `npm test` builds and tests actual cube geometry and perspective matrix, collision, reachable entrances with continuous movement, action-to-location gates, bounded movement, and fixture integrity. No network, storage APIs, accounts or external assets. The CSP blocks network access.

Real browser/pixel verification remains outstanding: the available Chromium launcher cannot run because its underlying executable is absent. This is a procedural prototype with a real WebGL rendering implementation, not a claim that pixels were inspected or tested on a particular phone. No deployment/publication.

License: AGPL-3.0-only, aligned with the existing project.
