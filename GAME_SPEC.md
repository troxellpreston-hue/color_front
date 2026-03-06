# GAME_SPEC.md

## Scope

Colorfront is a browser, single-screen, territory-control RTS prototype with:

- 1 human vs 1 AI
- real-time simulation on an `80x50` cell grid
- per-cell ownership and saturation strength
- tool-based expansion and neutralization
- tunable AI profiles and in-browser self-play training

## Core model

Each cell stores:

- `owner`: neutral / blue(player) / red(ai)
- `strength`: `0-100`
- `connected`: whether the cell is linked (4-direction) to that side's connectivity anchors

Rules:

- enemy influence reduces strength first
- ownership flips only after strength is depleted
- `fortified` means `strength >= 70`
- disconnected owned cells are `isolated`

## Capital zones (static)

Each side has a fixed capital zone:

- center: side spawn/base dot
- radius: `5` cells
- shape/location never changes during a match

Assumption:

- capital zones passively reinforce control once per second
- friendly cells are reinforced
- neutral cells are recolored to low-strength friendly control
- enemy cells are weakened toward neutral (not instantly flipped)

## Connectivity and isolation

Connectivity is recomputed in 4 directions.

Connectivity anchors:

- main capital zone
- living friendly stronghold zones (`Camp`, `Subcapital`)

For isolated cells:

- no tool placement allowed on isolated owned cells
- isolated cells cannot anchor neutral frontier placement
- grace period: `1.5s`
- after grace, strength decays by `8/s` toward neutral
- reconnecting to the capital-linked blob immediately stops decay

## Economy

Each side gains energy continuously from connected control only:

- `+3` base
- `+ floor(connectedOwnedCells / 160)` wide bonus
- `+ floor(connectedFortifiedCells / 45)` tall bonus

## Match flow and victory

- Player starts via overlay `Start Game`
- No player-facing match timer
- Win condition: hold strict majority (`>50%`) of enemy capital zone for `3s`
- Loss condition: enemy holds strict majority of your capital zone for `3s`
- Territory % remains informational only

Trainer/headless safety:

- hard timeout at `900s`
- timeout resolution: connected territory %, then connected strength, then draw

## Tools

### Balloon

- Cost `12`
- Lifespan `15s`
- Tick `0.36s`
- Cheap local expansion

### Drill

- Cost `20`
- Lifespan `14s`
- Tick `0.16s`
- Strong directional/linear expansion

### Chomper

- Cost `30`
- Lifespan `8s`
- Tick `0.33s`
- Aggressive local spread

### Bomb

- Cost `30`
- Lifespan `1.5s` (short burst)
- Primarily neutralizes area
- Base neutralization `22`
- Extra strip `8` on fortified targets (`>=70`)
- Limited recolor chance (`15%`)

### Sapper

- Cost `24`
- Lifespan `10s`
- Tick `0.30s`
- Radius `4`
- Neutralize-only pulse (`18` per affected non-neutral cell)
- Converts to neutral when strength reaches `<=0`

### Missile Strike

- Cost `90`
- Lifespan `1.4s` (short fuse impact)
- Strong large-radius neutralization
- Better at stripping fortified enemy cells than Bomb

### Quanta Beam

- Cost `110`
- Lifespan `6s`
- Tick `0.22s`
- Directional line neutralizer with light recolor pressure

### Camp (Stronghold)

- Cost `120`
- Static structure
- Zone radius `3`
- Pulses reinforcement/conversion even when disconnected from main capital
- Destroyed if enemy holds strict majority of its zone for `3s`
- Max `3` per side

### Subcapital (Stronghold)

- Cost `220`
- Static structure
- Zone radius `5`
- Stronger pulse than Camp
- Acts as an additional connectivity anchor while alive
- Destroyed if enemy holds strict majority of its zone for `3s`
- Max `1` per side

## Enemy territory friction

Applies to Drill/Chomper actions when tool head is in enemy cells:

- Enemy non-fortified (`1-69`): tick multiplier `1.25`, extra age burn `+0.04`
- Enemy fortified (`>=70`): tick multiplier `1.6`
  - Drill extra age burn: `+0.44`
  - Chomper extra age burn: `+0.10`

Result target:

- Fresh Drill crosses about `20` fortified enemy cells before expiry.

## Placement

Player placement is valid on:

- connected owned cells
- neutral cells adjacent to connected owned frontier
- neutral cells up to 2 tiles in cardinal direction from connected territory (no enemy hop)

Invalid placements are rejected with visual/message feedback.

## AI profiles

Profiles parameterize decision-making (tool weights, behind behavior, frontier bias, cadence, placement jitter/attempts).

Difficulties:

- `Easy`: fixed baseline in code, intentionally stable and non-trained
- `Medium`: evolved profile
- `Hard`: evolved champion profile

Compatibility rule:

- learned profiles are versioned with the active tool roster
- incompatible persisted/imported profiles are reset to the current baseline template

## Self-play trainer

In-browser evolutionary loop:

- default budget: `12` generations, `20` candidates, `10` games/candidate (user-configurable)
- reproducible seeds
- side-swapped evaluation
- opponents: current champion and Easy baseline
- ranking:
  - wins first
  - lower average win time
  - higher average connected-territory edge at match end
  - higher average connected-strength edge at match end
  - fewer timeout games
- selection: elitism + mutation from top performers

Playback modes:

- watch at `1x/4x/8x/16x/32x`
- `Instant` simulation when watch is off

## UI surfaces

- Top HUD: energy, income, territory %, selected tool, difficulty, core status, pause
- Top training side designation row (training only): blue and red role labels showing candidate/opponent mapping
- Top territory row:
  - blue and red overall % summaries (including isolated %)
  - center territory composition bar:
    - blue connected fortified
    - blue connected occupied
    - blue isolated occupied
    - neutral
    - red isolated occupied
    - red connected occupied
    - red connected fortified
- Top income row (training only):
  - blue energy + income/s
  - center income disparity bar
  - red energy + income/s
- Trainer panel:
  - start/pause/stop
  - generation/candidate/game settings
  - speed + watch controls
  - status, leaderboard, active config
  - profile export/import

Behavior:

- trainer panel hides during active player matches
- trainer panel shows while training or when match is not actively running
- playable neutral placement highlights are visible only in player-vs-AI mode

## Persistence

With `server.py`:

- API endpoints:
  - `GET /api/ai-profiles`
  - `POST /api/ai-profiles`
- file-backed storage: `data/ai_profiles.json`

Persistence policy:

- only `medium` and `hard` are persisted
- `easy` is always rebuilt from code baseline on load/import
