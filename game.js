(() => {
  const GRID_W = 80;
  const GRID_H = 50;
  const CELL = 12;

  const OWNERS = {
    NEUTRAL: 0,
    PLAYER: 1,
    AI: 2,
  };

  const COLORS = {
    0: "#5f6a73",
    1: "#43a7f3",
    2: "#f06258",
  };
  const NEUTRAL_RGB = hexToRgb(COLORS[OWNERS.NEUTRAL]);
  const PLAYER_RGB = hexToRgb(COLORS[OWNERS.PLAYER]);
  const AI_RGB = hexToRgb(COLORS[OWNERS.AI]);

  const MAX_STRENGTH = 100;
  const FORTIFIED_THRESHOLD = 70;

  const TOOLS = {
    balloon: {
      label: "Balloon",
      cost: 12,
      lifespan: 15,
      tick: 0.36,
    },
    drill: {
      label: "Drill",
      cost: 20,
      lifespan: 14,
      tick: 0.16,
    },
    chomper: {
      label: "Chomper",
      cost: 30,
      lifespan: 8,
      tick: 0.33,
    },
    bomb: {
      label: "Bomb",
      cost: 30,
      lifespan: 1.5,
      tick: 0,
    },
    sapper: {
      label: "Sapper",
      cost: 24,
      lifespan: 10,
      tick: 0.3,
    },
  };

  const MATCH_SECONDS = 180;
  const DOMINATION_TARGET = 0.7;
  const DOMINATION_HOLD_SECONDS = 8;

  const BASES = {
    player: { x: 12, y: 25 },
    ai: { x: 67, y: 25 },
  };

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const startOverlay = document.getElementById("start-overlay");
  const startButton = document.getElementById("start-button");
  const overlay = document.getElementById("status-overlay");
  const statusTitle = document.getElementById("status-title");
  const statusText = document.getElementById("status-text");
  const restartButton = document.getElementById("restart-button");
  const pauseButton = document.getElementById("pause-button");
  const messageEl = document.getElementById("message");

  const hud = {
    playerEnergy: document.getElementById("player-energy"),
    playerIncome: document.getElementById("player-income"),
    playerTerritory: document.getElementById("player-territory"),
    aiTerritory: document.getElementById("ai-territory"),
    selectedTool: document.getElementById("selected-tool"),
    timeLeft: document.getElementById("time-left"),
  };

  const toolButtons = Array.from(document.querySelectorAll(".tool-btn"));

  let state = null;
  let lastTs = 0;

  function createGrid() {
    return new Uint8Array(GRID_W * GRID_H);
  }

  function createStrengthGrid() {
    return new Uint8Array(GRID_W * GRID_H);
  }

  function idx(x, y) {
    return y * GRID_W + x;
  }

  function inBounds(x, y) {
    return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
  }

  function ownerAt(x, y) {
    if (!inBounds(x, y)) {
      return OWNERS.NEUTRAL;
    }
    return state.grid[idx(x, y)];
  }

  function setOwner(x, y, owner) {
    if (!inBounds(x, y)) {
      return;
    }
    state.grid[idx(x, y)] = owner;
  }

  function strengthAt(x, y) {
    if (!inBounds(x, y)) {
      return 0;
    }
    return state.strength[idx(x, y)];
  }

  function setStrength(x, y, strength) {
    if (!inBounds(x, y)) {
      return;
    }
    const clamped = Math.max(0, Math.min(MAX_STRENGTH, Math.round(strength)));
    state.strength[idx(x, y)] = clamped;
  }

  function setCell(x, y, owner, strength) {
    setOwner(x, y, owner);
    setStrength(x, y, owner === OWNERS.NEUTRAL ? 0 : strength);
  }

  function randomChoice(items) {
    return items[(Math.random() * items.length) | 0];
  }

  function directionScore(owner, x, y, dx, dy) {
    let score = 0;
    for (let i = 1; i <= 9; i += 1) {
      const tx = x + dx * i;
      const ty = y + dy * i;
      if (!inBounds(tx, ty)) {
        break;
      }
      const cellOwner = ownerAt(tx, ty);
      if (cellOwner === owner) {
        score -= 1;
      } else if (cellOwner === OWNERS.NEUTRAL) {
        score += 2;
      } else {
        score += 3;
      }
    }
    return score;
  }

  function chooseDrillDirection(owner, x, y) {
    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];

    let best = dirs[0];
    let bestScore = -Infinity;
    for (const dir of dirs) {
      const score = directionScore(owner, x, y, dir.dx, dir.dy);
      if (score > bestScore) {
        bestScore = score;
        best = dir;
      }
    }

    // Assumption: v1 drill auto-faces toward the highest-value straight lane (neutral/enemy-heavy).
    return best;
  }

  function distance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function canPlace(owner, x, y) {
    if (!inBounds(x, y)) {
      return false;
    }
    if (state.activeTools.some((tool) => tool.alive && tool.x === x && tool.y === y)) {
      return false;
    }

    const ownedBy = ownerAt(x, y);
    const enemy = owner === OWNERS.PLAYER ? OWNERS.AI : OWNERS.PLAYER;
    if (ownedBy === enemy) {
      return false;
    }

    if (ownedBy === owner) {
      return true;
    }

    // Assumption: v1 placement allows one-tile frontier placement and controlled two-tile reach.
    const cardinal = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];

    // 1 tile away from owned territory is always valid on neutral.
    for (const dir of cardinal) {
      if (ownerAt(x + dir.dx, y + dir.dy) === owner) {
        return true;
      }
    }

    // 2 tiles away is valid if the middle tile is not enemy territory.
    // This prevents hopping through an enemy line.
    for (const dir of cardinal) {
      const nearX = x + dir.dx;
      const nearY = y + dir.dy;
      const farX = x + dir.dx * 2;
      const farY = y + dir.dy * 2;
      if (ownerAt(farX, farY) === owner && ownerAt(nearX, nearY) !== enemy) {
        return true;
      }
    }

    return false;
  }

  function setMessage(text, isError = false) {
    messageEl.textContent = text;
    messageEl.style.color = isError ? "#ffd3d0" : "#e1e8f7";
    messageEl.style.borderColor = isError ? "#c56d72" : "#45659e";
  }

  function paintCell(toolOwner, x, y, mode) {
    if (!inBounds(x, y)) {
      return;
    }

    const current = ownerAt(x, y);
    const currentStrength = strengthAt(x, y);

    if (mode === "neutralize") {
      if (current !== OWNERS.NEUTRAL && currentStrength > 0) {
        const next = currentStrength - 16;
        if (next <= 0) {
          setCell(x, y, OWNERS.NEUTRAL, 0);
        } else {
          setStrength(x, y, next);
        }
      }
      return;
    }

    const power = mode === "aggressive" ? 14 : 8;
    if (current === toolOwner) {
      setStrength(x, y, currentStrength + power);
      return;
    }

    if (current === OWNERS.NEUTRAL) {
      setCell(x, y, toolOwner, power);
      return;
    }

    const reduced = currentStrength - power;
    if (reduced > 0) {
      setStrength(x, y, reduced);
      return;
    }

    const overflow = Math.abs(reduced);
    const captureStrength = Math.max(6, Math.floor(power * 0.45) + overflow);
    setCell(x, y, toolOwner, captureStrength);
  }

  function neutralizeCell(toolOwner, x, y, basePower, fortifiedEnemyBonus = 0) {
    if (!inBounds(x, y)) {
      return;
    }

    const current = ownerAt(x, y);
    if (current === OWNERS.NEUTRAL) {
      return;
    }

    const currentStrength = strengthAt(x, y);
    if (currentStrength <= 0) {
      setCell(x, y, OWNERS.NEUTRAL, 0);
      return;
    }

    let totalPower = basePower;
    const enemyFortified =
      current !== toolOwner &&
      currentStrength >= FORTIFIED_THRESHOLD;
    if (enemyFortified) {
      totalPower += fortifiedEnemyBonus;
    }

    const next = currentStrength - totalPower;
    if (next <= 0) {
      setCell(x, y, OWNERS.NEUTRAL, 0);
    } else {
      setStrength(x, y, next);
    }
  }

  function applyBurst(tool, radius, aggressive = false) {
    const mode = aggressive ? "aggressive" : "normal";
    for (let y = tool.y - radius; y <= tool.y + radius; y += 1) {
      for (let x = tool.x - radius; x <= tool.x + radius; x += 1) {
        const dx = x - tool.x;
        const dy = y - tool.y;
        if (dx * dx + dy * dy <= radius * radius) {
          paintCell(tool.owner, x, y, mode);
        }
      }
    }
  }

  function updateBalloon(tool) {
    applyBurst(tool, 3, false);
  }

  function getEnemyOwner(owner) {
    return owner === OWNERS.PLAYER ? OWNERS.AI : OWNERS.PLAYER;
  }

  function getEnemyFriction(tool) {
    if (tool.type !== "drill" && tool.type !== "chomper") {
      return { tickMult: 1, ageBurn: 0 };
    }

    const currentOwner = ownerAt(tool.headX, tool.headY);
    const enemyOwner = getEnemyOwner(tool.owner);
    if (currentOwner !== enemyOwner) {
      return { tickMult: 1, ageBurn: 0 };
    }

    const currentStrength = strengthAt(tool.headX, tool.headY);
    if (currentStrength >= FORTIFIED_THRESHOLD) {
      if (tool.type === "drill") {
        return { tickMult: 1.6, ageBurn: 0.44 };
      }
      return { tickMult: 1.6, ageBurn: 0.1 };
    }
    return { tickMult: 1.25, ageBurn: 0.04 };
  }

  function updateDrill(tool) {
    if (!tool.dx && !tool.dy) {
      tool.dx = 1;
    }
    tool.headX += tool.dx;
    tool.headY += tool.dy;
    if (!inBounds(tool.headX, tool.headY)) {
      tool.headX -= tool.dx;
      tool.headY -= tool.dy;
      tool.dx *= -1;
      tool.dy *= -1;
      return;
    }

    for (let i = 0; i < 3; i += 1) {
      const tx = tool.headX - tool.dx * i;
      const ty = tool.headY - tool.dy * i;
      paintCell(tool.owner, tx, ty, "aggressive");
    }
    const sideX = tool.dy;
    const sideY = tool.dx;
    paintCell(tool.owner, tool.headX + sideX, tool.headY + sideY, "normal");
    paintCell(tool.owner, tool.headX - sideX, tool.headY - sideY, "normal");
  }

  function updateChomper(tool) {
    const neighbors = [
      { x: tool.headX + 1, y: tool.headY },
      { x: tool.headX - 1, y: tool.headY },
      { x: tool.headX, y: tool.headY + 1 },
      { x: tool.headX, y: tool.headY - 1 },
    ].filter((p) => inBounds(p.x, p.y));

    if (!neighbors.length) {
      return;
    }

    const neutral = neighbors.filter((p) => ownerAt(p.x, p.y) === OWNERS.NEUTRAL);
    const enemy = neighbors.filter((p) => ownerAt(p.x, p.y) !== OWNERS.NEUTRAL && ownerAt(p.x, p.y) !== tool.owner);
    const next = neutral.length ? randomChoice(neutral) : enemy.length ? randomChoice(enemy) : randomChoice(neighbors);

    tool.headX = next.x;
    tool.headY = next.y;

    paintCell(tool.owner, tool.headX, tool.headY, "normal");
    paintCell(tool.owner, tool.headX + 1, tool.headY, "normal");
    paintCell(tool.owner, tool.headX - 1, tool.headY, "normal");
    paintCell(tool.owner, tool.headX, tool.headY + 1, "normal");
    paintCell(tool.owner, tool.headX, tool.headY - 1, "normal");
  }

  function updateSapper(tool) {
    for (let y = tool.y - 4; y <= tool.y + 4; y += 1) {
      for (let x = tool.x - 4; x <= tool.x + 4; x += 1) {
        const dx = x - tool.x;
        const dy = y - tool.y;
        if (dx * dx + dy * dy <= 16) {
          neutralizeCell(tool.owner, x, y, 18, 0);
        }
      }
    }
  }

  function updateBomb(tool, dt) {
    tool.fuse -= dt;
    if (!tool.exploded && tool.fuse <= 0) {
      tool.exploded = true;
      for (let y = tool.y - 4; y <= tool.y + 4; y += 1) {
        for (let x = tool.x - 4; x <= tool.x + 4; x += 1) {
          const dx = x - tool.x;
          const dy = y - tool.y;
          if (dx * dx + dy * dy <= 16) {
            // Assumption: bomb mostly strips existing ownership to neutral instead of direct recolor.
            neutralizeCell(tool.owner, x, y, 22, 8);
            if (Math.random() < 0.15) {
              paintCell(tool.owner, x, y, "aggressive");
            }
          }
        }
      }
      state.visualEffects.push({ type: "blast", x: tool.x, y: tool.y, age: 0, ttl: 0.45 });
    }
  }

  function createTool(type, owner, x, y) {
    const spec = TOOLS[type];
    const tool = {
      type,
      owner,
      x,
      y,
      age: 0,
      ttl: spec.lifespan,
      tickEvery: spec.tick,
      tickAge: 0,
      alive: true,
      headX: x,
      headY: y,
      dx: 0,
      dy: 0,
      fuse: 0.95,
      exploded: false,
    };

    if (type === "drill") {
      const target = chooseDrillDirection(owner, x, y);
      tool.dx = target.dx;
      tool.dy = target.dy;
    }

    return tool;
  }

  function placeTool(owner, type, x, y) {
    const spec = TOOLS[type];
    const bank = owner === OWNERS.PLAYER ? state.playerEnergy : state.aiEnergy;

    if (bank < spec.cost) {
      return false;
    }
    if (!canPlace(owner, x, y)) {
      return false;
    }

    if (owner === OWNERS.PLAYER) {
      state.playerEnergy -= spec.cost;
    } else {
      state.aiEnergy -= spec.cost;
    }

    state.activeTools.push(createTool(type, owner, x, y));
    return true;
  }

  function computeTerritory() {
    let player = 0;
    let ai = 0;
    let playerFortified = 0;
    let aiFortified = 0;
    for (let i = 0; i < state.grid.length; i += 1) {
      if (state.grid[i] === OWNERS.PLAYER) {
        player += 1;
        if (state.strength[i] >= FORTIFIED_THRESHOLD) {
          playerFortified += 1;
        }
      } else if (state.grid[i] === OWNERS.AI) {
        ai += 1;
        if (state.strength[i] >= FORTIFIED_THRESHOLD) {
          aiFortified += 1;
        }
      }
    }
    const total = GRID_W * GRID_H;
    state.playerTerritory = player / total;
    state.aiTerritory = ai / total;
    state.playerFortified = playerFortified;
    state.aiFortified = aiFortified;
  }

  function applyBaseSeed() {
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const pd = distance({ x, y }, BASES.player);
        const ad = distance({ x, y }, BASES.ai);
        if (pd <= 4) {
          setCell(x, y, OWNERS.PLAYER, 62);
        } else if (ad <= 4) {
          setCell(x, y, OWNERS.AI, 62);
        }
      }
    }
  }

  function initState() {
    state = {
      grid: createGrid(),
      strength: createStrengthGrid(),
      activeTools: [],
      visualEffects: [],
      playerEnergy: 40,
      aiEnergy: 40,
      selectedTool: "balloon",
      matchTime: MATCH_SECONDS,
      gameOver: false,
      dominationClock: { player: 0, ai: 0 },
      incomeTick: 0,
      aiTick: 0,
      flashInvalid: null,
      winner: null,
      playerFortified: 0,
      aiFortified: 0,
      matchStarted: false,
      paused: false,
    };

    applyBaseSeed();
    computeTerritory();
    setMessage("Press Start Game to begin.");
    startOverlay.classList.remove("hidden");
    overlay.classList.add("hidden");
  }

  function startMatch() {
    state.matchStarted = true;
    startOverlay.classList.add("hidden");
    setMessage("Click the map to place the selected tool.");
  }

  function togglePause() {
    if (state.gameOver || !state.matchStarted) {
      return;
    }
    state.paused = !state.paused;
    setMessage(state.paused ? "Match paused." : "Match resumed.");
  }

  function updateEconomy(dt) {
    state.incomeTick += dt;
    if (state.incomeTick < 1) {
      return;
    }

    while (state.incomeTick >= 1) {
      state.incomeTick -= 1;
      computeTerritory();

      // Assumption: mixed wide/tall economy from territory + fortified saturation.
      const rates = getIncomeRates();
      state.playerEnergy += rates.player;
      state.aiEnergy += rates.ai;
    }
  }

  function getIncomeRates() {
    const playerOwnedCells = Math.floor(state.playerTerritory * GRID_W * GRID_H);
    const aiOwnedCells = Math.floor(state.aiTerritory * GRID_W * GRID_H);
    const playerWide = Math.floor(playerOwnedCells / 160);
    const aiWide = Math.floor(aiOwnedCells / 160);
    const playerTall = Math.floor(state.playerFortified / 45);
    const aiTall = Math.floor(state.aiFortified / 45);
    return {
      player: 3 + playerWide + playerTall,
      ai: 3 + aiWide + aiTall,
    };
  }

  function hexToRgb(hex) {
    const value = hex.replace("#", "");
    const num = Number.parseInt(value, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }

  function mixRgb(a, b, t) {
    const m = Math.max(0, Math.min(1, t));
    return {
      r: Math.round(a.r + (b.r - a.r) * m),
      g: Math.round(a.g + (b.g - a.g) * m),
      b: Math.round(a.b + (b.b - a.b) * m),
    };
  }

  function darkenRgb(color, factor) {
    return {
      r: Math.round(color.r * factor),
      g: Math.round(color.g * factor),
      b: Math.round(color.b * factor),
    };
  }

  function rgbToCss(color) {
    return `rgb(${color.r}, ${color.g}, ${color.b})`;
  }

  function findAITargetCell() {
    const frontier = [];
    for (let y = 1; y < GRID_H - 1; y += 1) {
      for (let x = 1; x < GRID_W - 1; x += 1) {
        if (ownerAt(x, y) !== OWNERS.AI) {
          continue;
        }
        const n = [
          ownerAt(x + 1, y),
          ownerAt(x - 1, y),
          ownerAt(x, y + 1),
          ownerAt(x, y - 1),
        ];
        if (n.includes(OWNERS.NEUTRAL) || n.includes(OWNERS.PLAYER)) {
          frontier.push({ x, y });
        }
      }
    }

    if (frontier.length) {
      return randomChoice(frontier);
    }

    return { x: BASES.ai.x + ((Math.random() * 6) | 0) - 3, y: BASES.ai.y + ((Math.random() * 6) | 0) - 3 };
  }

  function findOwnerFrontier(owner, targetOwner = null) {
    const frontier = [];
    const enemy = owner === OWNERS.PLAYER ? OWNERS.AI : OWNERS.PLAYER;
    for (let y = 1; y < GRID_H - 1; y += 1) {
      for (let x = 1; x < GRID_W - 1; x += 1) {
        if (ownerAt(x, y) !== owner) {
          continue;
        }
        const n = [
          ownerAt(x + 1, y),
          ownerAt(x - 1, y),
          ownerAt(x, y + 1),
          ownerAt(x, y - 1),
        ];
        if (targetOwner == null) {
          if (n.includes(OWNERS.NEUTRAL) || n.includes(enemy)) {
            frontier.push({ x, y });
          }
        } else if (n.includes(targetOwner)) {
          frontier.push({ x, y });
        }
      }
    }
    return frontier;
  }

  function findFortifiedEnemyFrontier(owner) {
    const frontier = findOwnerFrontier(owner);
    const enemy = getEnemyOwner(owner);
    return frontier.filter((cell) => {
      const neighbors = [
        { x: cell.x + 1, y: cell.y },
        { x: cell.x - 1, y: cell.y },
        { x: cell.x, y: cell.y + 1 },
        { x: cell.x, y: cell.y - 1 },
      ];
      return neighbors.some((p) => inBounds(p.x, p.y) && ownerAt(p.x, p.y) === enemy && strengthAt(p.x, p.y) >= FORTIFIED_THRESHOLD);
    });
  }

  function aiAct() {
    const affordable = Object.entries(TOOLS)
      .filter(([, spec]) => state.aiEnergy >= spec.cost)
      .map(([type]) => type);

    if (!affordable.length) {
      return;
    }

    let choice = "balloon";
    const behind = state.aiTerritory + 0.05 < state.playerTerritory;
    const fortifiedFrontier = findFortifiedEnemyFrontier(OWNERS.AI);
    const canSapper = fortifiedFrontier.length > 0 && affordable.includes("sapper");
    if (canSapper && ((behind && Math.random() < 0.7) || (!behind && Math.random() < 0.3))) {
      choice = "sapper";
    } else if (behind && affordable.includes("bomb")) {
      choice = "bomb";
    } else if (behind && affordable.includes("drill")) {
      choice = "drill";
    } else if (affordable.includes("chomper") && Math.random() < 0.2) {
      choice = "chomper";
    } else if (affordable.includes("drill") && Math.random() < 0.5) {
      choice = "drill";
    } else if (affordable.includes("balloon")) {
      choice = "balloon";
    }

    let candidates = [];
    if (choice === "bomb") {
      candidates = findOwnerFrontier(OWNERS.AI, OWNERS.PLAYER);
    } else if (choice === "sapper") {
      candidates = fortifiedFrontier;
      if (!candidates.length) {
        candidates = findOwnerFrontier(OWNERS.AI, OWNERS.PLAYER);
      }
    } else if (choice === "drill") {
      candidates = findOwnerFrontier(OWNERS.AI, OWNERS.NEUTRAL);
      if (!candidates.length) {
        candidates = findOwnerFrontier(OWNERS.AI);
      }
    } else {
      candidates = findOwnerFrontier(OWNERS.AI);
    }

    for (let tries = 0; tries < 20; tries += 1) {
      const seed = candidates.length ? randomChoice(candidates) : findAITargetCell();
      const x = seed.x + (((Math.random() * 5) | 0) - 2);
      const y = seed.y + (((Math.random() * 5) | 0) - 2);
      if (placeTool(OWNERS.AI, choice, x, y)) {
        return;
      }
    }
  }

  function updateAI(dt) {
    state.aiTick += dt;
    if (state.aiTick >= 0.85) {
      state.aiTick = 0;
      aiAct();
    }
  }

  function updateTools(dt) {
    for (const tool of state.activeTools) {
      if (!tool.alive) {
        continue;
      }
      tool.age += dt;
      if (tool.type === "bomb") {
        updateBomb(tool, dt);
      } else {
        tool.tickAge += dt;
        while (true) {
          const friction = getEnemyFriction(tool);
          const tickEvery = tool.tickEvery * friction.tickMult;
          if (tool.tickAge < tickEvery) {
            break;
          }
          tool.tickAge -= tickEvery;
          if (tool.type === "balloon") {
            updateBalloon(tool);
          } else if (tool.type === "drill") {
            updateDrill(tool);
          } else if (tool.type === "chomper") {
            updateChomper(tool);
          } else if (tool.type === "sapper") {
            updateSapper(tool);
          }

          if (friction.ageBurn > 0) {
            tool.age += friction.ageBurn;
          }
        }
      }

      if (tool.age >= tool.ttl) {
        tool.alive = false;
      }
    }

    state.activeTools = state.activeTools.filter((tool) => tool.alive);
    state.visualEffects.forEach((fx) => {
      fx.age += dt;
    });
    state.visualEffects = state.visualEffects.filter((fx) => fx.age < fx.ttl);
  }

  function updateVictory(dt) {
    state.matchTime = Math.max(0, state.matchTime - dt);
    computeTerritory();

    if (state.playerTerritory >= DOMINATION_TARGET) {
      state.dominationClock.player += dt;
      state.dominationClock.ai = 0;
    } else if (state.aiTerritory >= DOMINATION_TARGET) {
      state.dominationClock.ai += dt;
      state.dominationClock.player = 0;
    } else {
      state.dominationClock.player = 0;
      state.dominationClock.ai = 0;
    }

    if (state.dominationClock.player >= DOMINATION_HOLD_SECONDS) {
      endGame("Victory", "You held 70% map control long enough.");
      return;
    }
    if (state.dominationClock.ai >= DOMINATION_HOLD_SECONDS) {
      endGame("Defeat", "The AI held 70% map control long enough.");
      return;
    }

    if (state.matchTime <= 0) {
      if (state.playerTerritory > state.aiTerritory) {
        endGame("Victory", "Timer ended and you owned more territory.");
      } else if (state.playerTerritory < state.aiTerritory) {
        endGame("Defeat", "Timer ended and the AI owned more territory.");
      } else {
        endGame("Draw", "Timer ended in a tie. Restart to run it back.");
      }
    }
  }

  function endGame(title, text) {
    state.gameOver = true;
    statusTitle.textContent = title;
    statusText.textContent = text;
    overlay.classList.remove("hidden");
  }

  function drawGrid() {
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const cellOwner = ownerAt(x, y);
        const strength = strengthAt(x, y);
        const playerPlayable = canPlace(OWNERS.PLAYER, x, y);

        if (cellOwner === OWNERS.NEUTRAL) {
          ctx.fillStyle = COLORS[OWNERS.NEUTRAL];
        } else {
          const ownerRgb = cellOwner === OWNERS.PLAYER ? PLAYER_RGB : AI_RGB;
          const t = strength / MAX_STRENGTH;
          let mixed = mixRgb(NEUTRAL_RGB, ownerRgb, t);
          // Fortified cells are intentionally rendered a step or two deeper.
          if (strength >= FORTIFIED_THRESHOLD && strength < 90) {
            mixed = darkenRgb(mixed, 0.82);
          } else if (strength >= 90) {
            mixed = darkenRgb(mixed, 0.68);
          }
          ctx.fillStyle = rgbToCss(mixed);
        }
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);

        // Show only player-playable neutral cells.
        if (playerPlayable && cellOwner === OWNERS.NEUTRAL) {
          ctx.fillStyle = "rgba(20, 36, 64, 0.3)";
          ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        }
      }
    }

    ctx.strokeStyle = "rgba(8, 16, 28, 0.16)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= GRID_W; x += 1) {
      ctx.beginPath();
      ctx.moveTo(x * CELL + 0.5, 0);
      ctx.lineTo(x * CELL + 0.5, GRID_H * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= GRID_H; y += 1) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL + 0.5);
      ctx.lineTo(GRID_W * CELL, y * CELL + 0.5);
      ctx.stroke();
    }
  }

  function drawBase(base, owner) {
    const px = base.x * CELL + CELL * 0.5;
    const py = base.y * CELL + CELL * 0.5;
    ctx.fillStyle = owner === OWNERS.PLAYER ? "#a7ddff" : "#ffb5ab";
    ctx.beginPath();
    ctx.arc(px, py, CELL * 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = owner === OWNERS.PLAYER ? "#2a83cb" : "#cf4d46";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawTools() {
    for (const tool of state.activeTools) {
      const cx = (tool.type === "drill" || tool.type === "chomper" ? tool.headX : tool.x) * CELL + CELL * 0.5;
      const cy = (tool.type === "drill" || tool.type === "chomper" ? tool.headY : tool.y) * CELL + CELL * 0.5;
      ctx.save();
      ctx.fillStyle = tool.owner === OWNERS.PLAYER ? "#d2efff" : "#ffd3cd";

      if (tool.type === "balloon") {
        const pulse = 1 + Math.sin(tool.age * 8) * 0.15;
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.45 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (tool.type === "drill") {
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(tool.dy, tool.dx));
        ctx.fillRect(-CELL * 0.5, -CELL * 0.22, CELL, CELL * 0.44);
      } else if (tool.type === "chomper") {
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1e2632";
        ctx.fillRect(cx - 3, cy - 1, 6, 3);
      } else if (tool.type === "bomb") {
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else if (tool.type === "sapper") {
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = tool.owner === OWNERS.PLAYER ? "#6ec9ff" : "#ff9a92";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const fx of state.visualEffects) {
      const progress = fx.age / fx.ttl;
      const alpha = 1 - progress;
      ctx.strokeStyle = `rgba(255, 232, 160, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx.x * CELL + CELL * 0.5, fx.y * CELL + CELL * 0.5, progress * CELL * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawInvalidFlash() {
    if (!state.flashInvalid) {
      return;
    }
    const elapsed = performance.now() - state.flashInvalid.t;
    if (elapsed > 180) {
      state.flashInvalid = null;
      return;
    }

    ctx.fillStyle = "rgba(255, 92, 92, 0.5)";
    ctx.fillRect(state.flashInvalid.x * CELL, state.flashInvalid.y * CELL, CELL, CELL);
  }

  function render() {
    drawGrid();
    drawBase(BASES.player, OWNERS.PLAYER);
    drawBase(BASES.ai, OWNERS.AI);
    drawTools();
    drawInvalidFlash();
  }

  function updateHUD() {
    const rates = getIncomeRates();
    hud.playerEnergy.textContent = `${Math.floor(state.playerEnergy)}`;
    hud.playerIncome.textContent = `+${rates.player}/s`;
    hud.playerTerritory.textContent = `${(state.playerTerritory * 100).toFixed(1)}%`;
    hud.aiTerritory.textContent = `${(state.aiTerritory * 100).toFixed(1)}%`;
    hud.selectedTool.textContent = TOOLS[state.selectedTool].label;
    hud.timeLeft.textContent = `${Math.ceil(state.matchTime)}s`;
    pauseButton.textContent = state.paused ? "Resume" : "Pause";
    pauseButton.disabled = state.gameOver || !state.matchStarted;

    toolButtons.forEach((btn) => {
      const key = btn.dataset.tool;
      btn.classList.toggle("selected", key === state.selectedTool);
      btn.disabled = state.playerEnergy < TOOLS[key].cost || state.gameOver || !state.matchStarted;
    });
  }

  function tick(ts) {
    if (!lastTs) {
      lastTs = ts;
    }
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state.matchStarted && !state.gameOver && !state.paused) {
      updateEconomy(dt);
      updateTools(dt);
      updateAI(dt);
      updateVictory(dt);
    }

    render();
    updateHUD();
    requestAnimationFrame(tick);
  }

  function screenToCell(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor((event.clientX - rect.left) * scaleX / CELL);
    const y = Math.floor((event.clientY - rect.top) * scaleY / CELL);
    return { x, y };
  }

  function onCanvasClick(event) {
    if (state.gameOver || !state.matchStarted || state.paused) {
      if (state.paused) {
        setMessage("Match is paused. Resume to place tools.", true);
      }
      return;
    }
    const { x, y } = screenToCell(event);
    const selected = state.selectedTool;

    if (!inBounds(x, y)) {
      return;
    }

    if (state.playerEnergy < TOOLS[selected].cost) {
      setMessage("Not enough energy.", true);
      return;
    }

    const ok = placeTool(OWNERS.PLAYER, selected, x, y);
    if (!ok) {
      setMessage("Invalid placement: use owned cells or neutral cells within 2 tiles of your frontier.", true);
      state.flashInvalid = { x, y, t: performance.now() };
      return;
    }

    setMessage(`${TOOLS[selected].label} deployed.`);
  }

  function wireEvents() {
    toolButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.gameOver || !state.matchStarted) {
          return;
        }
        state.selectedTool = btn.dataset.tool;
        setMessage(`${TOOLS[state.selectedTool].label} selected.`);
      });
    });

    startButton.addEventListener("click", () => {
      if (state.gameOver) {
        return;
      }
      startMatch();
    });
    pauseButton.addEventListener("click", togglePause);

    canvas.addEventListener("click", onCanvasClick);
    restartButton.addEventListener("click", () => {
      lastTs = 0;
      initState();
    });
  }

  initState();
  wireEvents();
  requestAnimationFrame(tick);
})();
