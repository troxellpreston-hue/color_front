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
    missile: {
      label: "Missile Strike",
      cost: 90,
      lifespan: 1.4,
      tick: 0,
    },
    quanta: {
      label: "Quanta Beam",
      cost: 110,
      lifespan: 6,
      tick: 0.22,
    },
    camp: {
      label: "Camp",
      cost: 120,
      lifespan: 0,
      tick: 0.75,
      zoneRadius: 3,
      reinforce: 8,
      convert: 8,
      neutralize: 7,
      captureHold: 3,
      maxPerOwner: 3,
    },
    subcapital: {
      label: "Subcapital",
      cost: 220,
      lifespan: 0,
      tick: 0.65,
      zoneRadius: 5,
      reinforce: 10,
      convert: 9,
      neutralize: 8,
      captureHold: 3,
      maxPerOwner: 1,
    },
  };

  const CAPITAL_RADIUS = 5;
  const CONNECTIVITY_TICK = 0.5;
  const ISOLATION_GRACE = 1.5;
  const ISOLATION_DECAY_PER_SEC = 8;
  const CAPTURE_HOLD_SECONDS = 3;
  const HEADLESS_MAX_SECONDS = 900;
  // Assumption: capitals slowly reinforce their own static zone rather than instantly recolor enemies.
  const CAPITAL_PULSE_REINFORCE = 6;
  const CAPITAL_PULSE_CONVERT = 10;
  const CAPITAL_PULSE_NEUTRALIZE = 6;

  const BASES = {
    player: { x: 12, y: 25 },
    ai: { x: 67, y: 25 },
  };
  const CAPITAL_ZONES = {
    player: buildCapitalZone(BASES.player, CAPITAL_RADIUS),
    ai: buildCapitalZone(BASES.ai, CAPITAL_RADIUS),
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
  const aiDifficultySelect = document.getElementById("ai-difficulty");
  const trainStartButton = document.getElementById("train-start");
  const trainPauseButton = document.getElementById("train-pause");
  const trainStopButton = document.getElementById("train-stop");
  const trainGenerationsSelect = document.getElementById("train-generations");
  const trainCandidatesSelect = document.getElementById("train-candidates");
  const trainGamesSelect = document.getElementById("train-games");
  const trainSpeedSelect = document.getElementById("train-speed");
  const trainWatchCheckbox = document.getElementById("train-watch");
  const trainExportButton = document.getElementById("train-export");
  const trainImportInput = document.getElementById("train-import");
  const trainerStatusEl = document.getElementById("trainer-status");
  const trainerCandidatesEl = document.getElementById("trainer-candidates");
  const trainerConfigEl = document.getElementById("trainer-config");
  const trainerPanelEl = document.getElementById("trainer-panel");
  const territoryBar = {
    blueSummary: document.getElementById("territory-blue-summary"),
    redSummary: document.getElementById("territory-red-summary"),
    blueFort: document.getElementById("bar-blue-fort"),
    blue: document.getElementById("bar-blue"),
    blueIso: document.getElementById("bar-blue-iso"),
    neutral: document.getElementById("bar-neutral"),
    redIso: document.getElementById("bar-red-iso"),
    red: document.getElementById("bar-red"),
    redFort: document.getElementById("bar-red-fort"),
  };
  const incomeBar = {
    root: document.getElementById("income-row"),
    blueSummary: document.getElementById("income-blue-summary"),
    redSummary: document.getElementById("income-red-summary"),
    blue: document.getElementById("income-blue"),
    red: document.getElementById("income-red"),
  };
  const trainingSide = {
    row: document.getElementById("training-side-row"),
    blue: document.getElementById("training-blue-side"),
    red: document.getElementById("training-red-side"),
  };

  const hud = {
    playerEnergy: document.getElementById("player-energy"),
    playerIncome: document.getElementById("player-income"),
    playerTerritory: document.getElementById("player-territory"),
    aiTerritory: document.getElementById("ai-territory"),
    selectedTool: document.getElementById("selected-tool"),
    coreStatus: document.getElementById("core-status"),
  };

  const toolButtons = Array.from(document.querySelectorAll(".tool-btn"));

  let state = null;
  let lastTs = 0;
  let trainer = null;
  let trainerRunId = 0;
  const PROFILE_STORAGE_KEY = "colorfront.ai_profiles.v2";
  const PROFILE_API_URL = "/api/ai-profiles";

  const EASY_PROFILE = Object.freeze({
    id: "easy",
    label: "Easy",
    version: 3,
    behindThreshold: 0.07,
    actionInterval: 0.95,
    placementAttempts: 18,
    placementJitter: 3,
    weights: {
      balloon: 0.45,
      drill: 0.48,
      chomper: 0.4,
      bomb: 0.42,
      sapper: 0.38,
      missile: 0.4,
      quanta: 0.3,
      camp: 0.34,
      subcapital: 0.2,
    },
    behindBoost: {
      balloon: 0.2,
      drill: 0.2,
      chomper: 0.22,
      bomb: 0.25,
      sapper: 0.25,
      missile: 0.36,
      quanta: 0.32,
      camp: 0.12,
      subcapital: 0.08,
    },
    sapperFortifiedBoost: 0.3,
    drillNeutralFrontierBias: 0.5,
    enemyFrontierBias: 0.5,
    mutationSigma: 0.1,
  });

  const TRAINER_DEFAULTS = Object.freeze({
    populationSize: 20,
    gamesPerCandidate: 10,
    generations: 12,
    mutationSigma: 0.12,
  });

  function lockedEasyProfile() {
    return normalizeProfile(EASY_PROFILE, "easy", "Easy");
  }

  const aiProfiles = {
    easy: lockedEasyProfile(),
    medium: normalizeProfile(EASY_PROFILE, "medium", "Medium"),
    hard: normalizeProfile(EASY_PROFILE, "hard", "Hard"),
  };

  function createGrid() {
    return new Uint8Array(GRID_W * GRID_H);
  }

  function createStrengthGrid() {
    return new Uint8Array(GRID_W * GRID_H);
  }

  function createConnectedMask() {
    return new Uint8Array(GRID_W * GRID_H);
  }

  function createIsolationAgeGrid() {
    return new Float32Array(GRID_W * GRID_H);
  }

  function idx(x, y) {
    return y * GRID_W + x;
  }

  function ownerBase(owner) {
    return owner === OWNERS.PLAYER ? BASES.player : BASES.ai;
  }

  function ownerCapitalZone(owner) {
    return owner === OWNERS.PLAYER ? CAPITAL_ZONES.player : CAPITAL_ZONES.ai;
  }

  function isConnectedIndex(index) {
    return state.connectedMask[index] === 1;
  }

  function isConnectedCell(owner, x, y) {
    if (!inBounds(x, y)) {
      return false;
    }
    const cellIndex = idx(x, y);
    return state.grid[cellIndex] === owner && isConnectedIndex(cellIndex);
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

  function rand() {
    return state && typeof state.rng === "function" ? state.rng() : Math.random();
  }

  function randomChoice(items) {
    return items[(rand() * items.length) | 0];
  }

  function weightedChoice(weightMap, fallback = null) {
    const entries = Object.entries(weightMap).filter(([, weight]) => weight > 0);
    if (!entries.length) {
      return fallback;
    }
    let total = 0;
    for (const [, weight] of entries) {
      total += weight;
    }
    let roll = rand() * total;
    for (const [key, weight] of entries) {
      roll -= weight;
      if (roll <= 0) {
        return key;
      }
    }
    return entries[entries.length - 1][0];
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createSeededRng(seed) {
    let t = (seed >>> 0) + 0x6d2b79f5;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function deepCopyProfile(profile) {
    return JSON.parse(JSON.stringify(profile));
  }

  function normalizeProfile(profile, id, label) {
    const source = profile || {};
    return {
      ...deepCopyProfile(EASY_PROFILE),
      ...source,
      id,
      label,
      weights: {
        ...deepCopyProfile(EASY_PROFILE).weights,
        ...(source.weights || {}),
      },
      behindBoost: {
        ...deepCopyProfile(EASY_PROFILE).behindBoost,
        ...(source.behindBoost || {}),
      },
    };
  }

  function isProfileCompatible(profile) {
    if (!profile || Number(profile.version) !== EASY_PROFILE.version) {
      return false;
    }
    const required = Object.keys(EASY_PROFILE.weights);
    return required.every(
      (key) =>
        typeof profile.weights?.[key] === "number" &&
        typeof profile.behindBoost?.[key] === "number"
    );
  }

  function resetLearnedProfiles() {
    aiProfiles.medium = normalizeProfile(EASY_PROFILE, "medium", "Medium");
    aiProfiles.hard = normalizeProfile(EASY_PROFILE, "hard", "Hard");
  }

  function saveProfilesToStorage() {
    try {
      const payload = {
        medium: aiProfiles.medium,
        hard: aiProfiles.hard,
      };
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      // no-op if storage is unavailable
    }
  }

  async function saveProfilesToRepo() {
    const payload = {
      profiles: {
        medium: aiProfiles.medium,
        hard: aiProfiles.hard,
      },
    };
    try {
      const response = await fetch(PROFILE_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      return response.ok;
    } catch (err) {
      return false;
    }
  }

  function loadProfilesFromStorage() {
    try {
      aiProfiles.easy = lockedEasyProfile();
      resetLearnedProfiles();
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw);
      let upgraded = false;
      if (isProfileCompatible(parsed.medium)) {
        aiProfiles.medium = normalizeProfile(parsed.medium, "medium", "Medium");
      } else if (parsed.medium) {
        upgraded = true;
      }
      if (isProfileCompatible(parsed.hard)) {
        aiProfiles.hard = normalizeProfile(parsed.hard, "hard", "Hard");
      } else if (parsed.hard) {
        upgraded = true;
      }
      if (upgraded) {
        saveProfilesToStorage();
      }
    } catch (err) {
      // ignore invalid storage
    }
  }

  async function loadProfilesFromRepo() {
    try {
      const response = await fetch(PROFILE_API_URL, { method: "GET" });
      if (!response.ok) {
        return false;
      }
      const data = await response.json();
      if (!data.profiles || !data.profiles.medium || !data.profiles.hard) {
        return false;
      }
      aiProfiles.easy = lockedEasyProfile();
      if (!isProfileCompatible(data.profiles.medium) || !isProfileCompatible(data.profiles.hard)) {
        resetLearnedProfiles();
        persistProfiles();
        return false;
      }
      aiProfiles.medium = normalizeProfile(data.profiles.medium, "medium", "Medium");
      aiProfiles.hard = normalizeProfile(data.profiles.hard, "hard", "Hard");
      persistProfiles();
      return true;
    } catch (err) {
      return false;
    }
  }

  function persistProfiles() {
    saveProfilesToStorage();
    void saveProfilesToRepo();
  }

  function formatProfile(profile) {
    return JSON.stringify(
      {
        id: profile.id,
        version: profile.version,
        behindThreshold: Number(profile.behindThreshold).toFixed(3),
        actionInterval: Number(profile.actionInterval).toFixed(3),
        placementAttempts: profile.placementAttempts,
        placementJitter: profile.placementJitter,
        sapperFortifiedBoost: Number(profile.sapperFortifiedBoost).toFixed(3),
        drillNeutralFrontierBias: Number(profile.drillNeutralFrontierBias).toFixed(3),
        enemyFrontierBias: Number(profile.enemyFrontierBias).toFixed(3),
        weights: profile.weights,
        behindBoost: profile.behindBoost,
      },
      null,
      2
    );
  }

  function mutateProfile(profile, sigma, id, label, rng = Math.random) {
    const pick = () => rng() * 2 - 1;
    const next = deepCopyProfile(profile);
    next.id = id;
    next.label = label;
    next.version = (profile.version || 1) + 1;
    next.behindThreshold = clamp(next.behindThreshold + pick() * sigma * 0.2, 0.01, 0.2);
    next.actionInterval = clamp(next.actionInterval + pick() * sigma * 0.8, 0.45, 1.6);
    next.placementAttempts = Math.round(clamp(next.placementAttempts + pick() * sigma * 14, 8, 35));
    next.placementJitter = Math.round(clamp(next.placementJitter + pick() * sigma * 5, 1, 5));
    next.sapperFortifiedBoost = clamp(next.sapperFortifiedBoost + pick() * sigma, 0, 1.5);
    next.drillNeutralFrontierBias = clamp(next.drillNeutralFrontierBias + pick() * sigma, 0, 1);
    next.enemyFrontierBias = clamp(next.enemyFrontierBias + pick() * sigma, 0, 1);
    for (const key of Object.keys(next.weights)) {
      next.weights[key] = clamp(next.weights[key] + pick() * sigma, 0.02, 3);
    }
    for (const key of Object.keys(next.behindBoost)) {
      next.behindBoost[key] = clamp(next.behindBoost[key] + pick() * sigma, 0, 2);
    }
    return next;
  }

  function setTrainerStatus(text) {
    trainerStatusEl.textContent = text;
  }

  function setTrainerCandidates(text) {
    trainerCandidatesEl.textContent = text;
  }

  function setTrainerConfig(text) {
    trainerConfigEl.textContent = text;
  }

  function setTrainerConfigInputsDisabled(disabled) {
    trainGenerationsSelect.disabled = disabled;
    trainCandidatesSelect.disabled = disabled;
    trainGamesSelect.disabled = disabled;
  }

  function updateTrainerPanelVisibility() {
    const isPlayingLiveMatch =
      Boolean(state) &&
      state.mode === "player_vs_ai" &&
      state.matchStarted &&
      !state.gameOver;
    const trainingActive = Boolean(trainer && trainer.running);
    const shouldShow = trainingActive || !isPlayingLiveMatch;
    trainerPanelEl.classList.toggle("hidden", !shouldShow);
  }

  function getTrainerPlaybackSelection() {
    const raw = trainSpeedSelect.value;
    const watch = trainWatchCheckbox.checked && raw !== "instant";
    const speedMult = watch ? (Number(raw) || 1) : 1;
    return {
      watch,
      speedMult,
      speedLabel: watch ? `${speedMult}x` : "instant",
    };
  }

  function updateTerritoryCompositionBar() {
    const total = GRID_W * GRID_H;
    const blueFort = state.playerConnectedFortified;
    const blueConnected = Math.max(0, state.playerConnectedCells - blueFort);
    const blueIsolated = state.playerIsolatedCells;
    const redFort = state.aiConnectedFortified;
    const redConnected = Math.max(0, state.aiConnectedCells - redFort);
    const redIsolated = state.aiIsolatedCells;
    const neutral = Math.max(0, total - state.playerOwnedCells - state.aiOwnedCells);

    const segments = [
      { el: territoryBar.blueFort, value: blueFort, label: "Blue Connected Fortified" },
      { el: territoryBar.blue, value: blueConnected, label: "Blue Connected Occupied" },
      { el: territoryBar.blueIso, value: blueIsolated, label: "Blue Isolated Occupied" },
      { el: territoryBar.neutral, value: neutral, label: "Unoccupied" },
      { el: territoryBar.redIso, value: redIsolated, label: "Red Isolated Occupied" },
      { el: territoryBar.red, value: redConnected, label: "Red Connected Occupied" },
      { el: territoryBar.redFort, value: redFort, label: "Red Connected Fortified" },
    ];

    for (const segment of segments) {
      const pct = (segment.value / total) * 100;
      segment.el.style.width = `${pct.toFixed(3)}%`;
      segment.el.title = `${segment.label}: ${pct.toFixed(1)}% (${segment.value})`;
    }

    const bluePct = (state.playerOwnedCells / total) * 100;
    const redPct = (state.aiOwnedCells / total) * 100;
    const blueIsoPct = (blueIsolated / total) * 100;
    const redIsoPct = (redIsolated / total) * 100;
    territoryBar.blueSummary.textContent = `Blue ${bluePct.toFixed(1)}% | Iso ${blueIsoPct.toFixed(1)}%`;
    territoryBar.redSummary.textContent = `Red ${redPct.toFixed(1)}% | Iso ${redIsoPct.toFixed(1)}%`;
  }

  function updateIncomeDisparityBar(rates) {
    const showIncomeBar = Boolean(trainer && trainer.running && state.mode === "ai_vs_ai");
    incomeBar.root.classList.toggle("hidden", !showIncomeBar);
    if (!showIncomeBar) {
      return;
    }

    const blueIncome = Math.max(0, rates.player);
    const redIncome = Math.max(0, rates.ai);
    const totalIncome = blueIncome + redIncome;
    const bluePct = totalIncome > 0 ? (blueIncome / totalIncome) * 100 : 50;
    const redPct = 100 - bluePct;
    const delta = blueIncome - redIncome;
    const blueEnergy = Math.floor(state.playerEnergy);
    const redEnergy = Math.floor(state.aiEnergy);

    incomeBar.blue.style.width = `${bluePct.toFixed(3)}%`;
    incomeBar.red.style.width = `${redPct.toFixed(3)}%`;
    incomeBar.blueSummary.textContent = `Blue E${blueEnergy} | +${blueIncome}/s`;
    incomeBar.redSummary.textContent = `Red E${redEnergy} | +${redIncome}/s`;
    incomeBar.blue.title = `Blue Income: ${blueIncome}/s (${bluePct.toFixed(1)}%)`;
    incomeBar.red.title = `Red Income: ${redIncome}/s (${redPct.toFixed(1)}%), Delta ${delta >= 0 ? "+" : ""}${delta}/s`;
  }

  function updateTrainingSideDesignation() {
    const showSideRow = Boolean(trainer && trainer.running && state.mode === "ai_vs_ai");
    trainingSide.row.classList.toggle("hidden", !showSideRow);
    if (!showSideRow) {
      return;
    }
    trainingSide.blue.textContent = `Blue: ${state.watchBlueRole || "-"}`;
    trainingSide.red.textContent = `Red: ${state.watchRedRole || "-"}`;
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

  function buildCapitalZone(base, radius) {
    const indices = [];
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        if (distance({ x, y }, base) <= radius) {
          indices.push(idx(x, y));
        }
      }
    }
    return { indices, size: indices.length };
  }

  function isStrongholdType(type) {
    return type === "camp" || type === "subcapital";
  }

  function canPlace(owner, x, y) {
    if (!inBounds(x, y)) {
      return false;
    }
    if (state.activeTools.some((tool) => tool.alive && tool.x === x && tool.y === y)) {
      return false;
    }
    if (state.strongholds.some((stronghold) => stronghold.alive && stronghold.x === x && stronghold.y === y)) {
      return false;
    }

    const ownedBy = ownerAt(x, y);
    const enemy = owner === OWNERS.PLAYER ? OWNERS.AI : OWNERS.PLAYER;
    if (ownedBy === enemy) {
      return false;
    }

    if (ownedBy === owner) {
      return isConnectedCell(owner, x, y);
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
      if (isConnectedCell(owner, x + dir.dx, y + dir.dy)) {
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
      if (isConnectedCell(owner, farX, farY) && ownerAt(nearX, nearY) !== enemy) {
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
            if (rand() < 0.15) {
              paintCell(tool.owner, x, y, "aggressive");
            }
          }
        }
      }
      state.visualEffects.push({ type: "blast", x: tool.x, y: tool.y, age: 0, ttl: 0.45 });
    }
  }

  function updateMissile(tool, dt) {
    tool.fuse -= dt;
    if (!tool.exploded && tool.fuse <= 0) {
      tool.exploded = true;
      for (let y = tool.y - 6; y <= tool.y + 6; y += 1) {
        for (let x = tool.x - 6; x <= tool.x + 6; x += 1) {
          const dx = x - tool.x;
          const dy = y - tool.y;
          if (dx * dx + dy * dy <= 36) {
            neutralizeCell(tool.owner, x, y, 28, 12);
            if (rand() < 0.22) {
              paintCell(tool.owner, x, y, "aggressive");
            }
          }
        }
      }
      state.visualEffects.push({ type: "blast", x: tool.x, y: tool.y, age: 0, ttl: 0.6 });
    }
  }

  function updateQuanta(tool) {
    const length = 9;
    for (let i = 1; i <= length; i += 1) {
      const tx = tool.x + tool.dx * i;
      const ty = tool.y + tool.dy * i;
      if (!inBounds(tx, ty)) {
        break;
      }

      neutralizeCell(tool.owner, tx, ty, 12, 10);
      if (ownerAt(tx, ty) === OWNERS.NEUTRAL && rand() < 0.42) {
        paintCell(tool.owner, tx, ty, "normal");
      }

      if (i <= 5) {
        const sideX = tool.dy;
        const sideY = tool.dx;
        neutralizeCell(tool.owner, tx + sideX, ty + sideY, 7, 4);
        neutralizeCell(tool.owner, tx - sideX, ty - sideY, 7, 4);
      }
    }
    state.visualEffects.push({ type: "beam", x: tool.x + tool.dx * 5, y: tool.y + tool.dy * 5, age: 0, ttl: 0.2 });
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
    } else if (type === "quanta") {
      const target = chooseDrillDirection(owner, x, y);
      tool.dx = target.dx;
      tool.dy = target.dy;
    } else if (type === "missile") {
      tool.fuse = 0.75;
    }

    return tool;
  }

  function strongholdCount(owner, type) {
    return state.strongholds.filter((stronghold) => stronghold.alive && stronghold.owner === owner && stronghold.type === type).length;
  }

  function createStronghold(type, owner, x, y) {
    const spec = TOOLS[type];
    return {
      id: `${type}_${owner}_${Math.round(rand() * 1e9)}`,
      type,
      owner,
      x,
      y,
      pulseAge: 0,
      captureClock: 0,
      alive: true,
      zone: buildCapitalZone({ x, y }, spec.zoneRadius),
    };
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
    if (isStrongholdType(type)) {
      const limit = spec.maxPerOwner || 1;
      if (strongholdCount(owner, type) >= limit) {
        return false;
      }
    }

    if (owner === OWNERS.PLAYER) {
      state.playerEnergy -= spec.cost;
    } else {
      state.aiEnergy -= spec.cost;
    }

    if (isStrongholdType(type)) {
      state.strongholds.push(createStronghold(type, owner, x, y));
    } else {
      state.activeTools.push(createTool(type, owner, x, y));
    }
    return true;
  }

  function seedConnectedFromZone(owner, zone, queue) {
    for (const cellIndex of zone.indices) {
      if (state.grid[cellIndex] !== owner || state.connectedMask[cellIndex] === 1) {
        continue;
      }
      state.connectedMask[cellIndex] = 1;
      queue.push(cellIndex);
    }
  }

  function seedConnectedFromStrongholds(owner, queue) {
    for (const stronghold of state.strongholds) {
      if (!stronghold.alive || stronghold.owner !== owner) {
        continue;
      }
      for (const cellIndex of stronghold.zone.indices) {
        if (state.grid[cellIndex] !== owner || state.connectedMask[cellIndex] === 1) {
          continue;
        }
        state.connectedMask[cellIndex] = 1;
        queue.push(cellIndex);
      }
    }
  }

  function floodConnectedFromQueue(owner, queue) {
    let head = 0;
    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      const x = current % GRID_W;
      const y = (current / GRID_W) | 0;
      const neighbors = [
        { x: x + 1, y },
        { x: x - 1, y },
        { x, y: y + 1 },
        { x, y: y - 1 },
      ];
      for (const next of neighbors) {
        if (!inBounds(next.x, next.y)) {
          continue;
        }
        const nextIndex = idx(next.x, next.y);
        if (state.grid[nextIndex] !== owner || state.connectedMask[nextIndex] === 1) {
          continue;
        }
        state.connectedMask[nextIndex] = 1;
        queue.push(nextIndex);
      }
    }
  }

  function recomputeConnectedMask() {
    state.connectedMask.fill(0);
    for (const owner of [OWNERS.PLAYER, OWNERS.AI]) {
      const queue = [];
      seedConnectedFromZone(owner, ownerCapitalZone(owner), queue);
      seedConnectedFromStrongholds(owner, queue);
      floodConnectedFromQueue(owner, queue);
    }
  }

  function applyIsolationStep(stepDt) {
    for (let i = 0; i < state.grid.length; i += 1) {
      const owner = state.grid[i];
      if (owner === OWNERS.NEUTRAL) {
        state.isolationAge[i] = 0;
        continue;
      }

      if (state.connectedMask[i] === 1) {
        state.isolationAge[i] = 0;
        continue;
      }

      state.isolationAge[i] += stepDt;
      if (state.isolationAge[i] <= ISOLATION_GRACE) {
        continue;
      }

      const decayed = state.strength[i] - ISOLATION_DECAY_PER_SEC * stepDt;
      if (decayed <= 0) {
        state.grid[i] = OWNERS.NEUTRAL;
        state.strength[i] = 0;
        state.isolationAge[i] = 0;
        continue;
      }
      state.strength[i] = Math.max(1, Math.min(MAX_STRENGTH, Math.round(decayed)));
    }
  }

  function updateConnectivityAndIsolation(dt) {
    state.connectivityTick += dt;
    while (state.connectivityTick >= CONNECTIVITY_TICK) {
      state.connectivityTick -= CONNECTIVITY_TICK;
      recomputeConnectedMask();
      applyIsolationStep(CONNECTIVITY_TICK);
    }
    recomputeConnectedMask();
  }

  function applyCapitalPulse(owner) {
    const zone = ownerCapitalZone(owner);
    const enemy = getEnemyOwner(owner);
    for (const cellIndex of zone.indices) {
      const cellOwner = state.grid[cellIndex];
      if (cellOwner === owner) {
        state.strength[cellIndex] = Math.min(MAX_STRENGTH, state.strength[cellIndex] + CAPITAL_PULSE_REINFORCE);
      } else if (cellOwner === OWNERS.NEUTRAL) {
        state.grid[cellIndex] = owner;
        state.strength[cellIndex] = CAPITAL_PULSE_CONVERT;
      } else if (cellOwner === enemy) {
        const next = state.strength[cellIndex] - CAPITAL_PULSE_NEUTRALIZE;
        if (next <= 0) {
          state.grid[cellIndex] = OWNERS.NEUTRAL;
          state.strength[cellIndex] = 0;
        } else {
          state.strength[cellIndex] = next;
        }
      }
    }
  }

  function applyStrongholdPulse(stronghold) {
    const spec = TOOLS[stronghold.type];
    const enemy = getEnemyOwner(stronghold.owner);
    for (const cellIndex of stronghold.zone.indices) {
      const cellOwner = state.grid[cellIndex];
      if (cellOwner === stronghold.owner) {
        state.strength[cellIndex] = Math.min(MAX_STRENGTH, state.strength[cellIndex] + spec.reinforce);
      } else if (cellOwner === OWNERS.NEUTRAL) {
        state.grid[cellIndex] = stronghold.owner;
        state.strength[cellIndex] = spec.convert;
      } else if (cellOwner === enemy) {
        const next = state.strength[cellIndex] - spec.neutralize;
        if (next <= 0) {
          state.grid[cellIndex] = OWNERS.NEUTRAL;
          state.strength[cellIndex] = 0;
        } else {
          state.strength[cellIndex] = next;
        }
      }
    }
  }

  function updateStrongholds(dt) {
    for (const stronghold of state.strongholds) {
      if (!stronghold.alive) {
        continue;
      }
      const spec = TOOLS[stronghold.type];
      stronghold.pulseAge += dt;
      while (stronghold.pulseAge >= spec.tick) {
        stronghold.pulseAge -= spec.tick;
        applyStrongholdPulse(stronghold);
      }

      const enemy = getEnemyOwner(stronghold.owner);
      const enemyCells = countOwnerInZone(stronghold.zone, enemy);
      if (enemyCells > stronghold.zone.size / 2) {
        stronghold.captureClock += dt;
      } else {
        stronghold.captureClock = 0;
      }

      if (stronghold.captureClock >= spec.captureHold) {
        stronghold.alive = false;
        state.visualEffects.push({ type: "blast", x: stronghold.x, y: stronghold.y, age: 0, ttl: 0.55 });
      }
    }

    state.strongholds = state.strongholds.filter((stronghold) => stronghold.alive);
  }

  function computeTerritory() {
    let playerOwned = 0;
    let aiOwned = 0;
    let playerConnected = 0;
    let aiConnected = 0;
    let playerConnectedFortified = 0;
    let aiConnectedFortified = 0;
    let playerIsolated = 0;
    let aiIsolated = 0;
    let playerConnectedStrength = 0;
    let aiConnectedStrength = 0;

    for (let i = 0; i < state.grid.length; i += 1) {
      if (state.grid[i] === OWNERS.PLAYER) {
        playerOwned += 1;
        if (state.connectedMask[i] === 1) {
          playerConnected += 1;
          playerConnectedStrength += state.strength[i];
          if (state.strength[i] >= FORTIFIED_THRESHOLD) {
            playerConnectedFortified += 1;
          }
        } else {
          playerIsolated += 1;
        }
      } else if (state.grid[i] === OWNERS.AI) {
        aiOwned += 1;
        if (state.connectedMask[i] === 1) {
          aiConnected += 1;
          aiConnectedStrength += state.strength[i];
          if (state.strength[i] >= FORTIFIED_THRESHOLD) {
            aiConnectedFortified += 1;
          }
        } else {
          aiIsolated += 1;
        }
      }
    }

    const total = GRID_W * GRID_H;
    state.playerTerritory = playerOwned / total;
    state.aiTerritory = aiOwned / total;
    state.playerConnectedTerritory = playerConnected / total;
    state.aiConnectedTerritory = aiConnected / total;
    state.playerOwnedCells = playerOwned;
    state.aiOwnedCells = aiOwned;
    state.playerConnectedCells = playerConnected;
    state.aiConnectedCells = aiConnected;
    state.playerConnectedFortified = playerConnectedFortified;
    state.aiConnectedFortified = aiConnectedFortified;
    state.playerFortified = playerConnectedFortified;
    state.aiFortified = aiConnectedFortified;
    state.playerIsolatedCells = playerIsolated;
    state.aiIsolatedCells = aiIsolated;
    state.playerConnectedStrength = playerConnectedStrength;
    state.aiConnectedStrength = aiConnectedStrength;
  }

  function applyBaseSeed() {
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const pd = distance({ x, y }, BASES.player);
        const ad = distance({ x, y }, BASES.ai);
        if (pd <= CAPITAL_RADIUS) {
          setCell(x, y, OWNERS.PLAYER, 62);
        } else if (ad <= CAPITAL_RADIUS) {
          setCell(x, y, OWNERS.AI, 62);
        }
      }
    }
  }

  function initState(options = {}) {
    const mode = options.mode || "player_vs_ai";
    const difficulty = options.aiDifficulty || aiDifficultySelect.value || "easy";
    state = {
      grid: createGrid(),
      strength: createStrengthGrid(),
      connectedMask: createConnectedMask(),
      isolationAge: createIsolationAgeGrid(),
      activeTools: [],
      strongholds: [],
      visualEffects: [],
      playerEnergy: 40,
      aiEnergy: 40,
      selectedTool: "balloon",
      elapsedTime: 0,
      gameOver: false,
      connectivityTick: 0,
      capitalCaptureClock: { player: 0, ai: 0 },
      capitalPressure: {
        playerZoneEnemyCells: 0,
        aiZoneEnemyCells: 0,
      },
      incomeTick: 0,
      aiTick: 0,
      aiTickPlayer: 0,
      aiTickAi: 0,
      flashInvalid: null,
      winner: null,
      winnerOwner: OWNERS.NEUTRAL,
      playerOwnedCells: 0,
      aiOwnedCells: 0,
      playerConnectedCells: 0,
      aiConnectedCells: 0,
      playerConnectedFortified: 0,
      aiConnectedFortified: 0,
      playerFortified: 0,
      aiFortified: 0,
      playerIsolatedCells: 0,
      aiIsolatedCells: 0,
      playerConnectedTerritory: 0,
      aiConnectedTerritory: 0,
      playerConnectedStrength: 0,
      aiConnectedStrength: 0,
      matchStarted: Boolean(options.matchStarted),
      paused: false,
      mode,
      autoProfiles: options.autoProfiles || null,
      aiDifficulty: difficulty,
      rng: options.rng || Math.random,
      speedMult: options.speedMult || 1,
      headless: Boolean(options.headless),
      watchBlueRole: options.watchBlueRole || "-",
      watchRedRole: options.watchRedRole || "-",
    };

    applyBaseSeed();
    recomputeConnectedMask();
    computeTerritory();
    updateTrainerPanelVisibility();
    if (!state.headless) {
      if (state.mode === "ai_vs_ai") {
        startOverlay.classList.add("hidden");
        setMessage("AI vs AI watch mode.");
      } else if (state.matchStarted) {
        startOverlay.classList.add("hidden");
        setMessage("Click the map to place the selected tool.");
      } else {
        setMessage("Press Start Game to begin.");
        startOverlay.classList.remove("hidden");
      }
      overlay.classList.add("hidden");
    }
  }

  function startMatch() {
    state.mode = "player_vs_ai";
    state.aiDifficulty = aiDifficultySelect.value;
    state.matchStarted = true;
    updateTrainerPanelVisibility();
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
      applyCapitalPulse(OWNERS.PLAYER);
      applyCapitalPulse(OWNERS.AI);
      recomputeConnectedMask();
      computeTerritory();

      // Assumption: mixed wide/tall economy from territory + fortified saturation.
      const rates = getIncomeRates();
      state.playerEnergy += rates.player;
      state.aiEnergy += rates.ai;
    }
  }

  function getIncomeRates() {
    const playerOwnedCells = state.playerConnectedCells;
    const aiOwnedCells = state.aiConnectedCells;
    const playerWide = Math.floor(playerOwnedCells / 160);
    const aiWide = Math.floor(aiOwnedCells / 160);
    const playerTall = Math.floor(state.playerConnectedFortified / 45);
    const aiTall = Math.floor(state.aiConnectedFortified / 45);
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

  function territoryFor(owner) {
    return owner === OWNERS.PLAYER ? state.playerConnectedTerritory : state.aiConnectedTerritory;
  }

  function findOwnerTargetCell(owner) {
    const frontier = [];
    const enemy = getEnemyOwner(owner);
    for (let y = 1; y < GRID_H - 1; y += 1) {
      for (let x = 1; x < GRID_W - 1; x += 1) {
        if (!isConnectedCell(owner, x, y)) {
          continue;
        }
        const n = [
          ownerAt(x + 1, y),
          ownerAt(x - 1, y),
          ownerAt(x, y + 1),
          ownerAt(x, y - 1),
        ];
        if (n.includes(OWNERS.NEUTRAL) || n.includes(enemy)) {
          frontier.push({ x, y });
        }
      }
    }

    if (frontier.length) {
      return randomChoice(frontier);
    }

    const base = ownerBase(owner);
    return { x: base.x + ((rand() * 6) | 0) - 3, y: base.y + ((rand() * 6) | 0) - 3 };
  }

  function findOwnerFrontier(owner, targetOwner = null) {
    const frontier = [];
    const enemy = owner === OWNERS.PLAYER ? OWNERS.AI : OWNERS.PLAYER;
    for (let y = 1; y < GRID_H - 1; y += 1) {
      for (let x = 1; x < GRID_W - 1; x += 1) {
        if (!isConnectedCell(owner, x, y)) {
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

  function chooseToolForOwner(owner, profile) {
    const energy = owner === OWNERS.PLAYER ? state.playerEnergy : state.aiEnergy;
    const affordable = Object.entries(TOOLS)
      .filter(([, spec]) => energy >= spec.cost)
      .map(([type]) => type);
    if (!affordable.length) {
      return null;
    }

    const enemy = getEnemyOwner(owner);
    const behind = territoryFor(owner) + profile.behindThreshold < territoryFor(enemy);
    const fortifiedFrontier = findFortifiedEnemyFrontier(owner);
    const weighted = {};
    for (const type of affordable) {
      let score = profile.weights[type] || 0.01;
      if (behind) {
        score += profile.behindBoost[type] || 0;
      }
      if (type === "sapper" && fortifiedFrontier.length) {
        score += profile.sapperFortifiedBoost;
      }
      if (type === "bomb" || type === "missile") {
        const enemyFront = findOwnerFrontier(owner, enemy).length > 0;
        if (enemyFront) {
          score += profile.enemyFrontierBias * 0.35;
        }
      }
      if (type === "quanta") {
        const enemyFront = findOwnerFrontier(owner, enemy).length > 0;
        if (enemyFront) {
          score += profile.enemyFrontierBias * 0.28;
        }
      }
      weighted[type] = score;
    }
    return weightedChoice(weighted, affordable[0]);
  }

  function aiActFor(owner, profile) {
    const choice = chooseToolForOwner(owner, profile);
    if (!choice) {
      return;
    }

    const enemy = getEnemyOwner(owner);
    const fortifiedFrontier = findFortifiedEnemyFrontier(owner);
    let candidates = [];
    if (choice === "bomb" || choice === "missile") {
      candidates = findOwnerFrontier(owner, enemy);
    } else if (choice === "sapper") {
      candidates = fortifiedFrontier.length ? fortifiedFrontier : findOwnerFrontier(owner, enemy);
    } else if (choice === "quanta") {
      candidates = findOwnerFrontier(owner, enemy);
      if (!candidates.length) {
        candidates = findOwnerFrontier(owner);
      }
    } else if (choice === "camp" || choice === "subcapital") {
      candidates = findOwnerFrontier(owner, OWNERS.NEUTRAL);
      if (!candidates.length) {
        candidates = findOwnerFrontier(owner);
      }
    } else if (choice === "drill") {
      if (rand() < profile.drillNeutralFrontierBias) {
        candidates = findOwnerFrontier(owner, OWNERS.NEUTRAL);
      }
      if (!candidates.length) {
        candidates = findOwnerFrontier(owner);
      }
    } else {
      if (rand() < profile.enemyFrontierBias) {
        candidates = findOwnerFrontier(owner, enemy);
      }
      if (!candidates.length) {
        candidates = findOwnerFrontier(owner);
      }
    }

    for (let tries = 0; tries < profile.placementAttempts; tries += 1) {
      const seed = candidates.length ? randomChoice(candidates) : findOwnerTargetCell(owner);
      const x = seed.x + (((rand() * (profile.placementJitter * 2 + 1)) | 0) - profile.placementJitter);
      const y = seed.y + (((rand() * (profile.placementJitter * 2 + 1)) | 0) - profile.placementJitter);
      if (placeTool(owner, choice, x, y)) {
        return;
      }
    }
  }

  function updateAI(dt) {
    if (state.mode === "ai_vs_ai") {
      state.aiTickPlayer += dt;
      state.aiTickAi += dt;

      const pProfile = state.autoProfiles.player;
      const aProfile = state.autoProfiles.ai;
      while (state.aiTickPlayer >= pProfile.actionInterval) {
        state.aiTickPlayer -= pProfile.actionInterval;
        aiActFor(OWNERS.PLAYER, pProfile);
      }
      while (state.aiTickAi >= aProfile.actionInterval) {
        state.aiTickAi -= aProfile.actionInterval;
        aiActFor(OWNERS.AI, aProfile);
      }
      return;
    }

    const profile = aiProfiles[state.aiDifficulty] || aiProfiles.easy;
    state.aiTick += dt;
    while (state.aiTick >= profile.actionInterval) {
      state.aiTick -= profile.actionInterval;
      aiActFor(OWNERS.AI, profile);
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
      } else if (tool.type === "missile") {
        updateMissile(tool, dt);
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
          } else if (tool.type === "quanta") {
            updateQuanta(tool);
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

  function countOwnerInZone(zone, owner) {
    let count = 0;
    for (const cellIndex of zone.indices) {
      if (state.grid[cellIndex] === owner) {
        count += 1;
      }
    }
    return count;
  }

  function resolveHeadlessTimeout() {
    const timeoutEnabled = state.headless || state.mode === "ai_vs_ai";
    if (!timeoutEnabled || state.elapsedTime < HEADLESS_MAX_SECONDS) {
      return;
    }
    if (state.playerConnectedTerritory > state.aiConnectedTerritory) {
      endGame("Victory", "Headless timeout: player led connected territory.", OWNERS.PLAYER);
      return;
    }
    if (state.playerConnectedTerritory < state.aiConnectedTerritory) {
      endGame("Defeat", "Headless timeout: AI led connected territory.", OWNERS.AI);
      return;
    }
    if (state.playerConnectedStrength > state.aiConnectedStrength) {
      endGame("Victory", "Headless timeout: player led connected strength.", OWNERS.PLAYER);
      return;
    }
    if (state.playerConnectedStrength < state.aiConnectedStrength) {
      endGame("Defeat", "Headless timeout: AI led connected strength.", OWNERS.AI);
      return;
    }
    endGame("Draw", "Headless timeout: connected control remained even.", OWNERS.NEUTRAL);
  }

  function updateVictory(dt) {
    state.elapsedTime += dt;
    updateConnectivityAndIsolation(dt);
    computeTerritory();

    const playerZone = ownerCapitalZone(OWNERS.PLAYER);
    const aiZone = ownerCapitalZone(OWNERS.AI);
    const aiInPlayerZone = countOwnerInZone(playerZone, OWNERS.AI);
    const playerInAiZone = countOwnerInZone(aiZone, OWNERS.PLAYER);
    state.capitalPressure.playerZoneEnemyCells = aiInPlayerZone;
    state.capitalPressure.aiZoneEnemyCells = playerInAiZone;

    if (aiInPlayerZone > playerZone.size / 2) {
      state.capitalCaptureClock.ai += dt;
    } else {
      state.capitalCaptureClock.ai = 0;
    }
    if (playerInAiZone > aiZone.size / 2) {
      state.capitalCaptureClock.player += dt;
    } else {
      state.capitalCaptureClock.player = 0;
    }

    const playerCaptured = state.capitalCaptureClock.player >= CAPTURE_HOLD_SECONDS;
    const aiCaptured = state.capitalCaptureClock.ai >= CAPTURE_HOLD_SECONDS;
    if (playerCaptured && aiCaptured) {
      endGame("Draw", "Both capitals fell under majority capture pressure.", OWNERS.NEUTRAL);
      return;
    }
    if (playerCaptured) {
      endGame("Victory", "You captured the enemy capital zone.", OWNERS.PLAYER);
      return;
    }
    if (aiCaptured) {
      endGame("Defeat", "The AI captured your capital zone.", OWNERS.AI);
      return;
    }

    resolveHeadlessTimeout();
  }

  function endGame(title, text, winnerOwner = OWNERS.NEUTRAL) {
    state.gameOver = true;
    state.winnerOwner = winnerOwner;
    updateTrainerPanelVisibility();
    if (state.headless) {
      return;
    }
    if (trainer && trainer.running && state.mode === "ai_vs_ai") {
      // During trainer watch matches, keep the board visible without modal interruption.
      return;
    }
    statusTitle.textContent = title;
    statusText.textContent = text;
    overlay.classList.remove("hidden");
  }

  function drawGrid() {
    const showPlayableHighlights = !(
      trainer &&
      trainer.running &&
      state.mode === "ai_vs_ai" &&
      getTrainerPlaybackSelection().watch
    );

    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const cellIndex = idx(x, y);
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

        if (cellOwner !== OWNERS.NEUTRAL && !isConnectedIndex(cellIndex)) {
          ctx.fillStyle = "rgba(20, 24, 30, 0.38)";
          ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        }

        // Show only player-playable neutral cells.
        if (showPlayableHighlights && playerPlayable && cellOwner === OWNERS.NEUTRAL) {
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
    ctx.save();
    ctx.strokeStyle = owner === OWNERS.PLAYER ? "rgba(82, 177, 245, 0.6)" : "rgba(240, 104, 95, 0.6)";
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(px, py, CELL * (CAPITAL_RADIUS + 0.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = owner === OWNERS.PLAYER ? "#a7ddff" : "#ffb5ab";
    ctx.beginPath();
    ctx.arc(px, py, CELL * 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = owner === OWNERS.PLAYER ? "#2a83cb" : "#cf4d46";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawStrongholds() {
    for (const stronghold of state.strongholds) {
      if (!stronghold.alive) {
        continue;
      }
      const cx = stronghold.x * CELL + CELL * 0.5;
      const cy = stronghold.y * CELL + CELL * 0.5;
      const ownerStroke = stronghold.owner === OWNERS.PLAYER ? "#4ab4ff" : "#ff7f73";
      const ownerFill = stronghold.owner === OWNERS.PLAYER ? "#b9e5ff" : "#ffc9c3";
      const zoneRadiusPx = CELL * (TOOLS[stronghold.type].zoneRadius + 0.5);

      ctx.save();
      ctx.strokeStyle = ownerStroke;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, zoneRadiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (stronghold.captureClock > 0) {
        const t = Math.min(1, stronghold.captureClock / TOOLS[stronghold.type].captureHold);
        ctx.strokeStyle = "rgba(255, 240, 120, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, zoneRadiusPx + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t);
        ctx.stroke();
      }

      ctx.fillStyle = ownerFill;
      if (stronghold.type === "camp") {
        ctx.fillRect(cx - CELL * 0.42, cy - CELL * 0.42, CELL * 0.84, CELL * 0.84);
      } else {
        ctx.beginPath();
        ctx.moveTo(cx, cy - CELL * 0.56);
        ctx.lineTo(cx + CELL * 0.56, cy);
        ctx.lineTo(cx, cy + CELL * 0.56);
        ctx.lineTo(cx - CELL * 0.56, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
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
      } else if (tool.type === "missile") {
        ctx.translate(cx, cy);
        ctx.rotate((tool.age * 12) % (Math.PI * 2));
        ctx.beginPath();
        ctx.moveTo(0, -CELL * 0.52);
        ctx.lineTo(CELL * 0.38, CELL * 0.42);
        ctx.lineTo(-CELL * 0.38, CELL * 0.42);
        ctx.closePath();
        ctx.fill();
      } else if (tool.type === "quanta") {
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(tool.dy, tool.dx));
        ctx.fillRect(-CELL * 0.5, -CELL * 0.2, CELL, CELL * 0.4);
        ctx.fillStyle = tool.owner === OWNERS.PLAYER ? "#6fd5ff" : "#ffa6a0";
        ctx.fillRect(CELL * 0.4, -CELL * 0.1, CELL * 0.45, CELL * 0.2);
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
    drawStrongholds();
    drawTools();
    drawInvalidFlash();
  }

  function getCoreStatusText() {
    const targetText = `${CAPTURE_HOLD_SECONDS.toFixed(1)}s`;
    if (state.capitalCaptureClock.ai > 0) {
      return `Under Attack ${state.capitalCaptureClock.ai.toFixed(1)}/${targetText}`;
    }
    if (state.capitalCaptureClock.player > 0) {
      return `Capturing ${state.capitalCaptureClock.player.toFixed(1)}/${targetText}`;
    }
    return "Stable";
  }

  function updateHUD() {
    const rates = getIncomeRates();
    hud.playerEnergy.textContent = `${Math.floor(state.playerEnergy)}`;
    hud.playerIncome.textContent = `+${rates.player}/s`;
    hud.playerTerritory.textContent = `${(state.playerTerritory * 100).toFixed(1)}%`;
    hud.aiTerritory.textContent = `${(state.aiTerritory * 100).toFixed(1)}%`;
    hud.selectedTool.textContent = TOOLS[state.selectedTool].label;
    hud.coreStatus.textContent = getCoreStatusText();
    pauseButton.textContent = state.paused ? "Resume" : "Pause";
    pauseButton.disabled = state.gameOver || !state.matchStarted || (trainer && trainer.running);
    aiDifficultySelect.value = state.aiDifficulty;
    aiDifficultySelect.disabled = state.matchStarted || state.mode === "ai_vs_ai";

    toolButtons.forEach((btn) => {
      const key = btn.dataset.tool;
      btn.classList.toggle("selected", key === state.selectedTool);
      const strongholdBlocked =
        isStrongholdType(key) &&
        strongholdCount(OWNERS.PLAYER, key) >= (TOOLS[key].maxPerOwner || 1);
      btn.disabled =
        state.playerEnergy < TOOLS[key].cost ||
        strongholdBlocked ||
        state.gameOver ||
        !state.matchStarted ||
        state.mode !== "player_vs_ai";
    });

    updateTerritoryCompositionBar();
    updateTrainingSideDesignation();
    updateIncomeDisparityBar(rates);
  }

  function tick(ts) {
    if (!lastTs) {
      lastTs = ts;
    }
    const dt = Math.min(0.05, (ts - lastTs) / 1000) * state.speedMult;
    lastTs = ts;

    if (state.matchStarted && !state.gameOver && !state.paused) {
      updateEconomy(dt);
      updateTools(dt);
      updateStrongholds(dt);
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
    if (state.mode !== "player_vs_ai") {
      setMessage("Placement disabled in AI vs AI watch mode.", true);
      return;
    }
    const { x, y } = screenToCell(event);
    const selected = state.selectedTool;
    if (isStrongholdType(selected)) {
      const limit = TOOLS[selected].maxPerOwner || 1;
      if (strongholdCount(OWNERS.PLAYER, selected) >= limit) {
        setMessage(`Stronghold limit reached for ${TOOLS[selected].label}.`, true);
        return;
      }
    }

    if (!inBounds(x, y)) {
      return;
    }

    if (state.playerEnergy < TOOLS[selected].cost) {
      setMessage("Not enough energy.", true);
      return;
    }

    const ok = placeTool(OWNERS.PLAYER, selected, x, y);
    if (!ok) {
      setMessage("Invalid placement: use connected territory or neutral cells within 2 tiles of connected frontier.", true);
      state.flashInvalid = { x, y, t: performance.now() };
      return;
    }

    setMessage(`${TOOLS[selected].label} deployed.`);
  }

  function makeSeedList(count, base = 1337) {
    const seeds = [];
    for (let i = 0; i < count; i += 1) {
      seeds.push(base + i * 97);
    }
    return seeds;
  }

  function initWatchMatch(profilePlayer, profileAi, seed, sideInfo = null) {
    initState({
      mode: "ai_vs_ai",
      matchStarted: true,
      autoProfiles: { player: profilePlayer, ai: profileAi },
      rng: createSeededRng(seed),
      speedMult: 1,
      headless: false,
      aiDifficulty: state ? state.aiDifficulty : "easy",
      watchBlueRole: sideInfo && sideInfo.blueRole ? sideInfo.blueRole : "-",
      watchRedRole: sideInfo && sideInfo.redRole ? sideInfo.redRole : "-",
    });
    overlay.classList.add("hidden");
  }

  async function simulateMatch(profilePlayer, profileAi, seed, sideInfo = null) {
    initWatchMatch(profilePlayer, profileAi, seed, sideInfo);

    let guard = 0;
    while (!state.gameOver && trainer && trainer.running && !trainer.stopRequested && guard < 40000) {
      if (trainer.paused) {
        state.paused = true;
        await sleep(50);
        continue;
      }

      const playback = getTrainerPlaybackSelection();
      if (playback.watch) {
        state.paused = false;
        state.speedMult = playback.speedMult;
        await sleep(16);
      } else {
        // Watch disabled => force max speed by simulating instantly in chunks.
        state.paused = true;
        for (let i = 0; i < 60; i += 1) {
          if (state.gameOver || !trainer || !trainer.running || trainer.stopRequested || trainer.paused) {
            break;
          }
          updateEconomy(1.0);
          updateTools(1.0);
          updateStrongholds(1.0);
          updateAI(1.0);
          updateVictory(1.0);
          guard += 1;
        }
        await sleep(0);
      }
      guard += 1;
    }

    state.paused = false;
    overlay.classList.add("hidden");
    const timedOut = state.elapsedTime >= HEADLESS_MAX_SECONDS;
    return {
      winnerOwner: state.winnerOwner,
      elapsed: state.elapsedTime,
      timedOut,
      final: {
        playerConnectedTerritory: state.playerConnectedTerritory,
        aiConnectedTerritory: state.aiConnectedTerritory,
        playerConnectedStrength: state.playerConnectedStrength,
        aiConnectedStrength: state.aiConnectedStrength,
      },
    };
  }

  async function evaluateCandidate(candidate, champion, seeds, meta) {
    let wins = 0;
    let winTimeTotal = 0;
    let winCount = 0;
    let timeoutCount = 0;
    let territoryEdgeTotal = 0;
    let strengthEdgeTotal = 0;

    for (let i = 0; i < seeds.length; i += 1) {
      while (trainer && trainer.paused && trainer.running && !trainer.stopRequested) {
        await sleep(100);
      }
      if (!trainer || !trainer.running || trainer.stopRequested) {
        break;
      }

      const opponent = i % 2 === 0 ? champion : aiProfiles.easy;
      const candidateAsPlayer = i % 2 === 0;
      const candidateColor = candidateAsPlayer ? "Blue (Player side)" : "Red (AI side)";
      const opponentColor = candidateAsPlayer ? "Red (AI side)" : "Blue (Player side)";
      const opponentKind = i % 2 === 0 ? "Champion" : "Easy";
      const sideInfo = candidateAsPlayer
        ? { blueRole: "* Candidate", redRole: `Opponent (${opponentKind})` }
        : { blueRole: `Opponent (${opponentKind})`, redRole: "* Candidate" };
      const playback = getTrainerPlaybackSelection();
      setTrainerStatus(
        `Generation ${meta.generation}/${meta.generations}\nCandidate ${meta.candidate}/${meta.candidates}\nGame ${i + 1}/${seeds.length}\nCandidate Color: ${candidateColor}\nOpponent Color: ${opponentColor}\nSpeed: ${playback.speedLabel}\nWatch: ${playback.watch ? "on" : "off"}`
      );
      setTrainerConfig(
        `Active Candidate\n${formatProfile(candidate)}\n\nSide For This Game: ${candidateColor}\nOpponent Profile: ${opponent.label || opponent.id || "Unknown"}`
      );
      const result = candidateAsPlayer
        ? await simulateMatch(candidate, opponent, seeds[i], sideInfo)
        : await simulateMatch(opponent, candidate, seeds[i], sideInfo);

      const candidateWon =
        (candidateAsPlayer && result.winnerOwner === OWNERS.PLAYER) ||
        (!candidateAsPlayer && result.winnerOwner === OWNERS.AI);
      if (candidateWon) {
        wins += 1;
        winCount += 1;
        winTimeTotal += result.elapsed;
      }

      if (result.timedOut) {
        timeoutCount += 1;
      }
      const candidateTerritory = candidateAsPlayer ? result.final.playerConnectedTerritory : result.final.aiConnectedTerritory;
      const opponentTerritory = candidateAsPlayer ? result.final.aiConnectedTerritory : result.final.playerConnectedTerritory;
      territoryEdgeTotal += candidateTerritory - opponentTerritory;

      const candidateStrength = candidateAsPlayer ? result.final.playerConnectedStrength : result.final.aiConnectedStrength;
      const opponentStrength = candidateAsPlayer ? result.final.aiConnectedStrength : result.final.playerConnectedStrength;
      const maxStrengthTotal = GRID_W * GRID_H * MAX_STRENGTH;
      strengthEdgeTotal += (candidateStrength - opponentStrength) / maxStrengthTotal;
    }

    return {
      wins,
      games: seeds.length,
      avgWinTime: winCount ? winTimeTotal / winCount : Number.POSITIVE_INFINITY,
      timeouts: timeoutCount,
      avgTerritoryEdge: seeds.length ? territoryEdgeTotal / seeds.length : 0,
      avgStrengthEdge: seeds.length ? strengthEdgeTotal / seeds.length : 0,
    };
  }

  function rankCandidates(results) {
    return [...results].sort((a, b) => {
      if (b.stats.wins !== a.stats.wins) {
        return b.stats.wins - a.stats.wins;
      }
      if (a.stats.avgWinTime !== b.stats.avgWinTime) {
        return a.stats.avgWinTime - b.stats.avgWinTime;
      }
      if (b.stats.avgTerritoryEdge !== a.stats.avgTerritoryEdge) {
        return b.stats.avgTerritoryEdge - a.stats.avgTerritoryEdge;
      }
      if (b.stats.avgStrengthEdge !== a.stats.avgStrengthEdge) {
        return b.stats.avgStrengthEdge - a.stats.avgStrengthEdge;
      }
      if (a.stats.timeouts !== b.stats.timeouts) {
        return a.stats.timeouts - b.stats.timeouts;
      }
      return a.profile.id.localeCompare(b.profile.id);
    });
  }

  function summarizeTop(results, count = 5) {
    const top = results.slice(0, count);
    return top
      .map(
        (entry, idx) =>
          `${idx + 1}. ${entry.profile.label} (${entry.profile.id}) - ${entry.stats.wins}/${entry.stats.games} wins, avg win ${(Number.isFinite(entry.stats.avgWinTime) ? entry.stats.avgWinTime.toFixed(1) : "n/a")}s, edge ${(entry.stats.avgTerritoryEdge * 100).toFixed(2)}%, t/o ${entry.stats.timeouts}`
      )
      .join("\n");
  }

  function summarizeCandidates(results) {
    if (!results.length) {
      return "No candidates evaluated yet.";
    }
    return results
      .map(
        (entry, idx) =>
          `${idx + 1}. ${entry.profile.id.padEnd(12)}  wins ${String(entry.stats.wins).padStart(2)}/${entry.stats.games}  avg ${Number.isFinite(entry.stats.avgWinTime) ? entry.stats.avgWinTime.toFixed(1) : "n/a"}s  edge ${(entry.stats.avgTerritoryEdge * 100).toFixed(2)}%  to ${String(entry.stats.timeouts).padStart(2)}`
      )
      .join("\n");
  }

  async function runTrainer() {
    if (trainer && trainer.running) {
      return;
    }

    trainerRunId += 1;
    const runId = trainerRunId;
    const selectedGenerations = Number.parseInt(trainGenerationsSelect.value, 10) || TRAINER_DEFAULTS.generations;
    const selectedCandidates = Number.parseInt(trainCandidatesSelect.value, 10) || TRAINER_DEFAULTS.populationSize;
    const selectedGames = Number.parseInt(trainGamesSelect.value, 10) || TRAINER_DEFAULTS.gamesPerCandidate;
    trainer = {
      running: true,
      paused: false,
      stopRequested: false,
      runId,
      config: {
        ...TRAINER_DEFAULTS,
        generations: selectedGenerations,
        populationSize: selectedCandidates,
        gamesPerCandidate: selectedGames,
      },
    };
    updateTrainerPanelVisibility();
    trainPauseButton.textContent = "Pause";
    setTrainerConfigInputsDisabled(true);

    const seeds = makeSeedList(trainer.config.gamesPerCandidate);
    const trainerRng = createSeededRng(8731 + runId * 37);
    const initialPlayback = getTrainerPlaybackSelection();
    setTrainerCandidates("Candidates will appear here.");
    setTrainerConfig("Current candidate config will appear here.");

    // Enter explicit AI-vs-AI mode for the full training run.
    initState({
      mode: "ai_vs_ai",
      matchStarted: true,
      autoProfiles: { player: aiProfiles.easy, ai: aiProfiles.easy },
      rng: createSeededRng(5000 + runId),
      speedMult: initialPlayback.watch ? initialPlayback.speedMult : 1,
      headless: false,
      aiDifficulty: aiDifficultySelect.value,
    });
    state.paused = false;
    setMessage(
      initialPlayback.watch
        ? "Training running in AI vs AI watch mode."
        : "Training running in AI vs AI headless mode."
    );
    setTrainerStatus(
      `Training started\nGenerations: ${trainer.config.generations}\nCandidates: ${trainer.config.populationSize}\nGames/Candidate: ${trainer.config.gamesPerCandidate}\nSpeed: ${initialPlayback.speedLabel}\nWatch: ${initialPlayback.watch ? "on" : "off"}`
    );

    let champion = deepCopyProfile(aiProfiles.hard || aiProfiles.easy);
    champion.id = "hard_seed";
    champion.label = "Hard Seed";

    for (let gen = 0; gen < trainer.config.generations; gen += 1) {
      if (!trainer.running || trainer.stopRequested || trainer.runId !== runId) {
        break;
      }

      const candidates = [champion];
      for (let i = 1; i < trainer.config.populationSize; i += 1) {
        candidates.push(
          mutateProfile(champion, trainer.config.mutationSigma, `g${gen + 1}_c${i + 1}`, `G${gen + 1} C${i + 1}`, trainerRng)
        );
      }

      const generationResults = [];
      for (let i = 0; i < candidates.length; i += 1) {
        while (trainer.paused && trainer.running && !trainer.stopRequested) {
          await sleep(100);
        }
        if (!trainer.running || trainer.stopRequested || trainer.runId !== runId) {
          break;
        }

        setTrainerConfig(`Active Candidate\n${formatProfile(candidates[i])}`);
        const stats = await evaluateCandidate(candidates[i], champion, seeds, {
          generation: gen + 1,
          generations: trainer.config.generations,
          candidate: i + 1,
          candidates: candidates.length,
        });
        generationResults.push({ profile: candidates[i], stats });
        setTrainerCandidates(summarizeCandidates(rankCandidates(generationResults)));
      }

      if (!generationResults.length) {
        break;
      }

      const ranked = rankCandidates(generationResults);
      champion = deepCopyProfile(ranked[0].profile);
      champion.label = `Champion G${gen + 1}`;
      champion.id = `champion_g${gen + 1}`;

      const median = ranked[Math.floor(ranked.length / 2)].profile;
      aiProfiles.hard = deepCopyProfile(champion);
      aiProfiles.hard.id = "hard";
      aiProfiles.hard.label = "Hard";
      aiProfiles.medium = deepCopyProfile(median);
      aiProfiles.medium.id = "medium";
      aiProfiles.medium.label = "Medium";
      persistProfiles();

      setTrainerStatus(
        `Generation ${gen + 1} complete\n${summarizeTop(ranked)}\n\nCurrent Medium: ${aiProfiles.medium.id}\nCurrent Hard: ${aiProfiles.hard.id}`
      );
      setTrainerCandidates(summarizeCandidates(ranked));
      setTrainerConfig(`Champion Profile\n${formatProfile(champion)}`);
      await sleep(0);
    }

    if (trainer && trainer.runId === runId) {
      trainer.running = false;
      trainer.paused = false;
      updateTrainerPanelVisibility();
      trainPauseButton.textContent = "Pause";
      setTrainerConfigInputsDisabled(false);
      aiDifficultySelect.disabled = false;
      setTrainerStatus(`${trainerStatusEl.textContent}\n\nTraining run finished.`);
      setTrainerConfig(`Hard Profile\n${formatProfile(aiProfiles.hard)}`);
      initState({ aiDifficulty: aiDifficultySelect.value });
      setMessage("Training complete. Choose difficulty and start a match.");
    }
  }

  function stopTrainer() {
    if (!trainer) {
      return;
    }
    trainer.stopRequested = true;
    trainer.running = false;
    trainer.paused = false;
    updateTrainerPanelVisibility();
    trainPauseButton.textContent = "Pause";
    setTrainerConfigInputsDisabled(false);
    setTrainerStatus(`${trainerStatusEl.textContent}\nStopped.`);
    initState({ aiDifficulty: aiDifficultySelect.value });
    setMessage("Training stopped.");
  }

  function exportProfiles() {
    const payload = {
      exportedAt: new Date().toISOString(),
      profiles: {
        medium: aiProfiles.medium,
        hard: aiProfiles.hard,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ai_profiles.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importProfiles(file) {
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || "{}"));
        if (!data.profiles || !data.profiles.medium || !data.profiles.hard) {
          throw new Error("Missing medium/hard profiles.");
        }
        if (!isProfileCompatible(data.profiles.medium) || !isProfileCompatible(data.profiles.hard)) {
          throw new Error("Profile file is incompatible with current tool/version set.");
        }
        aiProfiles.easy = lockedEasyProfile();
        aiProfiles.medium = normalizeProfile(data.profiles.medium, "medium", "Medium");
        aiProfiles.hard = normalizeProfile(data.profiles.hard, "hard", "Hard");
        persistProfiles();
        setTrainerStatus("Profiles imported.");
        setTrainerCandidates("Imported Medium/Hard profiles.");
        setTrainerConfig(`Hard Profile\n${formatProfile(aiProfiles.hard)}`);
        setMessage("AI profiles imported.");
      } catch (err) {
        setMessage(`Import failed: ${err.message}`, true);
      }
    };
    reader.readAsText(file);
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
      if (trainer && trainer.running) {
        setMessage("Stop training before starting a player match.", true);
        return;
      }
      startMatch();
    });
    pauseButton.addEventListener("click", togglePause);
    aiDifficultySelect.addEventListener("change", () => {
      if (state.matchStarted || state.mode === "ai_vs_ai") {
        return;
      }
      state.aiDifficulty = aiDifficultySelect.value;
      setMessage(`AI difficulty set to ${aiProfiles[state.aiDifficulty].label}.`);
    });

    trainStartButton.addEventListener("click", () => {
      if (state.matchStarted && !state.gameOver && state.mode === "player_vs_ai") {
        setMessage("Restart or finish the current match before training.", true);
        return;
      }
      runTrainer();
    });
    trainPauseButton.addEventListener("click", () => {
      if (!trainer || !trainer.running) {
        return;
      }
      trainer.paused = !trainer.paused;
      if (state.mode === "ai_vs_ai") {
        state.paused = trainer.paused;
      }
      trainPauseButton.textContent = trainer.paused ? "Resume" : "Pause";
      setTrainerStatus(`${trainerStatusEl.textContent}\n${trainer.paused ? "Paused." : "Resumed."}`);
    });
    trainStopButton.addEventListener("click", () => {
      stopTrainer();
    });
    trainExportButton.addEventListener("click", exportProfiles);
    trainImportInput.addEventListener("change", (event) => {
      importProfiles(event.target.files && event.target.files[0]);
      trainImportInput.value = "";
    });
    trainSpeedSelect.addEventListener("change", () => {
      if (!trainer || !trainer.running || state.mode !== "ai_vs_ai") {
        return;
      }
      const playback = getTrainerPlaybackSelection();
      state.speedMult = playback.watch ? playback.speedMult : 1;
      if (!playback.watch) {
        setMessage("Watch disabled: simulation now running at instant speed.");
      }
    });
    trainWatchCheckbox.addEventListener("change", () => {
      if (!trainer || !trainer.running || state.mode !== "ai_vs_ai") {
        return;
      }
      const playback = getTrainerPlaybackSelection();
      state.speedMult = playback.watch ? playback.speedMult : 1;
      setMessage(playback.watch ? `Trainer watch mode on (${playback.speedLabel}).` : "Trainer watch mode off (instant).");
    });

    canvas.addEventListener("click", onCanvasClick);
    restartButton.addEventListener("click", () => {
      stopTrainer();
      lastTs = 0;
      initState({ aiDifficulty: aiDifficultySelect.value });
    });
  }

  loadProfilesFromStorage();
  setTrainerStatus("Trainer idle.");
  setTrainerCandidates("Candidates will appear here.");
  setTrainerConfig(`Loaded Hard Profile\n${formatProfile(aiProfiles.hard)}`);
  initState({ aiDifficulty: aiDifficultySelect.value });
  updateTrainerPanelVisibility();
  wireEvents();
  requestAnimationFrame(tick);
  void loadProfilesFromRepo().then((loaded) => {
    if (!loaded) {
      return;
    }
    setTrainerStatus("Trainer idle. Loaded profiles from repo.");
    setTrainerConfig(`Loaded Hard Profile\n${formatProfile(aiProfiles.hard)}`);
    if (state && !state.matchStarted) {
      state.aiDifficulty = aiDifficultySelect.value;
      updateHUD();
    }
  });
})();
