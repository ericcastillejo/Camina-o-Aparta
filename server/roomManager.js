const fs = require('fs');
const path = require('path');
const {
  GAME_CONFIG,
  DIFFICULTIES,
  CHARACTER_OPTIONS,
  MAPS,
  MYSTERY_ITEMS,
  getMapById,
  getMapPower,
  getDifficultyConfig,
  sanitizeCharacter,
  clamp,
  resolveCircleRect,
  computeProgress,
  getTerrainEffectAt,
  isBehindLargeCover,
  stepRunnerPhysics
} = require('../shared/maps');
const { generateMapLayout } = require('./mapGenerator');

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DATA_DIR = path.join(__dirname, 'data');
const RESULTS_FILE = path.join(DATA_DIR, 'results.json');
const BOT_NAMES = [
  'Laia',
  'Marc',
  'Clàudia',
  'Oriol',
  'Núria',
  'Biel',
  'Aina',
  'Pol',
  'Berta',
  'Nil',
  'Arnau',
  'Júlia',
  'Gael',
  'Ona',
  'Àlex',
  'Carla'
];

function randomPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateRoomCode(existingRooms) {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existingRooms.has(code)) return code;
  }
  return `S${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function sanitizeNickname(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 16);
  return clean || `Jugador${Math.floor(100 + Math.random() * 900)}`;
}

class RoomManager {
  constructor(io, options = {}) {
    this.io = io;
    this.rooms = new Map();
    this.results = new Map();
    this.roomLatestResult = new Map();
    this.persistResults = options.persistResults !== false;
    this.resultsFile = options.resultsFile || RESULTS_FILE;
    if (this.persistResults) {
      this._loadPersistedResults();
    }
  }

  _loadPersistedResults() {
    try {
      if (!fs.existsSync(this.resultsFile)) return;
      const raw = fs.readFileSync(this.resultsFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.partidaId) {
            this.results.set(item.partidaId, item);
            if (item.salaCodi) {
              this.roomLatestResult.set(item.salaCodi, item.partidaId);
            }
          }
        }
      }
    } catch {
      // Ignore corrupt/missing persisted file
    }
  }

  _savePersistedResults() {
    if (!this.persistResults) return;
    try {
      fs.mkdirSync(path.dirname(this.resultsFile), { recursive: true });
      const list = Array.from(this.results.values()).slice(-100);
      fs.writeFileSync(this.resultsFile, JSON.stringify(list, null, 2), 'utf8');
    } catch {
      // Ignore disk write issues in restricted envs
    }
  }

  getResult(idOrCode) {
    if (!idOrCode) return null;
    const key = String(idOrCode).trim();
    if (this.results.has(key)) {
      return this.results.get(key);
    }
    const upper = key.toUpperCase();
    if (this.results.has(upper)) {
      return this.results.get(upper);
    }
    const latestId = this.roomLatestResult.get(upper);
    if (latestId && this.results.has(latestId)) {
      return this.results.get(latestId);
    }
    return null;
  }

  createRoom(socket, payload = {}) {
    const code = generateRoomCode(this.rooms);
    const player = this._buildPlayer(socket.id, payload, true);
    const mapId = MAPS.some((m) => m.id === payload.mapId) ? payload.mapId : MAPS[0].id;
    const dificultat = DIFFICULTIES[payload.dificultat] ? payload.dificultat : 'mitja';
    const completarBots = Boolean(payload.completarBots);

    const room = {
      code,
      masterId: socket.id,
      mapId,
      dificultat,
      completarBots,
      state: 'WAITING', // WAITING | COUNTDOWN | PLAYING | FINISHED
      players: new Map([[socket.id, player]]),
      matchSeq: 0,
      currentMatchId: null,
      layout: null,
      light: 'GREEN',
      warningRed: false,
      warningSent: false,
      lightChangedAt: 0,
      nextSwitchAt: 0,
      greenCount: 0,
      countdownEndsAt: 0,
      startedAt: 0,
      matchEndsAt: 0,
      finishedAt: 0,
      finishCounter: 0,
      winnerId: null,
      activeMapPower: null,
      nextMapPowerAt: 0,
      mysteryBoxes: [],
      smokeClouds: [],
      sabotageZones: [],
      tickTimer: null
    };

    this.rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;

    return { ok: true, room: this.serializeLobby(room), playerId: socket.id };
  }

  joinRoom(socket, payload = {}) {
    const code = String(payload.code || '')
      .trim()
      .toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'No s’ha trobat cap sala amb aquest codi.' };
    }
    if (room.state !== 'WAITING') {
      return { ok: false, error: 'Aquesta partida ja ha començat. Espera a la següent ronda.' };
    }
    const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
    if (humanCount >= GAME_CONFIG.MAX_PLAYERS_PER_ROOM) {
      return { ok: false, error: 'La sala està plena.' };
    }
    if (room.players.size >= GAME_CONFIG.MAX_PLAYERS_PER_ROOM) {
      const botEntry = Array.from(room.players.values()).find((p) => p.isBot);
      if (botEntry) room.players.delete(botEntry.id);
    }

    const player = this._buildPlayer(socket.id, payload, false);
    room.players.set(socket.id, player);
    socket.join(code);
    socket.data.roomCode = code;

    this.emitLobby(room);
    return { ok: true, room: this.serializeLobby(room), playerId: socket.id };
  }

  _createBotAI(forcePro = false) {
    const roll = forcePro ? 0.1 : Math.random();
    let tier = 'normal';
    let speedFactor = 0.9 + Math.random() * 0.08;
    let slipChance = 0.015 + Math.random() * 0.015;
    let warningBrakeChance = 0.96;
    let pauseChance = 0.002;
    let jukeChance = 0.02;
    let slapChance = 0.03;

    if (roll < 0.42) {
      tier = 'pro';
      speedFactor = 0.96 + Math.random() * 0.04;
      slipChance = 0.008 + Math.random() * 0.008;
      warningBrakeChance = 0.99;
      pauseChance = 0;
      jukeChance = 0.015;
      slapChance = 0.05;
    } else if (roll < 0.62) {
      tier = 'lent';
      speedFactor = 0.8 + Math.random() * 0.08;
      slipChance = 0.01 + Math.random() * 0.015;
      warningBrakeChance = 0.97;
      pauseChance = 0.004;
      jukeChance = 0.01;
      slapChance = 0.012;
    } else if (roll < 0.78) {
      tier = 'erratic';
      speedFactor = 0.93 + Math.random() * 0.07;
      slipChance = 0.045 + Math.random() * 0.04;
      warningBrakeChance = 0.88;
      pauseChance = 0.006;
      jukeChance = 0.06;
      slapChance = 0.06;
    }

    return {
      tier,
      speedFactor,
      slipChance,
      warningBrakeChance,
      pauseChance,
      jukeChance,
      slapChance,
      willBrakeOnWarning: Math.random() < warningBrakeChance,
      warningBrakeDelayMs: 420,
      stopAtOffsetMs: 0,
      pauseUntil: 0,
      jukeUntil: 0,
      jukeDir: 0,
      steerBias: Math.random() < 0.5 ? -1 : 1,
      stuckTicks: 0,
      lastY: GAME_CONFIG.SPAWN_Y
    };
  }

  _buildPlayer(id, payload, isMaster, isBot = false, forceProBot = false) {
    return {
      id,
      nom: sanitizeNickname(payload.nom),
      personatge: sanitizeCharacter(payload.personatge),
      isMaster,
      isBot,
      x: GAME_CONFIG.ARENA_WIDTH / 2,
      y: GAME_CONFIG.SPAWN_Y,
      spawnX: GAME_CONFIG.ARENA_WIDTH / 2,
      spawnY: GAME_CONFIG.SPAWN_Y,
      input: { dx: 0, dy: 0 },
      lastInputSeq: 0,
      vx: 0,
      vy: 0,
      terrainEffect: null,
      faltes: 0,
      progres: 0,
      wasStoppedOnRed: true,
      caughtUntil: 0,
      lastCaughtAt: 0,
      stunnedUntil: 0,
      slapCooldownUntil: 0,
      sabotageCooldownUntil: 0,
      item: null,
      shieldUntil: 0,
      boostUntil: 0,
      inCover: false,
      coverMoveDistance: 0,
      finishedAt: null,
      finishOrder: null,
      finishTimeMs: null,
      walking: false,
      botAI: isBot ? this._createBotAI(forceProBot) : null
    };
  }

  updateCharacter(socket, payload = {}) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'WAITING') return { ok: false };
    const player = room.players.get(socket.id);
    if (!player) return { ok: false };

    if (payload.nom !== undefined) {
      player.nom = sanitizeNickname(payload.nom);
    }
    if (payload.personatge) {
      player.personatge = sanitizeCharacter(payload.personatge);
    }
    this.emitLobby(room);
    return { ok: true };
  }

  selectMap(socket, mapId) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'WAITING') return { ok: false, error: 'Només es pot canviar a la sala d’espera.' };
    if (room.masterId !== socket.id) return { ok: false, error: 'Només el master pot escollir el mapa.' };
    if (!MAPS.some((m) => m.id === mapId)) return { ok: false, error: 'Mapa invàlid.' };

    room.mapId = mapId;
    this.emitLobby(room);
    return { ok: true };
  }

  selectDifficulty(socket, difficultyId) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'WAITING') {
      return { ok: false, error: 'Només es pot canviar la dificultat a la sala d’espera.' };
    }
    if (room.masterId !== socket.id) {
      return { ok: false, error: 'Només el master pot escollir la dificultat.' };
    }
    if (!DIFFICULTIES[difficultyId]) {
      return { ok: false, error: 'Dificultat invàlida.' };
    }

    room.dificultat = difficultyId;
    this.emitLobby(room);
    return { ok: true };
  }

  setFillBots(socket, fillBots) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'WAITING') {
      return { ok: false, error: 'Només es pot canviar a la sala d’espera.' };
    }
    if (room.masterId !== socket.id) {
      return { ok: false, error: 'Només el master pot activar o desactivar els bots.' };
    }

    room.completarBots = Boolean(fillBots);
    if (room.completarBots) {
      this._populateBots(room);
    } else {
      this._removeBots(room);
    }
    this.emitLobby(room);
    return { ok: true, completarBots: room.completarBots };
  }

  _removeBots(room) {
    for (const [id, player] of room.players.entries()) {
      if (player.isBot) {
        room.players.delete(id);
      }
    }
  }

  _populateBots(room) {
    this._removeBots(room);
    if (!room.completarBots) return;

    const humanCount = room.players.size;
    const maxAdd = Math.max(0, GAME_CONFIG.MAX_PLAYERS_PER_ROOM - humanCount);
    if (maxAdd === 0) return;

    // Random bot quantity between 3 and 11 (bounded by room capacity)
    const minBots = Math.min(3, maxAdd);
    const maxBots = Math.min(11, maxAdd);
    const botsNeeded = minBots + Math.floor(Math.random() * (maxBots - minBots + 1));

    const usedNames = new Set(Array.from(room.players.values()).map((p) => p.nom.toLowerCase()));
    const usedDorsals = new Set(Array.from(room.players.values()).map((p) => p.personatge.dorsal));
    const shuffledNames = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const availableNames = shuffledNames.filter((n) => !usedNames.has(n.toLowerCase()));

    for (let i = 0; i < botsNeeded; i++) {
      const baseName = availableNames[i] || `Bot${i + 1}`;
      let dorsal = String(Math.floor(Math.random() * 456) + 1).padStart(3, '0');
      while (usedDorsals.has(dorsal)) {
        dorsal = String(Math.floor(Math.random() * 999) + 1).padStart(3, '0');
      }
      usedDorsals.add(dorsal);

      const botId = `bot_${room.code}_${Date.now().toString(36)}_${i + 1}`;
      const botPlayer = this._buildPlayer(
        botId,
        {
          nom: baseName,
          personatge: {
            suitColor: randomPick(CHARACTER_OPTIONS.suitColors).id,
            dorsal,
            hairStyle: randomPick(CHARACTER_OPTIONS.hairStyles).id,
            hairColor: randomPick(CHARACTER_OPTIONS.hairColors).id,
            accessory: randomPick(CHARACTER_OPTIONS.accessories).id,
            skinTone: randomPick(CHARACTER_OPTIONS.skinTones).id
          }
        },
        false,
        true,
        i === 0
      );
      room.players.set(botId, botPlayer);
    }
  }

  startMatch(socket) {
    const room = this._getSocketRoom(socket);
    if (!room) return { ok: false, error: 'No estàs en cap sala.' };
    if (room.masterId !== socket.id) return { ok: false, error: 'Només el master pot començar la partida.' };
    if (room.state !== 'WAITING' && room.state !== 'FINISHED') {
      return { ok: false, error: 'La partida ja està en marxa.' };
    }

    this._stopRoomLoop(room);

    room.matchSeq += 1;
    room.currentMatchId = `${room.code}-${room.matchSeq}`;
    if (room.completarBots) {
      const hasBots = Array.from(room.players.values()).some((p) => p.isBot);
      if (!hasBots) this._populateBots(room);
    } else {
      this._removeBots(room);
    }
    room.layout = generateMapLayout(room.mapId, room.dificultat);
    room.state = 'COUNTDOWN';
    room.light = 'GREEN';
    room.warningRed = false;
    room.warningSent = false;
    room.greenCount = 0;
    room.finishCounter = 0;
    room.winnerId = null;
    room.finishedAt = 0;
    room.activeMapPower = null;
    room.nextMapPowerAt = 0;
    room.mysteryBoxes = (room.layout.mysteryBoxes || []).map((b) => ({ ...b, active: true, respawnAt: 0 }));
    room.smokeClouds = [];
    room.sabotageZones = [];

    const now = Date.now();
    room.countdownEndsAt = now + GAME_CONFIG.COUNTDOWN_MS;
    room.startedAt = 0;
    room.matchEndsAt = 0;
    room.lightChangedAt = 0;
    room.nextSwitchAt = room.countdownEndsAt + this._randomGreenDuration(room, true);

    // Distribute spawn lanes evenly across the start line
    const playerList = Array.from(room.players.values());
    const count = playerList.length;
    const usableWidth = GAME_CONFIG.ARENA_WIDTH - 160;
    playerList.forEach((p, idx) => {
      const laneX = count === 1 ? GAME_CONFIG.ARENA_WIDTH / 2 : 80 + (usableWidth * idx) / (count - 1);
      const staggerY = GAME_CONFIG.SPAWN_Y + (idx % 2 === 0 ? 0 : 22);
      p.spawnX = Math.round(laneX);
      p.spawnY = staggerY;
      p.x = p.spawnX;
      p.y = p.spawnY;
      p.input = { dx: 0, dy: 0 };
      p.lastInputSeq = 0;
      p.vx = 0;
      p.vy = 0;
      p.terrainEffect = null;
      p.faltes = 0;
      p.progres = 0;
      p.wasStoppedOnRed = true;
      p.caughtUntil = 0;
      p.lastCaughtAt = 0;
      p.stunnedUntil = 0;
      p.slapCooldownUntil = 0;
      p.sabotageCooldownUntil = 0;
      p.item = null;
      p.shieldUntil = 0;
      p.boostUntil = 0;
      p.inCover = false;
      p.coverMoveDistance = 0;
      p.finishedAt = null;
      p.finishOrder = null;
      p.finishTimeMs = null;
      p.walking = false;
    });

    this.io.to(room.code).emit('game:started', {
      partidaId: room.currentMatchId,
      salaCodi: room.code,
      mapId: room.mapId,
      dificultat: room.dificultat,
      layout: room.layout,
      countdownMs: GAME_CONFIG.COUNTDOWN_MS,
      state: this.serializeGameState(room, now)
    });

    room.tickTimer = setInterval(() => this._tickRoom(room), GAME_CONFIG.TICK_MS);
    return { ok: true, partidaId: room.currentMatchId };
  }

  returnToLobby(socket) {
    const room = this._getSocketRoom(socket);
    if (!room) return { ok: false };
    if (room.masterId !== socket.id) {
      return { ok: false, error: 'Només el master pot tornar la sala al lobby.' };
    }
    this._stopRoomLoop(room);
    if (room.completarBots) {
      this._populateBots(room);
    } else {
      this._removeBots(room);
    }
    room.state = 'WAITING';
    room.layout = null;
    room.winnerId = null;
    room.currentMatchId = null;
    room.startedAt = 0;
    room.matchEndsAt = 0;
    room.finishedAt = 0;
    room.finishCounter = 0;
    room.countdownEndsAt = 0;
    room.warningRed = false;
    room.warningSent = false;
    room.activeMapPower = null;
    room.nextMapPowerAt = 0;
    room.mysteryBoxes = [];
    room.smokeClouds = [];
    room.sabotageZones = [];
    for (const p of room.players.values()) {
      p.input = { dx: 0, dy: 0 };
      p.lastInputSeq = 0;
      p.vx = 0;
      p.vy = 0;
      p.terrainEffect = null;
      p.faltes = 0;
      p.progres = 0;
      p.stunnedUntil = 0;
      p.slapCooldownUntil = 0;
      p.sabotageCooldownUntil = 0;
      p.item = null;
      p.shieldUntil = 0;
      p.boostUntil = 0;
      p.inCover = false;
      p.coverMoveDistance = 0;
      p.finishedAt = null;
      p.finishOrder = null;
      p.finishTimeMs = null;
      p.walking = false;
    }
    this.io.to(room.code).emit('room:back_to_lobby', this.serializeLobby(room));
    return { ok: true };
  }

  handleInput(socket, payload = {}) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'PLAYING') return;
    const player = room.players.get(socket.id);
    if (!player) return;

    const now = Date.now();
    if (player.finishedAt !== null || now < player.stunnedUntil) {
      player.input = { dx: 0, dy: 0 };
      player.walking = false;
      return;
    }

    if (payload.seq !== undefined) {
      const seq = Number(payload.seq);
      if (Number.isFinite(seq) && seq >= (player.lastInputSeq || 0)) {
        player.lastInputSeq = seq;
      }
    }

    let dx = Number(payload.dx) || 0;
    let dy = Number(payload.dy) || 0;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }

    const isMovingInput = mag > 0.05;
    if (!isMovingInput) {
      player.input = { dx: 0, dy: 0 };
      if (player.terrainEffect !== 'slippery') {
        player.vx = 0;
        player.vy = 0;
        player.walking = false;
      } else {
        const speed = Math.hypot(player.vx || 0, player.vy || 0);
        if (speed <= 18) {
          player.walking = false;
        }
      }
      const curSpeed = Math.hypot(player.vx || 0, player.vy || 0);
      if (room.light === 'RED' && curSpeed <= GAME_CONFIG.SLIPPERY_RED_CATCH_SPEED) {
        player.wasStoppedOnRed = true;
      }
      return;
    }

    player.input = { dx, dy };

    if (room.light === 'RED') {
      player.inCover = this._isInCover(room, player.x, player.y);
      if (!player.inCover || player.coverMoveDistance >= GAME_CONFIG.COVER_MAX_MOVE_PX) {
        this._checkRedViolation(room, player, now);
      }
    }
  }

  handleSlap(socket) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'PLAYING') return { ok: false, error: 'Només es pot fer en partida.' };
    const attacker = room.players.get(socket.id);
    if (!attacker) return { ok: false };
    return this._performSlap(room, attacker, Date.now());
  }

  _performSlap(room, attacker, now) {
    if (attacker.finishedAt !== null) {
      return { ok: false, error: 'Ja has creuat la meta.' };
    }
    if (now < attacker.stunnedUntil) {
      return { ok: false, error: 'Estàs noquejat!' };
    }
    if (now < attacker.slapCooldownUntil) {
      return {
        ok: false,
        cooldownRemainingMs: attacker.slapCooldownUntil - now
      };
    }

    attacker.slapCooldownUntil = now + GAME_CONFIG.SLAP_COOLDOWN_MS;

    let nearest = null;
    let nearestDist = Infinity;
    for (const candidate of room.players.values()) {
      if (candidate.id === attacker.id || candidate.finishedAt !== null) continue;
      const dist = Math.hypot(candidate.x - attacker.x, candidate.y - attacker.y);
      if (dist <= GAME_CONFIG.SLAP_RANGE && dist < nearestDist) {
        nearest = candidate;
        nearestDist = dist;
      }
    }

    if (!nearest) {
      this.io.to(room.code).emit('game:slap', {
        hit: false,
        attackerId: attacker.id,
        attackerNom: attacker.nom,
        x: attacker.x,
        y: attacker.y,
        at: now
      });
      return { ok: true, hit: false, cooldownMs: GAME_CONFIG.SLAP_COOLDOWN_MS };
    }

    nearest.stunnedUntil = now + GAME_CONFIG.SLAP_STUN_MS;
    nearest.input = { dx: 0, dy: 0 };
    nearest.vx = 0;
    nearest.vy = 0;
    nearest.walking = false;
    nearest.wasStoppedOnRed = true;

    // Slight knockback away from attacker
    const dx = nearest.x - attacker.x;
    const dy = nearest.y - attacker.y;
    const len = Math.hypot(dx, dy) || 1;
    nearest.x = clamp(
      nearest.x + (dx / len) * 18,
      GAME_CONFIG.PLAYER_RADIUS + 14,
      GAME_CONFIG.ARENA_WIDTH - GAME_CONFIG.PLAYER_RADIUS - 14
    );
    nearest.y = clamp(
      nearest.y + (dy / len) * 18,
      GAME_CONFIG.FINISH_LINE_Y + 6,
      GAME_CONFIG.ARENA_HEIGHT - GAME_CONFIG.PLAYER_RADIUS - 18
    );
    for (const obs of room.layout.obstacles) {
      const resolved = resolveCircleRect(nearest.x, nearest.y, GAME_CONFIG.PLAYER_RADIUS, obs);
      nearest.x = resolved.x;
      nearest.y = resolved.y;
    }

    this.io.to(room.code).emit('game:slap', {
      hit: true,
      attackerId: attacker.id,
      attackerNom: attacker.nom,
      targetId: nearest.id,
      targetNom: nearest.nom,
      x: nearest.x,
      y: nearest.y,
      stunMs: GAME_CONFIG.SLAP_STUN_MS,
      at: now
    });

    return {
      ok: true,
      hit: true,
      targetId: nearest.id,
      cooldownMs: GAME_CONFIG.SLAP_COOLDOWN_MS
    };
  }

  handleUseItem(socket) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'PLAYING') return { ok: false, error: 'Només es pot fer en partida.' };
    const player = room.players.get(socket.id);
    if (!player) return { ok: false };
    return this._performUseItem(room, player, Date.now());
  }

  _performUseItem(room, player, now) {
    if (player.finishedAt !== null) return { ok: false, error: 'Ja has creuat la meta.' };
    if (!player.item) return { ok: false, error: 'No tens cap ítem.' };

    const item = player.item;
    player.item = null;

    if (item === 'shield') {
      player.shieldUntil = now + GAME_CONFIG.ITEM_SHIELD_MS;
    } else if (item === 'smoke') {
      room.smokeClouds.push({
        id: `smoke_${now}_${Math.random().toString(36).slice(2, 6)}`,
        x: player.x,
        y: player.y,
        r: GAME_CONFIG.ITEM_SMOKE_RADIUS,
        ownerId: player.id,
        expiresAt: now + GAME_CONFIG.ITEM_SMOKE_MS
      });
    } else if (item === 'boost') {
      player.boostUntil = now + GAME_CONFIG.ITEM_BOOST_MS;
    }

    this.io.to(room.code).emit('game:item_used', {
      playerId: player.id,
      nom: player.nom,
      item,
      x: Math.round(player.x),
      y: Math.round(player.y),
      at: now
    });

    return { ok: true, item };
  }

  handleSabotage(socket) {
    const room = this._getSocketRoom(socket);
    if (!room || room.state !== 'PLAYING') return { ok: false, error: 'Només es pot fer en partida.' };
    const attacker = room.players.get(socket.id);
    if (!attacker || attacker.finishedAt === null) {
      return { ok: false, error: 'Només els espectadors a la meta poden sabotejar.' };
    }

    const now = Date.now();
    if (now < attacker.sabotageCooldownUntil) {
      return {
        ok: false,
        cooldownRemainingMs: attacker.sabotageCooldownUntil - now
      };
    }

    const activeRunners = Array.from(room.players.values())
      .filter((p) => p.finishedAt === null)
      .sort((a, b) => a.y - b.y || b.progres - a.progres);

    const leader = activeRunners[0];
    if (!leader) {
      return { ok: false, error: 'No queden corredors actius per sabotejar.' };
    }

    attacker.sabotageCooldownUntil = now + GAME_CONFIG.SABOTAGE_COOLDOWN_MS;
    const w = 116;
    const h = 72;
    const zone = {
      id: `sab_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'slippery',
      sabotage: true,
      ownerNom: attacker.nom,
      x: Math.round(clamp(leader.x - w / 2, 46, GAME_CONFIG.ARENA_WIDTH - 46 - w)),
      y: Math.round(clamp(leader.y - h - 6, GAME_CONFIG.FINISH_LINE_Y + 26, GAME_CONFIG.START_LINE_Y - h - 18)),
      w,
      h,
      expiresAt: now + GAME_CONFIG.SABOTAGE_ZONE_MS
    };
    room.sabotageZones.push(zone);

    this.io.to(room.code).emit('game:sabotage', {
      attackerId: attacker.id,
      attackerNom: attacker.nom,
      targetId: leader.id,
      targetNom: leader.nom,
      zone,
      at: now
    });

    return { ok: true, targetId: leader.id, zone, cooldownMs: GAME_CONFIG.SABOTAGE_COOLDOWN_MS };
  }

  leaveRoom(socket) {
    const code = socket.data?.roomCode;
    if (!code) return { ok: false };
    const room = this.rooms.get(code);
    socket.leave(code);
    socket.data.roomCode = null;
    if (!room) return { ok: true };

    room.players.delete(socket.id);

    const remainingHumans = Array.from(room.players.values()).filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      this._stopRoomLoop(room);
      this.rooms.delete(code);
      return { ok: true };
    }

    if (room.masterId === socket.id) {
      const nextHuman = remainingHumans[0];
      if (nextHuman) {
        nextHuman.isMaster = true;
        room.masterId = nextHuman.id;
      }
    }

    if (room.state === 'WAITING') {
      this.emitLobby(room);
    } else {
      this.io.to(room.code).emit('game:state', this.serializeGameState(room, Date.now()));
    }
    return { ok: true };
  }

  handleDisconnect(socket) {
    this.leaveRoom(socket);
  }

  _tickRoom(room) {
    const now = Date.now();

    if (room.state === 'COUNTDOWN') {
      if (now >= room.countdownEndsAt) {
        const diffCfg = getDifficultyConfig(room.dificultat);
        room.state = 'PLAYING';
        room.light = 'GREEN';
        room.warningRed = false;
        room.warningSent = false;
        room.startedAt = now;
        room.matchEndsAt = now + diffCfg.matchDurationMs;
        room.lightChangedAt = now;
        room.nextSwitchAt = now + this._randomGreenDuration(room, true);
        room.nextMapPowerAt = now + 7000 + Math.floor(Math.random() * 4000);
        this.io.to(room.code).emit('game:light_changed', {
          light: 'GREEN',
          at: now
        });
      }
      this.io.to(room.code).emit('game:state', this.serializeGameState(room, now));
      return;
    }

    if (room.state !== 'PLAYING') return;

    // Match ends strictly when max timer runs out
    if (now >= room.matchEndsAt) {
      this._finishMatch(room, now);
      return;
    }

    const diffCfg = getDifficultyConfig(room.dificultat);

    // Switch strictly between GREEN and RED with pre-turn warning before RED
    if (now >= room.nextSwitchAt) {
      if (room.light === 'GREEN') {
        room.light = 'RED';
        room.warningRed = false;
        room.warningSent = false;
        room.lightChangedAt = now;
        room.nextSwitchAt = now + this._randomRedDuration(room);
        for (const p of room.players.values()) {
          p.terrainEffect = this._getTerrainEffectAt(room.layout, p.x, p.y, room.sabotageZones);
          p.inCover = this._isInCover(room, p.x, p.y);
          p.coverMoveDistance = 0;
          if (p.terrainEffect !== 'slippery') {
            p.vx = 0;
            p.vy = 0;
          }
          const movingOrSliding =
            Math.hypot(p.input.dx, p.input.dy) > 0.05 ||
            Math.hypot(p.vx, p.vy) > GAME_CONFIG.SLIPPERY_RED_CATCH_SPEED;
          p.wasStoppedOnRed = !movingOrSliding;
          p.walking = Math.hypot(p.vx, p.vy) > 18;
          if (p.isBot && p.botAI) {
            // Decide reaction delay on RED: occasionally a bot slips past grace and gets caught
            const slips = Math.random() < p.botAI.slipChance;
            p.botAI.stopAtOffsetMs = slips
              ? diffCfg.redGraceMs + 140 + Math.floor(Math.random() * 220)
              : Math.max(0, Math.floor(Math.random() * Math.max(40, diffCfg.redGraceMs - 45)));
          }
        }
      } else {
        room.light = 'GREEN';
        room.warningRed = false;
        room.warningSent = false;
        room.greenCount += 1;
        room.lightChangedAt = now;
        room.nextSwitchAt = now + this._randomGreenDuration(room, false);
        for (const p of room.players.values()) {
          p.wasStoppedOnRed = false;
          if (p.isBot && p.botAI) {
            p.botAI.stopAtOffsetMs = 0;
            p.botAI.willBrakeOnWarning = Math.random() < p.botAI.warningBrakeChance;
            const minDelay = Math.max(120, diffCfg.warningMs - (p.botAI.tier === 'pro' ? 320 : 480));
            const maxDelay = Math.max(minDelay + 40, diffCfg.warningMs - 100);
            p.botAI.warningBrakeDelayMs =
              minDelay + Math.floor(Math.random() * (maxDelay - minDelay));
            p.botAI.pauseUntil = 0;
          }
        }
      }
      this.io.to(room.code).emit('game:light_changed', {
        light: room.light,
        at: now
      });
    } else if (room.light === 'GREEN') {
      const remaining = room.nextSwitchAt - now;
      if (remaining <= diffCfg.warningMs) {
        room.warningRed = true;
        if (!room.warningSent) {
          room.warningSent = true;
          this.io.to(room.code).emit('game:red_warning', {
            remainingMs: Math.max(0, remaining),
            at: now
          });
        }
      } else {
        room.warningRed = false;
      }
    }

    const dt = GAME_CONFIG.TICK_MS / 1000;
    const players = Array.from(room.players.values());

    // Cleanup expired temporary smoke clouds and sabotage zones
    room.smokeClouds = room.smokeClouds.filter((s) => s.expiresAt > now);
    room.sabotageZones = room.sabotageZones.filter((z) => z.expiresAt > now);

    this._updateMapPower(room, now, dt, players);
    this._updateBots(room, now, diffCfg);

    if (room.light === 'RED') {
      room.warningRed = false;
      for (const p of players) {
        p.terrainEffect = this._getTerrainEffectAt(room.layout, p.x, p.y, room.sabotageZones);
        p.inCover = this._isInCover(room, p.x, p.y);
        if (p.finishedAt !== null || now < p.stunnedUntil || now < p.caughtUntil) {
          p.vx = 0;
          p.vy = 0;
          p.walking = false;
          continue;
        }
        if (Math.hypot(p.input.dx, p.input.dy) > 0.05) {
          if (p.inCover && p.coverMoveDistance < GAME_CONFIG.COVER_MAX_MOVE_PX) {
            const prevX = p.x;
            const prevY = p.y;
            stepRunnerPhysics(p, p.input.dx, p.input.dy, dt, room.layout, diffCfg, true, {
              extraZones: room.sabotageZones,
              speedScale: 0.52
            });
            p.coverMoveDistance += Math.hypot(p.x - prevX, p.y - prevY);
            p.inCover = this._isInCover(room, p.x, p.y);
            if (!p.inCover || p.coverMoveDistance >= GAME_CONFIG.COVER_MAX_MOVE_PX) {
              this._checkRedViolation(room, p, now);
            }
          } else {
            p.walking = false;
            this._checkRedViolation(room, p, now);
          }
          continue;
        }
        // Slippery ground causes residual momentum slide even after releasing input!
        if (
          p.terrainEffect === 'slippery' &&
          Math.hypot(p.vx, p.vy) > GAME_CONFIG.SLIPPERY_SLIDE_STOP_SPEED
        ) {
          stepRunnerPhysics(p, 0, 0, dt, room.layout, diffCfg, false, {
            extraZones: room.sabotageZones
          });
          p.inCover = this._isInCover(room, p.x, p.y);
          const slideSpeed = Math.hypot(p.vx, p.vy);
          if (slideSpeed > GAME_CONFIG.SLIPPERY_RED_CATCH_SPEED && !p.inCover) {
            this._checkRedViolation(room, p, now, { sliding: true });
          } else if (slideSpeed <= GAME_CONFIG.SLIPPERY_SLIDE_STOP_SPEED) {
            p.wasStoppedOnRed = true;
          }
        } else {
          p.vx = 0;
          p.vy = 0;
          p.walking = false;
        }
      }
    } else {
      // GREEN: advance active non-stunned, non-finished players with terrain effects, powers & collisions
      for (const p of players) {
        if (p.finishedAt !== null || now < p.stunnedUntil) {
          p.vx = 0;
          p.vy = 0;
          p.walking = false;
          p.inCover = false;
          continue;
        }
        stepRunnerPhysics(p, p.input.dx, p.input.dy, dt, room.layout, diffCfg, true, {
          extraZones: room.sabotageZones,
          boostActive: now < p.boostUntil,
          mapPower: room.activeMapPower
        });
        p.inCover = this._isInCover(room, p.x, p.y);
      }
      this._updateMysteryBoxes(room, now, players);

      // Gentle player-to-player pushing ("Camina o Aparta") among active runners
      const minSep = GAME_CONFIG.PLAYER_RADIUS * 2;
      for (let i = 0; i < players.length; i++) {
        if (players[i].finishedAt !== null) continue;
        for (let j = i + 1; j < players.length; j++) {
          if (players[j].finishedAt !== null) continue;
          const a = players[i];
          const b = players[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < minSep) {
            const push = (minSep - dist) * 0.5;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x -= ux * push;
            a.y -= uy * push;
            b.x += ux * push;
            b.y += uy * push;
          } else if (dist === 0) {
            a.x -= 2;
            b.x += 2;
          }
        }
      }

      // Re-clamp against obstacles & record finish-line qualification (does NOT end match early)
      for (const p of players) {
        if (p.finishedAt !== null) continue;
        p.x = clamp(p.x, GAME_CONFIG.PLAYER_RADIUS + 14, GAME_CONFIG.ARENA_WIDTH - GAME_CONFIG.PLAYER_RADIUS - 14);
        p.y = clamp(p.y, GAME_CONFIG.FINISH_LINE_Y - 24, GAME_CONFIG.ARENA_HEIGHT - GAME_CONFIG.PLAYER_RADIUS - 18);
        for (const obs of room.layout.obstacles) {
          const resolved = resolveCircleRect(p.x, p.y, GAME_CONFIG.PLAYER_RADIUS, obs);
          p.x = resolved.x;
          p.y = resolved.y;
        }
        p.progres = computeProgress(p.y);

        if (p.y <= GAME_CONFIG.FINISH_LINE_Y) {
          p.finishedAt = now;
          room.finishCounter += 1;
          p.finishOrder = room.finishCounter;
          p.finishTimeMs = Math.max(0, now - room.startedAt);
          p.progres = 100;
          p.input = { dx: 0, dy: 0 };
          p.vx = 0;
          p.vy = 0;
          p.terrainEffect = null;
          p.walking = false;
          if (!room.winnerId) room.winnerId = p.id;
          this.io.to(room.code).emit('game:player_finished', {
            playerId: p.id,
            nom: p.nom,
            dorsal: p.personatge.dorsal,
            finishOrder: p.finishOrder,
            finishTimeMs: p.finishTimeMs,
            at: now
          });
        }
      }
    }

    this.io.to(room.code).emit('game:state', this.serializeGameState(room, now));
  }

  _updateBots(room, now, diffCfg) {
    for (const p of room.players.values()) {
      if (!p.isBot || !p.botAI) continue;
      if (p.finishedAt !== null || now < p.caughtUntil || now < p.stunnedUntil) {
        p.input = { dx: 0, dy: 0 };
        continue;
      }

      // Bots with mystery items use them tactically
      if (p.item) {
        if (
          (p.item === 'shield' || p.item === 'smoke') &&
          (room.warningRed || room.light === 'RED') &&
          p.y < GAME_CONFIG.START_LINE_Y
        ) {
          this._performUseItem(room, p, now);
        } else if (p.item === 'boost' && room.light === 'GREEN' && !room.warningRed && p.y < GAME_CONFIG.START_LINE_Y) {
          this._performUseItem(room, p, now);
        }
      }

      if (room.light === 'RED') {
        const elapsedRed = now - room.lightChangedAt;
        if (elapsedRed >= p.botAI.stopAtOffsetMs) {
          p.input = { dx: 0, dy: 0 };
          p.wasStoppedOnRed = true;
        } else {
          // Still decelerating / reacting; if past grace, _checkRedViolation will catch & penalize!
          p.input = { dx: 0, dy: -p.botAI.speedFactor };
        }
        continue;
      }

      // GREEN phase: respect pre-turn warning once past start-line safe zone
      if (room.warningRed && p.y < GAME_CONFIG.START_LINE_Y && p.botAI.willBrakeOnWarning) {
        const elapsedWarning = diffCfg.warningMs - Math.max(0, room.nextSwitchAt - now);
        const brakeDelay =
          p.terrainEffect === 'slippery' && p.botAI.tier === 'pro'
            ? Math.min(p.botAI.warningBrakeDelayMs, Math.floor(diffCfg.warningMs * 0.45))
            : p.botAI.warningBrakeDelayMs;
        if (elapsedWarning >= brakeDelay) {
          p.input = { dx: 0, dy: 0 };
          continue;
        }
      }

      // Varied behavior: rare brief hesitation or diagonal move
      if (now < p.botAI.pauseUntil) {
        p.input = { dx: 0, dy: 0 };
        continue;
      }
      if (Math.random() < p.botAI.pauseChance) {
        p.botAI.pauseUntil = now + 150 + Math.floor(Math.random() * 260);
        p.input = { dx: 0, dy: 0 };
        continue;
      }
      if (now >= p.botAI.jukeUntil && Math.random() < p.botAI.jukeChance) {
        p.botAI.jukeUntil = now + 260 + Math.floor(Math.random() * 340);
        p.botAI.jukeDir = Math.random() < 0.5 ? -0.45 : 0.45;
      }

      // Competitive "colleja" rivalry when neck-and-neck with an active runner
      if (
        !room.warningRed &&
        now >= p.slapCooldownUntil &&
        p.y < GAME_CONFIG.START_LINE_Y - 40 &&
        Math.random() < p.botAI.slapChance
      ) {
        for (const rival of room.players.values()) {
          if (rival.id === p.id || rival.finishedAt !== null) continue;
          const dist = Math.hypot(rival.x - p.x, rival.y - p.y);
          if (dist <= GAME_CONFIG.SLAP_RANGE * 0.85 && rival.y <= p.y + 16) {
            this._performSlap(room, p, now);
            break;
          }
        }
      }

      // Predictive obstacle lookahead steering before colliding
      const avoidDir = this._computeBotObstacleAvoidance(room, p);

      if (p.y >= p.botAI.lastY - 0.5) {
        p.botAI.stuckTicks += 1;
        if (p.botAI.stuckTicks > 14) {
          p.botAI.steerBias *= -1;
          p.botAI.stuckTicks = 4;
        }
      } else {
        p.botAI.stuckTicks = 0;
      }
      p.botAI.lastY = p.y;

      let dx = now < p.botAI.jukeUntil ? p.botAI.jukeDir : 0;
      let dy = -1;
      if (avoidDir !== 0) {
        dx = avoidDir * 0.62;
        dy = -0.78;
      } else if (p.botAI.stuckTicks > 3) {
        dx = p.botAI.steerBias * 0.88;
        dy = -0.48;
      } else if (p.x < 68) {
        dx = 0.5;
      } else if (p.x > GAME_CONFIG.ARENA_WIDTH - 68) {
        dx = -0.5;
      }

      const mag = Math.hypot(dx, dy) || 1;
      const invertSign =
        room.activeMapPower && room.activeMapPower.invertControls && room.light === 'GREEN' ? -1 : 1;
      p.input = {
        dx: (dx / mag) * p.botAI.speedFactor * invertSign,
        dy: (dy / mag) * p.botAI.speedFactor * invertSign
      };
    }
  }

  _updateMapPower(room, now, dt, players) {
    if (room.activeMapPower) {
      const power = room.activeMapPower;
      if (now >= power.endsAt) {
        room.activeMapPower = null;
        room.nextMapPowerAt = now + 11000 + Math.floor(Math.random() * 5500);
        return;
      }

      if (power.type === 'wind') {
        power.windX = power.dir * 66;
        power.windY = 24;
      } else if (power.type === 'tremor') {
        power.windX = Math.sin(now * 0.012) * 52;
        power.windY = 0;
      }

      if (
        room.light === 'GREEN' &&
        Array.isArray(power.projectiles) &&
        power.projectiles.length > 0
      ) {
        for (const pr of power.projectiles) {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          if (pr.x < pr.r + 22) {
            pr.x = pr.r + 22;
            pr.vx = Math.abs(pr.vx);
          } else if (pr.x > GAME_CONFIG.ARENA_WIDTH - pr.r - 22) {
            pr.x = GAME_CONFIG.ARENA_WIDTH - pr.r - 22;
            pr.vx = -Math.abs(pr.vx);
          }
          if (power.type === 'projectiles' && pr.y > GAME_CONFIG.START_LINE_Y - 20) {
            pr.y = 220;
            pr.x = 80 + Math.random() * (GAME_CONFIG.ARENA_WIDTH - 160);
          }

          for (const p of players) {
            if (p.finishedAt !== null || now < p.stunnedUntil || now < p.shieldUntil) continue;
            const lastHit = pr.hitMap.get(p.id) || 0;
            if (now - lastHit < 450) continue;
            const dist = Math.hypot(p.x - pr.x, p.y - pr.y);
            if (dist < GAME_CONFIG.PLAYER_RADIUS + pr.r) {
              pr.hitMap.set(p.id, now);
              const pushX = p.x >= pr.x ? 18 : -18;
              p.x = clamp(
                p.x + pushX,
                GAME_CONFIG.PLAYER_RADIUS + 14,
                GAME_CONFIG.ARENA_WIDTH - GAME_CONFIG.PLAYER_RADIUS - 14
              );
              p.y = clamp(
                p.y + 18,
                GAME_CONFIG.FINISH_LINE_Y + 6,
                GAME_CONFIG.ARENA_HEIGHT - GAME_CONFIG.PLAYER_RADIUS - 18
              );
              for (const obs of room.layout.obstacles) {
                const resolved = resolveCircleRect(p.x, p.y, GAME_CONFIG.PLAYER_RADIUS, obs);
                p.x = resolved.x;
                p.y = resolved.y;
              }
            }
          }
        }
      }
      return;
    }

    if (room.nextMapPowerAt > 0 && now >= room.nextMapPowerAt) {
      const def = getMapPower(room.mapId);
      const power = {
        mapId: room.mapId,
        type: def.type,
        kind: def.kind || null,
        nom: def.nom,
        descripcio: def.descripcio,
        durationMs: def.durationMs,
        startsAt: now,
        endsAt: now + def.durationMs,
        speedMult: def.speedMult || 1,
        invertControls: Boolean(def.invertControls),
        dir: Math.random() < 0.5 ? -1 : 1,
        windX: 0,
        windY: 0,
        projectiles: []
      };

      if (def.type === 'projectiles') {
        for (let i = 0; i < 4; i++) {
          power.projectiles.push({
            x: 140 + i * 210 + (Math.random() * 50 - 25),
            y: 230 + (i % 2) * 90,
            vx: (i % 2 === 0 ? 1 : -1) * (85 + Math.random() * 45),
            vy: 155 + Math.random() * 55,
            r: 17,
            kind: def.kind,
            hitMap: new Map()
          });
        }
      } else if (def.type === 'drones') {
        [470, 740, 1020].forEach((y, idx) => {
          power.projectiles.push({
            x: idx % 2 === 0 ? 110 : GAME_CONFIG.ARENA_WIDTH - 110,
            y,
            vx: (idx % 2 === 0 ? 1 : -1) * 195,
            vy: 0,
            r: 18,
            kind: def.kind,
            hitMap: new Map()
          });
        });
      }

      room.activeMapPower = power;
      this.io.to(room.code).emit('game:map_power', {
        mapId: room.mapId,
        type: power.type,
        nom: power.nom,
        descripcio: power.descripcio,
        durationMs: power.durationMs,
        at: now
      });
    }
  }

  _updateMysteryBoxes(room, now, players) {
    if (!Array.isArray(room.mysteryBoxes)) return;
    const itemIds = Object.keys(MYSTERY_ITEMS);
    const pickupRadius = GAME_CONFIG.PLAYER_RADIUS + GAME_CONFIG.MYSTERY_BOX_RADIUS;

    for (const box of room.mysteryBoxes) {
      if (!box.active) {
        if (box.respawnAt > 0 && now >= box.respawnAt) {
          box.active = true;
          box.respawnAt = 0;
        }
        continue;
      }

      for (const p of players) {
        if (p.finishedAt !== null || p.item !== null || now < p.stunnedUntil) continue;
        if (Math.hypot(p.x - box.x, p.y - box.y) <= pickupRadius) {
          const picked = itemIds[Math.floor(Math.random() * itemIds.length)];
          p.item = picked;
          box.active = false;
          box.respawnAt = now + GAME_CONFIG.MYSTERY_BOX_RESPAWN_MS;
          this.io.to(room.code).emit('game:item_picked', {
            playerId: p.id,
            nom: p.nom,
            item: picked,
            boxId: box.id,
            at: now
          });
          break;
        }
      }
    }
  }

  _isInCover(room, x, y) {
    if (isBehindLargeCover(room.layout, x, y)) return true;
    if (Array.isArray(room.smokeClouds)) {
      for (const s of room.smokeClouds) {
        if (Math.hypot(x - s.x, y - s.y) <= s.r) {
          return true;
        }
      }
    }
    return false;
  }

  _computeBotObstacleAvoidance(room, bot) {
    if (!room.layout || !Array.isArray(room.layout.obstacles)) return 0;
    const pad = GAME_CONFIG.PLAYER_RADIUS + 10;
    const lookAheadY = 78;
    let nearestObs = null;
    let nearestGap = Infinity;

    for (const obs of room.layout.obstacles) {
      if (obs.y + obs.h < bot.y - lookAheadY || obs.y > bot.y + 4) continue;
      if (bot.x >= obs.x - pad && bot.x <= obs.x + obs.w + pad) {
        const gap = Math.max(0, bot.y - (obs.y + obs.h));
        if (gap < nearestGap) {
          nearestGap = gap;
          nearestObs = obs;
        }
      }
    }

    if (!nearestObs) return 0;
    const leftExit = nearestObs.x - pad;
    const rightExit = nearestObs.x + nearestObs.w + pad;
    if (leftExit < 44) return 1;
    if (rightExit > GAME_CONFIG.ARENA_WIDTH - 44) return -1;
    return Math.abs(bot.x - leftExit) <= Math.abs(rightExit - bot.x) ? -1 : 1;
  }

  _getTerrainEffectAt(layout, x, y, extraZones = null) {
    return getTerrainEffectAt(layout, x, y, extraZones);
  }

  _checkRedViolation(room, player, now, opts = {}) {
    // Jugadors que ja han creuat la meta o estan noquejats/en zona segura/amb escut no reben falta
    if (player.finishedAt !== null) return false;
    if (now < player.stunnedUntil) return false;
    if (player.y >= GAME_CONFIG.START_LINE_Y) return false;
    if (now < player.caughtUntil) return false;
    if (now < player.shieldUntil) {
      player.wasStoppedOnRed = false;
      return false;
    }
    const elapsedRed = now - room.lightChangedAt;
    const diffCfg = getDifficultyConfig(room.dificultat);

    // Immediate catch if player was idle on RED and moved; difficulty-tuned reaction grace if already walking/sliding
    const shouldCatch = opts.sliding
      ? elapsedRed >= diffCfg.redGraceMs
      : player.wasStoppedOnRed || elapsedRed >= diffCfg.redGraceMs;
    if (shouldCatch) {
      player.faltes += 1;
      player.x = player.spawnX;
      player.y = player.spawnY;
      player.progres = 0;
      player.input = { dx: 0, dy: 0 };
      player.vx = 0;
      player.vy = 0;
      player.terrainEffect = null;
      player.inCover = false;
      player.coverMoveDistance = 0;
      player.walking = false;
      player.wasStoppedOnRed = true;
      player.lastCaughtAt = now;
      player.caughtUntil = now + GAME_CONFIG.CAUGHT_IMMUNITY_MS;

      this.io.to(room.code).emit('game:player_caught', {
        playerId: player.id,
        nom: player.nom,
        dorsal: player.personatge.dorsal,
        faltes: player.faltes,
        at: now
      });
      return true;
    }
    return false;
  }

  _finishMatch(room, now) {
    this._stopRoomLoop(room);
    room.state = 'FINISHED';
    room.finishedAt = now;

    const totalMs = Math.max(0, now - room.startedAt);
    const mapDef = getMapById(room.mapId);

    const sorted = Array.from(room.players.values()).sort((a, b) => {
      const aFin = a.finishedAt !== null;
      const bFin = b.finishedAt !== null;
      if (aFin && bFin) return a.finishOrder - b.finishOrder;
      if (aFin) return -1;
      if (bFin) return 1;
      if (b.progres !== a.progres) return b.progres - a.progres;
      if (a.faltes !== b.faltes) return a.faltes - b.faltes;
      return a.y - b.y;
    });

    const ranquing = sorted.map((p, index) => {
      const creuatMeta = p.finishedAt !== null;
      return {
        posicio: index + 1,
        id: p.id,
        nom: p.nom,
        dorsal: p.personatge.dorsal,
        personatge: p.personatge,
        isBot: Boolean(p.isBot),
        guanyador: creuatMeta,
        creuatMeta,
        estat: creuatMeta ? 'GUANYA' : 'PERD',
        ordreArribada: p.finishOrder,
        faltes: p.faltes,
        progres: creuatMeta ? 100 : p.progres,
        tempsMs: creuatMeta ? p.finishTimeMs : null
      };
    });

    const guanyadors = ranquing.filter((r) => r.creuatMeta);
    room.winnerId = guanyadors[0]?.id || null;

    const resultRecord = {
      partidaId: room.currentMatchId,
      salaCodi: room.code,
      estat: 'FINALITZADA',
      dificultat: room.dificultat,
      mapa: {
        id: mapDef.id,
        nom: mapDef.nom,
        subtitol: mapDef.subtitol,
        vigilant: mapDef.vigilant.nom
      },
      tempsTotalMs: totalMs,
      tempsTotalSegons: Number((totalMs / 1000).toFixed(2)),
      iniciadaAt: new Date(room.startedAt).toISOString(),
      finalitzadaAt: new Date(now).toISOString(),
      guanyador: guanyadors[0] || null,
      guanyadors,
      ranquing
    };

    this.results.set(resultRecord.partidaId, resultRecord);
    this.roomLatestResult.set(room.code, resultRecord.partidaId);
    this._savePersistedResults();

    this.io.to(room.code).emit('game:state', this.serializeGameState(room, now));
    this.io.to(room.code).emit('game:finished', resultRecord);
  }

  _randomGreenDuration(room, isFirst) {
    const diffCfg = getDifficultyConfig(room.dificultat);
    if (isFirst) {
      return Math.max(1500, diffCfg.greenMinMs + 400) + Math.floor(Math.random() * 1000);
    }
    if (Math.random() < diffCfg.greenFakeChance) {
      return diffCfg.greenMinMs + Math.floor(Math.random() * 450);
    }
    const span = Math.max(400, diffCfg.greenMaxMs - diffCfg.greenMinMs);
    return diffCfg.greenMinMs + Math.floor(Math.random() * span);
  }

  _randomRedDuration(room) {
    const diffCfg = getDifficultyConfig(room.dificultat);
    const span = Math.max(400, diffCfg.redMaxMs - diffCfg.redMinMs);
    return diffCfg.redMinMs + Math.floor(Math.random() * span);
  }

  _stopRoomLoop(room) {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
  }

  _getSocketRoom(socket) {
    const code = socket.data?.roomCode;
    return code ? this.rooms.get(code) : null;
  }

  emitLobby(room) {
    this.io.to(room.code).emit('room:lobby_update', this.serializeLobby(room));
  }

  serializeLobby(room) {
    return {
      code: room.code,
      masterId: room.masterId,
      mapId: room.mapId,
      dificultat: room.dificultat,
      completarBots: Boolean(room.completarBots),
      state: room.state,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        nom: p.nom,
        personatge: p.personatge,
        isMaster: p.id === room.masterId,
        isBot: Boolean(p.isBot)
      }))
    };
  }

  serializeGameState(room, now) {
    const countdownRemainingMs =
      room.state === 'COUNTDOWN' ? Math.max(0, room.countdownEndsAt - now) : 0;
    const elapsedMs =
      room.state === 'PLAYING'
        ? Math.max(0, now - room.startedAt)
        : room.state === 'FINISHED'
          ? Math.max(0, room.finishedAt - room.startedAt)
          : 0;

    const diffCfg = getDifficultyConfig(room.dificultat);
    const warningRemainingMs =
      room.state === 'PLAYING' && room.light === 'GREEN' && room.warningRed
        ? Math.max(0, room.nextSwitchAt - now)
        : 0;
    const remainingMs =
      room.state === 'COUNTDOWN'
        ? diffCfg.matchDurationMs
        : room.state === 'PLAYING'
          ? Math.max(0, room.matchEndsAt - now)
          : 0;

    return {
      partidaId: room.currentMatchId,
      salaCodi: room.code,
      masterId: room.masterId,
      mapId: room.mapId,
      dificultat: room.dificultat,
      completarBots: Boolean(room.completarBots),
      state: room.state,
      light: room.light,
      warningRed: Boolean(room.warningRed),
      warningRemainingMs,
      warningTotalMs: diffCfg.warningMs,
      countdownRemainingMs,
      elapsedMs,
      remainingMs,
      matchDurationMs: diffCfg.matchDurationMs,
      serverTime: now,
      mapPower: room.activeMapPower
        ? {
            type: room.activeMapPower.type,
            nom: room.activeMapPower.nom,
            descripcio: room.activeMapPower.descripcio,
            remainingMs: Math.max(0, room.activeMapPower.endsAt - now),
            durationMs: room.activeMapPower.durationMs,
            windX: room.activeMapPower.windX || 0,
            windY: room.activeMapPower.windY || 0,
            speedMult: room.activeMapPower.speedMult || 1,
            invertControls: Boolean(room.activeMapPower.invertControls),
            projectiles: (room.activeMapPower.projectiles || []).map((pr) => ({
              x: Math.round(pr.x),
              y: Math.round(pr.y),
              r: pr.r,
              kind: pr.kind
            }))
          }
        : null,
      mysteryBoxes: (room.mysteryBoxes || []).map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        active: Boolean(b.active)
      })),
      smokeClouds: (room.smokeClouds || []).map((s) => ({
        id: s.id,
        x: Math.round(s.x),
        y: Math.round(s.y),
        r: s.r
      })),
      sabotageZones: (room.sabotageZones || []).map((z) => ({
        id: z.id,
        type: z.type,
        x: z.x,
        y: z.y,
        w: z.w,
        h: z.h,
        sabotage: true
      })),
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        nom: p.nom,
        personatge: p.personatge,
        isMaster: p.id === room.masterId,
        isBot: Boolean(p.isBot),
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round((p.vx || 0) * 10) / 10,
        vy: Math.round((p.vy || 0) * 10) / 10,
        lastInputSeq: p.lastInputSeq || 0,
        faltes: p.faltes,
        progres: p.progres,
        walking: p.walking,
        terrainEffect: p.terrainEffect || null,
        item: p.item || null,
        shieldRemainingMs: Math.max(0, (p.shieldUntil || 0) - now),
        boostRemainingMs: Math.max(0, (p.boostUntil || 0) - now),
        inCover: Boolean(p.inCover),
        lastCaughtAt: p.lastCaughtAt,
        finishedAt: p.finishedAt,
        finishOrder: p.finishOrder,
        finishTimeMs: p.finishTimeMs,
        stunnedRemainingMs: Math.max(0, p.stunnedUntil - now),
        slapCooldownRemainingMs: Math.max(0, p.slapCooldownUntil - now),
        sabotageCooldownRemainingMs: Math.max(0, (p.sabotageCooldownUntil || 0) - now)
      }))
    };
  }
}

module.exports = {
  RoomManager,
  resolveCircleRect
};
