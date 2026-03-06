# Colorfront (Beta MVP)

Browser RTS prototype inspired by *Colors of War*: expand, fortify, sever enemy links, and capture the opposing capital zone.

## Current gameplay

- 1v1 on a single map (`80x50` cells)
- Real-time cell ownership + strength (`0-100`)
- `Fortified` cells are strength `>= 70`
- Static capital zones centered on each base (`radius 5`)
- Connectivity-based territory: only capital-connected territory is fully active
- Isolated territory withers to neutral after a grace period
- Economy (per side): `+3/s + floor(connectedOwnedCells/160) + floor(connectedFortifiedCells/45)`
- Win condition: hold strict majority (`>50%`) of enemy capital zone for `3s`
- No player-facing match timer

## Tools

- `Balloon` (`cost 12`, `lifespan 15s`, `tick 0.36s`): cheap local spread
- `Drill` (`cost 20`, `lifespan 14s`, `tick 0.16s`): line penetration/expansion
- `Chomper` (`cost 30`, `lifespan 8s`, `tick 0.33s`): local aggressive spread
- `Bomb` (`cost 30`, `lifespan 1.5s`): strong neutralization AoE, low recolor chance
- `Sapper` (`cost 24`, `lifespan 10s`, `tick 0.30s`, radius `4`): neutralize-only pulse (no direct recolor)
- `Missile Strike` (`cost 90`, short-fuse impact): large, heavy neutralization strike
- `Quanta Beam` (`cost 110`, `lifespan 6s`, `tick 0.22s`): directional line neutralizer
- `Camp` (`cost 120`, stronghold): radius-3 reinforcement anchor, max 3 per side
- `Subcapital` (`cost 220`, stronghold): radius-5 reinforcement anchor, max 1 per side

## Territory friction (enemy cells)

Drill/Chomper are slowed and burn lifetime faster in enemy territory:

- Enemy non-fortified (`strength 1-69`): `tick x1.25`, extra age burn `+0.04`/action
- Enemy fortified (`strength >=70`):
  - `Drill`: `tick x1.6`, extra age burn `+0.44`/action (about 20 fortified cells max on fresh drill)
  - `Chomper`: `tick x1.6`, extra age burn `+0.10`/action
- Friendly/neutral: no friction penalty

## AI difficulties

- `Easy`: fixed neutral baseline profile in code (not trained, not persisted)
- `Medium`: learned profile (persisted)
- `Hard`: learned champion profile (persisted)
- Persisted/imported profiles are version-checked; incompatible profiles reset to the current tool baseline.

## In-browser trainer

Self-play evolution is built in:

- Configurable generations / candidates / games per candidate
- Candidate evaluation with fixed seeds + side swapping
- Opponents during eval: current champion and Easy baseline
- Fitness ranking:
  - wins first
  - lower average win time
  - higher average connected-territory edge at game end
  - higher average connected-strength edge at game end
  - fewer timeout games
- Controls: Start / Pause / Stop, speed (`1x/4x/8x/16x/32x/Instant`), watch toggle
- Live status/leaderboard/config panels
- AI-vs-AI timeout safety at `900s` simulation time

Watch mode notes:

- `Watch Current Match` on: runs at selected speed
- `Watch Current Match` off: runs in instant simulation mode
- Training side row above bars shows current role mapping (`Blue/Red` as `* Candidate` or `Opponent (Champion/Easy)`)
- Income disparity row shows `Blue E + income/s`, center blue-vs-red income bar, and `Red E + income/s`
- Territory row shows each side's total % and isolated %, with composition segments for connected fortified, connected occupied, isolated occupied, and neutral

## UI

- Top HUD: energy, income, territory, selected tool, difficulty, core status, pause
- Top composition bar: blue connected fortified, blue connected occupied, blue isolated, neutral, red isolated, red connected occupied, red connected fortified
- Playable neutral-cell highlights are shown only in live player-vs-AI matches (hidden in AI-vs-AI training/watch modes)
- Bottom toolbar: tool selection + status messages
- Training panel is hidden while a live player match is in progress; visible when match ends or while training runs

## Assumptions / Deviations from original

- This is a faithful-inspired remake, not an exact archival rules clone.
- Capital zones are modeled as static circles and apply passive reinforcement/neutralization pulses.
- Camp/Subcapital strongholds are inferred mechanics that can reinforce disconnected fronts and act as additional connectivity anchors while alive.
- Territory connectivity and isolated withering are inferred mechanics added for clarity and strategic legibility.
- Victory is capital-zone capture pressure, not timer or fixed territory-threshold hold.

## Persistence

When running with `server.py`, profiles persist to repo-backed JSON:

- `GET /api/ai-profiles`
- `POST /api/ai-profiles`

Stored file:

- `data/ai_profiles.json` (contains `medium` and `hard`; Easy is always code-defined baseline)

Local storage also caches medium/hard profiles in-browser.

## Run

### Recommended (with persistence API)

```bash
python3 server.py
```

Open `http://127.0.0.1:8080`.

### Static file mode

Open `index.html` directly.  
Game works, but repo-backed profile persistence API is unavailable.
