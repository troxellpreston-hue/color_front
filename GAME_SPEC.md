# GAME_SPEC.md

## Project framing

This is a **faithful-inspired browser remake** of the Windows shareware game **Colors of War**.

Publicly documented facts support:
- top-down, real-time play
- single-screen maps
- territory control as the objective
- multiple colored players
- randomly placed bases
- placeable tools/weapons with limited lifespan
- documented/inferred tools including gatling guns, quanta energy beams, missiles, bombs, earthquakes, chompers, rejuvenation stations, balloons, and drills

Some exact mechanics of the original are undocumented. This spec therefore separates:
- **documented design anchors**
- **v1 design assumptions**

---

## 1. High-level concept

The player and AI opponent compete to cover a single-screen map in their own color.

Each side owns a base and accumulates a spendable resource over time.
The player spends that resource on tools/structures placed onto the map.
These tools either:
- spread the owner's color
- clear neutral space
- damage or erase enemy color
- support nearby owned tools

The match ends when a victory condition is met.

---

## 2. v1 target

Build one polished playable prototype with:
- 1 human player
- 1 computer opponent
- 1 map
- real-time gameplay
- 4 tool types
- basic economy
- readable territory percentages
- win/loss state
- restart flow

Out of scope for v1:
- campaign mode
- multiple maps
- level editor
- multiplayer
- advanced fog of war
- save/load
- audio
- sophisticated animation systems

---

## 3. Visual layout

### 3.1 Screen structure

Single screen containing:
- top HUD bar
- main map area
- bottom or side build toolbar

### 3.2 HUD contents

Display:
- player resource count
- player income/sec
- AI resource count optional (can be hidden if desired)
- player territory %
- AI territory %
- selected tool
- match timer optional

### 3.3 Art direction

Aim for:
- retro shareware PC strategy feel
- bold saturated territory colors
- simple textured terrain background
- chunky icons
- readable borders and ownership cues

Prefer simple vector/canvas-style rendering rather than detailed art.

---

## 4. Core gameplay loop

1. Match opens on a start overlay and begins after the player clicks Start Game.
2. Territory starts mostly neutral.
3. Each side gains resource automatically over time.
4. The player selects a tool and places it on valid map space.
5. Tools act continuously or periodically for a limited lifespan.
6. Tools spread owner color, consume neutral space, or remove enemy color.
7. Territory percentages update in real time.
8. AI periodically buys and places its own tools.
9. Match ends when timer expires or domination condition is met.

---

## 5. Map model

### 5.1 Representation

Use a 2D grid or low-resolution cell map under the hood.

Each cell stores:
- owner: neutral / player / AI
- optional terrain modifier
- optional occupying tool reference

### 5.2 Map size

For v1, choose a fixed grid size that feels readable and performant.
Example:
- 80 x 50 cells
or similar.

### 5.3 Terrain

For v1, terrain can be mostly cosmetic.
Optional later terrain types:
- normal ground
- blocked rock
- slow-spread terrain

Do not complicate v1 with too many terrain effects.

---

## 6. Bases

### 6.1 Function

Each side has one base.
Base responsibilities:
- defines initial ownership area
- provides passive income
- acts as faction anchor

### 6.2 Placement

Public descriptions mention randomly placed bases.
For v1:
- place one player base and one AI base at deterministic but separated positions
or
- randomize with minimum-distance rules

### 6.3 Base destruction

Do not implement base destruction in v1 unless needed.
Treat the game as territory competition, not base-kill combat.

---

## 7. Economy

## 7.1 Documented status

The original clearly used selectable tools/weapons, but exact income rules are not publicly documented.

## 7.2 v1 assumption

Use a simple passive economy with a wide+tall mix:

Resource name:
- Energy

Player gains:
- base passive income every second
- bonus proportional to owned territory (wide)
- bonus proportional to fortified owned territory (tall)

Recommended formula:
- +3 energy/sec flat
- + floor(territory_owned_cells / 160)
- + floor(fortified_owned_cells / 45)

Keep values easy to tune.

## 7.3 Costs

Each tool has:
- upfront energy cost
- lifespan in seconds

Costs should create meaningful tradeoffs but allow frequent actions.

---

## 8. Placement rules

The player can place tools by clicking the map.

Default rules for v1:
- tool must be placed on non-blocked map space
- placement is valid on owned territory
- placement is also valid on neutral cells 1 tile from owned territory
- placement is also valid on neutral cells 2 tiles away in cardinal directions if the intermediate tile is not enemy-owned
- placement cannot overlap another active tool
- invalid placement shows visual feedback

Keep rules simple and legible.

---

## 9. Tool roster for v1

We have partial evidence for several original tools. For v1, include a compact roster inspired by documented names and remembered behaviors.

## 9.1 Balloon

Status:
- inspired by player recollection of the original

Role:
- cheap expansion tool

Behavior:
- on placement, releases periodic “paint bursts” in a small radius
- converts neutral cells to owner color
- weak against enemy-owned cells

Cost:
- low

Lifespan:
- medium

Use case:
- early expansion

## 9.2 Drill

Status:
- inspired by player recollection of the original

Role:
- directional penetrator / expansion tool

Behavior:
- slowly pushes a narrow line of owner color outward from its facing direction
- can carve through neutral cells efficiently
- weakly damages enemy color in a straight path

Cost:
- low-medium

Lifespan:
- medium

Use case:
- controlled directional expansion

Implementation note:
- if directional placement is too complex for v1, choose nearest-enemy or nearest-neutral direction automatically.

## 9.3 Chomper

Status:
- explicitly named in public description

Role:
- neutral-space gobbler

Behavior:
- moves or expands locally through adjacent neutral cells
- rapidly converts empty/neutral territory
- poor at fighting established enemy territory

Cost:
- medium

Lifespan:
- medium

Use case:
- aggressive land grab

## 9.4 Bomb

Status:
- explicitly named in public description

Role:
- area denial / enemy-color removal

Behavior:
- after short delay, clears or neutralizes a circular area
- removes enemy ownership more effectively than it creates friendly ownership

Cost:
- medium-high

Lifespan:
- one-shot

Use case:
- disrupting concentrated enemy control

## 9.5 Rejuvenation Station

Status:
- explicitly named in public description

Role:
- support structure

Behavior:
- buffs nearby friendly tools:
  - increased rate
  - increased lifespan
  - or stronger conversion power

Cost:
- medium

Lifespan:
- long

Use case:
- strategic support

For v1, this can be omitted if 4 tools is enough. If included, keep it simple.

---

## 10. Tools deferred until later

These are documented publicly but can be deferred until after v1:
- Gatling gun
- Quanta energy beam
- Missile
- Earthquake

They can be added later as more offensive / disruptive tools.

---

## 11. Territory conversion rules

### 11.1 Cell ownership

Each cell is one of:
- neutral
- player-owned
- AI-owned

### 11.2 Conversion priority

Default rule:
- neutral cells are easiest to convert
- enemy cells require more influence to convert
- friendly cells can be reinforced but do not change color

### 11.3 Suggested strength model

Each owned cell has a saturation/strength value.

For v1:
- strength is modeled as an inferred 0–100 value per owned cell
- tool influence reinforces friendly strength
- tool influence first desaturates enemy strength, then flips ownership when enemy strength is depleted
- fortified cells (high strength) provide the tall economy bonus

### 11.4 Visuals

Map should visibly flood and shift in color over time.
This is central to the game feel.

---

## 12. Lifespan and cooldowns

Public descriptions mention limited lifespans.

For v1:
- every active tool has:
  - age
  - max lifespan
- expired tools disappear automatically

Recommended:
- cheap tools: 8–15 seconds
- stronger tools: 4–10 seconds
- support tools: 15–25 seconds

Player placement can be limited only by resources for v1.
Optional cooldowns may be added later if spam becomes excessive.

---

## 13. AI behavior

AI should be simple, readable, and tunable.

Priority order:
1. expand into nearby neutral territory
2. if behind in territory, use disruptive tool near enemy frontier
3. place support tool near clusters of its active tools
4. avoid invalid overlaps
5. spend regularly, not perfectly

AI tick:
- evaluate every 1–2 seconds

AI should feel active but beatable.

---

## 14. Victory conditions

Choose one of these for v1:

### Option A: timed match
- match lasts 3 to 5 minutes
- highest territory % at end wins

### Option B: domination threshold
- first side to reach and hold 60%+ territory for N seconds wins

Recommended:
Implement timed match first, then optionally add domination as a secondary condition.

---

## 15. UX requirements

- left click to place selected tool
- clear selected-tool highlight
- invalid placement feedback
- start button before simulation begins
- restart button after match end
- territory percentages update in real time
- brief tooltip or description for each tool

Optional:
- pause button
- hover preview radius

---

## 16. Audio and animation

For v1:
- no audio required
- minimal animations only
- prioritize readability over spectacle

Simple effects are enough:
- expanding circles
- pulse rings
- brief explosion flash
- animated ownership shimmer optional

---

## 17. Balancing guidance

Desired feel:
- fast experimentation
- visible territorial swings
- no single dominant strategy
- early cheap expansion, later disruption and support

Initial balance can be approximate.
Tune after playtesting.

---

## 18. Success criteria for v1

The prototype is successful if:
- it runs cleanly in browser
- player can place tools reliably
- map ownership visibly changes over time
- AI plays autonomously
- match ends correctly
- it feels recognizably like a Colors-of-War-style territory game

---

## 19. Assumptions and known uncertainties

The following are assumptions due to incomplete public documentation:
- exact income formula
- exact prices and lifespans
- exact conversion math
- exact tool roster available per match
- exact behavior of balloons and drills
- exact campaign/map progression logic
- exact UI layout and audiovisual presentation

These should be documented as inferred design choices, not as confirmed facts about the original game.
