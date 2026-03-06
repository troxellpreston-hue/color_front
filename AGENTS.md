# AGENTS.md

## Project purpose

This repository contains a small browser-game remake inspired by the 1999/2001 Windows shareware game **Colors of War**.

The goal is **not** to build a perfect archival reconstruction. Public information about the original game is incomplete. The goal is to build a **faithful-feeling playable remake** that captures the core loop:

- top-down, single-screen territorial control
- multiple colored players competing for map coverage
- a real-time, mouse-driven interface
- placeable tools / structures / weapons that spread your color or disrupt enemy color
- simple but readable strategy
- single-player human vs AI as the initial target

When original-game behavior is undocumented, prefer:
1. clarity
2. fun
3. simplicity
4. easy iteration

Document all assumptions clearly.

## Tech stack

Use plain:

- HTML
- CSS
- JavaScript

Do not add frameworks.
Do not add a build step.
Do not add TypeScript.
Do not add external dependencies unless explicitly requested.

The game should run by opening `index.html` directly in a browser, or via a tiny local static server.

## Scope discipline

Keep v1 intentionally small.

Target v1:
- one playable map
- one human player vs one AI
- real-time gameplay
- visible territory coloring
- an economy/resource loop
- 3 to 5 tool types
- win/loss condition
- restart button
- basic HUD

Do not implement campaign mode, map editor, audio system, settings menu, save/load, multiplayer, particles-heavy effects, or advanced balancing unless explicitly requested.

## Architecture expectations

Prefer a small modular structure even in plain JS.

Suggested files:
- `index.html`
- `styles.css`
- `game.js`

If needed, split into:
- `src/state.js`
- `src/render.js`
- `src/systems.js`
- `src/ai.js`
- `src/config.js`

But keep the project lightweight.

## Design principles

Prioritize:
- simple readable code
- deterministic game rules where practical
- highly legible territory ownership
- responsive controls
- quick restart / iteration
- clear comments around any inferred mechanics

Avoid:
- overengineering
- premature abstraction
- giant class hierarchies
- hidden magic constants without explanation

## Original-game fidelity policy

Publicly documented mechanics from the original include:
- top-down real-time strategy gameplay
- territory acquisition as the core objective
- single-screen maps
- randomly placed bases
- tools/weapons such as gatling guns, quanta energy beams, missiles, bombs, earthquakes, chompers, rejuvenation stations
- public recollections also mention balloons and drills

Because full original rules are not publicly documented in this repo, do not claim exact faithfulness.
Instead:
- preserve the spirit and feel
- mark inferred mechanics in comments and docs
- prefer a “faithful-inspired remake” framing

## UI expectations

The UI should feel like an early-2000s PC strategy / shareware game:
- straightforward
- colorful
- slightly chunky
- highly readable
- functional over flashy

Use:
- strong color ownership on the map
- a top or side toolbar for build actions
- visible resource display
- visible selected tool
- visible territory percentages

## AI expectations

AI for v1 should be simple and understandable:
- spend resources periodically
- prefer expanding into neutral territory
- occasionally attack nearby enemy territory
- do not cheat unless explicitly documented
- keep logic readable and easy to tune

## Validation expectations

Whenever making meaningful changes:
- run the game locally
- verify the main loop works
- verify no obvious JS console errors
- verify win/loss can occur
- verify the AI takes actions
- update `README.md` if run instructions change

## Documentation expectations

Maintain:
- `README.md` with run instructions and a short project summary
- `GAME_SPEC.md` as the source of truth for mechanics
- a short “Assumptions / Deviations from original” section in `README.md`

If you introduce a mechanic not explicitly supported by available source material, document it as an assumption rather than implying it is canonical.

## Implementation style

When working on tasks:
1. read `GAME_SPEC.md`
2. implement the smallest viable version
3. test locally
4. fix obvious issues
5. keep scope tight
6. summarize what was assumed vs documented