const { GAME_CONFIG, getMapById, getDifficultyConfig } = require('../shared/maps');

const CELL_SIZE = 32;
const MARGIN_X = 46;
const MIN_OBS_Y = 290;
const MAX_OBS_Y = 1255;

function rectsOverlap(a, b, pad = 28) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

/**
 * Verifies with BFS on a coarse grid that a player (with radius padding)
 * can walk from the start line to the finish line without getting trapped.
 */
function isLayoutPathable(obstacles) {
  const cols = Math.floor(GAME_CONFIG.ARENA_WIDTH / CELL_SIZE);
  const rows = Math.floor(GAME_CONFIG.ARENA_HEIGHT / CELL_SIZE);
  const pad = GAME_CONFIG.PLAYER_RADIUS + 4;

  const blocked = Array.from({ length: rows }, () => new Uint8Array(cols));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = c * CELL_SIZE + CELL_SIZE / 2;
      const cy = r * CELL_SIZE + CELL_SIZE / 2;
      if (cx < pad || cx > GAME_CONFIG.ARENA_WIDTH - pad) {
        blocked[r][c] = 1;
        continue;
      }
      for (const obs of obstacles) {
        if (
          cx >= obs.x - pad &&
          cx <= obs.x + obs.w + pad &&
          cy >= obs.y - pad &&
          cy <= obs.y + obs.h + pad
        ) {
          blocked[r][c] = 1;
          break;
        }
      }
    }
  }

  const startRow = Math.min(rows - 2, Math.floor(GAME_CONFIG.SPAWN_Y / CELL_SIZE));
  const finishRow = Math.max(1, Math.floor(GAME_CONFIG.FINISH_LINE_Y / CELL_SIZE));

  const visited = Array.from({ length: rows }, () => new Uint8Array(cols));
  const queue = [];
  for (let c = 1; c < cols - 1; c++) {
    if (!blocked[startRow][c]) {
      visited[startRow][c] = 1;
      queue.push([startRow, c]);
    }
  }

  let head = 0;
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  while (head < queue.length) {
    const [r, c] = queue[head++];
    if (r <= finishRow) return true;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !blocked[nr][nc] && !visited[nr][nc]) {
        visited[nr][nc] = 1;
        queue.push([nr, nc]);
      }
    }
  }
  return false;
}

function tryBuildLayout(mapDef, diffCfg) {
  const obstacles = [];
  const laneCount = diffCfg.obstacleLanes;
  const bandHeight = (MAX_OBS_Y - MIN_OBS_Y) / laneCount;

  for (let lane = 0; lane < laneCount; lane++) {
    const laneTop = MIN_OBS_Y + lane * bandHeight;
    let countInLane = 2 + Math.floor(Math.random() * 2);
    if (diffCfg.id === 'facil') {
      countInLane = lane % 2 === 0 ? 2 : 1 + Math.floor(Math.random() * 2);
    } else if (diffCfg.id === 'pro') {
      countInLane = lane % 2 === 0 ? 3 : 2 + Math.floor(Math.random() * 2);
    } else {
      countInLane = lane % 2 === 0 ? 3 : 2 + Math.floor(Math.random() * 2);
    }

    for (let i = 0; i < countInLane; i++) {
      const proto = mapDef.obstacleTypes[Math.floor(Math.random() * mapDef.obstacleTypes.length)];
      let placed = false;

      for (let attempt = 0; attempt < 25; attempt++) {
        const x = Math.round(
          MARGIN_X + Math.random() * (GAME_CONFIG.ARENA_WIDTH - MARGIN_X * 2 - proto.w)
        );
        const yRange = Math.max(12, bandHeight - proto.h - 10);
        const y = Math.round(laneTop + 5 + Math.random() * yRange);
        const candidate = {
          id: `obs_${lane}_${i}_${obstacles.length}`,
          type: proto.type,
          label: proto.label,
          style: proto.style,
          x,
          y,
          w: proto.w,
          h: proto.h
        };

        const overlaps = obstacles.some((o) => rectsOverlap(candidate, o, diffCfg.obstaclePad));
        if (!overlaps) {
          obstacles.push(candidate);
          placed = true;
          break;
        }
      }

      if (!placed) continue;
    }
  }

  return obstacles;
}

function rectsOverlapArea(a, b) {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
}

function generateTerrainZones(diffCfg, obstacles) {
  const zones = [];
  const pairsCount = diffCfg.id === 'facil' ? 2 : diffCfg.id === 'pro' ? 4 : 3;
  const types = [];
  for (let i = 0; i < pairsCount; i++) {
    types.push('slippery', 'sticky');
  }

  const bandMinY = MIN_OBS_Y - 15;
  const bandMaxY = MAX_OBS_Y - 35;
  const bandH = (bandMaxY - bandMinY) / types.length;

  types.forEach((type, idx) => {
    const bandTop = bandMinY + idx * bandH;
    let placed = false;

    for (let attempt = 0; attempt < 40; attempt++) {
      const w = 118 + Math.floor(Math.random() * 38);
      const h = 76 + Math.floor(Math.random() * 24);
      const x = Math.round(
        MARGIN_X + Math.random() * (GAME_CONFIG.ARENA_WIDTH - MARGIN_X * 2 - w)
      );
      const yRange = Math.max(10, bandH - h);
      const y = Math.round(bandTop + Math.random() * yRange);
      const candidate = {
        id: `zone_${zones.length}`,
        type,
        x,
        y,
        w,
        h
      };

      if (zones.some((z) => rectsOverlap(candidate, z, 32))) continue;
      const coveredArea = obstacles.reduce(
        (acc, obs) => acc + rectsOverlapArea(candidate, obs),
        0
      );
      if (coveredArea > w * h * 0.2) continue;

      zones.push(candidate);
      placed = true;
      break;
    }

    if (!placed) {
      // Deterministic open fallback slot inside this lane if crowded
      const w = 124;
      const h = 78;
      const y = Math.round(bandTop + Math.max(0, (bandH - h) / 2));
      const candidateXOptions = [160, 420, 660, 290, 540];
      for (const x of candidateXOptions) {
        const candidate = { id: `zone_${zones.length}`, type, x, y, w, h };
        if (zones.some((z) => rectsOverlap(candidate, z, 24))) continue;
        const coveredArea = obstacles.reduce(
          (acc, obs) => acc + rectsOverlapArea(candidate, obs),
          0
        );
        if (coveredArea <= w * h * 0.25) {
          zones.push(candidate);
          break;
        }
      }
    }
  });

  return zones;
}

function generateMysteryBoxes(obstacles) {
  const boxes = [];
  const count = 2 + Math.floor(Math.random() * 2); // 2 or 3 boxes
  const pad = GAME_CONFIG.MYSTERY_BOX_RADIUS + 14;
  const minY = 360;
  const maxY = 1180;
  const bandH = (maxY - minY) / count;

  for (let i = 0; i < count; i++) {
    const bandTop = minY + i * bandH;
    let placed = false;

    for (let attempt = 0; attempt < 40; attempt++) {
      const x = Math.round(90 + Math.random() * (GAME_CONFIG.ARENA_WIDTH - 180));
      const y = Math.round(bandTop + 20 + Math.random() * Math.max(20, bandH - 40));
      const blocked = obstacles.some(
        (obs) =>
          x >= obs.x - pad &&
          x <= obs.x + obs.w + pad &&
          y >= obs.y - pad &&
          y <= obs.y + obs.h + pad
      );
      const tooClose = boxes.some((b) => Math.hypot(b.x - x, b.y - y) < 120);
      if (!blocked && !tooClose) {
        boxes.push({ id: `box_${i}`, x, y, active: true, respawnAt: 0 });
        placed = true;
        break;
      }
    }

    if (!placed) {
      const y = Math.round(bandTop + bandH / 2);
      for (const x of [480, 240, 720, 360, 600]) {
        const blocked = obstacles.some(
          (obs) =>
            x >= obs.x - pad &&
            x <= obs.x + obs.w + pad &&
            y >= obs.y - pad &&
            y <= obs.y + obs.h + pad
        );
        if (!blocked) {
          boxes.push({ id: `box_${i}`, x, y, active: true, respawnAt: 0 });
          break;
        }
      }
    }
  }

  return boxes;
}

function generateMapLayout(mapId, difficultyId = 'mitja') {
  const mapDef = getMapById(mapId);
  const diffCfg = getDifficultyConfig(difficultyId);

  for (let attempt = 0; attempt < 20; attempt++) {
    const obstacles = tryBuildLayout(mapDef, diffCfg);
    if (obstacles.length >= diffCfg.minObstacles && isLayoutPathable(obstacles)) {
      const zones = generateTerrainZones(diffCfg, obstacles);
      const mysteryBoxes = generateMysteryBoxes(obstacles);
      return {
        mapId: mapDef.id,
        dificultat: diffCfg.id,
        width: GAME_CONFIG.ARENA_WIDTH,
        height: GAME_CONFIG.ARENA_HEIGHT,
        startLineY: GAME_CONFIG.START_LINE_Y,
        finishLineY: GAME_CONFIG.FINISH_LINE_Y,
        guardian: {
          x: GAME_CONFIG.GUARDIAN_X,
          y: GAME_CONFIG.GUARDIAN_Y,
          ...mapDef.vigilant
        },
        obstacles,
        zones,
        mysteryBoxes
      };
    }
  }

  // Fallback determinista garantidament transitable
  const fallbackObstacles = [];
  const types = mapDef.obstacleTypes;
  const rows = [340, 510, 680, 850, 1020, 1180];
  rows.forEach((y, idx) => {
    const leftProto = types[idx % types.length];
    const rightProto = types[(idx + 2) % types.length];
    const offset = idx % 2 === 0 ? 110 : 230;
    fallbackObstacles.push({
      id: `fb_${idx}_a`,
      type: leftProto.type,
      label: leftProto.label,
      style: leftProto.style,
      x: offset,
      y,
      w: leftProto.w,
      h: leftProto.h
    });
    fallbackObstacles.push({
      id: `fb_${idx}_b`,
      type: rightProto.type,
      label: rightProto.label,
      style: rightProto.style,
      x: GAME_CONFIG.ARENA_WIDTH - offset - rightProto.w,
      y,
      w: rightProto.w,
      h: rightProto.h
    });
  });

  return {
    mapId: mapDef.id,
    dificultat: diffCfg.id,
    width: GAME_CONFIG.ARENA_WIDTH,
    height: GAME_CONFIG.ARENA_HEIGHT,
    startLineY: GAME_CONFIG.START_LINE_Y,
    finishLineY: GAME_CONFIG.FINISH_LINE_Y,
    guardian: {
      x: GAME_CONFIG.GUARDIAN_X,
      y: GAME_CONFIG.GUARDIAN_Y,
      ...mapDef.vigilant
    },
    obstacles: fallbackObstacles,
    zones: generateTerrainZones(diffCfg, fallbackObstacles),
    mysteryBoxes: generateMysteryBoxes(fallbackObstacles)
  };
}

module.exports = {
  generateMapLayout,
  isLayoutPathable
};
