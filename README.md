# Colorfront v1 (Colors of War-inspired)

A small, faithful-inspired browser prototype of a single-screen territory control RTS in the spirit of the 1999/2001 shareware game *Colors of War*.

## v1 scope

- 1 human player vs 1 AI
- single-screen map
- real-time territory conversion
- energy economy
- 4 tools: Balloon, Drill, Chomper, Bomb
- HUD (energy, income/sec, territory %, selected tool, timer)
- win/loss state and restart flow

## Run

### Option 1: open directly

Open `index.html` in a browser.

### Option 2: local static server

From this folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Controls

- Click `Start Game` on the intro overlay to begin the match.
- Click a tool button in the bottom toolbar to select it.
- Left click on the map to place the selected tool.
- Restart using the post-match overlay button.

## Assumptions / Deviations from original

Because complete original mechanics are not publicly documented in this repository, the following v1 mechanics are explicit assumptions:

- Economy is simplified to passive income with mixed wide+tall scaling: `+3` per second, `+1` per 160 owned cells, and `+1` per 45 fortified cells.
- Tool costs, lifespans, and exact conversion strengths are inferred for gameplay pacing, not archival accuracy.
- Cells use inferred saturation strength (linear intensity) instead of binary capture; friendly influence reinforces strength, enemy influence first desaturates then flips ownership.
- Drill direction is auto-chosen by scanning straight lanes and picking the most valuable neutral/enemy line (no manual facing input in v1).
- Bomb behavior in v1 primarily neutralizes an area with partial recolor chance.
- Placement is restricted to your owned cells or neutral frontier cells up to 2 tiles away in cardinal directions, with no hopping through enemy tiles.
- Win condition combines a timed match (180 seconds) and a domination hold condition (60% control for 8 seconds).

These choices are made to keep v1 readable, fun, and easy to iterate while preserving the original game's documented spirit.
